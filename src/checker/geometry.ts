/**
 * Pure-TypeScript float geometry for the independent checker.
 *
 * Deliberately self-contained: no Clipper2, no src/engine. Every function
 * guards degenerate input (fewer than 3 vertices, zero-length edges,
 * non-finite coordinates) and returns a finite value or null-ish sentinel.
 *
 * Areas are exact shoelace for a single polygon and exact sums when polygons
 * are disjoint. Overlapping unions use a horizontal scanline at 0.25 m, so
 * their tolerance is roughly perimeter × 0.125 m² (stated in `unionArea`).
 */
import type { Polygon, Polyline, Ring, Vec2 } from '../contracts/geometry';

export const GEOM_EPS = 1e-9;

export function isFiniteNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

/** Drop non-finite vertices and consecutive duplicates (safe for all inputs). */
export function sanitizeRing(ring: Ring | null | undefined): Ring {
  const out: Ring = [];
  if (!Array.isArray(ring)) return out;
  for (const p of ring) {
    if (!Array.isArray(p) || !isFiniteNumber(p[0]) || !isFiniteNumber(p[1])) continue;
    const last = out[out.length - 1];
    if (last && last[0] === p[0] && last[1] === p[1]) continue;
    out.push([p[0], p[1]]);
  }
  if (out.length > 1) {
    const a = out[0];
    const b = out[out.length - 1];
    if (a[0] === b[0] && a[1] === b[1]) out.pop();
  }
  return out;
}

export function sanitizePolygon(poly: Polygon | null | undefined): Polygon {
  const outer = sanitizeRing(poly?.outer);
  const holes = Array.isArray(poly?.holes)
    ? poly.holes.map((h) => sanitizeRing(h)).filter((h) => h.length >= 3)
    : [];
  return { outer, holes };
}

/** Signed shoelace area (CCW positive). */
export function ringArea(ring: Ring): number {
  const n = ring?.length ?? 0;
  if (n < 3) return 0;
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % n];
    sum += a[0] * b[1] - b[0] * a[1];
  }
  return sum / 2;
}

/** Absolute polygon area with holes subtracted, clamped at zero. */
export function polygonArea(poly: Polygon): number {
  const outer = Math.abs(ringArea(poly.outer));
  if (!isFiniteNumber(outer) || outer <= 0) return 0;
  let holes = 0;
  for (const h of poly.holes) holes += Math.abs(ringArea(h));
  return Math.max(0, outer - holes);
}

export function ensureCCW(ring: Ring): Ring {
  return ringArea(ring) < 0 ? [...ring].reverse() : ring;
}

function pointOnSegment(p: Vec2, a: Vec2, b: Vec2, eps = 1e-9): boolean {
  const cross = (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
  const scale = Math.max(1, Math.hypot(b[0] - a[0], b[1] - a[1]));
  if (Math.abs(cross) > eps * scale) return false;
  return (
    p[0] >= Math.min(a[0], b[0]) - eps &&
    p[0] <= Math.max(a[0], b[0]) + eps &&
    p[1] >= Math.min(a[1], b[1]) - eps &&
    p[1] <= Math.max(a[1], b[1]) + eps
  );
}

/** Ray-cast point in ring. Points on the boundary count as inside. */
export function pointInRing(p: Vec2, ring: Ring): boolean {
  const n = ring?.length ?? 0;
  if (n < 3) return false;
  let inside = false;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const a = ring[i];
    const b = ring[j];
    if (pointOnSegment(p, a, b)) return true;
    const yi = a[1];
    const yj = b[1];
    if (yi > p[1] !== yj > p[1]) {
      const x = a[0] + ((p[1] - yi) / (yj - yi)) * (b[0] - a[0]);
      if (p[0] < x) inside = !inside;
    }
  }
  return inside;
}

export function pointInPolygon(p: Vec2, poly: Polygon): boolean {
  if (!pointInRing(p, poly.outer)) return false;
  for (const hole of poly.holes) if (pointInRing(p, hole)) return false;
  return true;
}

export function boundarySegments(poly: Polygon): [Vec2, Vec2][] {
  const out: [Vec2, Vec2][] = [];
  for (const ring of [poly.outer, ...poly.holes]) {
    const n = ring.length;
    if (n < 2) continue;
    for (let i = 0; i < n; i++) out.push([ring[i], ring[(i + 1) % n]]);
  }
  return out;
}

