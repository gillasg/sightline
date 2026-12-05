/**
 * Plot-ring helpers: centroid, self-intersection guard and editing maths.
 * Pure 2D WORLD-frame code (no three.js, no DOM) so it is unit-testable.
 */
import type { BBox, Ring, Vec2 } from '../contracts/geometry';
import type { ContextBuilding } from '../contracts/site';

const EPS = 1e-7;

export function ringBBox(ring: Ring): BBox {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [x, y] of ring) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  if (!Number.isFinite(minX)) return { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  return { minX, minY, maxX, maxY };
}

export function bboxOverlaps(a: BBox, b: BBox, pad = 0): boolean {
  return a.minX - pad <= b.maxX && a.maxX + pad >= b.minX && a.minY - pad <= b.maxY && a.maxY + pad >= b.minY;
}

function cross(ax: number, ay: number, bx: number, by: number): number {
  return ax * by - ay * bx;
}

function between(v: number, a: number, b: number): boolean {
  return v >= Math.min(a, b) - EPS && v <= Math.max(a, b) + EPS;
}

function pointOnSegment(p: Vec2, a: Vec2, b: Vec2): boolean {
  if (Math.abs(cross(b[0] - a[0], b[1] - a[1], p[0] - a[0], p[1] - a[1])) > 1e-6) return false;
  return between(p[0], a[0], b[0]) && between(p[1], a[1], b[1]);
}

/** True when segments a–b and c–d touch or cross (endpoints included). */
export function segmentsIntersect(a: Vec2, b: Vec2, c: Vec2, d: Vec2): boolean {
  const d1 = cross(c[0] - d[0], c[1] - d[1], a[0] - c[0], a[1] - c[1]);
  const d2 = cross(c[0] - d[0], c[1] - d[1], b[0] - c[0], b[1] - c[1]);
  const d3 = cross(a[0] - b[0], a[1] - b[1], c[0] - a[0], c[1] - a[1]);
  const d4 = cross(a[0] - b[0], a[1] - b[1], d[0] - a[0], d[1] - a[1]);

  if (((d1 > EPS && d2 < -EPS) || (d1 < -EPS && d2 > EPS)) && ((d3 > EPS && d4 < -EPS) || (d3 < -EPS && d4 > EPS))) {
    return true;
  }
  if (Math.abs(d1) <= EPS && pointOnSegment(a, c, d)) return true;
  if (Math.abs(d2) <= EPS && pointOnSegment(b, c, d)) return true;
  if (Math.abs(d3) <= EPS && pointOnSegment(c, a, b)) return true;
  if (Math.abs(d4) <= EPS && pointOnSegment(d, a, b)) return true;
  return false;
}

/** All crossing pairs of edge indices (edge i runs from vertex i to i+1). */
export function findSelfIntersections(ring: Ring): Array<[number, number]> {
  const n = ring.length;
  const out: Array<[number, number]> = [];
  if (n < 4) return out;
  for (let i = 0; i < n; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % n];
    for (let j = i + 1; j < n; j++) {
      if (j === i || j === (i + 1) % n || i === (j + 1) % n) continue;
      const c = ring[j];
      const d = ring[(j + 1) % n];
      if (segmentsIntersect(a, b, c, d)) out.push([i, j]);
    }
  }
  return out;
}

/** True for a simple ring with no near-zero edges. */
export function ringIsSimple(ring: Ring): boolean {
  if (ring.length < 3) return false;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % ring.length];
    if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.02) return false;
  }
  return findSelfIntersections(ring).length === 0;
}

export function midpoint(a: Vec2, b: Vec2): Vec2 {
  return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
}

/** Every edge midpoint, in edge order. */
export function edgeMidpoints(ring: Ring): Vec2[] {
  return ring.map((p, i) => midpoint(p, ring[(i + 1) % ring.length]));
}

/**
 * Insert a vertex on edge i (default its midpoint). Returns the new ring and
 * the index of the inserted vertex.
 */
export function insertVertex(ring: Ring, edgeIndex: number, point?: Vec2): { ring: Ring; index: number } {
  const n = ring.length;
  const i = ((edgeIndex % n) + n) % n;
  const at = point ?? midpoint(ring[i], ring[(i + 1) % n]);
  const index = i + 1;
  const next = ring.slice();
  next.splice(index, 0, [at[0], at[1]]);
  return { ring: next, index };
}

export function moveVertex(ring: Ring, index: number, to: Vec2): Ring {
  const next = ring.map((p) => [p[0], p[1]] as Vec2);
  if (index >= 0 && index < next.length) next[index] = [to[0], to[1]];
  return next;
}

/** Ray-cast point-in-ring test (WORLD xy). Boundary points may go either way. */
export function pointInRing(p: Vec2, ring: Ring): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    const straddles = yi > p[1] !== yj > p[1];
    if (straddles && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export function pointInPolygonWithHoles(p: Vec2, outer: Ring, holes: Ring[]): boolean {
  if (!pointInRing(p, outer)) return false;
  for (const h of holes) if (pointInRing(p, h)) return false;
  return true;
}

/** Rough (but orientation-aware) overlap test for two simple rings. */
export function ringsIntersect(a: Ring, b: Ring): boolean {
  if (!bboxOverlaps(ringBBox(a), ringBBox(b))) return false;
  for (let i = 0; i < a.length; i++) {
    const a0 = a[i];
    const a1 = a[(i + 1) % a.length];
    for (let j = 0; j < b.length; j++) {
      const b0 = b[j];
      const b1 = b[(j + 1) % b.length];
      if (segmentsIntersect(a0, a1, b0, b1)) return true;
    }
  }
  return pointInRing(a[0], b) || pointInRing(b[0], a);
}

/**
 * Context buildings sitting on the plot. These are drawn as dashed ghosts
 * ("to be demolished") instead of as solid card massing.
 */
export function findPlotOverlaps(buildings: ContextBuilding[], plot: Ring): ContextBuilding[] {
  if (buildings.length === 0 || plot.length < 3) return [];
  const pbox = ringBBox(plot);
  const out: ContextBuilding[] = [];
  for (const b of buildings) {
    if (b.footprint.length < 3) continue;
    if (!bboxOverlaps(pbox, ringBBox(b.footprint))) continue;
    if (ringsIntersect(plot, b.footprint)) out.push(b);
  }
  return out;
}

/** Snap a ring vertex to the nearest millimetre, avoiding float drift in state. */
export function roundPoint(p: Vec2): Vec2 {
  return [Math.round(p[0] * 1000) / 1000, Math.round(p[1] * 1000) / 1000];
}
