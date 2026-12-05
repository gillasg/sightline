import { describe, it, expect } from 'vitest';
import { buildContext, solveRegime, accessCheck } from './envelope';
import { defaultSettings } from '../contracts/defaults';
import type { Road } from '../contracts/site';
import type { Ring } from '../contracts/geometry';

const O = [1000, -3000];
const L = (u: number, v: number): [number, number] => [O[0] + u, O[1] + v];
const plot: Ring = [L(0, 0), L(50, 0), L(50, 55), L(0, 55)];
const road: Road = { id: 'soi22', name: 'Soi 22', centreline: [L(-100, -5.5), L(150, -5.5)], rowWidth: 11, rowSource: 'official', publicAccess: true, continuity10m: 'yes' };

describe('envelope golden G3/G4', () => {
  const ctx = buildContext(plot, [{ edgeIndex: 0, road }]);
  const s = defaultSettings('condo');
  it('plot area unchanged by ROW clip', () => expect(ctx.plotAreaM2).toBeCloseTo(2750, 1));
  it('ordinary slices and cap', () => {
    const r = solveRegime(ctx, 'ordinary', 'condo', s, 22000, { allowed: true }, new Set());
    const e = r.envelope;
    expect(e.floors).toBe(6); // 5 × 1,925 = 9,625, 6th floor partial up to 9,999
    expect(e.slices[0].areaM2).toBeCloseTo(2387.4, 0);
    expect(e.slices[3].areaM2).toBeCloseTo(2239.6, 0);
    expect(r.footprintCapM2).toBeCloseTo(1925, 0);
    expect(e.maxGfaLegal).toBeGreaterThanOrEqual(9998.5);
    expect(e.maxGfaLegal).toBeLessThan(10000);
  });
  it('high-rise slices and height plane', () => {
    const acc = accessCheck(ctx, 22000);
    expect(acc.allowed).toBe(true);
    const off = new Set<string>(['fire-road']);
    const r = solveRegime(ctx, 'highrise', 'condo', s, 1e9, acc, off);
    expect(areaM2Of(r, 0)).toBeCloseTo(1634, 0);
    expect(areaM2Of(r, 12)).toBeCloseTo(1596, 0);
    expect(areaM2Of(r, 17)).toBeCloseTo(1339.5, 0);
  });
  it('fire-road balance matches hand model', () => {
    const r = solveRegime(ctx, 'highrise', 'condo', s, 22000, { allowed: true }, new Set());
    expect(r.envelope.slices[0].areaM2).toBeCloseTo(965.6, -1);
  });
});
function areaM2Of(r: ReturnType<typeof solveRegime>, i: number) { return r.envelope.slices[i].areaM2; }