export function closestPointOnSegment(p: Vec2, a: Vec2, b: Vec2): Vec2 {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len2 = dx * dx + dy * dy;
  if (len2 <= 1e-18) return [a[0], a[1]];
  let t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  return [a[0] + t * dx, a[1] + t * dy];
}

export function pointSegmentDistance(p: Vec2, a: Vec2, b: Vec2): number {
  const q = closestPointOnSegment(p, a, b);
  return Math.hypot(p[0] - q[0], p[1] - q[1]);
}

/** Closest points between two segments (Ericson, Real-Time Collision Detection). */
export function closestPointSegmentSegment(
  p1: Vec2,
  q1: Vec2,
  p2: Vec2,
  q2: Vec2,
): { first: Vec2; second: Vec2; dist: number } {
  const d1: Vec2 = [q1[0] - p1[0], q1[1] - p1[1]];
  const d2: Vec2 = [q2[0] - p2[0], q2[1] - p2[1]];
  const r: Vec2 = [p1[0] - p2[0], p1[1] - p2[1]];
  const a = d1[0] * d1[0] + d1[1] * d1[1];
  const e = d2[0] * d2[0] + d2[1] * d2[1];
  const f = d2[0] * r[0] + d2[1] * r[1];
  let s: number;
  let t: number;
  if (a <= 1e-18 && e <= 1e-18) {
    s = 0;
    t = 0;
  } else if (a <= 1e-18) {
    s = 0;
    t = Math.max(0, Math.min(1, f / e));
  } else {
    const c = d1[0] * r[0] + d1[1] * r[1];
    if (e <= 1e-18) {
      t = 0;
      s = Math.max(0, Math.min(1, -c / a));
    } else {
      const b = d1[0] * d2[0] + d1[1] * d2[1];
      const denom = a * e - b * b;
      s = denom > 1e-18 ? Math.max(0, Math.min(1, (b * f - c * e) / denom)) : 0;
      t = (b * s + f) / e;
      if (t < 0) {
        t = 0;
        s = Math.max(0, Math.min(1, -c / a));
      } else if (t > 1) {
        t = 1;
        s = Math.max(0, Math.min(1, (b - c) / a));
      }
    }
  }
  const first: Vec2 = [p1[0] + d1[0] * s, p1[1] + d1[1] * s];
  const second: Vec2 = [p2[0] + d2[0] * t, p2[1] + d2[1] * t];
  return { first, second, dist: Math.hypot(first[0] - second[0], first[1] - second[1]) };
}

export function segmentSegmentDistance(a: Vec2, b: Vec2, c: Vec2, d: Vec2): number {
  return closestPointSegmentSegment(a, b, c, d).dist;
}

function orient(a: Vec2, b: Vec2, c: Vec2): number {
  const v = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  return v > 1e-12 ? 1 : v < -1e-12 ? -1 : 0;
}

function onSegment(a: Vec2, b: Vec2, p: Vec2): boolean {
  return (
    p[0] >= Math.min(a[0], b[0]) - 1e-9 &&
    p[0] <= Math.max(a[0], b[0]) + 1e-9 &&
    p[1] >= Math.min(a[1], b[1]) - 1e-9 &&
    p[1] <= Math.max(a[1], b[1]) + 1e-9
  );
}

export function segmentsIntersect(a: Vec2, b: Vec2, c: Vec2, d: Vec2): boolean {
  const o1 = orient(a, b, c);
  const o2 = orient(a, b, d);
  const o3 = orient(c, d, a);
  const o4 = orient(c, d, b);
  if (o1 !== o2 && o3 !== o4) return true;
  if (o1 === 0 && onSegment(a, b, c)) return true;
  if (o2 === 0 && onSegment(a, b, d)) return true;
  if (o3 === 0 && onSegment(c, d, a)) return true;
  if (o4 === 0 && onSegment(c, d, b)) return true;
  return false;
}

/** True when a ring is a simple (non-self-intersecting) polygon with area. */
export function ringIsSimple(ring: Ring): boolean {
  const n = ring?.length ?? 0;
  if (n < 3) return false;
  if (!(Math.abs(ringArea(ring)) > 1e-9)) return false;
  for (let i = 0; i < n; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % n];
    for (let j = i + 1; j < n; j++) {
      if (j === i + 1 || (i === 0 && j === n - 1)) continue;
      const c = ring[j];
      const d = ring[(j + 1) % n];
      if (segmentsIntersect(a, b, c, d)) return false;
    }
  }
  return true;
}

