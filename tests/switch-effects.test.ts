import { describe, expect, it } from 'vitest';
import soi22 from '../fixtures/soi22.json';
import corner from '../fixtures/corner-l.json';
import type { EngineInput } from '../src/contracts/engine';
import { switchEffects } from '../src/app/switchEffects';

describe('interpretation switch effects (measured on the plot)', () => {
  it('one line per switch; single-road plot reports the corner reading as no change', () => {
    const fx = (soi22 as unknown as { input: EngineInput }).input;
    const out = switchEffects(fx, 'tower');
    expect(out.map((e) => e.key).sort()).toEqual(['cornerRule', 'parkingBaseIncludesParking', 'paversPermeable', 'permeableBase', 'roadReach']);
    const corner1 = out.find((e) => e.key === 'cornerRule')!;
    expect(corner1.changed).toBe(false);
    expect(corner1.text).toContain('only 1 road');
    expect(out.find((e) => e.key === 'roadReach')!.text).toContain('condo has no road-width use test');
  });
  it('corner plot: the corner reading is measured against two roads', () => {
    const fx = (corner as unknown as { input: EngineInput }).input;
    const out = switchEffects(fx, null);
    const c = out.find((e) => e.key === 'cornerRule')!;
    expect(c.text).not.toContain('only 1 road');
  });
});
