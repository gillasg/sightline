import { describe, expect, it } from 'vitest';
import { envelopeTakeaway } from '../src/ui/modes/AllowedPanel';

/** The one-sentence summary under the hero figure must follow the solved envelope. */
describe('envelope takeaway sentence', () => {
  const base = { floors: 26, allowed: true, regime: 'highrise' as const, buildingType: 'condo', farBound: true, far: 8, shapers: ['height-plane' as const], road: 'Soi 22' };

  it('high-rise, FAR-bound, shaped by the 2:1 plane', () => {
    expect(envelopeTakeaway(base)).toBe("Room for ~26 floors of condos, capped by floor area (FAR 8) and shaped mainly by Soi 22's 2:1 sky slope.");
  });

  it('low-rise names the 23 m limit and the building type', () => {
    expect(envelopeTakeaway({ ...base, regime: 'ordinary', floors: 8, buildingType: 'hotel', shapers: ['road-setback' as const] })).toBe(
      'Room for ~8 floors of hotel rooms, held under 23 m and shaped mainly by the road setback.',
    );
  });

  it('names a runner-up shaper too', () => {
    expect(envelopeTakeaway({ ...base, shapers: ['highrise-clearance', 'height-plane'] })).toBe(
      "Room for ~26 floors of condos, capped by floor area (FAR 8) and shaped mainly by the 6 m fire clearance and Soi 22's 2:1 sky slope.",
    );
  });

  it('nothing buildable says so plainly', () => {
    expect(envelopeTakeaway({ ...base, allowed: false })).toBe('Nothing can be built here under these rules.');
  });
});
