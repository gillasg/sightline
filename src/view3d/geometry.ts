/**
 * three.js geometry construction helpers. All inputs are WORLD-frame and all
 * outputs are built in the focus-relative THREE frame (y up, z south).
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { BBox, MultiPolygon, Polygon, Ring, Vec2 } from '../contracts/geometry';
import type { Focus } from './frame';

/** Shoelace area of a 2D point list. */
export function area2(points: THREE.Vector2[]): number {
  let a = 0;
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const q = points[(i + 1) % points.length];
    a += p.x * q.y - q.x * p.y;
  }
  return a / 2;
}

function orient(points: THREE.Vector2[], wantCCW: boolean): THREE.Vector2[] {
  const ccw = area2(points) > 0;
  return ccw === wantCCW ? points : points.slice().reverse();
}

/** WORLD ring → shape-space points (x, −worldY) with the requested winding. */
export function ringToShapePoints(ring: Ring, focus: Focus, wantCCW = true): THREE.Vector2[] {
  const pts = ring.map(([x, y]) => new THREE.Vector2(x - focus.x, -(y - focus.y)));
  // Drop a repeated closing vertex if a caller supplied one.
  if (pts.length > 1 && pts[0].distanceToSquared(pts[pts.length - 1]) < 1e-10) pts.pop();
  return orient(pts, wantCCW);
}

export function polygonToShape(poly: Polygon, focus: Focus): THREE.Shape | null {
  if (poly.outer.length < 3) return null;
  const outer = ringToShapePoints(poly.outer, focus, true);
  if (outer.length < 3 || Math.abs(area2(outer)) < 1e-6) return null;
  const shape = new THREE.Shape(outer);
  for (const hole of poly.holes) {
    const pts = ringToShapePoints(hole, focus, false);
    if (pts.length >= 3 && Math.abs(area2(pts)) > 1e-6) shape.holes.push(new THREE.Path(pts));
  }
  return shape;
}

export function multiPolygonToShapes(mp: MultiPolygon, focus: Focus): THREE.Shape[] {
  const shapes: THREE.Shape[] = [];
  for (const poly of mp) {
    const s = polygonToShape(poly, focus);
    if (s) shapes.push(s);
  }
  return shapes;
}

function mergeAndDispose(geoms: THREE.BufferGeometry[]): THREE.BufferGeometry | null {
  if (geoms.length === 0) return null;
  if (geoms.length === 1) return geoms[0];
  const merged = mergeGeometries(geoms, false);
  for (const g of geoms) g.dispose();
  return merged;
}

/** Flat ground polygons at height `z` (metres above local ground). */
export function planarGeometry(mp: MultiPolygon, focus: Focus, z = 0): THREE.BufferGeometry | null {
  const geoms: THREE.BufferGeometry[] = [];
  for (const shape of multiPolygonToShapes(mp, focus)) {
    const g = new THREE.ShapeGeometry(shape);
    g.rotateX(Math.PI / 2);
    g.translate(0, z, 0);
    geoms.push(g);
  }
  return mergeAndDispose(geoms);
}

/** A single flat ring (no holes) at height z. */
export function planarRingGeometry(ring: Ring, focus: Focus, z = 0): THREE.BufferGeometry | null {
  return planarGeometry([{ outer: ring, holes: [] }], focus, z);
}

