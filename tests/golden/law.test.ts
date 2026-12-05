import { describe, it, expect } from 'vitest';
import {
  parkingRequired, accessibleBays, hotelParking, restaurantParkingMr7, restaurantParkingOrd,
  useTest, buildingSpacingM, roadSetback, rainTankM3, farCapM2, sideRearInsetM, isHighriseOrVeryLarge,
} from '../../src/law';
import { zoneIdFromThai } from '../../src/law/zones';

describe('golden G1–G2, G6 (law functions)', () => {
  it('FAR caps and tanks', () => {
    expect(farCapM2(2750, 8, 0).total).toBe(22000);
    expect(farCapM2(2750, 8, 5).total).toBeCloseTo(23100, 6);
    expect(farCapM2(2750, 8, 25).total).toBeCloseTo(26400, 6);
    expect(rainTankM3(5, 2750)).toBeCloseTo(55, 9);
    expect(rainTankM3(20, 2750)).toBeCloseTo(220, 9);
  });
  it('road setbacks', () => {
    expect(roadSetback(11)).toMatchObject({ datum: 'row', distanceM: 1.1 });
    expect(roadSetback(8)).toMatchObject({ datum: 'centreline', distanceM: 6 });
    expect(roadSetback(5)).toMatchObject({ datum: 'centreline', distanceM: 3 });
    expect(roadSetback(24)).toMatchObject({ datum: 'row', distanceM: 2 });
    expect(roadSetback(20)).toMatchObject({ datum: 'row', distanceM: 2 });
    expect(roadSetback(10)).toMatchObject({ datum: 'row', distanceM: 1 });
  });
  it('side/rear insets', () => {
    expect(sideRearInsetM(9, 22.5)).toBe(2);
    expect(sideRearInsetM(9.01, 22.5)).toBe(3);
    expect(sideRearInsetM(9, 12)).toBe(2);
  });
  it('regime boundaries are strict', () => {
    expect(isHighriseOrVeryLarge(22.99, 9999)).toBe(false);
    expect(isHighriseOrVeryLarge(23, 100)).toBe(true);
    expect(isHighriseOrVeryLarge(10, 10000)).toBe(true);
  });
  it('parking', () => {
    const base = { units: 0, avgUnitM2: 35, rooms: 0, useArea: {} };
    expect(parkingRequired({ ...base, type: 'condo', baseGfa: 20000, heightM: 49.5 }).required).toBe(167);
    expect(parkingRequired({ ...base, type: 'condo', baseGfa: 20000, heightM: 49.5, units: 200, avgUnitM2: 65 }).required).toBe(200);
    expect(parkingRequired({ ...base, type: 'office', baseGfa: 15000, heightM: 40, useArea: { office: 12000 } }).required).toBe(200);
    expect(parkingRequired({ ...base, type: 'retail', baseGfa: 6000, heightM: 20, useArea: { retail: 4000 } }).required).toBe(200);
    expect(parkingRequired({ ...base, type: 'retail', baseGfa: 250, heightM: 4.5, useArea: { retail: 250 } }).required).toBe(0);
    expect(hotelParking(80)).toBe(20);
    expect(hotelParking(150)).toBe(29);
    expect([25, 26, 167, 200, 250, 251, 300].map(accessibleBays)).toEqual([1, 2, 6, 6, 6, 7, 7]);
    expect(restaurantParkingMr7(900)).toBe(55);
    expect(restaurantParkingOrd(190)).toBe(12);
  });
  it('use tests', () => {
    expect(useTest('hotel', 120, 11, 50, 600).ok).toBe(false);
    const r = useTest('retail', 6000, 11, 50, 600);
    expect(r.ok).toBe(false);
    expect(r.cap).toBe(5000);
    expect(useTest('retail', 6000, 11, 50, 450).ok).toBe(true);
    expect(useTest('office', 12000, 12, 10, null).ok).toBe(false);
    expect(useTest('condo', 99999, 4, 5, null).ok).toBe(true);
  });
  it('building spacing', () => {
    expect(buildingSpacingM(22.5, 22.5)).toBe(6);
    expect(buildingSpacingM(8, 8)).toBe(4);
    expect(buildingSpacingM(8, 20)).toBe(5);
  });
  it('zone labels', () => {
    expect(zoneIdFromThai('ย.๑๐-๗')).toBe('Y10-7');
    expect(zoneIdFromThai('ย.๑๐-๑๓')).toBe('Y10-13');
    expect(zoneIdFromThai('ย.๙-๔')).toBe(null);
  });
});
