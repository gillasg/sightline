/** Small float-geometry helpers for the site resolver (WORLD metres). */
import type { BBox, Ring, Vec2 } from '../contracts/geometry';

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
  return { minX, minY, maxX, maxY };
}

export function ringArea(ring: Ring): number {
  let s = 0;
  const n = ring.length;
  for (let i = 0; i < n; i++) {
    const a = ring[i]!;
    const b = ring[(i + 1) % n]!;
    s += a[0] * b[1] - b[0] * a[1];
  }
  return s / 2;
}

export function ringCentroid(ring: Ring): Vec2 {
  const area = ringArea(ring);
  if (Math.abs(area) < 1e-9) {
    let x = 0;
    let y = 0;
    for (const p of ring) {
      x += p[0];
      y += p[1];
    }
    const n = Math.max(1, ring.length);
    return [x / n, y / n];
  }
  let cx = 0;
  let cy = 0;
  const n = ring.length;
  for (let i = 0; i < n; i++) {
    const a = ring[i]!;
    const b = ring[(i + 1) % n]!;
    const cr = a[0] * b[1] - b[0] * a[1];
    cx += (a[0] + b[0]) * cr;
    cy += (a[1] + b[1]) * cr;
  }
  return [cx / (6 * area), cy / (6 * area)];
}

export function pointInRing(x: number, y: number, ring: Ring): boolean {
  let inside = false;
  const n = ring.length;
  for (let i = 0; i < n; i++) {
    const a = ring[i]!;
    const b = ring[(i + 1) % n]!;
    if (a[1] > y !== b[1] > y) {
      const xx = ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0];
      if (x < xx) inside = !inside;
    }
  }
  return inside;
}

export function pointInPolygon(x: number, y: number, outer: Ring, holes: Ring[] = []): boolean {
  if (!pointInRing(x, y, outer)) return false;
  for (const h of holes) if (pointInRing(x, y, h)) return false;
  return true;
}

export function distPointSegment(px: number, py: number, a: Vec2, b: Vec2): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return Math.hypot(px - a[0], py - a[1]);
  let t = ((px - a[0]) * dx + (py - a[1]) * dy) / len2;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  return Math.hypot(px - (a[0] + t * dx), py - (a[1] + t * dy));
}

export function nearestOnPolyline(px: number, py: number, line: Vec2[]): { dist: number; dir: Vec2 } {
  let best = Infinity;
  let dir: Vec2 = [1, 0];
  for (let i = 0; i < line.length - 1; i++) {
    const a = line[i]!;
    const b = line[i + 1]!;
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len2 = dx * dx + dy * dy;
    let t = len2 === 0 ? 0 : ((px - a[0]) * dx + (py - a[1]) * dy) / len2;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const qx = a[0] + t * dx;
    const qy = a[1] + t * dy;
    const d = Math.hypot(px - qx, py - qy);
    if (d < best) {
      best = d;
      dir = [dx, dy];
    }
  }
  return { dist: best, dir };
}

/** Minimum angle between an edge direction and a road segment, 0..90°. */
export function angleBetweenDeg(ax: number, ay: number, bx: number, by: number): number {
  const la = Math.hypot(ax, ay);
  const lb = Math.hypot(bx, by);
  if (la === 0 || lb === 0) return 90;
  const cos = Math.abs((ax * bx + ay * by) / (la * lb));
  return (Math.acos(Math.min(1, Math.max(0, cos))) * 180) / Math.PI;
}

export function distRingPolyline(ring: Ring, line: Vec2[]): number {
  let best = Infinity;
  const n = ring.length;
  for (let i = 0; i < n; i++) {
    const a = ring[i]!;
    const b = ring[(i + 1) % n]!;
    for (let j = 0; j < line.length - 1; j++) {
      const c = line[j]!;
      const d = line[j + 1]!;
      const d1 = orient(a, b, c);
      const d2 = orient(a, b, d);
      const d3 = orient(c, d, a);
      const d4 = orient(c, d, b);
      if (((d1 > 0) !== (d2 > 0)) && ((d3 > 0) !== (d4 > 0))) return 0;
      best = Math.min(
        best,
        distPointSegment(a[0], a[1], c, d),
        distPointSegment(b[0], b[1], c, d),
        distPointSegment(c[0], c[1], a, b),
        distPointSegment(d[0], d[1], a, b),
      );
    }
  }
  return best;
}

export function orient(a: Vec2, b: Vec2, c: Vec2): number {
  return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
}

export function segmentsIntersect(a: Vec2, b: Vec2, c: Vec2, d: Vec2): boolean {
  const d1 = orient(a, b, c);
  const d2 = orient(a, b, d);
  const d3 = orient(c, d, a);
  const d4 = orient(c, d, b);
  return ((d1 > 0) !== (d2 > 0)) && ((d3 > 0) !== (d4 > 0));
}

/** Cheap positive-area overlap test for a building footprint vs the plot. */
export function ringsOverlap(a: Ring, b: Ring): boolean {
  const ba = ringBBox(a);
  const bb = ringBBox(b);
  if (ba.maxX < bb.minX || ba.minX > bb.maxX || ba.maxY < bb.minY || ba.minY > bb.maxY) return false;
  for (const p of a) if (pointInRing(p[0], p[1], b)) return true;
  for (const p of b) if (pointInRing(p[0], p[1], a)) return true;
  for (let i = 0; i < a.length; i++) {
    const a1 = a[i]!;
    const a2 = a[(i + 1) % a.length]!;
    for (let j = 0; j < b.length; j++) {
      if (segmentsIntersect(a1, a2, b[j]!, b[(j + 1) % b.length]!)) return true;
    }
  }
  return false;
}

/** Deterministic interior sample grid; used for area fractions. */
export function sampleRing(ring: Ring): { points: Vec2[]; total: number; step: number } {
  const bb = ringBBox(ring);
  const area = Math.abs(ringArea(ring));
  const step = Math.max(0.35, Math.min(2.0, Math.sqrt(Math.max(area, 1) / 4000)));
  const points: Vec2[] = [];
  for (let y = bb.minY + step / 2; y < bb.maxY; y += step) {
    for (let x = bb.minX + step / 2; x < bb.maxX; x += step) {
      if (pointInRing(x, y, ring)) points.push([x, y]);
    }
  }
  if (points.length === 0) {
    const c = ringCentroid(ring);
    if (Number.isFinite(c[0]) && Number.isFinite(c[1]) && pointInRing(c[0], c[1], ring)) points.push(c);
  }
  return { points, total: points.length, step };
}

export function median(values: number[]): number {
  if (values.length === 0) return 0;
  const s = [...values].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

export function mean(values: number[]): number {
  if (values.length === 0) return 0;
  let s = 0;
  for (const v of values) s += v;
  return s / values.length;
}

export function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/** True when every vertex is finite and the ring has a non-zero area. */
export function validRing(ring: Ring | undefined | null): boolean {
  if (!Array.isArray(ring) || ring.length < 3) return false;
  for (const p of ring) {
    if (!Array.isArray(p) || !Number.isFinite(p[0]) || !Number.isFinite(p[1])) return false;
  }
  return Math.abs(ringArea(ring)) > 1e-6;
}
