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
