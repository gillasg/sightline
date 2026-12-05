/**
 * WORLD ↔ THREE frame mapping (see src/contracts/frame.ts).
 *
 *   three.x = world.x − focus.x
 *   three.y = world.z
 *   three.z = −(world.y − focus.y)
 *
 * Everything in src/view3d is built in this focus-relative frame so float32
 * vertex buffers keep sub-centimetre precision on a 1.3 km context tile.
 */
import type { Ring, Vec2 } from '../contracts/geometry';

export interface Focus {
  x: number;
  y: number;
}

export const ORIGIN_FOCUS: Focus = { x: 0, y: 0 };

/** Shoelace signed area, m² (positive for a counter-clockwise WORLD ring). */
export function ringSignedArea(ring: Ring): number {
  let a = 0;
  for (let i = 0; i < ring.length; i++) {
    const p = ring[i];
    const q = ring[(i + 1) % ring.length];
    a += p[0] * q[1] - q[0] * p[1];
  }
  return a / 2;
}

/** Area-weighted centroid of a WORLD ring; mean of vertices when degenerate. */
export function ringCentroid(ring: Ring): Vec2 {
  if (ring.length === 0) return [0, 0];
  let cx = 0;
  let cy = 0;
  let a2 = 0;
  for (let i = 0; i < ring.length; i++) {
    const p = ring[i];
    const q = ring[(i + 1) % ring.length];
    const cross = p[0] * q[1] - q[0] * p[1];
    a2 += cross;
    cx += (p[0] + q[0]) * cross;
    cy += (p[1] + q[1]) * cross;
  }
  if (Math.abs(a2) < 1e-9) {
    let sx = 0;
    let sy = 0;
    for (const p of ring) {
      sx += p[0];
      sy += p[1];
    }
    return [sx / ring.length, sy / ring.length];
  }
  return [cx / (3 * a2), cy / (3 * a2)];
}

export function focusFromRing(ring: Ring): Focus {
  const [x, y] = ringCentroid(ring);
  return { x, y };
}

/** WORLD (x, y) → THREE (x, z) horizontal plane. */
export function worldToThreeXZ(x: number, y: number, focus: Focus): [number, number] {
  const dz = -(y - focus.y);
  return [x - focus.x, dz === 0 ? 0 : dz];
}

/** WORLD (x, y, z) → THREE (x, y, z). */
export function worldToThree(x: number, y: number, z: number, focus: Focus): [number, number, number] {
  const dz = -(y - focus.y);
  return [x - focus.x, z, dz === 0 ? 0 : dz];
}

/** THREE (x, y, z) → WORLD (x, y, z). */
export function threeToWorld(tx: number, ty: number, tz: number, focus: Focus): [number, number, number] {
  return [tx + focus.x, -tz + focus.y, ty];
}

/** WORLD ring at a constant height → THREE (x, y, z) triples. */
export function ringToThree(ring: Ring, z: number, focus: Focus): Array<[number, number, number]> {
  return ring.map((p) => worldToThree(p[0], p[1], z, focus));
}

/** WORLD ring projected on the ground → THREE (x, z) pairs. */
export function ringToThreeXZ(ring: Ring, focus: Focus): Array<[number, number]> {
  return ring.map((p) => worldToThreeXZ(p[0], p[1], focus));
}

/** Planet-scale distance helper, metres. */
export function distance2(a: Vec2, b: Vec2): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}
