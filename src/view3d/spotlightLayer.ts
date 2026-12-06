/**
 * Rule spotlight: hovering (or keyboard-focusing) a rule row lights up the exact constraint
 * in 3D and fades away when the pointer leaves. Geometry comes straight from the engine
 * result (ROW lines, cutaway bands, envelope slices), so the picture is the rule as solved.
 */
import * as THREE from 'three';
import type { EngineResult, Regime } from '../contracts/engine';
import type { MultiPolygon, Vec2 } from '../contracts/geometry';
import type { RuleId } from '../contracts/rules';
import type { Focus } from './frame';
import { extrudePolygons, lineSegmentsGeometry, multiPolygonContourSegments, planarGeometry, planarRingGeometry } from './geometry';
import type { ViewMaterials } from './materials';

const FADE_MS = 160;
/** Peak opacities; the layer scales them by the fade. */
const PEAK = { spotRed: 0.3, spotRedFaint: 0.09, spotRedEdge: 0.9, spotSage: 0.42, spotInk: 0.12, capWireStrong: 0.85 } as const;
type SpotMat = keyof typeof PEAK;

const BAND_RULES = new Set<RuleId>(['road-setback', 'side-rear', 'highrise-clearance', 'rear-walkway', 'planned-road']);
const OPEN_RULES = new Set<RuleId>(['osr', 'open-space-bc', 'permeable', 'fire-road']);
const FAR_RULES = new Set<RuleId>(['far', 'far-bonus-rain']);

/** Rules the spotlight can draw (rows without geometry simply do nothing). */
export function spotlightable(rule: RuleId): boolean {
  return rule === 'height-plane' || rule === 'regime' || BAND_RULES.has(rule) || OPEN_RULES.has(rule) || FAR_RULES.has(rule);
}

export class SpotlightLayer {
  readonly group = new THREE.Group();
  private rule: RuleId | null = null;
  private built: RuleId | null = null;
  private alpha = 0;
  private target = 0;
  private last = 0;

  constructor(private materials: ViewMaterials) {
    this.group.name = 'spotlight';
    this.group.visible = false;
    this.apply();
  }

  /** Sets the hovered rule (null fades out). Returns true when a redraw is needed. */
  set(rule: RuleId | null, result: EngineResult | null, regime: Regime, focus: Focus): boolean {
    this.rule = rule;
    if (rule && rule !== this.built) {
      this.build(rule, result, regime, focus);
    }
    this.target = rule && this.group.children.length ? 1 : 0;
    this.last = performance.now();
    return true;
  }

  /** Rebuild for a new result while lit (the plot changed under the pointer). */
  refresh(result: EngineResult | null, regime: Regime, focus: Focus): void {
    if (!this.rule) {
      this.clear();
      return;
    }
    this.build(this.rule, result, regime, focus);
    this.target = this.group.children.length ? 1 : 0;
  }

  /** Advance the fade; true while animating. */
  step(now: number): boolean {
    if (this.alpha === this.target) return false;
    const dt = Math.max(0, now - this.last);
    this.last = now;
    const d = dt / FADE_MS;
    this.alpha = this.target > this.alpha ? Math.min(this.target, this.alpha + d) : Math.max(this.target, this.alpha - d);
    if (this.alpha === 0 && this.target === 0) this.clear();
    this.apply();
    return true;
  }

  private apply(): void {
    // ease-out so the light arrives quickly and settles
    const a = 1 - (1 - this.alpha) * (1 - this.alpha);
    for (const k of Object.keys(PEAK) as SpotMat[]) this.materials[k].opacity = PEAK[k] * a;
    this.group.visible = this.alpha > 0;
  }

