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
