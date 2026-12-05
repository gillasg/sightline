/**
 * Zone table (verified). FAR/OSR come from our reading of the 2556 plan
 * clause text, never from the CPUD layer attributes (research/09 §2 found
 * attribute errors in other zones).
 */
import type { ZoneId } from '../contracts/site';

export interface ZoneRule {
  /** 2556 plan zone code (romanised). */
  code: 'Y10';
  /** Thai code as gazetted. */
  codeTh: 'ย.10';
  colour: 'brown';
  clause: 'ข้อ 17';
  far: 8;
  /** Open space ratio: ≥ 4% of total floor area. */
  osrPct: 4;
  /** Share of open space that must be permeable ground for planting. */
  permeablePct: 50;
}

export const Y10: ZoneRule = {
  code: 'Y10',
  codeTh: 'ย.10',
  colour: 'brown',
  clause: 'ข้อ 17',
  far: 8,
  osrPct: 4,
  permeablePct: 50,
};

export const PLAN_STATUS =
  'Bangkok Comprehensive Plan B.E. 2556 (2013) in force; no successor gazetted as of Dec 2026.';

export const PLAN_CITATION =
  'Ministerial Regulation enforcing the Bangkok Comprehensive Plan B.E. 2556, Royal Gazette vol. 130 part 41 ก, 16 May 2013.';

/** The 13 official Y.10 sub-zones (CPUD land-use plan layer, 2556). All share ข้อ 17.
 *  `area` is filled only where research/09 verified the location; blank otherwise. */
export const Y10_SUBZONES: { id: ZoneId; th: string; area: string }[] = [
  { id: 'Y10-1', th: 'ย.10-1', area: '' },
  { id: 'Y10-2', th: 'ย.10-2', area: 'Phaya Thai / Ari' },
  { id: 'Y10-3', th: 'ย.10-3', area: 'Victory Monument side' },
  { id: 'Y10-4', th: 'ย.10-4', area: 'Sukhumvit, Asok–Thong Lo north' },
  { id: 'Y10-5', th: 'ย.10-5', area: 'Lumphini side' },
  { id: 'Y10-6', th: 'ย.10-6', area: '' },
  { id: 'Y10-7', th: 'ย.10-7', area: 'Sukhumvit south, Soi 20–40' },
  { id: 'Y10-8', th: 'ย.10-8', area: 'Thong Lo–Ekkamai' },
  { id: 'Y10-9', th: 'ย.10-9', area: '' },
  { id: 'Y10-10', th: 'ย.10-10', area: '' },
  { id: 'Y10-11', th: 'ย.10-11', area: 'Sathorn / Rama III side' },
  { id: 'Y10-12', th: 'ย.10-12', area: '' },
  { id: 'Y10-13', th: 'ย.10-13', area: '' },
];

/** Thai-numeral sub-zone label (as in the CPUD layer) → ZoneId. */
export function zoneIdFromThai(label: string): ZoneId | null {
  const digits = label
    .replace(/[๐-๙]/g, (d) => String('๐๑๒๓๔๕๖๗๘๙'.indexOf(d)))
    .match(/10-(\d+)/);
  if (!digits) return null;
  const id = `Y10-${Number(digits[1])}` as ZoneId;
  return Y10_SUBZONES.some((z) => z.id === id) ? id : null;
}