export function pointPolylineDistance(p: Vec2, line: Polyline): number {
  if (!Array.isArray(line) || line.length === 0) return Infinity;
  if (line.length === 1) return Math.hypot(p[0] - line[0][0], p[1] - line[0][1]);
  let best = Infinity;
  for (let i = 0; i < line.length - 1; i++) {
    best = Math.min(best, pointSegmentDistance(p, line[i], line[i + 1]));
  }
  return best;
}

export function polylinePolylineDistance(a: Polyline, b: Polyline): number {
  if (!a?.length || !b?.length) return Infinity;
  if (a.length === 1) return pointPolylineDistance(a[0], b);
  if (b.length === 1) return pointPolylineDistance(b[0], a);
  let best = Infinity;
  for (let i = 0; i < a.length - 1; i++) {
    for (let j = 0; j < b.length - 1; j++) {
      best = Math.min(best, segmentSegmentDistance(a[i], a[i + 1], b[j], b[j + 1]));
    }
  }
  return best;
}

export function pointPolygonBoundaryDistance(p: Vec2, poly: Polygon): number {
  let best = Infinity;
  for (const [a, b] of boundarySegments(poly)) {
    best = Math.min(best, pointSegmentDistance(p, a, b));
  }
  return best;
}

export function closestPointOnPolygonBoundary(poly: Polygon, p: Vec2): Vec2 | null {
  let best = Infinity;
  let found: Vec2 | null = null;
  for (const [a, b] of boundarySegments(poly)) {
    const q = closestPointOnSegment(p, a, b);
    const d = Math.hypot(p[0] - q[0], p[1] - q[1]);
    if (d < best) {
      best = d;
      found = q;
    }
  }
  return found;
}

export function closestPolygonPolyline(
  poly: Polygon,
  line: Polyline,
): { dist: number; polygonPoint: Vec2 | null; linePoint: Vec2 | null } {
  if (!line?.length) return { dist: Infinity, polygonPoint: null, linePoint: null };
  for (const p of line) {
    if (pointInPolygon(p, poly)) return { dist: 0, polygonPoint: p, linePoint: p };
  }
  let best = Infinity;
  let polygonPoint: Vec2 | null = null;
  let linePoint: Vec2 | null = null;
  if (line.length === 1) {
    for (const [a, b] of boundarySegments(poly)) {
      const q = closestPointOnSegment(line[0], a, b);
      const d = Math.hypot(line[0][0] - q[0], line[0][1] - q[1]);
      if (d < best) {
        best = d;
        polygonPoint = q;
        linePoint = line[0];
      }
    }
  } else {
    for (const [a, b] of boundarySegments(poly)) {
      for (let i = 0; i < line.length - 1; i++) {
        const c = closestPointSegmentSegment(a, b, line[i], line[i + 1]);
        if (c.dist < best) {
          best = c.dist;
          polygonPoint = c.first;
          linePoint = c.second;
        }
      }
    }
  }
  return { dist: best, polygonPoint, linePoint };
}

export function polygonPolylineDistance(poly: Polygon, line: Polyline): number {
  return closestPolygonPolyline(poly, line).dist;
}

export function closestPolygonSegment(
  poly: Polygon,
  a: Vec2,
  b: Vec2,
): { dist: number; polygonPoint: Vec2 | null } {
  if (pointInPolygon(a, poly) || pointInPolygon(b, poly)) {
    return { dist: 0, polygonPoint: pointInPolygon(a, poly) ? a : b };
  }
  let best = Infinity;
  let polygonPoint: Vec2 | null = null;
  for (const [p, q] of boundarySegments(poly)) {
    const c = closestPointSegmentSegment(p, q, a, b);
    if (c.dist < best) {
      best = c.dist;
      polygonPoint = c.first;
    }
  }
  return { dist: best, polygonPoint };
}

export function polygonSegmentDistance(poly: Polygon, a: Vec2, b: Vec2): number {
  return closestPolygonSegment(poly, a, b).dist;
}

export function closestPolygonPolygon(
  a: Polygon,
  b: Polygon,
): { dist: number; aPoint: Vec2 | null; bPoint: Vec2 | null } {
  if (!a.outer.length || !b.outer.length) return { dist: Infinity, aPoint: null, bPoint: null };
  for (const v of a.outer) {
    if (pointInPolygon(v, b)) return { dist: 0, aPoint: v, bPoint: v };
  }
  for (const v of b.outer) {
    if (pointInPolygon(v, a)) return { dist: 0, aPoint: v, bPoint: v };
  }
  let best = Infinity;
  let aPoint: Vec2 | null = null;
  let bPoint: Vec2 | null = null;
  for (const [p1, q1] of boundarySegments(a)) {
    for (const [p2, q2] of boundarySegments(b)) {
      const c = closestPointSegmentSegment(p1, q1, p2, q2);
      if (c.dist < best) {
        best = c.dist;
        aPoint = c.first;
        bPoint = c.second;
      }
    }
  }
  return { dist: best, aPoint, bPoint };
}

