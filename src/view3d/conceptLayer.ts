/**
 * Concept massings: solid white selected scheme with ink edges + a line at
 * every floor, ghosted alternatives, flat site elements, and the brick-red
 * failure pins from the checker.
 */
import * as THREE from 'three';
import type { CheckResult, Concept, ConceptKind, EngineResult, Prism, TuneViolation } from '../contracts/engine';
import type { RuleId } from '../contracts/rules';
import type { Focus } from './frame';
import {
  extrudePolygons, extrudeRing, floorLineSegments, lineSegmentsGeometry, multiPolygonContourSegments, planarGeometry } from './geometry';
import type { ViewMaterials } from './materials';
import { constantAttribute } from './facade';
import { distanceToRing, pointInRing } from './pick';
import type { Polygon, Ring, Vec2 } from '../contracts/geometry';

export interface PinLabel {
  ruleId: RuleId;
  text: string;
  position: THREE.Vector3;
}

/** Live tuner output that replaces the selected concept (and its check) in the view. */
export interface TunedView {
  concept: Concept;
  check: CheckResult;
  violations: TuneViolation[];
}

export class ConceptLayer {
  readonly group = new THREE.Group();
  pinMeshes: THREE.Mesh[] = [];
  pinLabels: PinLabel[] = [];

  constructor() {
    this.group.name = 'concepts';
  }

