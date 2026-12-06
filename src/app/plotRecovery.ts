/**
 * Plot-recovery hints. None of these change the law or the checker: each one only spots a
 * likely input mistake (a plot drawn short of the street, a plot traced around a building's
 * walls, an alley picked as frontage while a wide road runs past) and offers a visible
 * one-click edit to the plot or its road tags, which then goes through the normal solve.
 */
import type { Ring, Vec2 } from '../contracts/geometry';
import type { ContextBuilding, Road } from '../contracts/site';
import { Frame, areaM2, intersect } from '../engine/kernel';
import { HIGHRISE_HEIGHT_M } from '../law/numbers';
import { distToPolyline, roadCandidates, type RoadConnection } from './connectRoad';

/** Buildings at or above this are high-rise; an ordinary building stays below it, m. */
export const ORDINARY_MAX_M = HIGHRISE_HEIGHT_M;
export const CONTEXT_RADIUS_M = 80;

function ringArea(r: Ring): number {
  let a = 0;
  for (let i = 0; i < r.length; i++) {
    const p = r[i];
    const q = r[(i + 1) % r.length];
    a += p[0] * q[1] - q[0] * p[1];
  }
  return Math.abs(a) / 2;
}

function inside(p: Vec2, r: Ring): boolean {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const a = r[i];
    const b = r[j];
    if (a[1] > p[1] !== b[1] > p[1] && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
}

/** Shortest distance between a building footprint and the plot (0 when they touch). */
function gapTo(fp: Ring, plot: Ring): number {
  const closed = [...plot, plot[0]];
  let best = Infinity;
  for (const v of fp) {
    if (inside(v, plot)) return 0;
    best = Math.min(best, distToPolyline(v, closed));
  }
  for (const v of plot) if (inside(v, fp)) return 0;
  return best;
}

export interface TallNeighbour {
  building: ContextBuilding;
  label: string;
}

/** Tallest context building taller than 23 m within `radiusM` of the plot, if any. */
export function tallNeighbour(plot: Ring, buildings: readonly ContextBuilding[], radiusM = CONTEXT_RADIUS_M): TallNeighbour | null {
  if (plot.length < 3) return null;
  let best: ContextBuilding | null = null;
  for (const b of buildings) {
    if (b.height <= ORDINARY_MAX_M || (best && b.height <= best.height) || b.footprint.length < 3) continue;
    if (gapTo(b.footprint, plot) <= radiusM) best = b;
  }
  if (!best) return null;
  const h = Math.round(best.height / 5) * 5;
  // English names only on the surface UI (OSM names are often Thai script)
  const label = best.name && !/[\u0E00-\u0E7F]/.test(best.name) ? `${best.name} (~${h} m)` : `a ~${h} m building`;
  return { building: best, label };
}

/** Nearest public road at least `minWidthM` wide within `reachM`, with the plot edge facing it. */
export function nearestWideRoad(plot: Ring, roads: readonly Road[], minWidthM: number, reachM: number): RoadConnection | null {
  return roadCandidates(plot, roads, reachM).find((c) => c.road.rowWidth >= minWidthM) ?? null;
}

export interface FootprintHug {
  building: ContextBuilding;
  footprintM2: number;
}

/**
 * The plot traces an existing building's walls: at least 65% of the footprint lies inside
 * the plot and the plot is no more than 1.4× the footprint, so it leaves no yard for setbacks.
 */
export function footprintHug(plot: Ring, buildings: readonly ContextBuilding[]): FootprintHug | null {
  if (plot.length < 3) return null;
  const plotA = ringArea(plot);
  if (plotA <= 0) return null;
  const f = Frame.around(plot);
  const pp = f.ringPaths(plot);
  let best: FootprintHug | null = null;
  let bestOverlap = 0;
  for (const b of buildings) {
    if (b.footprint.length < 3) continue;
    const fa = ringArea(b.footprint);
    if (fa < 40 || plotA > 1.4 * fa || plotA < 0.5 * fa) continue;
    if (gapTo(b.footprint, plot) > 0) continue;
    const ov = areaM2(intersect(pp, f.ringPaths(b.footprint))) / fa;
    if (ov >= 0.65 && ov > bestOverlap) {
      bestOverlap = ov;
      best = { building: b, footprintM2: fa };
    }
  }
  return best;
}

/**
 * Tidy a hand-drawn polygon: drop corners closer than `minGapM` to the previous kept corner and
 * corners where the boundary bends less than `minBendDeg` (accidental clicks along a straight
 * street edge), so one street frontage stays one edge.
 */
export function cleanDrawnRing(ring: Ring, minGapM = 1.5, minBendDeg = 5): Ring {
  let r: Ring = [];
  for (const p of ring) {
    const q = r[r.length - 1];
    if (!q || Math.hypot(p[0] - q[0], p[1] - q[1]) >= minGapM) r.push(p);
  }
  while (r.length > 3 && Math.hypot(r[0][0] - r[r.length - 1][0], r[0][1] - r[r.length - 1][1]) < minGapM) r.pop();
  const minBend = (minBendDeg * Math.PI) / 180;
  let changed = true;
  while (changed && r.length > 3) {
    changed = false;
    let worst = -1;
    let worstBend = minBend;
    for (let i = 0; i < r.length; i++) {
      const a = r[(i - 1 + r.length) % r.length];
      const b = r[i];
      const c = r[(i + 1) % r.length];
      const t1 = Math.atan2(b[1] - a[1], b[0] - a[0]);
      const t2 = Math.atan2(c[1] - b[1], c[0] - b[0]);
      let d = Math.abs(t2 - t1);
      if (d > Math.PI) d = 2 * Math.PI - d;
      if (d < worstBend) {
        worstBend = d;
        worst = i;
      }
    }
    if (worst >= 0) {
      r = r.filter((_, i) => i !== worst);
      changed = true;
    }
  }
  return r;
}
