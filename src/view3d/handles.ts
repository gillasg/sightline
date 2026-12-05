/**
 * Screen-space handle maths. Handles must be at least 44 CSS px across at any
 * zoom, so their world radius is derived from the camera every frame.
 */
import type { Vec2 } from '../contracts/geometry';

/** Hit diameter in CSS pixels (SPEC §9.3: touch handles ≥ 44 px). */
export const HANDLE_HIT_DIAMETER_PX = 48;
export const HANDLE_HIT_RADIUS_PX = HANDLE_HIT_DIAMETER_PX / 2;
export const VERTEX_VISUAL_RADIUS_PX = 7;
export const MIDPOINT_VISUAL_RADIUS_PX = 4.5;

/** World metres per CSS pixel for a perspective camera at `distance`. */
export function perspectiveWorldPerPixel(fovDeg: number, viewportHeightPx: number, distance: number): number {
  const h = Math.max(1, viewportHeightPx);
  const d = Math.max(0.001, distance);
  return (2 * Math.tan((fovDeg * Math.PI) / 360) * d) / h;
}

/** World metres per CSS pixel for an orthographic camera. */
export function orthoWorldPerPixel(orthoHeightWorld: number, viewportHeightPx: number): number {
  return Math.max(0.001, orthoHeightWorld) / Math.max(1, viewportHeightPx);
}

/** Convert a screen radius (px) to a world radius at a given scale. */
export function worldRadiusFromPx(px: number, worldPerPixel: number): number {
  return Math.max(0, px) * Math.max(0, worldPerPixel);
}

/** Smallest screen-space handle diameter (px) for a given CSS scale. */
export function hitDiameterPx(cssScale = 1): number {
  return Math.max(HANDLE_HIT_DIAMETER_PX, 44 * cssScale);
}

/** Projected screen position for a WORLD/THREE handle, as NDC → CSS px. */
export function ndcToCss(ndcX: number, ndcY: number, widthPx: number, heightPx: number): Vec2 {
  return [(ndcX * 0.5 + 0.5) * widthPx, (-ndcY * 0.5 + 0.5) * heightPx];
}

/** Nearest handle within `maxPx` of `point`, or null. */
export function nearestHandle<T extends { screen: Vec2 }>(handles: T[], point: Vec2, maxPx: number): T | null {
  let best: T | null = null;
  let bestD = maxPx;
  for (const h of handles) {
    const d = Math.hypot(h.screen[0] - point[0], h.screen[1] - point[1]);
    if (d <= bestD) {
      bestD = d;
      best = h;
    }
  }
  return best;
}
