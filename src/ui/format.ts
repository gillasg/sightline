/**
 * Display formatting only. The UI never converts law into numbers; it converts
 * metres² into the chosen unit and prints figures with their denominators.
 */
import type { AreaUnit, AreaSchedule, CheckRow, Use } from '../contracts/engine';
import { RAI_M2, SQ_WAH_M2, SQFT_M2 } from '../law/numbers';

export const AREA_UNIT_LABEL: Record<AreaUnit, string> = {
  m2: 'm²',
  sqwah: 'sq wah',
  sqft: 'sq ft',
};

/** sq wah is 4 m² by the brief (1 wah = 2 m). sq ft uses the exact international foot. */
export function convertArea(m2: number, unit: AreaUnit): number {
  if (unit === 'sqwah') return m2 / SQ_WAH_M2;
  if (unit === 'sqft') return m2 / SQFT_M2;
  return m2;
}

export function areaDecimals(unit: AreaUnit): number {
  return unit === 'sqwah' ? 1 : 0;
}

export function formatNumber(value: number, decimals = 0): string {
  if (!Number.isFinite(value)) return '—';
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}

/** Metres² in the current unit, e.g. "2,655 m²" / "663.8 sq wah" / "28,582 sq ft". */
export function formatArea(m2: number, unit: AreaUnit): string {
  if (!Number.isFinite(m2)) return '—';
  return `${formatNumber(convertArea(m2, unit), areaDecimals(unit))} ${AREA_UNIT_LABEL[unit]}`;
}

/** A value with its limit, the denominator written once, e.g. "17,412 / 17,600 m²". */
export function formatAreaPair(value: number, limit: number, unit: AreaUnit): string {
  return `${formatNumber(convertArea(value, unit), areaDecimals(unit))} / ${formatArea(limit, unit).replace(` ${AREA_UNIT_LABEL[unit]}`, '')} ${AREA_UNIT_LABEL[unit]}`;
}

export function formatLength(value: number, decimals = 1): string {
  return `${formatNumber(value, decimals)} m`;
}

export function formatLengthPair(value: number, limit: number, decimals = 1): string {
  return `${formatNumber(value, decimals)} / ${formatNumber(limit, decimals)} m`;
}

export function formatPercent(value: number, decimals = 1): string {
  return `${formatNumber(value, decimals)}%`;
}

export function formatFar(value: number): string {
  return formatNumber(value, 2);
}

/** A signed change, e.g. "+10,576 m²" / "−6,373 m²". */
export function formatAreaDelta(deltaM2: number, unit: AreaUnit): string {
  const sign = deltaM2 < 0 ? '−' : deltaM2 > 0 ? '+' : '';
  return `${sign}${formatArea(Math.abs(deltaM2), unit)}`;
}

export function formatRatioDelta(deltaPct: number): string {
  const sign = deltaPct < 0 ? '−' : deltaPct > 0 ? '+' : '';
  return `${sign}${formatNumber(Math.abs(deltaPct), 1)}%`;
}

/** 884 min → "14:44" (Bangkok local clock). */
export function formatClock(minutes: number): string {
  const bounded = ((Math.round(minutes) % 1440) + 1440) % 1440;
  const h = Math.floor(bounded / 60);
  const m = bounded % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function todayBangkok(): string {
  return new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10);
}

/** Bangkok local date (YYYY-MM-DD) + minutes after midnight → Date (UTC+7, no DST). */
export function bangkokDate(date: string, minutes: number): Date {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d, 0, 0) + (minutes - 7 * 60) * 60_000);
}

/** Daylight study window: 08:00 to 17:00 Bangkok time. */
export const SUN_MIN_MINUTES = 8 * 60;
export const SUN_MAX_MINUTES = 17 * 60;

const CHECK_UNIT: Record<CheckRow['unit'], string> = {
  m2: '',
  m: ' m',
  ratio: '',
  '%': '%',
  spaces: ' spaces',
  count: '',
  '': '',
};