  private clear(): void {
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
    });
    this.group.clear();
    this.built = null;
  }

  private build(rule: RuleId, result: EngineResult | null, regime: Regime, focus: Focus): void {
    this.clear();
    this.built = rule;
    if (!result) return;
    const env = result.envelopes[regime];
    const m = this.materials;
    const mesh = (g: THREE.BufferGeometry | null, mat: THREE.Material, order: number) => {
      if (!g) return;
      const o = new THREE.Mesh(g, mat);
      o.renderOrder = order;
      this.group.add(o);
    };
    const lines = (pairs: Array<[THREE.Vector3, THREE.Vector3]>, mat: THREE.Material, order: number, dashed = false) => {
      const g = lineSegmentsGeometry(pairs);
      if (!g) return;
      const l = new THREE.LineSegments(g, mat);
      if (dashed) l.computeLineDistances();
      l.renderOrder = order;
      this.group.add(l);
    };
    const bands = (id: RuleId) => {
      const c = result.cutaways.find((k) => k.ruleId === id);
      if (!c) return false;
      const outline: Array<[THREE.Vector3, THREE.Vector3]> = [];
      // walls only, plus one cap on the top band: stacked caps would read as a solid red block
      let top: (typeof c.bands)[number] | null = null;
      for (const b of c.bands) {
        if (!(b.z1 > b.z0)) continue;
        mesh(extrudePolygons(b.area, focus, Math.max(0, b.z0), b.z1, { caps: false }), m.spotRedFaint, 30);
        if (!top || b.z1 > top.z1) top = b;
      }
      if (top) {
        mesh(planarGeometry(top.area, focus, top.z1 + 0.02), m.spotRedFaint, 30);
        outline.push(...multiPolygonContourSegments(top.area, focus, top.z1 + 0.02));
      }
      // the ground strip the rule takes, drawn on the plot
      const ground = c.bands.reduce<MultiPolygon>((acc, b) => (b.z0 <= 0.01 ? acc.concat(b.area) : acc), []);
      if (ground.length) {
        mesh(planarGeometry(ground, focus, 0.09), m.spotRed, 31);
        outline.push(...multiPolygonContourSegments(ground, focus, 0.1));
      }
      lines(outline, m.spotRedEdge, 32);
      return true;
    };

    if (rule === 'height-plane') {
      this.heightPlane(result, focus);
      bands('height-plane');
      return;
    }
    if (BAND_RULES.has(rule)) {
      bands(rule);
      return;
    }
    if (OPEN_RULES.has(rule)) {
      // open ground left around the buildable footprint
      const holes = env ? env.footprint.map((p) => p.outer) : [];
      mesh(planarGeometry([{ outer: result.plot, holes }], focus, 0.08), m.spotSage, 30);
      lines(multiPolygonContourSegments([{ outer: result.plot, holes }], focus, 0.1), m.spotRedEdge, 31);
      return;
    }
    if (FAR_RULES.has(rule) && env && env.slices.length) {
      const top = env.slices[env.slices.length - 1];
      mesh(planarGeometry(top.area, focus, top.z1 + 0.05), m.spotInk, 30);
      lines(multiPolygonContourSegments(top.area, focus, top.z1 + 0.06), m.spotRedEdge, 32);
      const caps = env.capOutlines ?? [];
      const wire: Array<[THREE.Vector3, THREE.Vector3]> = [];
      for (const c of caps) wire.push(...multiPolygonContourSegments(c.area, focus, c.z));
      if (caps.length) lines(wire, m.capWireStrong, 31, true);
      return;
    }
    if (rule === 'regime') {
      // the 23 m line between an ordinary building and a high-rise
      mesh(planarRingGeometry(result.plot, focus, 23), m.spotInk, 30);
      lines(multiPolygonContourSegments([{ outer: result.plot, holes: [] }], focus, 23), m.spotRedEdge, 31);
    }
  }

  /** The 2:1 plane: rising from the far side of each fronting road toward and across the plot. */
  private heightPlane(result: EngineResult, focus: Focus): void {
    const plot = result.plot;
    if (plot.length < 3) return;
    const cx = plot.reduce((s, p) => s + p[0], 0) / plot.length;
    const cy = plot.reduce((s, p) => s + p[1], 0) / plot.length;
    const pos: number[] = [];
    const pairs: Array<[THREE.Vector3, THREE.Vector3]> = [];
    const V = (p: Vec2, z: number) => new THREE.Vector3(p[0] - focus.x, z, -(p[1] - focus.y));
    for (const e of result.roadEdges) {
      const far = e.farRow;
      if (!far || far.length < 2) continue;
      const A = far[0];
      const B = far[far.length - 1];
      const L = Math.hypot(B[0] - A[0], B[1] - A[1]);
      if (L < 0.5) continue;
      const u: Vec2 = [(B[0] - A[0]) / L, (B[1] - A[1]) / L];
      let n: Vec2 = [-u[1], u[0]];
      if ((cx - A[0]) * n[0] + (cy - A[1]) * n[1] < 0) n = [-n[0], -n[1]];
      // clipped to the plot's own extent along the road, never the whole ROW polyline
      let d1 = 0;
      let s0 = Infinity;
      let s1 = -Infinity;
      for (const v of plot) {
        const dx = v[0] - A[0];
        const dy = v[1] - A[1];
        d1 = Math.max(d1, dx * n[0] + dy * n[1]);
        const s = dx * u[0] + dy * u[1];
        s0 = Math.min(s0, s);
        s1 = Math.max(s1, s);
      }
      if (d1 <= 0 || !(s1 > s0)) continue;
      const P = (s: number, d: number): Vec2 => [A[0] + u[0] * s + n[0] * d, A[1] + u[1] * s + n[1] * d];
      const a = V(P(s0, 0), 0.05);
      const b = V(P(s1, 0), 0.05);
      const c = V(P(s1, d1), 2 * d1);
      const dd = V(P(s0, d1), 2 * d1);
      pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z, a.x, a.y, a.z, c.x, c.y, c.z, dd.x, dd.y, dd.z);
      pairs.push([a, b], [b, c], [c, dd], [dd, a]);
    }
    if (!pos.length) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    const plane = new THREE.Mesh(g, this.materials.spotRed);
    plane.renderOrder = 30;
    this.group.add(plane);
    const lg = lineSegmentsGeometry(pairs);
    if (lg) {
      const l = new THREE.LineSegments(lg, this.materials.spotRedEdge);
      l.renderOrder = 32;
      this.group.add(l);
    }
  }

  dispose(): void {
    this.clear();
    this.group.removeFromParent();
  }
}
