import { describe, expect, it } from 'vitest';
import soi22 from '../fixtures/soi22.json';
import type { EngineInput } from '../src/contracts/engine';
import { solveEnvelope, solveConcepts, guardedSite } from '../src/engine/solve';
import { checkConcept } from '../src/checker';
import { plain } from '../src/ui/format';
import { isOutsideY10 } from '../src/ui/site';

const outside = (): EngineInput => {
  const input = JSON.parse(JSON.stringify((soi22 as unknown as { input: EngineInput }).input)) as EngineInput;
  input.site.zone = { zoneId: null, fractionInY10: 0, straddles: false } as unknown as EngineInput['site']['zone'];
  return input;
};

describe('plot outside Zone Y.10: a preview, never a dead end, never legal', () => {
  it('solves the envelope and concepts under Y.10 rules with an amber preview notice', () => {
    const input = outside();
    const r = solveEnvelope(input);
    expect(r.status).toBe('ok');
    expect(isOutsideY10(r)).toBe(true);
    const n = r.notices.find((x) => x.code === 'plot.outside-y10')!;
    expect(n.severity).toBe('warn');
    expect(n.text).toContain('Previewing under Y.10 rules');
    expect(Math.max(r.envelopes.ordinary.maxGfaPractical, r.envelopes.highrise.maxGfaPractical)).toBeGreaterThan(1000);
    const concepts = solveConcepts(input, r).filter((c) => c.status === 'ok');
    expect(concepts.length).toBeGreaterThan(0);
    // the untouched independent checker still fails the zone row on every design
    for (const c of concepts) {
      const chk = checkConcept({ plot: r.plot, plotAreaM2: r.plotAreaM2, buildingType: input.buildingType, settings: input.settings, roadEdges: r.roadEdges, site: guardedSite(input, r), farCapM2: r.farCap.total, concept: c });
      expect(chk.rows.find((x) => x.ruleId === 'zone')?.status).toBe('fail');
      expect(chk.pass).toBeLessThan(chk.total);
    }
  });
  it('inside Y.10 shows no preview notice', () => {
    expect(isOutsideY10(solveEnvelope((soi22 as unknown as { input: EngineInput }).input))).toBe(false);
  });
});

describe('no internal question numbers in UI text', () => {
  it('plain() strips research references', () => {
    expect(plain('Y.10 rules applied to all of it (open question #29).')).toBe('Y.10 rules applied to all of it.');
    expect(plain('Inside corners ≥ 6 m apart (#14).')).toBe('Inside corners ≥ 6 m apart.');
    expect(plain('Reach reading #28 (strict).')).toBe('Reach reading (strict).');
  });
});
