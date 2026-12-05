/**
 * Legal numbers and pure legal functions (verified from primary texts; see
 * research/01, 05, 06, 07, 08 and sources/SOURCES.md).
 *
 * Shared by src/engine (to build geometry) and src/checker (to judge it).
 * Pure data + arithmetic only: no geometry library imports here.
 */
import type { BuildingType, Use } from '../contracts/engine';

// ---------------------------------------------------------------------------
// Regime thresholds (BMA Ord. 2544 ข้อ 5 definitions; MR 33)
// ---------------------------------------------------------------------------
/** High-rise: height ≥ 23 m (ground to roof deck). Ordinary regime is strictly < 23 m. */
export const HIGHRISE_HEIGHT_M = 23;
/** Very large: total floor area ≥ 10,000 m² in one building. Ordinary is strictly < 10,000. */
export const VERY_LARGE_GFA_M2 = 10000;
/** Large building: > 2,000 m², or ≥ 15 m and > 1,000 m² (parking trigger Ord. 83(16)). */
export function isLargeBuilding(gfa: number, heightM: number): boolean {
  return gfa > 2000 || (heightM >= 15 && gfa > 1000);
}
export function isHighriseOrVeryLarge(heightM: number, gfa: number): boolean {
  return heightM >= HIGHRISE_HEIGHT_M || gfa >= VERY_LARGE_GFA_M2;
}

// ---------------------------------------------------------------------------
// MR 33 (as amended by MR 50 / MR 69)
// ---------------------------------------------------------------------------
export const MR33 = {
  /** ข้อ 2: frontage ≥ 12 m on a public road with ROW ≥ 10 m (≥ 18 m if GFA > 30,000 m²). */
  accessFrontageM: 12,
  accessRowM: 10,
  accessRowLargeM: 18,
  accessLargeGfaM2: 30000,
  /** ข้อ 3: clear road ≥ 6 m around the building. */
  fireRoadM: 6,
  /** ข้อ 4: outermost extent ≥ 6 m from neighbours' land and public road, above or below ground. */
  clearanceM: 6,
  /** ข้อ 6: residential high-rise / very large: open space ≥ 30% of plot. */
  residentialOpenSpacePct: 30,
  /** ข้อ 29: roof deck clear square ≥ 10 × 10 m. */
  roofDeckM: 10,
  /** ข้อ 29/1: fire truck 3 × 10 m; ambulance 2.4 × 7 m, headroom 2.85 m, ≤ 60 m walk. */
  fireTruckPad: [3, 10] as const,
  ambulancePad: [2.4, 7] as const,
  ambulanceHeadroomM: 2.85,
  ambulanceWalkM: 60,
} as const;

/** Road-access requirement for a high-rise / very large building (MR 33 ข้อ 2). */
export function highriseAccessRowM(gfa: number): number {
  return gfa > MR33.accessLargeGfaM2 ? MR33.accessRowLargeM : MR33.accessRowM;
}

// ---------------------------------------------------------------------------
// Road setback (BMA Ord. 2544 ข้อ 50 = MR 55 ข้อ 41)
// ---------------------------------------------------------------------------
export interface RoadSetback {
  /** What the distance is measured from. */
  datum: 'centreline' | 'row';
  distanceM: number;
  text: string;
}
/**
 * Setback for buildings > 2 storeys or > 8 m (or large buildings). The tool's
 * building types are always in scope. `rowWidth` = planned ROW where widening applies.
 */
export function roadSetback(rowWidth: number): RoadSetback {
  if (rowWidth < 6) return { datum: 'centreline', distanceM: 3, text: '3 m from road centreline (ROW < 6 m)' };
  if (rowWidth < 10) return { datum: 'centreline', distanceM: 6, text: '6 m from road centreline (ROW < 10 m)' };
  if (rowWidth <= 20) {
    const d = rowWidth / 10;
    return { datum: 'row', distanceM: d, text: `${fmt(d)} m from ROW line (1/10 of ${fmt(rowWidth)} m)` };
  }
  return { datum: 'row', distanceM: 2, text: '2 m from ROW line (ROW > 20 m)' };
}

