/**
 * Envelope (stacked EnvelopeSlice prisms, never a fake smooth cap) and the
 * brick-red hatched cutaways that show what each rule removes.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Cutaway, EngineResult, Regime } from '../contracts/engine';
import type { RuleId } from '../contracts/rules';
import type { Focus } from './frame';
import { extrudePolygons, lineSegmentsGeometry, multiPolygonContourSegments, planarGeometry } from './geometry';
import type { ViewMaterials } from './materials';

export interface CutawayLabel {
  ruleId: RuleId;
  text: string;
  /** THREE-frame position for the HTML label. */
  position: THREE.Vector3;
}

export class EnvelopeLayer {
  readonly group = new THREE.Group();
  private meshGroup = new THREE.Group();
  private cutGroup = new THREE.Group();
  cutawayLabels: CutawayLabel[] = [];

  constructor() {
    this.group.name = 'envelope';
    this.group.add(this.meshGroup, this.cutGroup);
  }

  clear(): void {
    for (const g of [this.meshGroup, this.cutGroup]) {
      g.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
      });
      g.clear();
    }
    this.cutawayLabels = [];
  }

  setVisible(visible: boolean): void {
    this.group.visible = visible;
  }

  /** Formats m² in the viewer's display unit (set by the viewer). */
  areaUnit: 'm2' | 'sqwah' | 'sqft' = 'm2';

  rebuild(
    result: EngineResult | null,
    regime: Regime,
    focusRule: RuleId | null,
    focus: Focus,
    materials: ViewMaterials,
  ): void {
    this.clear();
    if (!result) return;
    const unit = this.areaUnit;
    const areaText = (m2: number) =>
      unit === 'sqwah' ? `${Math.round(m2 / 4).toLocaleString('en-US')} sq wah` : unit === 'sqft' ? `${Math.round(m2 * 10.7639).toLocaleString('en-US')} sq ft` : `${Math.round(m2).toLocaleString('en-US')} m²`;
    const envelope = result.envelopes[regime];
    if (!envelope) return;

    // ---- Envelope: one volume per slice, stepped z0..z1 ------------------
    const sliceGeoms: THREE.BufferGeometry[] = [];
    const sliceLines: Array<[THREE.Vector3, THREE.Vector3]> = [];
    for (const slice of envelope.slices) {
      if (!(slice.z1 > slice.z0)) continue;
      const g = extrudePolygons(slice.area, focus, slice.z0, slice.z1);
      if (g) sliceGeoms.push(g);
      sliceLines.push(...multiPolygonContourSegments(slice.area, focus, slice.z0));
      sliceLines.push(...multiPolygonContourSegments(slice.area, focus, slice.z1));
    }
    if (sliceGeoms.length > 0) {
      const merged = mergeOrOne(sliceGeoms);
      if (merged) {
        merged.computeBoundingSphere();
        const mesh = new THREE.Mesh(merged, focusRule ? materials.envelopeDim : materials.envelope);
        mesh.renderOrder = 2;
        this.meshGroup.add(mesh);
      }
    }
    if (sliceLines.length > 0) {
      const lineGeo = lineSegmentsGeometry(sliceLines);
      if (lineGeo) {
        const lines = new THREE.LineSegments(lineGeo, focusRule ? materials.envelopeEdgeDim : materials.envelopeEdge);
        lines.renderOrder = 3;
        this.meshGroup.add(lines);
      }
    }

    // ---- Height-cap wireframe: what the shape rules still allow above the FAR stack ----
    // (a whisper-light dashed prism; FAR stops the full plate first, a slimmer plan can climb here)
    const caps = envelope.capOutlines ?? [];
    if (caps.length && !focusRule) {
      const wire: Array<[THREE.Vector3, THREE.Vector3]> = [];
      for (const c of caps) wire.push(...multiPolygonContourSegments(c.area, focus, c.z));
      const top = caps[caps.length - 1];
      const base = envelope.fullAtM;
      for (const poly of top.area) {
        for (const [x, y] of poly.outer) {
          wire.push([new THREE.Vector3(x - focus.x, base, -(y - focus.y)), new THREE.Vector3(x - focus.x, top.z, -(y - focus.y))]);
        }
      }
      const g = lineSegmentsGeometry(wire);
      if (g) {
        const l = new THREE.LineSegments(g, materials.capWire);
        l.computeLineDistances();
        l.renderOrder = 4;
        l.name = 'cap-wire';
        this.meshGroup.add(l);
      }
    }

    // ---- Cutaways: museum-quiet by default; only draw when a rule is focused ----
    const hasFocus = !!focusRule && result.cutaways.some((k) => k.ruleId === focusRule);
    for (const c of result.cutaways) {
      const focused = focusRule === c.ruleId;
      if (!hasFocus || !focused) continue;
      const mat = materials.cutawayStrong;
      const edgeMat = materials.cutawayEdge;
      const geoms: THREE.BufferGeometry[] = [];
      const outline: Array<[THREE.Vector3, THREE.Vector3]> = [];
      let topZ = -Infinity;
      let topBand: Cutaway['bands'][number] | null = null;
      let bottomBand: Cutaway['bands'][number] | null = null;
      for (const band of c.bands) {
        if (!(band.z1 > band.z0)) continue;
        const g = extrudePolygons(band.area, focus, band.z0, band.z1, { caps: false });
        if (g) geoms.push(g);
        outline.push(...multiPolygonContourSegments(band.area, focus, band.z1));
        if (band.z0 < (bottomBand?.z0 ?? Infinity)) bottomBand = band;
        if (band.z1 > topZ) {
          topZ = band.z1;
          topBand = band;
        }
      }
      if (bottomBand) outline.push(...multiPolygonContourSegments(bottomBand.area, focus, bottomBand.z0));
      if (geoms.length === 0) continue;
      const merged = mergeOrOne(geoms);
      if (!merged) continue;
      merged.computeBoundingSphere();
      const pre = new THREE.Mesh(merged, materials.cutawayDepth);
      pre.renderOrder = 6;
      this.cutGroup.add(pre);
      const mesh = new THREE.Mesh(merged, mat);
      mesh.renderOrder = 7;
      mesh.userData.ruleId = c.ruleId;
      this.cutGroup.add(mesh);

      if (topBand) {
        const capGeo = planarGeometry(topBand.area, focus, topZ + 0.01);
        if (capGeo) {
          capGeo.computeBoundingSphere();
          const cap = new THREE.Mesh(capGeo, mat);
          cap.renderOrder = 7;
          cap.userData.ruleId = c.ruleId;
          this.cutGroup.add(cap);
        }
      }

      const lineGeo = lineSegmentsGeometry(outline);
      if (lineGeo) {
        const lines = new THREE.LineSegments(lineGeo, edgeMat);
        lines.renderOrder = 9;
        this.cutGroup.add(lines);
      }

      const anchor = edgeAnchor(c.bands, focus);
      if (anchor) this.cutawayLabels.push({ ruleId: c.ruleId, text: `${c.label} · −${areaText(c.costM2)}`, position: anchor });
    }
  }

  /** Single crisp 3D annotation for a hovered rule (shown only while actively hovering). */
  hoverLabelFor(result: EngineResult | null, ruleId: RuleId | null, focus: Focus): CutawayLabel | null {
    if (!result || !ruleId) return null;
    const c = result.cutaways.find((k) => k.ruleId === ruleId);
    if (!c) return null;
    const anchor = edgeAnchor(c.bands, focus);
    if (!anchor) return null;
    const unit = this.areaUnit;
    const areaText =
      unit === 'sqwah'
        ? `${Math.round(c.costM2 / 4).toLocaleString('en-US')} sq wah`
        : unit === 'sqft'
          ? `${Math.round(c.costM2 * 10.7639).toLocaleString('en-US')} sq ft`
          : `${Math.round(c.costM2).toLocaleString('en-US')} m²`;
    return {
      ruleId: c.ruleId,
      text: c.costM2 >= 0.5 ? `${c.label} · −${areaText}` : c.label,
      position: anchor,
    };
  }

  /** Meshes to raycast for cutaway clicks (the focused carve only; idle carves are labels). */
  cutawayMeshes(): THREE.Mesh[] {
    const out: THREE.Mesh[] = [];
    this.cutGroup.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) out.push(o as THREE.Mesh);
    });
    return out;
  }

  dispose(): void {
    this.clear();
    this.group.removeFromParent();
  }
}

function mergeOrOne(geoms: THREE.BufferGeometry[]): THREE.BufferGeometry | null {
  if (geoms.length === 0) return null;
  if (geoms.length === 1) return geoms[0];
  const merged = mergeGeometries(geoms);
  for (const g of geoms) g.dispose();
  return merged;
}

/**
 * Label anchor on the carve's outer silhouette: the top-band vertex farthest from
 * the plot centre, a little above the band, so callouts sit at the edge of the
 * volume instead of across its middle.
 */
function edgeAnchor(bands: Cutaway['bands'], focus: Focus): THREE.Vector3 | null {
  let top: Cutaway['bands'][number] | null = null;
  for (const b of bands) if (b.z1 > b.z0 && (!top || b.z1 > top.z1)) top = b;
  if (!top) return null;
  let best: [number, number] | null = null;
  let bestD = -1;
  for (const poly of top.area) {
    for (const p of poly.outer) {
      const d = Math.hypot(p[0] - focus.x, p[1] - focus.y);
      if (d > bestD) {
        bestD = d;
        best = [p[0], p[1]];
      }
    }
  }
  if (!best) return null;
  return new THREE.Vector3(best[0] - focus.x, top.z1 + 1.2, -(best[1] - focus.y));
}