export function polygonPolygonDistance(a: Polygon, b: Polygon): number {
  return closestPolygonPolygon(a, b).dist;
}

/** True when every vertex of `inner` lies inside `outer` (holes respected). */
export function polygonContainsRing(outer: Polygon, inner: Ring): boolean {
  if (!inner?.length) return false;
  for (const p of inner) if (!pointInPolygon(p, outer)) return false;
  return true;
}

/** Horizontal scanline union. Tolerance ≈ perimeter × 0.125 m². */
function scanlineUnionArea(polys: Polygon[], dy = 0.25): number {
  let minY = Infinity;
  let maxY = -Infinity;
  for (const poly of polys) {
    for (const p of poly.outer) {
      if (p[1] < minY) minY = p[1];
      if (p[1] > maxY) maxY = p[1];
    }
  }
  if (!(maxY > minY)) return 0;
  const rows = Math.max(1, Math.ceil((maxY - minY) / dy));
  const rowH = (maxY - minY) / rows;
  let area = 0;
  const intervals: [number, number][] = [];
  for (let row = 0; row < rows; row++) {
    const y = minY + (row + 0.5) * rowH;
    intervals.length = 0;
    for (const poly of polys) {
      const xs: number[] = [];
      for (const ring of [poly.outer, ...poly.holes]) {
        const n = ring.length;
        for (let i = 0; i < n; i++) {
          const a = ring[i];
          const b = ring[(i + 1) % n];
          const ay = a[1];
          const by = b[1];
          if (ay <= y !== by <= y) {
            const t = (y - ay) / (by - ay);
            xs.push(a[0] + t * (b[0] - a[0]));
          }
        }
      }
      if (xs.length < 2) continue;
      xs.sort((p, q) => p - q);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        if (xs[k + 1] > xs[k]) intervals.push([xs[k], xs[k + 1]]);
      }
    }
    if (!intervals.length) continue;
    intervals.sort((p, q) => p[0] - q[0]);
    let start = intervals[0][0];
    let end = intervals[0][1];
    let width = 0;
    for (let i = 1; i < intervals.length; i++) {
      const [s, e] = intervals[i];
      if (s > end) {
        width += end - start;
        start = s;
        end = e;
      } else if (e > end) {
        end = e;
      }
    }
    width += end - start;
    area += width * rowH;
  }
  return area;
}

/**
 * Union area of polygons.
 * - One polygon: exact shoelace.
 * - Pairwise disjoint (distance > 0): exact sum of shoelace areas.
 * - Otherwise: 0.25 m horizontal scanline (stated tolerance).
 */
export function unionArea(polys: Polygon[], dy = 0.25): number {
  const raw = polys.filter((p) => p && polygonArea(p) > 1e-9);
  // Stacked prisms often share an identical footprint, or sit wholly inside a
  // larger one (tower on podium): drop those exactly before any rasterising.
  const key = (p: Polygon) => p.outer.map((v) => `${v[0].toFixed(3)},${v[1].toFixed(3)}`).join(';');
  const seen = new Set<string>();
  const uniq = raw.filter((p) => (seen.has(key(p)) ? false : (seen.add(key(p)), true)));
  const valid = uniq.filter((p, i) => !uniq.some((q, j) => j !== i && polygonArea(q) >= polygonArea(p) && p.holes.length === 0 && q.holes.length === 0 && ringInsideRing(p.outer, q)));
  if (!valid.length) return 0;
  if (valid.length === 1) return polygonArea(valid[0]);
  let disjoint = true;
  for (let i = 0; i < valid.length && disjoint; i++) {
    for (let j = i + 1; j < valid.length; j++) {
      if (polygonPolygonDistance(valid[i], valid[j]) <= 1e-9) {
        disjoint = false;
        break;
      }
    }
  }
  if (disjoint) {
    let sum = 0;
    for (const p of valid) sum += polygonArea(p);
    return sum;
  }
  return scanlineUnionArea(valid, dy);
}