// ---------------------------------------------------------------------------
// Neighbour distances (Ord. 54–55; MR 55 ข้อ 50)
// ---------------------------------------------------------------------------
/** Wall with openings to boundary: 2 m up to 9 m height, 3 m above 9 m (Ord. 54). */
export function openingInsetM(zTop: number): number {
  return zTop > 9 ? 3 : 2;
}
/** Clear space around a building: 1 m if height ≤ 15 m, 2 m above (Ord. 55). */
export function clearSpaceM(buildingHeightM: number): number {
  return buildingHeightM > 15 ? 2 : 1;
}
/**
 * Side/rear inset applied to a floor band whose top is zTop, for a building
 * of total height H, assuming walls with openings (tool default).
 */
export function sideRearInsetM(zTop: number, buildingHeightM: number): number {
  return Math.max(openingInsetM(zTop), clearSpaceM(buildingHeightM));
}

/** MR 55 ข้อ 48: spacing between two buildings < 23 m on the same plot, both walls with openings. */
export function buildingSpacingM(h1: number, h2: number): number {
  const lo = Math.min(h1, h2);
  const hi = Math.max(h1, h2);
  let mr55: number;
  if (hi <= 9) mr55 = 4;
  else if (lo <= 9) mr55 = 5;
  else mr55 = 6;
  // Ord. 55: each building's clear space can't be shared.
  const ord55 = clearSpaceM(h1) + clearSpaceM(h2);
  return Math.max(mr55, ord55);
}
/** Between two high-rises: one shared 6 m fire road (open question #26). */
export const HIGHRISE_SPACING_M = 6;

// ---------------------------------------------------------------------------
// Height plane (Ord. 49 / MR 55 ข้อ 44): height ≤ 2 × distance to far side of road
// ---------------------------------------------------------------------------
export const HEIGHT_PLANE_RATIO = 2;
/** MR 55 ข้อ 45–46: on a corner the frontage along the narrower road is ≤ 60 m. */
export const CORNER_NARROW_FRONTAGE_MAX_M = 60;
/** MR 55 ข้อ 45: two roads ≤ 60 m apart → use the wider road. */
export const TWO_ROADS_MAX_GAP_M = 60;

// ---------------------------------------------------------------------------
// Open space (Ord. 52; MR 55 ข้อ 33; MR 33 ข้อ 6) and zoning OSR (ข้อ 17)
// ---------------------------------------------------------------------------
export function isResidential(t: BuildingType): boolean {
  return t === 'condo';
}
/** Building-control open space, % of plot land (Ord. 52(1)/(2)). */
export function bcOpenSpacePct(t: BuildingType): number {
  return isResidential(t) ? 30 : 10;
}
/**
 * Required open space, m² = max(OSR × total floor area, building-control % × plot,
 * MR 55 ข้อ 33 % × largest floor plate).
 */
export function requiredOpenSpaceM2(
  t: BuildingType,
  plotM2: number,
  totalGfa: number,
  largestFloorM2: number,
  osrPct = 4,
): { required: number; osr: number; bcLand: number; bcFloor: number } {
  const osr = (osrPct / 100) * totalGfa;
  const pct = bcOpenSpacePct(t) / 100;
  const bcLand = pct * plotM2;
  const bcFloor = pct * largestFloorM2;
  return { required: Math.max(osr, bcLand, bcFloor), osr, bcLand, bcFloor };
}
/** Rear walkway ≥ 2 m for commercial and public buildings (Ord. 52(7)). */
export function needsRearWalkway(t: BuildingType): boolean {
  return t !== 'condo';
}
export const REAR_WALKWAY_M = 2;