/** Extrude a MultiPolygon from z0 to z1 (stepped envelope slices, cutaways). */
export function extrudePolygons(
  mp: MultiPolygon,
  focus: Focus,
  z0: number,
  z1: number,
  options: { caps?: boolean } = {},
): THREE.BufferGeometry | null {
  const depth = z1 - z0;
  if (!(depth > 0)) return null;
  const caps = options.caps !== false;
  const pos: number[] = [];

  for (const poly of mp) {
    const outer = ringToShapePoints(poly.outer, focus, true);
    if (outer.length < 3) continue;
    const holes: THREE.Vector2[][] = [];
    for (const h of poly.holes) {
      const pts = ringToShapePoints(h, focus, false);
      if (pts.length >= 3) holes.push(pts);
    }
    const contour = outer.concat(...holes);
    const faces = THREE.ShapeUtils.triangulateShape(outer, holes);

    if (caps) {
      for (const [ia, ib, ic] of faces) {
        const A = contour[ia];
        const B = contour[ib];
        const C = contour[ic];
        if (!A || !B || !C) continue;
        const ny = (B.y - A.y) * (C.x - A.x) - (B.x - A.x) * (C.y - A.y);
        const top = ny >= 0 ? [A, B, C] : [A, C, B];
        for (const p of top) pos.push(p.x, z1, p.y);
        for (let k = top.length - 1; k >= 0; k--) pos.push(top[k].x, z0, top[k].y);
      }
    }

    for (const ring of [outer, ...holes]) {
      const n = ring.length;
      for (let i = 0; i < n; i++) {
        const a = ring[i];
        const b = ring[(i + 1) % n];
        pos.push(a.x, z0, a.y, a.x, z1, a.y, b.x, z0, b.y);
        pos.push(b.x, z0, b.y, a.x, z1, a.y, b.x, z1, b.y);
      }
    }
  }

  if (pos.length === 0) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/** Horizontal contour lines (outer + hole rings) of a MultiPolygon at height z. */
export function multiPolygonContourSegments(
  mp: MultiPolygon,
  focus: Focus,
  z: number,
): Array<[THREE.Vector3, THREE.Vector3]> {
  const out: Array<[THREE.Vector3, THREE.Vector3]> = [];
  const addRing = (ring: Ring) => {
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i];
      const b = ring[(i + 1) % ring.length];
      out.push([
        new THREE.Vector3(a[0] - focus.x, z, -(a[1] - focus.y)),
        new THREE.Vector3(b[0] - focus.x, z, -(b[1] - focus.y)),
      ]);
    }
  };
  for (const poly of mp) {
    addRing(poly.outer);
    for (const h of poly.holes) addRing(h);
  }
  return out;
}

/** Top + bottom rings and vertical corner lines of one prism. */
export function prismEdgeSegments(
  ring: Ring,
  focus: Focus,
  z0: number,
  z1: number,
): Array<[THREE.Vector3, THREE.Vector3]> {
  const out: Array<[THREE.Vector3, THREE.Vector3]> = [];
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % ring.length];
    const ax = a[0] - focus.x;
    const az = -(a[1] - focus.y);
    const bx = b[0] - focus.x;
    const bz = -(b[1] - focus.y);
    out.push([new THREE.Vector3(ax, z0, az), new THREE.Vector3(bx, z0, bz)]);
    out.push([new THREE.Vector3(ax, z1, az), new THREE.Vector3(bx, z1, bz)]);
    out.push([new THREE.Vector3(ax, z0, az), new THREE.Vector3(ax, z1, az)]);
  }
  return out;
}

/** Extrude one ring (with optional holes) between z0 and z1. */
export function extrudeRing(ring: Ring, focus: Focus, z0: number, z1: number, holes: Ring[] = []): THREE.BufferGeometry | null {
  return extrudePolygons([{ outer: ring, holes }], focus, z0, z1);
}

/**
 * Build one closed prism as a flat-shaded triangle soup (fast path for the
 * ~3,900 context buildings; ExtrudeGeometry per building is too slow).
 */