/**
 * Polygon vertices plus an interior grid (default 1 m). The grid is anchored
 * half a step inside the bbox and widened automatically for enormous plates
 * so sampling never becomes unbounded.
 */
export function samplePolygonInterior(poly: Polygon, spacing = 1, maxPoints = 40000): Vec2[] {
  const out: Vec2[] = [];
  const ring = poly.outer;
  if (!ring || ring.length < 3) return out;
  for (const p of ring) out.push([p[0], p[1]]);
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of ring) {
    if (p[0] < minX) minX = p[0];
    if (p[0] > maxX) maxX = p[0];
    if (p[1] < minY) minY = p[1];
    if (p[1] > maxY) maxY = p[1];
  }
  if (!(maxX > minX) || !(maxY > minY)) return out;
  const step0 = spacing > 0 ? spacing : 1;
  const bboxArea = (maxX - minX) * (maxY - minY);
  const step = bboxArea > maxPoints * step0 * step0 ? Math.sqrt(bboxArea / maxPoints) : step0;
  const grid = step > 0 && Number.isFinite(step) ? step : 1;
  for (let y = minY + grid / 2; y < maxY; y += grid) {
    for (let x = minX + grid / 2; x < maxX; x += grid) {
      if (pointInPolygon([x, y], poly)) out.push([x, y]);
    }
  }
  return out;
}

/** Double the largest interior distance-to-boundary (inscribed circle diameter). */
export function maxInscribedWidth(poly: Polygon, step = 1): number {
  let best = 0;
  for (const p of samplePolygonInterior(poly, step)) {
    const d = pointPolygonBoundaryDistance(p, poly);
    if (d > best) best = d;
  }
  return best * 2;
}

export function convexHull(points: Vec2[]): Vec2[] {
  const pts = points
    .filter((p) => isFiniteNumber(p?.[0]) && isFiniteNumber(p?.[1]))
    .map((p): Vec2 => [p[0], p[1]])
    .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const unique: Vec2[] = [];
  for (const p of pts) {
    const last = unique[unique.length - 1];
    if (last && last[0] === p[0] && last[1] === p[1]) continue;
    unique.push(p);
  }
  if (unique.length <= 2) return unique;
  const cross = (o: Vec2, a: Vec2, b: Vec2) =>
    (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower: Vec2[] = [];
  for (const p of unique) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
    lower.push(p);
  }
  const upper: Vec2[] = [];
  for (let i = unique.length - 1; i >= 0; i--) {
    const p = unique[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop();
    upper.push(p);
  }
  upper.pop();
  lower.pop();
  return lower.concat(upper);
}

function bboxDims(ring: Ring): { w: number; h: number } {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of ring) {
    if (p[0] < minX) minX = p[0];
    if (p[0] > maxX) maxX = p[0];
    if (p[1] < minY) minY = p[1];
    if (p[1] > maxY) maxY = p[1];
  }
  if (!Number.isFinite(minX)) return { w: 0, h: 0 };
  return { w: Math.max(0, maxX - minX), h: Math.max(0, maxY - minY) };
}

/** Minimum-area enclosing rectangle dimensions (rotating calipers on the hull). */
export function minRectDims(ring: Ring): { w: number; h: number } {
  if (!ring?.length) return { w: 0, h: 0 };
  const hull = convexHull(ring);
  if (hull.length < 3) return bboxDims(hull.length ? hull : ring);
  let bestArea = Infinity;
  let bestW = 0;
  let bestH = 0;
  for (let i = 0; i < hull.length; i++) {
    const a = hull[i];
    const b = hull[(i + 1) % hull.length];
    let ux = b[0] - a[0];
    let uy = b[1] - a[1];
    const len = Math.hypot(ux, uy);
    if (len < 1e-12) continue;
    ux /= len;
    uy /= len;
    const vx = -uy;
    const vy = ux;
    let minU = Infinity;
    let maxU = -Infinity;
    let minV = Infinity;
    let maxV = -Infinity;
    for (const p of hull) {
      const u = p[0] * ux + p[1] * uy;
      const v = p[0] * vx + p[1] * vy;
      if (u < minU) minU = u;
      if (u > maxU) maxU = u;
      if (v < minV) minV = v;
      if (v > maxV) maxV = v;
    }
    const w = maxU - minU;
    const h = maxV - minV;
    const area = w * h;
    if (area < bestArea) {
      bestArea = area;
      bestW = w;
      bestH = h;
    }
  }
  if (!Number.isFinite(bestArea)) return bboxDims(ring);
  return { w: bestW, h: bestH };
}

