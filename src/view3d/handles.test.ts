import { describe, expect, it } from 'vitest';
import {
  HANDLE_HIT_DIAMETER_PX,
  HANDLE_HIT_RADIUS_PX,
  hitDiameterPx,
  nearestHandle,
  ndcToCss,
  orthoWorldPerPixel,
  perspectiveWorldPerPixel,
  worldRadiusFromPx,
} from './handles';

describe('screen-space handle sizing', () => {
  it('keeps a hit target of at least 44 CSS px', () => {
    expect(HANDLE_HIT_DIAMETER_PX).toBeGreaterThanOrEqual(44);
    expect(HANDLE_HIT_RADIUS_PX * 2).toBeGreaterThanOrEqual(44);
    expect(hitDiameterPx()).toBeGreaterThanOrEqual(44);
    expect(hitDiameterPx(0.5)).toBeGreaterThanOrEqual(44);
  });

  it('perspective: world metres per pixel grows with distance', () => {
    const near = perspectiveWorldPerPixel(30, 1000, 100);
    const far = perspectiveWorldPerPixel(30, 1000, 400);
    expect(far).toBeGreaterThan(near);
    // 2 · tan(15°) · 100 / 1000
    expect(near).toBeCloseTo(0.05359, 5);
  });

  it('perspective: doubling the viewport height halves the world scale', () => {
    expect(perspectiveWorldPerPixel(30, 2000, 100)).toBeCloseTo(
      perspectiveWorldPerPixel(30, 1000, 100) / 2,
      9,
    );
  });

  it('ortho: independent of camera distance, driven by visible height', () => {
    expect(orthoWorldPerPixel(200, 1000)).toBeCloseTo(0.2, 9);
    expect(orthoWorldPerPixel(200, 500)).toBeCloseTo(0.4, 9);
  });

  it('converts a 22 px hit radius to a world radius', () => {
    expect(worldRadiusFromPx(22, 0.05)).toBeCloseTo(1.1, 9);
    expect(worldRadiusFromPx(0, 0.05)).toBe(0);
  });
});

describe('handle picking', () => {
  const handles = [
    { id: 'a', screen: [10, 10] as [number, number] },
    { id: 'b', screen: [100, 100] as [number, number] },
  ];

  it('picks the nearest handle inside the hit radius', () => {
    expect(nearestHandle(handles, [12, 9], 24)?.id).toBe('a');
    expect(nearestHandle(handles, [95, 102], 24)?.id).toBe('b');
  });

  it('returns null outside every hit target', () => {
    expect(nearestHandle(handles, [50, 50], 24)).toBeNull();
    expect(nearestHandle(handles, [10, 100], 24)).toBeNull();
  });

  it('maps NDC to CSS pixels', () => {
    expect(ndcToCss(0, 0, 800, 600)).toEqual([400, 300]);
    expect(ndcToCss(-1, 1, 800, 600)).toEqual([0, 0]);
    expect(ndcToCss(1, -1, 800, 600)).toEqual([800, 600]);
  });
});