// ---------------------------------------------------------------------------
// FAR bonus: rainwater retention (Plan ข้อ 55), total cap 20% (ข้อ 57)
// ---------------------------------------------------------------------------
export const BONUS_CAP_PCT = 20;
/**
 * ข้อ 55: ≥ 1 m³ per 50 m² of land → +5%; more retention → proportionally more, ≤ 20%.
 * Tank volume needed for a bonus of b% = (b / 5) × plot / 50.
 */
export function rainTankM3(bonusPct: number, plotM2: number): number {
  const b = clamp(bonusPct, 0, BONUS_CAP_PCT);
  return b <= 0 ? 0 : (b / 5) * (plotM2 / 50);
}
export function farCapM2(plotM2: number, far: number, bonusPct: number) {
  const b = clamp(bonusPct, 0, BONUS_CAP_PCT);
  const base = plotM2 * far;
  const bonusM2 = (base * b) / 100;
  return { base, bonusPct: b, bonusM2, total: base + bonusM2 };
}

// ---------------------------------------------------------------------------
// Floor-to-floor minimums (MR 55 ข้อ 22)
// ---------------------------------------------------------------------------
export const MIN_FLOOR_M: Record<Use, number> = {
  residential: 2.6,
  hotel: 2.6,
  office: 3.0,
  retail: 3.5,
  lobby: 3.0,
  parking: 2.4, // ≥ 2.10 m clear + structure; tool default 3.0
  plant: 2.4,
};
export const SHOPHOUSE_GROUND_MIN_M = 3.5;
export const SHOPHOUSE_UPPER_MIN_M = 3.0;

// ---------------------------------------------------------------------------
// Parking (Ord. 2544 ข้อ 83–85 vs MR 7 ข้อ 3(1)); larger wins
// ---------------------------------------------------------------------------
export interface ParkingDemandInput {
  type: BuildingType;
  /** Total floor area used for the 1-per-120 m² base (with or without parking per #18). */
  baseGfa: number;
  heightM: number;
  /** Floor area by use. */
  useArea: Partial<Record<Use, number>>;
  /** Condo units and their average size. */
  units: number;
  avgUnitM2: number;
  /** Hotel rooms. */
  rooms: number;
}
export interface ParkingDemand {
  required: number;
  byLargeBuilding: number;
  byUse: number;
  basis: string;
}
export function parkingRequired(p: ParkingDemandInput): ParkingDemand {
  let byUse = 0;
  let basis = '';
  const area = (u: Use) => p.useArea[u] ?? 0;
  switch (p.type) {
    case 'condo':
      // Ord. 83(3)/84(3): 1 per unit, only for condos whose units are ≥ 60 m².
      byUse = p.avgUnitM2 >= 60 ? p.units : 0;
      basis = p.avgUnitM2 >= 60 ? '1 per unit (units ≥ 60 m², Ord. 84(3))' : 'units < 60 m²: per-unit rule n/a';
      break;
    case 'office': {
      // Ord. 83: work-room ≥ 300 m²; 84(6): 1 per 60 m² of building area.
      const a = area('office');
      byUse = a >= 300 ? Math.ceil(a / 60) : 0;
      basis = '1 per 60 m² office (Ord. 84(6))';
      break;
    }
    case 'retail': {
      // Ord. 83: sales ≥ 300 m²; 84(5): 1 per 20 m² of building area (department store).
      const a = area('retail');
      byUse = a >= 300 ? Math.ceil(a / 20) : 0;
      basis = '1 per 20 m² retail (Ord. 84(5))';
      break;
    }
    case 'hotel': {
      // Ord. 84(2): 10 for first 30 rooms, then 1 per 5 rooms up to 100; beyond 100, 1 per 10.
      byUse = hotelParking(p.rooms);
      basis = 'hotel rooms (Ord. 84(2))';
      break;
    }
  }
  const large = isLargeBuilding(p.baseGfa, p.heightM);
  const byLargeBuilding = large ? Math.ceil(p.baseGfa / 120) : 0;
  const required = Math.max(byUse, byLargeBuilding);
  return {
    required,
    byLargeBuilding,
    byUse,
    basis: byLargeBuilding >= byUse && large ? '1 per 120 m² (large building, Ord. 84(16))' : basis,
  };
}
export function hotelParking(rooms: number): number {
  if (rooms <= 0) return 0;
  const first = 10;
  const to100 = Math.ceil(Math.max(0, Math.min(rooms, 100) - 30) / 5);
  const over = Math.ceil(Math.max(0, rooms - 100) / 10);
  return first + to100 + over;
}
/**
 * Shophouse row (Ord. 84(11)): ≥ 1 space per unit; a unit over 240 m² needs 1 per 120 m².
 * A row that is a large building also meets max(1 per 120 m², per-use) (84(16)).
 */