const CHECK_DECIMALS: Record<CheckRow['unit'], number> = {
  m2: 0,
  m: 1,
  ratio: 2,
  '%': 1,
  spaces: 0,
  count: 0,
  '': 0,
};

export const OP_LABEL: Record<CheckRow['op'], string> = {
  '<=': '≤',
  '>=': '≥',
  '<': '<',
  '>': '>',
  '=': '=',
  '': '',
};

/** "17,412 / 17,600 m²" — the pair form used in dense rows and tests. */
export function formatCheckPair(row: CheckRow, areaUnit: AreaUnit): string {
  if (row.measured == null || row.limit == null) return row.text;
  if (row.unit === 'm2') {
    return formatAreaPair(row.measured, row.limit, areaUnit);
  }
  const decimals = CHECK_DECIMALS[row.unit];
  return `${formatNumber(row.measured, decimals)} / ${formatNumber(row.limit, decimals)}${CHECK_UNIT[row.unit]}`;
}

/** "17,412 ≤ 17,600 m²" — measured, operator and limit with one unit. */
export function formatCheckComparison(row: CheckRow, areaUnit: AreaUnit): string {
  if (row.measured == null || row.limit == null) return '';
  const op = OP_LABEL[row.op] || '/';
  if (row.unit === 'm2') {
    return `${formatNumber(convertArea(row.measured, areaUnit), areaDecimals(areaUnit))} ${op} ${formatArea(row.limit, areaUnit)}`;
  }
  const decimals = CHECK_DECIMALS[row.unit];
  return `${formatNumber(row.measured, decimals)} ${op} ${formatNumber(row.limit, decimals)}${CHECK_UNIT[row.unit]}`;
}

export function formatCheckStatus(status: CheckRow['status']): string {
  if (status === 'pass') return 'PASS';
  if (status === 'fail') return 'FAIL';
  if (status === 'info') return 'INFO';
  return 'N/A';
}

export const USE_LABEL: Record<Use, string> = {
  residential: 'Residential',
  hotel: 'Hotel rooms',
  office: 'Office',
  retail: 'Retail',
  lobby: 'Lobby',
  parking: 'Parking',
  plant: 'Plant',
};

export const USE_ORDER: Use[] = ['residential', 'hotel', 'office', 'retail', 'lobby', 'parking', 'plant'];

export function formatUnits(units: number, label: string): string {
  return `${formatNumber(units)} ${label}`;
}

export function formatVolume(m3: number): string {
  return `${formatNumber(m3, m3 > 0 && m3 < 10 ? 1 : 0)} m³`;
}

/** Rai is a useful secondary line for a Bangkok plot; 1 rai = 1,600 m². */
export function formatRai(m2: number): string {
  return `${formatNumber(m2 / RAI_M2, 2)} rai`;
}

/**
 * Thai land units: 1 rai = 4 ngan = 400 sq wah = 1,600 m²; 1 ngan = 400 m²;
 * 1 sq wah = 4 m². Sq wah rounded to the nearest whole, e.g. "1 rai 2 ngan 85 sq wah".
 */
export function formatRaiNganWah(m2: number): string {
  let wah = Math.round(m2 / SQ_WAH_M2);
  const rai = Math.floor(wah / 400);
  wah -= rai * 400;
  const ngan = Math.floor(wah / 100);
  wah -= ngan * 100;
  const parts: string[] = [];
  if (rai) parts.push(`${formatNumber(rai)} rai`);
  if (ngan) parts.push(`${ngan} ngan`);
  if (wah || parts.length === 0) parts.push(`${wah} sq wah`);
  return parts.join(' ');
}

export interface SplitSegment {
  use: Use;
  label: string;
  m2: number;
  share: number;
}

/** The GFA split used by the small stacked bar, in a stable order. */
export function gfaSplit(schedule: AreaSchedule): SplitSegment[] {
  const map = schedule.gfaByUse;
  const total = Math.max(schedule.gfaTotal, 1);
  return USE_ORDER.flatMap((use) => {
    const m2 = map[use] ?? 0;
    if (m2 <= 0) return [];
    return [{ use, label: USE_LABEL[use], m2, share: (m2 / total) * 100 }];
  });
}

