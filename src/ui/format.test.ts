import { describe, expect, it } from 'vitest';
import type { AreaSchedule, CheckRow } from '../contracts/engine';
import {
  convertArea,
  formatArea,
  formatAreaDelta,
  formatAreaPair,
  formatCheckComparison,
  formatCheckPair,
  formatClock,
  formatNumber,
  formatRai,
  formatRaiNganWah,
  gfaSplit,
  scheduleLines,
} from './format';

function row(overrides: Partial<CheckRow>): CheckRow {
  return {
    ruleId: 'far',
    status: 'pass',
    measured: null,
    limit: null,
    unit: 'm2',
    op: '<=',
    text: '',
    pins: [],
    ...overrides,
  };
}

describe('area units', () => {
  it('converts m² to sq wah and sq ft', () => {
    expect(convertArea(400, 'm2')).toBe(400);
    expect(convertArea(400, 'sqwah')).toBe(100);
    expect(convertArea(400, 'sqft')).toBeCloseTo(4305.564, 3);
  });

  it('formats every area with thousands separators and its unit', () => {
    expect(formatNumber(17412.4)).toBe('17,412');
    expect(formatNumber(1234.567, 2)).toBe('1,234.57');
    expect(formatArea(2655.369, 'm2')).toBe('2,655 m²');
    expect(formatArea(2655.369, 'sqwah')).toBe('663.8 sq wah');
    expect(formatArea(2655.369, 'sqft')).toBe('28,582 sq ft');
    expect(formatRai(2655.369)).toBe('1.66 rai');
  });

  it('keeps the denominator and writes the unit once', () => {
    expect(formatAreaPair(17412, 17600, 'm2')).toBe('17,412 / 17,600 m²');
    expect(formatAreaPair(17412, 17600, 'sqwah')).toBe('4,353.0 / 4,400.0 sq wah');
    expect(formatAreaDelta(-6372.885, 'm2')).toBe('−6,373 m²');
    expect(formatAreaDelta(10575.9, 'm2')).toBe('+10,576 m²');
  });
});

describe('checklist rows', () => {
  it('formats measured / limit with the operator and unit', () => {
    expect(formatCheckComparison(row({ measured: 17412.3, limit: 17600 }), 'm2')).toBe('17,412 ≤ 17,600 m²');
    expect(formatCheckComparison(row({ measured: 6.2, limit: 1.1, unit: 'm', op: '>=' }), 'm2')).toBe('6.2 ≥ 1.1 m');
    expect(formatCheckComparison(row({ measured: 83, limit: 83, unit: 'spaces', op: '=' }), 'm2')).toBe('83 = 83 spaces');
    expect(formatCheckComparison(row({ measured: 40, limit: 50, unit: '%', op: '>=' }), 'm2')).toBe('40.0 ≥ 50.0%');
    expect(formatCheckComparison(row({ measured: 3.75, limit: 8, unit: 'ratio', op: '<=' }), 'm2')).toBe('3.75 ≤ 8.00');
    expect(formatCheckComparison(row({}), 'm2')).toBe('');
  });

  it('renders the pair form used in dense lists', () => {
    expect(formatCheckPair(row({ measured: 17412.3, limit: 17600 }), 'm2')).toBe('17,412 / 17,600 m²');
    expect(formatCheckPair(row({ measured: 6.2, limit: 1.1, unit: 'm', op: '>=' }), 'm2')).toBe('6.2 / 1.1 m');
  });

  it('formats the Bangkok clock', () => {
    expect(formatClock(6 * 60)).toBe('06:00');
    expect(formatClock(15 * 60)).toBe('15:00');
    expect(formatClock(19 * 60)).toBe('19:00');
  });
});

const schedule: AreaSchedule = {
  gfaTotal: 10000,
  gfaByUse: { residential: 7000, parking: 3000 },
  far: 3.75,
  footprintM2: 1200,
  openSpaceM2: 1730,
  permeableM2: 865,
  heightM: 50.7,
  floors: 18,
  parkingRequired: 83,
  parkingProvided: 92,
  accessibleBays: 4,
  parkingAreaM2: 2760,
  netM2: 5250,
  efficiencyPct: 75,
  units: 150,
  unitsLabel: 'units',
  eiaUsableM2: 5250,
  rainTankM3: 0,
};

describe('schedule presentation', () => {
  it('splits GFA in a stable use order with parking', () => {
    const segments = gfaSplit(schedule);
    expect(segments.map((s) => s.use)).toEqual(['residential', 'parking']);
    expect(segments[0].share).toBeCloseTo(70);
    expect(segments[1].share).toBeCloseTo(30);
  });

  it('honours the unit toggle and keeps denominators', () => {
    const lines = scheduleLines(schedule, 2655, 'sqwah');
    const net = lines.find((line) => line.label === 'Net saleable');
    expect(net?.value).toBe('1,312.5 / 2,500.0 sq wah');
    expect(net?.detail).toBe('75% efficiency');
    const parking = lines.find((line) => line.label === 'Parking');
    expect(parking?.value).toBe('92 / 83 spaces');
    expect(lines.some((line) => line.value.includes('m²'))).toBe(false);
  });
});

describe('formatRaiNganWah', () => {
  it('splits m² into rai, ngan and sq wah', () => {
    expect(formatRaiNganWah(2740)).toBe('1 rai 2 ngan 85 sq wah'); // 685 sq wah
    expect(formatRaiNganWah(1600)).toBe('1 rai');
    expect(formatRaiNganWah(400)).toBe('1 ngan');
    expect(formatRaiNganWah(1289)).toBe('3 ngan 22 sq wah');
    expect(formatRaiNganWah(0)).toBe('0 sq wah');
    expect(formatRaiNganWah(1598)).toBe('1 rai'); // 399.5 → 400 sq wah rounds up a rai
  });
});