export function shophouseParking(units: number, unitAreas: number[], gfa: number, heightM: number): number {
  let byUse = 0;
  for (let i = 0; i < units; i++) {
    const a = unitAreas[i] ?? 0;
    byUse += a > 240 ? Math.ceil(a / 120) : 1;
  }
  const large = isLargeBuilding(gfa, heightM) ? Math.ceil(gfa / 120) : 0;
  return Math.max(byUse, large);
}
/** MR 7 ข้อ 3(1) restaurant: ≤ 750 m² → 1/15 m²; excess → 1/30 m². */
export function restaurantParkingMr7(tableM2: number): number {
  if (tableM2 <= 0) return 0;
  return Math.ceil(Math.min(tableM2, 750) / 15) + Math.ceil(Math.max(0, tableM2 - 750) / 30);
}
/** Ord. 84(4) restaurant: 10 for first 150 m² of table area, then 1 per 20 m². */
export function restaurantParkingOrd(tableM2: number): number {
  if (tableM2 < 150) return 0;
  return 10 + Math.ceil((tableM2 - 150) / 20);
}
/** Accessible bays within the total (MR 2548 as amended 2564, ข้อ 12). */
export function accessibleBays(total: number): number {
  if (total <= 0) return 0;
  if (total <= 25) return 1;
  if (total <= 50) return 2;
  if (total <= 75) return 3;
  if (total <= 100) return 4;
  if (total <= 150) return 5;
  if (total <= 200) return 6;
  const extra = total - 200;
  return 6 + Math.floor(extra / 100) + (extra % 100 > 50 ? 1 : 0);
}
/** Bay and aisle (Ord. 86, 88). */
export const PARKING_BAY = { w: 2.4, d: 5.0, aisle: 6.0 } as const;

// ---------------------------------------------------------------------------
// Hotel MR 2566: rooms ≥ 6 m² (1 guest) / 8 m² (2 guests), room height ≥ 2.60 m
// ---------------------------------------------------------------------------
export const HOTEL_ROOM_MIN_M2 = { single: 6, double: 8 } as const;

// ---------------------------------------------------------------------------
// Shophouse (Ord. / MR 55; research/07 §1.2)
// ---------------------------------------------------------------------------
export const SHOPHOUSE = {
  minUnitWidthM: 4,
  maxDepthM: 24,
  lightCourtDepthM: 16, // light court needed if deeper than 16 m
  maxUnitsPerRow: 10,
  maxRowLengthM: 40,
  rearSpaceM: 3,
  rowGapM: 4,
} as const;

// ---------------------------------------------------------------------------
// Zoning use tests (Plan ข้อ 17 + ข้อ 36), station distance (ข้อ 37)
// ---------------------------------------------------------------------------
export const STATION_RADIUS_M = 500;
export interface UseTest {
  ok: boolean;
  /** Road class needed (m) or null when no test applies at this size. */
  needRowM: number | null;
  /** Largest size that passes on this road with no station, m² or rooms. */
  cap: number | null;
  capUnit: 'm2' | 'rooms' | null;
  text: string;
}
/**
 * ข้อ 17 tests for Y.10. `size` = business floor area (m²) or rooms (hotel).
 * `rowM` = ROW of the qualifying road; `frontageM` = plot side on it (ข้อ 36);
 * `stationM` = distance to the nearest station point.
 */
