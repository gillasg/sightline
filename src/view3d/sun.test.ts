import { describe, expect, it } from 'vitest';
import { BANGKOK, compass16, computeSun, shadowLength, sunDirectionFrom, sunDirectionThree } from './sun';

// Independent NOAA solar-position spreadsheet values for Bangkok
// (13.7266 N, 100.5654 E) at 12:00 local (05:00Z), UTC+7.
//  2026-06-21: altitude 79.25°, azimuth 24.70° (N-based, clockwise)
//  2026-12-21: altitude 52.64°, azimuth 174.07°
// The June sun is north of the zenith, the December sun is south — the
// azimuth convention check matters more than the altitude.
const JUNE = new Date('2026-06-21T05:00:00Z');
const DECEMBER = new Date('2026-12-21T05:00:00Z');

function norm(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

describe('sun position (NOAA cross-check)', () => {
  it('matches NOAA on 21 June at 12:00 Bangkok (≈80°)', () => {
    const s = computeSun(JUNE);
    expect(s.aboveHorizon).toBe(true);
    expect(s.altitudeDeg).toBeCloseTo(79.25, 1);
    expect(s.altitudeDeg).toBeGreaterThan(78.5); // the "≈80°" call
    expect(norm(s.azimuthDeg)).toBeCloseTo(24.7, 1);
  });

  it('matches NOAA on 21 December at 12:00 Bangkok (≈53°)', () => {
    const s = computeSun(DECEMBER);
    expect(s.aboveHorizon).toBe(true);
    expect(s.altitudeDeg).toBeCloseTo(52.64, 1);
    expect(s.altitudeDeg).toBeGreaterThan(51.5); // the "≈53°" call
    expect(norm(s.azimuthDeg)).toBeCloseTo(174.07, 1);
  });

  it('places the December sun south and the June sun north', () => {
    // direction = [east, north, up]
    expect(computeSun(DECEMBER).direction[1]).toBeLessThan(-0.5);
    expect(computeSun(JUNE).direction[1]).toBeGreaterThan(0.1);
  });

  it('reports no direct sun below the horizon', () => {
    const midnight = computeSun(new Date('2026-06-21T17:30:00Z')); // 00:30 Bangkok
    expect(midnight.aboveHorizon).toBe(false);
    expect(midnight.direction[2]).toBeLessThan(0);
  });
});

describe('sun direction conventions', () => {
  it('maps north-based azimuth to WORLD east/north', () => {
    // az 0 = north, 90 = east, 180 = south, 270 = west
    const north = sunDirectionFrom(0, 0);
    expect(north[0]).toBeCloseTo(0, 10);
    expect(north[1]).toBeCloseTo(1, 10);
    expect(north[2]).toBeCloseTo(0, 10);

    const east = sunDirectionFrom(0, 90);
    expect(east[0]).toBeCloseTo(1, 10);
    expect(east[1]).toBeCloseTo(0, 10);
  });

  it('maps WORLD north to THREE −z', () => {
    const sun = computeSun(JUNE);
    const three = sunDirectionThree(sun);
    expect(three[0]).toBeCloseTo(sun.direction[0], 10);
    expect(three[1]).toBeCloseTo(sun.direction[2], 10);
    expect(three[2]).toBeCloseTo(-sun.direction[1], 10);
    expect(Math.hypot(...three)).toBeCloseTo(1, 9);
  });

  it('exposes the Bangkok coordinates used', () => {
    expect(BANGKOK.latitude).toBe(13.7266);
    expect(BANGKOK.longitude).toBe(100.5654);
  });
});

describe('compass16', () => {
  it('names the cardinal and ordinal winds', () => {
    expect(compass16(0)).toBe('N');
    expect(compass16(45)).toBe('NE');
    expect(compass16(90)).toBe('E');
    expect(compass16(135)).toBe('SE');
    expect(compass16(180)).toBe('S');
    expect(compass16(225)).toBe('SW');
    expect(compass16(270)).toBe('W');
    expect(compass16(315)).toBe('NW');
  });

  it('names the half-winds (every 22.5°)', () => {
    expect(compass16(22.5)).toBe('NNE');
    expect(compass16(67.5)).toBe('ENE');
    expect(compass16(112.5)).toBe('ESE');
    expect(compass16(157.5)).toBe('SSE');
    expect(compass16(202.5)).toBe('SSW');
    expect(compass16(247.5)).toBe('WSW');
    expect(compass16(292.5)).toBe('WNW');
    expect(compass16(337.5)).toBe('NNW');
  });

  it('wraps and normalises any azimuth', () => {
    expect(compass16(360)).toBe('N');
    expect(compass16(359)).toBe('N');
    expect(compass16(-90)).toBe('W');
    expect(compass16(720 + 180)).toBe('S');
  });
});

describe('shadowLength', () => {
  it('is h / tan(alt) for a raised sun', () => {
    expect(shadowLength(100, 45)).toBeCloseTo(100, 6);
    expect(shadowLength(100, 43)).toBeCloseTo(107.24, 2);
    expect(shadowLength(10, 30)).toBeCloseTo(10 / Math.tan((30 * Math.PI) / 180), 6);
  });

  it('tends to zero at the zenith', () => {
    expect(shadowLength(100, 90)).toBeCloseTo(0, 6);
  });

  it('returns null at or below the horizon', () => {
    expect(shadowLength(100, 0.5)).toBeNull();
    expect(shadowLength(100, 0)).toBeNull();
    expect(shadowLength(100, -10)).toBeNull();
  });

  it('returns null for non-finite inputs', () => {
    expect(shadowLength(Number.NaN, 45)).toBeNull();
    expect(shadowLength(100, Number.POSITIVE_INFINITY)).toBeNull();
  });
});
