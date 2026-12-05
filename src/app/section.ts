/**
 * Cross-section geometry (pure, no React): a vertical cut through the plot,
 * perpendicular to the main road, through the plot centroid. Everything is
 * expressed in section coordinates: s = metres from the plot's ROW line
 * (negative = road side), z = height.
 */
import type { MultiPolygon, Ring, Vec2 } from '../contracts/geometry';
import type { Concept, EngineResult, Regime } from '../contracts/engine';
import { roadLabel } from '../data/roadNames';

export interface SectionBand { s0: number; s1: number; z0: number; z1: number }
export interface SectionData {
  /** Section axis: origin on the near ROW line, unit vector into the plot. */
  origin: Vec2;
  dir: Vec2;
  roadName: string;
  rowWidth: number;
  /** s of the road centreline / far ROW line / setback line. */
  centreS: number;
  farS: number;
  setbackS: number;
  setbackM: number;
  setbackDatum: 'centreline' | 'row';
  /** Plot extent along the cut. */
  plotS0: number;
  plotS1: number;
  /** Envelope bands (allowed area along the cut, per floor). */
  envelope: SectionBand[];
  heightCapM: number;
  /** Selected concept's masses along the cut. */
  masses: SectionBand[];
  regime: Regime;
  /** Cut position along the frontage, 0..1 (0.5 = through the plot centre). */
  cut: number;
  /** Unit vector along the frontage (the direction the cut slides). */
  along: Vec2;
}

/** WORLD point at section coordinate s on the cut line. */
export function sectionPoint(sec: SectionData, s: number): Vec2 {
  return [sec.origin[0] + sec.dir[0] * s, sec.origin[1] + sec.dir[1] * s];
}

const sub = (a: Vec2, b: Vec2): Vec2 => [a[0] - b[0], a[1] - b[1]];
const dot = (a: Vec2, b: Vec2) => a[0] * b[0] + a[1] * b[1];

function centroid(r: Ring): Vec2 {
  let a = 0;
  let x = 0;
  let y = 0;
  for (let i = 0; i < r.length; i++) {
    const p = r[i];
    const q = r[(i + 1) % r.length];
    const c = p[0] * q[1] - q[0] * p[1];
    a += c;
    x += (p[0] + q[0]) * c;
    y += (p[1] + q[1]) * c;
  }
  if (Math.abs(a) < 1e-9) return r[0];
  return [x / (3 * a), y / (3 * a)];
}

/** Parameters t along the line P + t·d where it crosses ring edges. */
function ringCrossings(r: Ring, P: Vec2, d: Vec2): number[] {
  const n: Vec2 = [-d[1], d[0]];
  const out: number[] = [];
  for (let i = 0; i < r.length; i++) {
    const a = r[i];
    const b = r[(i + 1) % r.length];
    const fa = dot(sub(a, P), n);
    const fb = dot(sub(b, P), n);
    if ((fa > 0) === (fb > 0) || fa === fb) continue;
    const t = fa / (fa - fb);
    const x: Vec2 = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    out.push(dot(sub(x, P), d));
  }
  return out;
}

/** Intervals [s0, s1] where the line lies inside the multipolygon (even-odd over all rings). */
export function lineIntervals(mp: MultiPolygon, P: Vec2, d: Vec2): [number, number][] {
  const ts: number[] = [];
  for (const poly of mp) {
    ts.push(...ringCrossings(poly.outer, P, d));
    for (const h of poly.holes) ts.push(...ringCrossings(h, P, d));
  }
  ts.sort((a, b) => a - b);
  const out: [number, number][] = [];
  for (let i = 0; i + 1 < ts.length; i += 2) if (ts[i + 1] - ts[i] > 0.05) out.push([ts[i], ts[i + 1]]);
  return out;
}

function nearestOnPolyline(p: Vec2, l: Vec2[]): { q: Vec2; t: Vec2 } {
  let best = { d: Infinity, q: l[0], t: [1, 0] as Vec2 };
  for (let i = 0; i + 1 < l.length; i++) {
    const a = l[i];
    const b = l[i + 1];
    const ab = sub(b, a);
    const L2 = dot(ab, ab) || 1;
    const s = Math.max(0, Math.min(1, dot(sub(p, a), ab) / L2));
    const q: Vec2 = [a[0] + ab[0] * s, a[1] + ab[1] * s];
    const dd = Math.hypot(p[0] - q[0], p[1] - q[1]);
    const L = Math.sqrt(L2);
    if (dd < best.d) best = { d: dd, q, t: [ab[0] / L, ab[1] / L] };
  }
  return best;
}

export function buildSection(result: EngineResult, regime: Regime, concept: Concept | null, cut = 0.5): SectionData | null {
  const e = result.roadEdges[0];
  if (!e || result.status === 'invalid') return null;
  const c0 = centroid(result.plot);
  const near0 = nearestOnPolyline(c0, e.nearRow);
  const along: Vec2 = near0.t;
  let dir: Vec2 = [-along[1], along[0]];
  if (dot(sub(c0, near0.q), dir) < 0) dir = [-dir[0], -dir[1]];
  // slide the cut along the frontage across the plot's extent (2 %–98 %)
  const ts = result.plot.map((p) => dot(sub(p, c0), along));
  const tMin = Math.min(...ts);
  const tMax = Math.max(...ts);
  const k = Math.min(0.98, Math.max(0.02, cut));
  const c: Vec2 = [c0[0] + along[0] * (tMin + (tMax - tMin) * k), c0[1] + along[1] * (tMin + (tMax - tMin) * k)];
  // origin: where the cut line meets the near ROW line (through near0.q, parallel to the frontage)
  const off = dot(sub(c, near0.q), dir);
  const origin: Vec2 = [c[0] - dir[0] * off, c[1] - dir[1] * off];
  // project helper lines onto the axis
  const alongS = (l: Vec2[]) => dot(sub(nearestOnPolyline(origin, l).q, origin), dir);
  const centreS = alongS(e.road.centreline);
  const farS = alongS(e.farRow);
  const plotIv = lineIntervals([{ outer: result.plot, holes: [] }], origin, dir);
  const plotS0 = Math.max(0, plotIv.length ? plotIv[0][0] : 0);
  const plotS1 = plotIv.length ? plotIv[plotIv.length - 1][1] : 30;
  const env = result.envelopes[regime];
  const envelope: SectionBand[] = [];
  for (const sl of env.slices) for (const [s0, s1] of lineIntervals(sl.area, origin, dir)) envelope.push({ s0, s1, z0: sl.z0, z1: sl.z1 });
  const masses: SectionBand[] = [];
  for (const b of concept?.design?.buildings ?? []) {
    for (const p of b.prisms) {
      for (const [s0, s1] of lineIntervals([p.footprint], origin, dir)) masses.push({ s0, s1, z0: p.z0, z1: p.z1 });
    }
  }
  const datum = e.widthUsed < 10 ? 'centreline' : 'row';
  return {
    origin, dir, roadName: roadLabel(e.road), rowWidth: e.widthUsed, centreS, farS,
    setbackS: datum === 'centreline' ? centreS + e.setbackM : e.setbackM,
    setbackM: e.setbackM, setbackDatum: datum, plotS0, plotS1, envelope,
    heightCapM: env.heightCapM, masses, regime, cut: k, along,
  };
}
