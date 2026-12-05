import { describe, it, expect } from 'vitest';
import { lonLatToUtm, utmToLonLat, lonLatToWorld, worldToLonLat } from './frame';

describe('UTM 47N frame', () => {
  it('round-trips Soi 22 to sub-millimetre', () => {
    const [x, y] = lonLatToWorld(100.5654, 13.7266);
    const [lon, lat] = worldToLonLat(x, y);
    expect(Math.abs(lon - 100.5654)).toBeLessThan(1e-9);
    expect(Math.abs(lat - 13.7266)).toBeLessThan(1e-9);
    expect(Math.abs(x)).toBeLessThan(6000);
    expect(Math.abs(y)).toBeLessThan(6000);
  });
  it('central meridian maps to 500 km easting', () => {
    const [E] = lonLatToUtm(99, 13.7);
    expect(E).toBeCloseTo(500000, 3);
    const [lon] = utmToLonLat(500000, 1515000);
    expect(lon).toBeCloseTo(99, 9);
  });
});
