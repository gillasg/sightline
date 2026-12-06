/**
 * Context-building picking: the raycast hits a merged tile mesh, so the building is
 * recovered from the hit point by footprint containment (with a small tolerance for
 * hits on a wall face, which lie exactly on the footprint edge).
 */
import type { Ring, Vec2 } from '../contracts/geometry';
import type { ContextBuilding } from '../contracts/site';

export const PICK_TOLERANCE_M = 0.4;

export function pointInRing(p: Vec2, ring: Ring): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export function distanceToRing(p: Vec2, ring: Ring): number {
  let best = Infinity;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % ring.length];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const L = dx * dx + dy * dy;
    const t = L > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L)) : 0;
    best = Math.min(best, Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy)));
  }
  return best;
}

export function ringAreaM2(ring: Ring): number {
  let a = 0;
  for (let i = 0; i < ring.length; i++) {
    const p = ring[i];
    const q = ring[(i + 1) % ring.length];
    a += p[0] * q[1] - q[0] * p[1];
  }
  return Math.abs(a) / 2;
}

/**
 * The building under a world-space hit (x, y on the ground, z the hit height). Containing
 * footprints win over near-edge ones; among equals the building whose roof is closest to
 * the hit height (a roof hit), then the smallest footprint, wins.
 */
export function pickBuilding(
  buildings: readonly ContextBuilding[],
  hit: Vec2,
  hitZ = 0,
  exclude?: ReadonlySet<string>,
  tol = PICK_TOLERANCE_M,
): ContextBuilding | null {
  let best: ContextBuilding | null = null;
  let bestScore = Infinity;
  for (const b of buildings) {
    if (exclude?.has(b.id) || b.footprint.length < 3) continue;
    const inside = pointInRing(hit, b.footprint);
    const d = inside ? 0 : distanceToRing(hit, b.footprint);
    if (d > tol) continue;
    if (hitZ > b.height + tol) continue; // the ray hit something taller above this footprint
    const score = d * 1000 + Math.abs(b.height - hitZ) * 0.01 + ringAreaM2(b.footprint) * 1e-6;
    if (score < bestScore) {
      bestScore = score;
      best = b;
    }
  }
  return best;
}

/** 2D bounding box per building, built once per building set. */
export interface BuildingBox {
  b: ContextBuilding;
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  /** Rendered height (as the context layer draws it). */
  h: number;
}

export function buildingBoxes(buildings: readonly ContextBuilding[]): BuildingBox[] {
  const out: BuildingBox[] = [];
  for (const b of buildings) {
    if (b.footprint.length < 3) continue;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const [x, y] of b.footprint) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    out.push({ b, minX, minY, maxX, maxY, h: Math.max(0.8, Math.min(320, b.height)) });
  }
  return out;
}

/**
 * Analytic ray pick in WORLD metres (x east, y north, z up), with no triangle raycast:
 * slab test against each building's box, then exact roof-plane and wall-segment hits on
 * the few boxes the ray enters, nearest first. `dir` should be unit length so the
 * returned `t` is a distance. Returns null when nothing is hit within `maxT`.
 */
export function rayPickBuilding(
  boxes: readonly BuildingBox[],
  o: readonly [number, number, number],
  d: readonly [number, number, number],
  exclude?: ReadonlySet<string>,
  maxT = Infinity,
): { building: ContextBuilding; t: number } | null {
  const cand: Array<{ box: BuildingBox; t0: number }> = [];
  const [ox, oy, oz] = o;
  const ix = 1 / d[0];
  const iy = 1 / d[1];
  const iz = 1 / d[2];
  for (let n = 0; n < boxes.length; n++) {
    const box = boxes[n];
    // scalar slab test (no allocation); ±Infinity from a zero component sorts itself out,
    // NaN (ray exactly on a slab plane) is treated as inside that slab
    let t0 = 0;
    let t1 = maxT;
    let a = (box.minX - ox) * ix;
    let c = (box.maxX - ox) * ix;
    if (a > c) [a, c] = [c, a];
    if (a > t0) t0 = a;
    if (c < t1) t1 = c;
    if (t0 > t1) continue;
    a = (box.minY - oy) * iy;
    c = (box.maxY - oy) * iy;
    if (a > c) [a, c] = [c, a];
    if (a > t0) t0 = a;
    if (c < t1) t1 = c;
    if (t0 > t1) continue;
    a = -oz * iz;
    c = (box.h - oz) * iz;
    if (a > c) [a, c] = [c, a];
    if (a > t0) t0 = a;
    if (c < t1) t1 = c;
    if (t0 > t1) continue;
    if (exclude?.has(box.b.id)) continue;
    cand.push({ box, t0 });
  }
  cand.sort((p, q) => p.t0 - q.t0);
  let best: { building: ContextBuilding; t: number } | null = null;
  for (const { box, t0 } of cand) {
    if (best && t0 > best.t) break;
    const t = exactHit(box, o, d);
    if (t !== null && t <= maxT && (!best || t < best.t)) best = { building: box.b, t };
  }
  return best;
}

function exactHit(box: BuildingBox, o: readonly [number, number, number], d: readonly [number, number, number]): number | null {
  const ring = box.b.footprint;
  let best = Infinity;
  // roof
  if (Math.abs(d[2]) > 1e-9) {
    const t = (box.h - o[2]) / d[2];
    if (t > 0 && pointInRing([o[0] + t * d[0], o[1] + t * d[1]], ring)) best = t;
  }
  // walls: 2D ray vs each footprint segment, hit height within [0, h]
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % ring.length];
    const ex = b[0] - a[0];
    const ey = b[1] - a[1];
    const den = d[0] * ey - d[1] * ex;
    if (Math.abs(den) < 1e-12) continue;
    const ax = a[0] - o[0];
    const ay = a[1] - o[1];
    const t = (ax * ey - ay * ex) / den;
    const s = (ax * d[1] - ay * d[0]) / den;
    if (t <= 0 || t >= best || s < 0 || s > 1) continue;
    const z = o[2] + t * d[2];
    if (z >= 0 && z <= box.h) best = t;
  }
  return Number.isFinite(best) ? best : null;
}
