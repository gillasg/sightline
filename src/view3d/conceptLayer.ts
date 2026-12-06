/**
 * Concept massings: solid white selected scheme with ink edges + a line at
 * every floor, ghosted alternatives, flat site elements, and the brick-red
 * failure pins from the checker.
 */
import * as THREE from 'three';
import type { BuildingType, CheckResult, Concept, ConceptKind, EngineResult, Prism, TuneViolation } from '../contracts/engine';
import type { RuleId } from '../contracts/rules';
import type { Focus } from './frame';
import {
  extrudePolygons, extrudeRing, floorLineSegments, lineSegmentsGeometry, multiPolygonContourSegments, planarGeometry } from './geometry';
import type { ViewMaterials } from './materials';
import { constantAttribute } from './facade';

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
    const type = designType(concept);
    const bodyMat = ghost ? materials.conceptGhost : materials.skin[type];
    const floorPairs: Array<[THREE.Vector3, THREE.Vector3]> = [];

    for (const building of concept.design.buildings) {
      const roofZ = Math.max(...building.prisms.map((p) => p.z1));
      for (const prism of building.prisms) {
        this.addPrism(prism, focus, materials, ghost, bodyMat, type);
        if (!ghost) this.addParapet(prism, building.prisms, focus, materials, type);
        if (!ghost) this.addTerrace(prism, building.prisms, focus, materials, type);
        if (!ghost && prism.z1 >= roofZ - 0.05) this.addCrown(prism, building.prisms, focus, materials, type);
        if (!ghost) {
          floorPairs.push(...floorLineSegments(prism.footprint.outer, focus, prism.z0, prism.z1, prism.floors, prism.footprint.holes));
        }
      }
    }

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
    type: BuildingType,
  ): void {
    const z0 = prism.z0;
    const z1 = prism.z1;
    if (!(z1 > z0)) return;
    const g = extrudeRing(prism.footprint.outer, focus, z0, z1, prism.footprint.holes);
    if (!g) return;
    g.computeBoundingSphere();
    // floor phase for the procedural facade (slab bands land on the real floor lines)
    constantAttribute(g, 'aFloor', [z0, (z1 - z0) / Math.max(1, prism.floors)]);
    // each type has its own skin; lobby floors take the type's base, parking its screen, plant its crown
    const useMat = ghost
      ? bodyMat
      : prism.use === 'parking'
        ? materials.parkingSkin[type]
        : prism.use === 'lobby'
          ? materials.base[type]
          : prism.use === 'plant'
            ? materials.crown[type]
            : materials.skin[type];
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

  /**
   * 0.9 m parapet lip around an exposed roof or terrace edge, so roofs read as
   * built edges rather than flat blocks. Skipped where the next prism up has the
   * same footprint (the wall would sit inside it).
   */
  private addParapet(prism: Prism, all: Prism[], focus: Focus, materials: ViewMaterials, type: BuildingType): void {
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
    const mesh = new THREE.Mesh(wall, materials.parapet[type]);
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
   * Podium roof left open around a tower shaft reads as a landscaped terrace: a pale
   * deck, sage planter strips along its edge and, for a hotel, a slate-teal lap pool.
   */
  private addTerrace(prism: Prism, all: Prism[], focus: Focus, materials: ViewMaterials, type: BuildingType): void {
    const own = ringArea(prism.footprint.outer);
    const above = all.filter((o) => o !== prism && Math.abs(o.z0 - prism.z1) < 0.05);
    if (!above.length || prism.z1 < 3) return;
    const upper = above.reduce((s, o) => s + ringArea(o.footprint.outer), 0);
    // only a podium carrying a clearly smaller shaft (under 75% of its plate)
    if (upper > own * 0.75) return;
    const z = prism.z1 + 0.05;
    const deck = planarGeometry([prism.footprint], focus, z);
    if (deck) {
      const mesh = new THREE.Mesh(deck, materials.terraceDeck);
      mesh.receiveShadow = true;
      mesh.renderOrder = 6;
      this.group.add(mesh);
    }
    const ring = prism.footprint.outer as Vec2[];
    const under = (p: Vec2) => above.some((o) => pointIn(p, o.footprint.outer as Vec2[]));
    const strips: Polygon2[] = [];
    const ccw = signedArea(ring) > 0;
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i];
      const b = ring[(i + 1) % ring.length];
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (L < 6) continue;
      const ux = (b[0] - a[0]) / L;
      const uy = (b[1] - a[1]) / L;
      const nx = ccw ? -uy : uy;
      const ny = ccw ? ux : -ux;
      // 1.2 m planter, 0.9 m in from the parapet, short of the corners
      const q = (s: number, t: number): Vec2 => [a[0] + ux * s + nx * t, a[1] + uy * s + ny * t];
      const quad = [q(1.5, 0.9), q(L - 1.5, 0.9), q(L - 1.5, 2.1), q(1.5, 2.1)];
      if (quad.some(under) || !quad.every((p) => pointIn(p, ring))) continue;
      strips.push({ outer: quad, holes: [] });
    }
    // hotel: one lap pool along the longest clear edge
    let pool: Polygon2 | null = null;
    if (type === 'hotel') {
      let bestL = 0;
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i];
        const b = ring[(i + 1) % ring.length];
        const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (L < 16) continue;
        const ux = (b[0] - a[0]) / L;
        const uy = (b[1] - a[1]) / L;
        const nx = ccw ? -uy : uy;
        const ny = ccw ? ux : -ux;
        const len = Math.min(25, L * 0.55);
        const s0 = (L - len) / 2;
        const q = (s: number, t: number): Vec2 => [a[0] + ux * s + nx * t, a[1] + uy * s + ny * t];
        const quad = [q(s0, 3.2), q(s0 + len, 3.2), q(s0 + len, 6.4), q(s0, 6.4)];
        const mid = q(s0 + len / 2, 4.8);
        if ([...quad, mid].some(under) || !quad.every((p) => pointIn(p, ring))) continue;
        if (len > bestL) {
          bestL = len;
          pool = { outer: quad, holes: [] };
        }
      }
    }
    const add = (polys: Polygon2[], mat: THREE.Material, dz: number) => {
      if (!polys.length) return;
      const g = planarGeometry(polys as never, focus, z + dz);
      if (!g) return;
      const m = new THREE.Mesh(g, mat);
      m.receiveShadow = true;
      m.renderOrder = 6;
      this.group.add(m);
    };
    add(strips, materials.planter, 0.02);
    if (pool) add([pool], materials.pool, 0.03);
  }

  /**
   * Mechanical screen on the main roof: a set-back crown box (about 30% of the plate,
   * 3 m tall) in the type's crown material. Skipped on small or irregular roofs where
   * the inset would not stay inside the plate.
   */
  private addCrown(prism: Prism, all: Prism[], focus: Focus, materials: ViewMaterials, type: BuildingType): void {
    if (prism.use === 'plant' || prism.z1 < 9) return;
    if (all.some((o) => o !== prism && o.z0 >= prism.z1 - 0.05)) return;
    const ring = prism.footprint.outer as Vec2[];
    const area = ringArea(ring);
    if (area < 220) return;
    let cx = 0;
    let cy = 0;
    for (const p of ring) {
      cx += p[0];
      cy += p[1];
    }
    cx /= ring.length;
    cy /= ring.length;
    const k = Math.min(0.55, Math.sqrt(Math.min(0.3 * area, 260) / area));
    const inset = ring.map(([x, y]) => [cx + (x - cx) * k, cy + (y - cy) * k] as Vec2);
    if (!pointIn([cx, cy], ring) || !inset.every((p) => pointIn(p, ring))) return;
    const g = extrudePolygons([{ outer: inset, holes: [] }], focus, prism.z1, prism.z1 + 3);
    if (!g) return;
    constantAttribute(g, 'aFloor', [prism.z1, 3]);
    const mesh = new THREE.Mesh(g, materials.crown[type]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.renderOrder = 5;
    this.group.add(mesh);
    const edges = new THREE.EdgesGeometry(g, 30);
    const lines = new THREE.LineSegments(edges, materials.conceptEdge);
    lines.renderOrder = 7;
    this.group.add(lines);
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

type Vec2 = [number, number];
type Polygon2 = { outer: Vec2[]; holes: Vec2[][] };

/** Building type of a design, from its use floors (lobby/parking/plant are shared). */
function designType(concept: Concept): BuildingType {
  for (const b of concept.design?.buildings ?? []) {
    for (const p of b.prisms) {
      if (p.use === 'residential') return 'condo';
      if (p.use === 'hotel' || p.use === 'office' || p.use === 'retail') return p.use;
    }
  }
  return 'condo';
}

function signedArea(r: ReadonlyArray<readonly [number, number]>): number {
  let a = 0;
  for (let i = 0; i < r.length; i++) {
    const p = r[i];
    const q = r[(i + 1) % r.length];
    a += p[0] * q[1] - q[0] * p[1];
  }
  return a / 2;
}
const ringArea = (r: ReadonlyArray<readonly [number, number]>) => Math.abs(signedArea(r));

function pointIn(p: Vec2, r: ReadonlyArray<readonly [number, number]>): boolean {
  let inside = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i];
    const [xj, yj] = r[j];
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
