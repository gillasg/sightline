/**
 * Plot input guard (SPEC §12): normalise, never throw.
 * Refusals (self-intersection) are decided by the UI before a drag commits;
 * here we only clean and report.
 */
import type { Ring, Vec2 } from '../contracts/geometry';
import type { Notice } from '../contracts/engine';

export const MAX_VERTICES = 60;
export const MIN_AREA_M2 = 50;
export const MAX_AREA_M2 = 50000;
export const MERGE_DIST_M = 0.5;

export function signedArea(r: Ring): number {
  let s = 0;
  for (let i = 0; i < r.length; i++) {
    const a = r[i];
    const b = r[(i + 1) % r.length];
    s += a[0] * b[1] - b[0] * a[1];
  }
  return s / 2;
}

function cross(o: Vec2, a: Vec2, b: Vec2): number {
  return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
}

function segsCross(a: Vec2, b: Vec2, c: Vec2, d: Vec2): boolean {
  const d1 = cross(c, d, a);
  const d2 = cross(c, d, b);
  const d3 = cross(a, b, c);
  const d4 = cross(a, b, d);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}

/** True if any two non-adjacent edges cross. O(n²), n ≤ 60. */
export function selfIntersects(r: Ring): boolean {
  const n = r.length;
  for (let i = 0; i < n; i++) {
    const a = r[i];
    const b = r[(i + 1) % n];
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      if (segsCross(a, b, r[j], r[(j + 1) % n])) return true;
    }
  }
  return false;
}

export interface GuardResult {
  ring: Ring;
  ok: boolean;
  notices: Notice[];
}

/**
 * For each edge of the cleaned ring, the index of the submitted-ring edge it came from.
 * guardPlot may merge close vertices, drop collinear ones (a midpoint-handle insert) or reverse
 * the winding, so site tags and overrides (indexed on the submitted ring) are matched by geometry:
 * the submitted edge lying along the cleaned edge with the longest overlap wins.
 */
export function mapEdgesToInput(input: Ring, clean: Ring): number[] {
  const n = input.length;
  const same = n === clean.length && input.every((p, i) => p[0] === clean[i][0] && p[1] === clean[i][1]);
  if (same) return clean.map((_, i) => i);
  const TOL = 0.75; // > the 0.5 m merge distance
  return clean.map((A, j) => {
    const B = clean[(j + 1) % clean.length];
    const L = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1;
    const ux = (B[0] - A[0]) / L;
    const uy = (B[1] - A[1]) / L;
    const mid: Vec2 = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2];
    let best = -1;
    let bestOverlap = 0;
    let nearest = 0;
    let nearestD = Infinity;
    for (let i = 0; i < n; i++) {
      const P = input[i];
      const Q = input[(i + 1) % n];
      if (!P || !Q || !Number.isFinite(P[0] + P[1] + Q[0] + Q[1])) continue;
      const off = (X: Vec2) => Math.abs((X[0] - A[0]) * uy - (X[1] - A[1]) * ux);
      const along = (X: Vec2) => (X[0] - A[0]) * ux + (X[1] - A[1]) * uy;
      const md = Math.hypot((P[0] + Q[0]) / 2 - mid[0], (P[1] + Q[1]) / 2 - mid[1]);
      if (md < nearestD) {
        nearestD = md;
        nearest = i;
      }
      if (off(P) > TOL || off(Q) > TOL) continue;
      const t0 = Math.min(along(P), along(Q));
      const t1 = Math.max(along(P), along(Q));
      const overlap = Math.min(L, t1) - Math.max(0, t0);
      if (overlap > bestOverlap) {
        bestOverlap = overlap;
        best = i;
      }
    }
    return best >= 0 ? best : nearest;
  });
}

export function guardPlot(input: Ring): GuardResult {
  const notices: Notice[] = [];
  let r: Ring = (input ?? []).filter((p) => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1])).map((p) => [p[0], p[1]] as Vec2);
  // closing duplicate
  if (r.length > 1 && r[0][0] === r[r.length - 1][0] && r[0][1] === r[r.length - 1][1]) r.pop();
  // merge close vertices
  const merged: Ring = [];
  for (const p of r) {
    const q = merged[merged.length - 1];
    if (!q || Math.hypot(p[0] - q[0], p[1] - q[1]) >= MERGE_DIST_M) merged.push(p);
  }
  while (merged.length > 2 && Math.hypot(merged[0][0] - merged[merged.length - 1][0], merged[0][1] - merged[merged.length - 1][1]) < MERGE_DIST_M) merged.pop();
  if (merged.length < r.length) notices.push({ severity: 'info', code: 'plot.merged', text: 'Vertices closer than 0.5 m were merged.' });
  r = merged;
  // drop collinear (area of triangle < 0.05 m²·…)
  let changed = true;
  while (changed && r.length > 3) {
    changed = false;
    for (let i = 0; i < r.length; i++) {
      const a = r[(i - 1 + r.length) % r.length];
      const b = r[i];
      const c = r[(i + 1) % r.length];
      const len = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1;
      if (Math.abs(cross(a, b, c)) / len < 0.05) {
        r.splice(i, 1);
        changed = true;
        break;
      }
    }
  }
  if (r.length > MAX_VERTICES) {
    notices.push({ severity: 'warn', code: 'plot.too-many-vertices', text: `Plot simplified to ${MAX_VERTICES} vertices.` });
    const step = r.length / MAX_VERTICES;
    r = Array.from({ length: MAX_VERTICES }, (_, i) => r[Math.floor(i * step)]);
  }
  if (r.length < 3) {
    notices.push({ severity: 'error', code: 'plot.degenerate', text: 'Plot needs at least three distinct corners.' });
    return { ring: r, ok: false, notices };
  }
  if (signedArea(r) < 0) r.reverse();
  if (selfIntersects(r)) {
    notices.push({ severity: 'error', code: 'plot.self-intersecting', text: 'Plot edges cross each other.' });
    return { ring: r, ok: false, notices };
  }
  const A = signedArea(r);
  if (A < MIN_AREA_M2) {
    notices.push({ severity: 'error', code: 'plot.too-small', text: `Plot is ${A.toFixed(0)} m²; the tool needs at least ${MIN_AREA_M2} m².` });
    return { ring: r, ok: false, notices };
  }
  if (A > MAX_AREA_M2) {
    notices.push({ severity: 'error', code: 'plot.too-large', text: `Plot is ${(A / 10000).toFixed(1)} ha; the tool handles up to 5 ha.` });
    return { ring: r, ok: false, notices };
  }
  return { ring: r, ok: true, notices };
}