export function prismGeometry(ring: Ring, focus: Focus, z0: number, z1: number): THREE.BufferGeometry | null {
  const pts = ringToShapePoints(ring, focus, true);
  if (pts.length < 3) return null;
  const faces = THREE.ShapeUtils.triangulateShape(pts, []);
  const pos: number[] = [];
  const push = (x: number, y: number, z: number) => pos.push(x, y, z);

  // Shape-space (x, sy) maps to THREE (x, z=sy). y is height.
  const at = (i: number, y: number) => [pts[i].x, y, pts[i].y] as const;
  for (const [ia, ib, ic] of faces) {
    const A = at(ia, z1);
    const B = at(ib, z1);
    const C = at(ic, z1);
    // cross(B−A, C−A).y must be positive for an upward normal
    const ny = (B[2] - A[2]) * (C[0] - A[0]) - (B[0] - A[0]) * (C[2] - A[2]);
    const top = ny >= 0 ? [A, B, C] : [A, C, B];
    for (const p of top) push(p[0], p[1], p[2]);
    for (const p of [top[0], top[2], top[1]]) push(p[0], z0, p[2]);
  }

  // Sides. ringToShapePoints(..., true) is CCW in shape space, so edges are
  // traversed CCW in the (x, z) plane as seen from +y.
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    // outward normal for a CCW ring (in x/z) is (dz, 0, −dx)
    push(a.x, z0, a.y);
    push(a.x, z1, a.y);
    push(b.x, z0, b.y);

    push(b.x, z0, b.y);
    push(a.x, z1, a.y);
    push(b.x, z1, b.y);
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/** Flat ribbon geometry for a plot outline / thick road-frontage edges. */
export function outlineRibbonGeometry(
  edges: Array<{ a: Vec2; b: Vec2; width: number }>,
  focus: Focus,
  y = 0.03,
): THREE.BufferGeometry | null {
  if (edges.length === 0) return null;
  const pos: number[] = [];
  const tri = (ax: number, az: number, bx: number, bz: number, cx: number, cz: number) => {
    pos.push(ax, y, az, bx, y, bz, cx, y, cz);
  };
  for (const e of edges) {
    const ax = e.a[0] - focus.x;
    const az = -(e.a[1] - focus.y);
    const bx = e.b[0] - focus.x;
    const bz = -(e.b[1] - focus.y);
    const dx = bx - ax;
    const dz = bz - az;
    const len = Math.hypot(dx, dz);
    if (len < 1e-6) continue;
    const nx = (-dz / len) * (e.width / 2);
    const nz = (dx / len) * (e.width / 2);
    // quad
    tri(ax + nx, az + nz, bx + nx, bz + nz, bx - nx, bz - nz);
    tri(ax + nx, az + nz, bx - nx, bz - nz, ax - nx, az - nz);
    // round caps keep corners joined
    const r = e.width / 2;
    const seg = 8;
    for (const [cx, cz] of [
      [ax, az],
      [bx, bz],
    ] as const) {
      for (let k = 0; k < seg; k++) {
        const t0 = (k / seg) * Math.PI * 2;
        const t1 = ((k + 1) / seg) * Math.PI * 2;
        tri(cx, cz, cx + Math.cos(t0) * r, cz + Math.sin(t0) * r, cx + Math.cos(t1) * r, cz + Math.sin(t1) * r);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/** Buffer road centrelines into flat ground polygons (round joins/caps). */
export function roadRibbonGeometry(
  roads: Array<{ pts: Vec2[]; width: number }>,
  focus: Focus,
  y = 0.02,
): THREE.BufferGeometry | null {
  const pos: number[] = [];
  for (const road of roads) {
    const pts = road.pts;
    if (pts.length < 2) continue;
    const half = Math.max(0.6, road.width / 2);
    for (let i = 0; i < pts.length - 1; i++) {
      const ax = pts[i][0] - focus.x;
      const az = -(pts[i][1] - focus.y);
      const bx = pts[i + 1][0] - focus.x;
      const bz = -(pts[i + 1][1] - focus.y);
      const dx = bx - ax;
      const dz = bz - az;
      const len = Math.hypot(dx, dz);
      if (len < 1e-6) continue;
      const nx = (-dz / len) * half;
      const nz = (dx / len) * half;
      pos.push(ax + nx, y, az + nz, bx + nx, y, bz + nz, bx - nx, y, bz - nz);
      pos.push(ax + nx, y, az + nz, bx - nx, y, bz - nz, ax - nx, y, az - nz);
    }
    // round joins (and ends)
    const seg = 10;
    for (let i = 0; i < pts.length; i++) {
      const cx = pts[i][0] - focus.x;
      const cz = -(pts[i][1] - focus.y);
      for (let k = 0; k < seg; k++) {
        const t0 = (k / seg) * Math.PI * 2;
        const t1 = ((k + 1) / seg) * Math.PI * 2;
        pos.push(cx, y, cz, cx + Math.cos(t0) * half, y, cz + Math.sin(t0) * half, cx + Math.cos(t1) * half, y, cz + Math.sin(t1) * half);
      }
    }
  }
  if (pos.length === 0) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/** Horizontal floor-line segments for every floor level of a prism. */
export function floorLineSegments(
  ring: Ring,
  focus: Focus,
  z0: number,
  z1: number,
  floors: number,
  holes: Ring[] = [],
): Array<[THREE.Vector3, THREE.Vector3]> {
  const out: Array<[THREE.Vector3, THREE.Vector3]> = [];
  const n = Math.max(1, Math.round(floors));
  const step = (z1 - z0) / n;
  if (!(step > 0.05)) return out;
  for (let f = 1; f < n; f++) {
    const z = z0 + f * step;
    for (const loop of [ring, ...holes]) {
      for (let i = 0; i < loop.length; i++) {
        const a = loop[i];
        const b = loop[(i + 1) % loop.length];
        out.push([
          new THREE.Vector3(a[0] - focus.x, z, -(a[1] - focus.y)),
          new THREE.Vector3(b[0] - focus.x, z, -(b[1] - focus.y)),
        ]);
      }
    }
  }
  return out;
}

/** Build one BufferGeometry from line pairs. */
export function lineSegmentsGeometry(pairs: Array<[THREE.Vector3, THREE.Vector3]>): THREE.BufferGeometry | null {
  if (pairs.length === 0) return null;
  const pos = new Float32Array(pairs.length * 6);
  let o = 0;
  for (const [a, b] of pairs) {
    pos[o++] = a.x;
    pos[o++] = a.y;
    pos[o++] = a.z;
    pos[o++] = b.x;
    pos[o++] = b.y;
    pos[o++] = b.z;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  return g;
}

/** Bounding box of a MultiPolygon in WORLD (x, y) metres. */
export function multiPolygonBounds(mp: MultiPolygon): BBox | null {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const poly of mp) {
    for (const [x, y] of poly.outer) {
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }
  if (!Number.isFinite(minX)) return null;
  return { minX, minY, maxX, maxY };
}

/** Bounding-box centre of a MultiPolygon, WORLD. */
export function multiPolygonCentre(mp: MultiPolygon): Vec2 | null {
  const b = multiPolygonBounds(mp);
  if (!b) return null;
  return [(b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2];
}

/** Largest polygon of a MultiPolygon (by bbox area). */
export function largestPolygon(mp: MultiPolygon): Polygon | null {
  let best: Polygon | null = null;
  let bestA = -1;
  for (const p of mp) {
    const b = multiPolygonBounds([p]);
    if (!b) continue;
    const a = (b.maxX - b.minX) * (b.maxY - b.minY);
    if (a > bestA) {
      bestA = a;
      best = p;
    }
  }
  return best;
}

export function disposeObject(root: THREE.Object3D): void {
  root.traverse((o) => {
    const withGeom = o as THREE.Mesh & { geometry?: THREE.BufferGeometry };
    if (withGeom.geometry) withGeom.geometry.dispose();
    const withMat = o as THREE.Mesh & { material?: THREE.Material | THREE.Material[] };
    if (withMat.material) {
      const mats = Array.isArray(withMat.material) ? withMat.material : [withMat.material];
      // Layers share cached materials; only dispose ones marked owned.
      for (const m of mats) if ((m as THREE.Material & { userData?: { disposedByLayer?: boolean } }).userData?.disposedByLayer) m.dispose();
    }
  });
}