export interface ScheduleLine {
  label: string;
  value: string;
  detail?: string;
}

/** Area schedule rows, honouring the unit toggle. */
export function scheduleLines(
  schedule: AreaSchedule,
  plotAreaM2: number,
  unit: AreaUnit,
): ScheduleLine[] {
  const lines: ScheduleLine[] = [
    { label: 'GFA by use', value: formatArea(schedule.gfaTotal, unit), detail: `FAR ${formatFar(schedule.far)}` },
  ];
  for (const segment of gfaSplit(schedule)) {
    lines.push({
      label: `· ${segment.label}`,
      value: formatArea(segment.m2, unit),
      detail: `${formatPercent(segment.share, 0)} of GFA`,
    });
  }
  lines.push(
    { label: 'Parking', value: `${formatNumber(schedule.parkingProvided)} / ${formatNumber(schedule.parkingRequired)} spaces`, detail: `${formatNumber(schedule.accessibleBays)} accessible` },
    { label: 'Parking area', value: formatArea(schedule.parkingAreaM2, unit) },
    { label: 'Net saleable', value: formatAreaPair(schedule.netM2, schedule.gfaTotal, unit), detail: `${formatPercent(schedule.efficiencyPct, 0)} efficiency` },
    { label: 'Units', value: formatUnits(schedule.units, schedule.unitsLabel) },
    { label: 'Open space', value: formatAreaPair(schedule.openSpaceM2, plotAreaM2, unit), detail: 'of plot' },
    { label: 'Permeable', value: formatAreaPair(schedule.permeableM2, schedule.openSpaceM2, unit), detail: 'of open space' },
    { label: 'EIA usable', value: formatArea(schedule.eiaUsableM2, unit) },
    { label: 'Rain tank', value: formatVolume(schedule.rainTankM3), detail: 'for the chosen bonus' },
  );
  return lines;
}

/** Location-neutral display title for concept strategies (applies to fixtures and live solves). */
export function displayConceptName(name: string): string {
  return name.replace(/^Sukhumvit\s+Tower$/i, 'Max-Yield Tower');
}

/** Short labels for the compare table and concept switcher chips. */
export function shortConceptName(name: string): string {
  return displayConceptName(name)
    .replace(/^Low-Rise\s+/i, '')
    .replace(/^Slim Point Tower$/i, 'Slim Tower')
    .replace(/^Compact Low-Rise Block$/i, 'Compact Block')
    .replace(/^Courtyard (Mid-Rise|Retail)$/i, 'Courtyard')
    .replace(/\s+/g, ' ')
    .trim();
}

const THAI_DIGITS = '๐๑๒๓๔๕๖๗๘๙';
/**
 * Plain-English display of engine / checker text: Thai clause marks become §
 * and Thai numerals become Arabic. Full Thai statutory text stays in the
 * Rules drawer and on the print sheet.
 */
export function plain(text: string): string {
  return text
    // internal research references ("(open question #29)", "(#14)") never reach the UI
    .replace(/\s*\((?:open question\s*)?#\d+\)/gi, '')
    .replace(/\s*#\d+\b/g, '')
    .replace(/ข้อ\s*/g, '§')
    .replace(/[๐-๙]/g, (d) => String(THAI_DIGITS.indexOf(d)));
}

/** "Sukhumvit Soi 22 (Soi Sai Nam Thip)" → "Soi 22" for tight headers. */
export function shortRoad(label: string): string {
  return label.replace(/\s*\(.*\)\s*$/, '').replace(/^Sukhumvit\s+/i, '').trim();
}

/** "Y10-7" → "Y.10-7". */
export function zoneDisplay(id: string | null | undefined): string {
  if (!id) return 'Y.10';
  return id.replace(/^Y\.?10/, 'Y.10');
}