/**
 * Does a square of `side` fit inside the polygon? Samples axis-aligned,
 * 30° and 45° square centres and requires all four corners inside.
 */
export function squareFits(poly: Polygon, side: number, step = 0.5): boolean {
  if (!(side > 0) || !poly.outer || poly.outer.length < 3) return false;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of poly.outer) {
    if (p[0] < minX) minX = p[0];
    if (p[0] > maxX) maxX = p[0];
    if (p[1] < minY) minY = p[1];
    if (p[1] > maxY) maxY = p[1];
  }
  if (maxX - minX < side - 1e-9 || maxY - minY < side - 1e-9) return false;
  const half = side / 2;
  const stride = Math.max(0.5, step);
  const corners: Vec2[] = [
    [-half, -half],
    [half, -half],
    [half, half],
    [-half, half],
  ];
  // Try fixed angles plus every edge direction (decks follow the plate, at any bearing).
  const angles = [0, Math.PI / 6, Math.PI / 4];
  for (let i = 0; i < poly.outer.length; i++) {
    const a = poly.outer[i];
    const b = poly.outer[(i + 1) % poly.outer.length];
    const t = Math.atan2(b[1] - a[1], b[0] - a[0]);
    angles.push(((t % (Math.PI / 2)) + Math.PI / 2) % (Math.PI / 2));
  }
  for (const angle of angles) {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    let cx = 0;
    let cy = 0;
    for (const p of poly.outer) {
      cx += p[0];
      cy += p[1];
    }
    cx /= poly.outer.length;
    cy /= poly.outer.length;
    const centres: Vec2[] = [[cx, cy]];
    for (let y = minY + half; y <= maxY - half + 1e-9; y += stride) {
      for (let x = minX + half; x <= maxX - half + 1e-9; x += stride) centres.push([x, y]);
    }
    for (const [x, y] of centres) {
      {
        if (!pointInPolygon([x, y], poly)) continue;
        let ok = true;
        for (const [dx, dy] of corners) {
          const px = x + dx * c - dy * s;
          const py = y + dx * s + dy * c;
          if (!pointInPolygon([px, py], poly)) {
            ok = false;
            break;
          }
        }
        if (ok) return true;
      }
    }
  }
  return false;
}

/**
 * Samples along a ring's outside edge, offset outward by `offset` metres.
 * Used for the fire-road ring test (offset 3 m = centreline of a 6 m road).
 */
export function offsetRingSamples(ring: Ring, offset: number, spacing = 1): Vec2[] {
  const out: Vec2[] = [];
  const n = ring?.length ?? 0;
  if (n < 3) return out;
  const ccw = ringArea(ring) >= 0;
  for (let i = 0; i < n; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % n];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.hypot(dx, dy);
    if (len < 1e-9) continue;
    const nx = (ccw ? dy : -dy) / len;
    const ny = (ccw ? -dx : dx) / len;
    const steps = Math.max(1, Math.ceil(len / Math.max(0.25, spacing)));
    for (let k = 0; k < steps; k++) {
      const t = (k + 0.5) / steps;
      out.push([a[0] + dx * t + nx * offset, a[1] + dy * t + ny * offset]);
      if (out.length >= 20000) return out;
    }
  }
  return out;
}

export function centroidOfRing(ring: Ring): Vec2 | null {
  if (!ring?.length) return null;
  let x = 0;
  let y = 0;
  for (const p of ring) {
    x += p[0];
    y += p[1];
  }
  return [x / ring.length, y / ring.length];
}

export function midpoint(a: Vec2, b: Vec2): Vec2 {
  return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
}

/** Every vertex and edge midpoint of `r` inside (or on) polygon `q`. */
function ringInsideRing(r: Vec2[], q: Polygon): boolean {
  for (let i = 0; i < r.length; i++) {
    const a = r[i];
    const b = r[(i + 1) % r.length];
    const m: Vec2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    for (const p of [a, m]) {
      if (!pointInPolygon(p, q) && pointRingDistanceLocal(p, q.outer) > 1e-6) return false;
    }
  }
  return true;
}

function pointRingDistanceLocal(p: Vec2, r: Vec2[]): number {
  let d = Infinity;
  for (let i = 0; i < r.length; i++) {
    const a = r[i];
    const b = r[(i + 1) % r.length];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const L2 = dx * dx + dy * dy;
    const t = L2 > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2)) : 0;
    d = Math.min(d, Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy));
  }
  return d;
}