  clear(): void {
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
    });
    this.group.clear();
    this.pinMeshes = [];
    this.pinLabels = [];
  }

  setVisible(visible: boolean): void {
    this.group.visible = visible;
  }

  rebuild(
    result: EngineResult | null,
    checks: CheckResult[],
    selected: ConceptKind | null,
    focus: Focus,
    materials: ViewMaterials,
    tuned: TunedView | null = null,
  ): void {
    this.clear();
    const concepts = result?.concepts ?? [];
    if (concepts.length === 0) return;

    // Alternatives are only drawn when nothing is selected (selected scheme stays clean).
    if (!selected) {
      for (const c of concepts) if (c.design) this.addDesign(c, focus, materials, true);
    }

    const generated = selected ? concepts.find((c) => c.id === selected && c.design) ?? null : null;
    const live = generated && tuned && tuned.concept.id === generated.id && tuned.concept.design ? tuned : null;
    const chosen = live ? live.concept : generated;
    if (chosen) {
      this.addSite(chosen, focus, materials);
      this.addDesign(chosen, focus, materials, false);
      if (live) this.addViolations(live.violations, focus, materials);
      this.addPins(live ? live.check : checks.find((c) => c.conceptId === chosen.id) ?? null, focus, materials);
    }
  }

  /**
   * Tuned floors that break a rule, in translucent brick, a hair proud of the massing
   * so the red reads over the white faces instead of z-fighting with them.
   */
  private addViolations(violations: TuneViolation[], focus: Focus, materials: ViewMaterials): void {
    const pairs: Array<[THREE.Vector3, THREE.Vector3]> = [];
    for (const v of violations) {
      if (!(v.z1 > v.z0) || v.footprint.outer.length < 3) continue;
      const g = extrudeRing(v.footprint.outer, focus, v.z0 + 0.02, v.z1 + 0.04, v.footprint.holes);
      if (!g) continue;
      g.computeBoundingBox();
      const bb = g.boundingBox!;
      const cx = (bb.min.x + bb.max.x) / 2;
      const cz = (bb.min.z + bb.max.z) / 2;
      const sx = 1 + 0.3 / Math.max(1, bb.max.x - bb.min.x);
      const sz = 1 + 0.3 / Math.max(1, bb.max.z - bb.min.z);
      g.translate(-cx, 0, -cz);
      g.scale(sx, 1, sz);
      g.translate(cx, 0, cz);
      g.computeBoundingSphere();
      const mesh = new THREE.Mesh(g, materials.violation);
      mesh.renderOrder = 12;
      mesh.name = 'violation';
      mesh.userData.ruleId = v.ruleId;
      this.group.add(mesh);
      const edges = new THREE.EdgesGeometry(g, 30);
      const pos = edges.getAttribute('position');
      for (let i = 0; i + 1 < pos.count; i += 2) {
        pairs.push([new THREE.Vector3().fromBufferAttribute(pos, i), new THREE.Vector3().fromBufferAttribute(pos, i + 1)]);
      }
      edges.dispose();
    }
    const lg = lineSegmentsGeometry(pairs);
    if (lg) {
      const l = new THREE.LineSegments(lg, materials.violationEdge);
      l.renderOrder = 13;
      this.group.add(l);
    }
  }

  private addSite(concept: Concept, focus: Focus, materials: ViewMaterials): void {
    if (!concept.design) return;
    for (const el of concept.design.site) {
      const g = planarGeometry([el.area], focus, 0.055);
      if (!g) continue;
      const mat = materials.site[el.kind] ?? materials.site.paved;
      const mesh = new THREE.Mesh(g, mat);
      mesh.receiveShadow = true;
      mesh.renderOrder = 3;
      this.group.add(mesh);

      const outline = multiPolygonContourSegments([el.area], focus, 0.058);
      const lineGeo = lineSegmentsGeometry(outline);
      if (lineGeo) {
        const lines = new THREE.LineSegments(lineGeo, materials.plotHairline);
        lines.renderOrder = 4;
        this.group.add(lines);
      }
    }
  }

  private addDesign(concept: Concept, focus: Focus, materials: ViewMaterials, ghost: boolean): void {
    if (!concept.design) return;
    const bodyMat = ghost ? materials.conceptGhost : materials.concept;
    const floorPairs: Array<[THREE.Vector3, THREE.Vector3]> = [];

    for (const building of concept.design.buildings) {
      for (const prism of building.prisms) {
        this.addPrism(prism, focus, materials, ghost, bodyMat);
        if (!ghost) this.addParapet(prism, building.prisms, focus, materials);
        if (!ghost) this.addTerrace(prism, building.prisms, focus, materials);
        if (!ghost) {
          floorPairs.push(...floorLineSegments(prism.footprint.outer, focus, prism.z0, prism.z1, prism.floors, prism.footprint.holes));
        }
      }
      // 10 × 10 m open roof deck (MR 33 ข้อ 29) on high-rise roofs
      if (!ghost && building.roofDeck && building.roofDeck.length >= 3) {
        const dg = planarGeometry([{ outer: building.roofDeck, holes: [] }], focus, building.roofZ + 0.06);
        if (dg) {
          const deck = new THREE.Mesh(dg, materials.roofDeck);
          deck.renderOrder = 8;
          this.group.add(deck);
        }
        const outline = multiPolygonContourSegments([{ outer: building.roofDeck, holes: [] }], focus, building.roofZ + 0.08);
        // the 10 × 10 m open roof deck (MR 33 ข้อ 29, aerial escape): an inset frame and an H
        if (building.roofDeck.length === 4) this.addRoofMark(building.roofDeck, building.roofZ + 0.07, focus, materials);
        const og = lineSegmentsGeometry(outline);
        if (og) {
          const l = new THREE.LineSegments(og, materials.conceptEdge);
          l.renderOrder = 9;
          this.group.add(l);
        }
      }
    }

    if (!ghost) this.addTrees(concept, focus, materials);

    if (!ghost && floorPairs.length > 0) {
      const g = lineSegmentsGeometry(floorPairs);
      if (g) {
        const lines = new THREE.LineSegments(g, materials.conceptFloor);
        lines.renderOrder = 6;
        this.group.add(lines);
      }
    }
  }

  private addPrism(
    prism: Prism,
    focus: Focus,
    materials: ViewMaterials,
    ghost: boolean,
    bodyMat: THREE.Material,
  ): void {
    const z0 = prism.z0;
    const z1 = prism.z1;
    if (!(z1 > z0)) return;
    const g = extrudeRing(prism.footprint.outer, focus, z0, z1, prism.footprint.holes);
    if (!g) return;
    g.computeBoundingSphere();
    // floor phase for the procedural facade (slab bands land on the real floor lines)
    constantAttribute(g, 'aFloor', [z0, (z1 - z0) / Math.max(1, prism.floors)]);
    // parking in cool flat stone grey, lobby in warm stone, saleable floors in basswood:
    // parking drag reads at a glance, like a study model
    const useMat = ghost ? bodyMat : prism.use === 'parking' ? materials.conceptParking : prism.use === 'lobby' ? materials.conceptLobby : materials.concept;
    const mesh = new THREE.Mesh(g, useMat);
    mesh.castShadow = !ghost;
    mesh.receiveShadow = !ghost;
    mesh.renderOrder = ghost ? 2 : 5;
    this.group.add(mesh);

    const edges = new THREE.EdgesGeometry(g, 30);
    const lines = new THREE.LineSegments(edges, ghost ? materials.cardEdge : materials.conceptEdge);
    lines.renderOrder = ghost ? 3 : 7;
    this.group.add(lines);
  }

  /** Painted refuge-deck marking: a frame inset 0.6 m and a 4 m H, oriented with the deck. */
  private addRoofMark(d: Ring, z: number, focus: Focus, materials: ViewMaterials): void {
    const c: Vec2 = [(d[0][0] + d[1][0] + d[2][0] + d[3][0]) / 4, (d[0][1] + d[1][1] + d[2][1] + d[3][1]) / 4];
    const ul = Math.hypot(d[1][0] - d[0][0], d[1][1] - d[0][1]) || 1;
    const vl = Math.hypot(d[3][0] - d[0][0], d[3][1] - d[0][1]) || 1;
    const u: Vec2 = [(d[1][0] - d[0][0]) / ul, (d[1][1] - d[0][1]) / ul];
    const v: Vec2 = [(d[3][0] - d[0][0]) / vl, (d[3][1] - d[0][1]) / vl];
    const P = (a: number, b: number): Vec2 => [c[0] + u[0] * a + v[0] * b, c[1] + u[1] * a + v[1] * b];
    const rect = (a0: number, b0: number, a1: number, b1: number): Ring => [P(a0, b0), P(a1, b0), P(a1, b1), P(a0, b1)];
    const hu = ul / 2 - 0.6;
    const hv = vl / 2 - 0.6;
    const t = 0.28;
    const polys: Polygon[] = [
      { outer: rect(-hu, -hv, hu, hv), holes: [rect(-hu + t, -hv + t, hu - t, hv - t)] },
      { outer: rect(-1.5, -2, -0.95, 2), holes: [] },
      { outer: rect(0.95, -2, 1.5, 2), holes: [] },
      { outer: rect(-0.95, -0.27, 0.95, 0.27), holes: [] },
    ];
    const g = planarGeometry(polys, focus, z);
    if (!g) return;
    const mesh = new THREE.Mesh(g, materials.roofMark);
    mesh.renderOrder = 9;
    this.group.add(mesh);
  }

  /**
   * Studio-model trees, sparse: on planted ground (never the fire road or truck pads),
   * in courtyards, and on podium terraces around a slimmer shaft.
   */
  private addTrees(concept: Concept, focus: Focus, materials: ViewMaterials): void {
    const design = concept.design;
    if (!design) return;
    const spots: { p: Vec2; z: number }[] = [];
    const keepOut = design.site.filter((e) => e.kind === 'fire-road' || e.kind === 'fire-truck-pad' || e.kind === 'ambulance-pad' || e.kind === 'driveway').map((e) => e.area);
    const ground = design.buildings.flatMap((b) => b.prisms.filter((p) => p.z0 <= 0.05 && p.z1 > 0.05).map((p) => p.footprint));
    const inside = (p: Vec2, poly: Polygon) => pointInRing(p, poly.outer) && !poly.holes.some((h) => pointInRing(p, h));
    const scatter = (area: Polygon, z: number, margin: number, blocked: Polygon[], spacing: number) => {
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const [x, y] of area.outer) {
        minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y);
      }
      let k = 0;
      for (let y = minY + spacing / 2; y < maxY; y += spacing) {
        for (let x = minX + spacing / 2; x < maxX; x += spacing) {
          k++;
          // deterministic jitter so schemes look planted, not gridded, and never flicker
          const h = Math.sin(k * 12.9898 + x * 0.17 + y * 0.31) * 43758.5453;
          const j = h - Math.floor(h);
          const p: Vec2 = [x + (j - 0.5) * spacing * 0.45, y + (((j * 7.3) % 1) - 0.5) * spacing * 0.45];
          if (!inside(p, area)) continue;
          if (distanceToRing(p, area.outer) < margin || area.holes.some((r) => distanceToRing(p, r) < margin)) continue;
          if (blocked.some((b) => inside(p, b) || distanceToRing(p, b.outer) < margin)) continue;
          spots.push({ p, z });
        }
      }
    };
    for (const el of design.site) {
      if (el.kind !== 'permeable' && el.kind !== 'courtyard') continue;
      // small courts get a tighter grid so a garden court still reads as planted
      const small = el.kind === 'courtyard' || Math.abs(ringArea2(el.area.outer)) < 320;
      scatter(el.area, 0, small ? 1.3 : 1.6, [...keepOut, ...ground], small ? 4.5 : 7.5);
    }
    for (const b of design.buildings) {
      for (const prism of b.prisms) {
        const above = b.prisms.filter((o) => o !== prism && Math.abs(o.z0 - prism.z1) < 0.05);
        // podium-level terraces only: a tower's upper set-backs stay bare roof
        if (!above.length || prism.z1 < 3 || prism.z1 > 30) continue;
        const own = Math.abs(ringArea2(prism.footprint.outer));
        const upper = above.reduce((s2, o) => s2 + Math.abs(ringArea2(o.footprint.outer)), 0);
        if (upper > own * 0.75) continue;
        scatter(prism.footprint, prism.z1 + 0.05, 1.25, above.map((o) => o.footprint), 5);
      }
    }
    if (!spots.length) return;
    const n = Math.min(spots.length, 70);
    const crownGeo = new THREE.IcosahedronGeometry(1.35, 0);
    const trunkGeo = new THREE.CylinderGeometry(0.09, 0.12, 1.7, 5);
    const crowns = new THREE.InstancedMesh(crownGeo, materials.treeCrown, n);
    const trunks = new THREE.InstancedMesh(trunkGeo, materials.treeTrunk, n);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const sc = new THREE.Vector3();
    const pos = new THREE.Vector3();
    const step = spots.length / n;
    for (let i = 0; i < n; i++) {
      const { p, z } = spots[Math.floor(i * step)];
      const r = 0.82 + (((p[0] * 3.1 + p[1] * 1.7) % 1) + 1) % 1 * 0.36;
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), (p[0] + p[1]) % 6.283);
      pos.set(p[0] - focus.x, z + 0.85 * r, -(p[1] - focus.y));
      m.compose(pos, q, sc.set(r, r, r));
      trunks.setMatrixAt(i, m);
      pos.set(p[0] - focus.x, z + 2.45 * r, -(p[1] - focus.y));
      m.compose(pos, q, sc.set(r, r * 1.12, r));
      crowns.setMatrixAt(i, m);
    }
    for (const o of [crowns, trunks]) {
      o.castShadow = true;
      o.receiveShadow = true;
      o.renderOrder = 5;
      o.name = 'model-trees';
      o.computeBoundingSphere();
      this.group.add(o);
    }
  }

  /**
   * 0.9 m parapet lip around an exposed roof or terrace edge, so roofs read as
   * built edges rather than flat blocks. Skipped where the next prism up has the
   * same footprint (the wall would sit inside it).
   */
  private addParapet(prism: Prism, all: Prism[], focus: Focus, materials: ViewMaterials): void {
    const ringArea = (r: [number, number][] | Prism['footprint']['outer']) => {
      let a = 0;
      for (let i = 0; i < r.length; i++) {
        const p = r[i];
        const q = r[(i + 1) % r.length];
        a += p[0] * q[1] - q[0] * p[1];
      }
      return Math.abs(a) / 2;
    };
    const area = ringArea(prism.footprint.outer);
    const covered = all.some((o) => o !== prism && Math.abs(o.z0 - prism.z1) < 0.05 && Math.abs(ringArea(o.footprint.outer) - area) < area * 0.01);
    if (covered) return;
    const h = 0.9;
    const wall = extrudePolygons([{ outer: prism.footprint.outer, holes: [] }], focus, prism.z1, prism.z1 + h, { caps: false });
    if (!wall) return;
    const mesh = new THREE.Mesh(wall, materials.parapet);
    mesh.castShadow = true;
    mesh.renderOrder = 5;
    this.group.add(mesh);
    const top = lineSegmentsGeometry(multiPolygonContourSegments([{ outer: prism.footprint.outer, holes: [] }], focus, prism.z1 + h));
    if (top) {
      const l = new THREE.LineSegments(top, materials.conceptEdge);
      l.renderOrder = 7;
      this.group.add(l);
    }
  }

  /**
   * Podium roof left open around a tower shaft reads as a landscaped terrace
   * (sage, like the permeable ground), so a slim tower on a podium is legible.
   */
  private addTerrace(prism: Prism, all: Prism[], focus: Focus, materials: ViewMaterials): void {
    const area = (r: Prism['footprint']['outer']) => {
      let a = 0;
      for (let i = 0; i < r.length; i++) {
        const p = r[i];
        const q = r[(i + 1) % r.length];
        a += p[0] * q[1] - q[0] * p[1];
      }
      return Math.abs(a) / 2;
    };
    const own = area(prism.footprint.outer);
    const above = all.filter((o) => o !== prism && Math.abs(o.z0 - prism.z1) < 0.05);
    if (!above.length || prism.z1 < 3) return;
    const upper = above.reduce((s, o) => s + area(o.footprint.outer), 0);
    // only a podium carrying a clearly smaller shaft (under 75% of its plate)
    if (upper > own * 0.75) return;
    const g = planarGeometry([prism.footprint], focus, prism.z1 + 0.05);
    if (!g) return;
    const mesh = new THREE.Mesh(g, materials.site.permeable ?? materials.site.paved);
    mesh.receiveShadow = true;
    mesh.renderOrder = 6;
    this.group.add(mesh);
  }

  private addPins(check: CheckResult | null, focus: Focus, materials: ViewMaterials): void {
    if (!check) return;
    for (const row of check.rows) {
      if (row.status !== 'fail') continue;
      for (const [wx, wy, wz] of row.pins) {
        const mesh = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.5, 10), materials.pin);
        mesh.position.set(wx - focus.x, wz + 0.8, -(wy - focus.y));
        mesh.userData.ruleId = row.ruleId;
        mesh.renderOrder = 20;
        mesh.name = 'failure-pin';
        this.pinMeshes.push(mesh);
        this.group.add(mesh);
        this.pinLabels.push({
          ruleId: row.ruleId,
          // plain English on the canvas: Thai clause marks become §; full Thai text lives in § Rules
          text: `✗ ${row.text.replace(/ข้อ\s*/g, '§')}`,
          position: new THREE.Vector3(wx - focus.x, wz + 2.3, -(wy - focus.y)),
        });
      }
    }
  }

  dispose(): void {
    this.clear();
    this.group.removeFromParent();
  }
}

function ringArea2(r: Ring): number {
  let a = 0;
  for (let i = 0; i < r.length; i++) {
    const p = r[i];
    const q = r[(i + 1) % r.length];
    a += p[0] * q[1] - q[0] * p[1];
  }
  return a / 2;
}