export function useTest(
  t: BuildingType,
  size: number,
  rowM: number,
  frontageM: number,
  stationM: number | null,
): UseTest {
  const nearStation = stationM !== null && stationM <= STATION_RADIUS_M;
  const roadOk = (cls: number) => rowM >= cls && frontageM >= Math.max(12, cls);
  switch (t) {
    case 'condo':
      return { ok: true, needRowM: null, cap: null, capUnit: null, text: 'Condo: no size cap in Y.10 (ข้อ 17)' };
    case 'hotel': {
      if (size <= 80) return { ok: true, needRowM: null, cap: 80, capUnit: 'rooms', text: 'Hotel ≤ 80 rooms: allowed' };
      const ok = roadOk(12) || nearStation;
      return { ok, needRowM: 12, cap: ok ? null : 80, capUnit: 'rooms', text: ok ? 'Hotel > 80 rooms: road ≥ 12 m or ≤ 500 m to station — met' : 'Hotel > 80 rooms needs road ≥ 12 m or ≤ 500 m to a station (ข้อ 17(8))' };
    }
    case 'office': {
      if (size <= 10000) return { ok: true, needRowM: null, cap: 10000, capUnit: 'm2', text: 'Office ≤ 10,000 m²: allowed' };
      const ok = roadOk(12) || nearStation;
      return { ok, needRowM: 12, cap: ok ? null : 10000, capUnit: 'm2', text: ok ? 'Office > 10,000 m²: road ≥ 12 m or station — met' : 'Office > 10,000 m² needs road ≥ 12 m or ≤ 500 m to a station (ข้อ 17(10))' };
    }
    case 'retail': {
      if (size <= 5000) return { ok: true, needRowM: null, cap: 5000, capUnit: 'm2', text: 'Commercial ≤ 5,000 m²: allowed' };
      if (size <= 10000) {
        const ok = roadOk(12) || nearStation;
        return { ok, needRowM: 12, cap: ok ? 10000 : 5000, capUnit: 'm2', text: ok ? 'Commercial 5,000–10,000 m²: road ≥ 12 m or station — met' : 'Commercial > 5,000 m² needs road ≥ 12 m or ≤ 500 m to a station (ข้อ 17(9))' };
      }
      const ok = roadOk(16) || nearStation;
      const cap = ok ? null : roadOk(12) ? 10000 : 5000;
      return { ok, needRowM: 16, cap, capUnit: 'm2', text: ok ? 'Commercial > 10,000 m²: road ≥ 16 m or station — met' : 'Commercial > 10,000 m² needs road ≥ 16 m or ≤ 500 m to a station (ข้อ 17(9))' };
    }
  }
}

// ---------------------------------------------------------------------------
// EIA (MoNRE 2566 annex) — info only
// ---------------------------------------------------------------------------
export function eiaFlags(t: BuildingType, units: number, usableM2: number, highriseOrVL: boolean): string[] {
  const out: string[] = [];
  if (t === 'condo' && (units >= 80 || usableM2 >= 4000)) out.push('EIA item 31: condo ≥ 80 units or ≥ 4,000 m² usable');
  if (t === 'hotel' && (units >= 80 || usableM2 >= 4000)) out.push('EIA item 30: hotel ≥ 80 rooms or ≥ 4,000 m²');
  if (t === 'retail' && highriseOrVL) out.push('EIA item 27.2: high-rise / very large retail building');
  if (t === 'office' && highriseOrVL) out.push('EIA item 27.3: high-rise / very large private office');
  return out;
}

// ---------------------------------------------------------------------------
// Units
// ---------------------------------------------------------------------------
export const SQ_WAH_M2 = 4;
export const RAI_M2 = 1600;
export const NGAN_M2 = 400;
export const SQFT_M2 = 0.09290304;

export function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}
function fmt(v: number): string {
  return Number.isInteger(v) ? String(v) : v.toFixed(2).replace(/0$/, '');
}
