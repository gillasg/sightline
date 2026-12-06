import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { CheckResult, Concept, EngineInput } from '../src/contracts/engine';
import { solveEnvelope, solveConcepts, tuneFor } from '../src/engine/solve';
import { checkConcept } from '../src/checker';
import { FLOORS_OVER, SLIM_MIN } from '../src/engine/tune';

/**
 * The live tuner re-stacks a generated concept; the independent checker (never the tuner)
 * decides legality. These pin the contract the UI relies on: untouched at the generated
 * parameters, real failures past the limits, red volume where it fails, and snap-to-legal.
 */
const fx = JSON.parse(readFileSync(new URL('../fixtures/soi22.json', import.meta.url), 'utf8')) as { input: EngineInput };
const input = fx.input;
const result = solveEnvelope(input);
const concepts = solveConcepts(input, result);
const byId = (id: Concept['id']) => concepts.find((c) => c.id === id && c.status === 'ok')!;

function run(base: Concept, params: { floors: number; slimPct: number } | null): { out: NonNullable<ReturnType<typeof tuneFor>>['out']; check: CheckResult; ms: number } {
  const t0 = performance.now();
  const t = tuneFor(input, base, params)!;
  const check = checkConcept({ ...t.checkInput, buildingType: input.buildingType, settings: input.settings, concept: t.out.concept });
  return { out: t.out, check, ms: performance.now() - t0 };
}
const failed = (c: CheckResult) => c.rows.filter((r) => r.status === 'fail').map((r) => r.ruleId);

describe('live massing tuner', () => {
  it('returns the generated concept untouched at its own parameters, and it passes', () => {
    const tower = byId('tower');
    const { out, check } = run(tower, null);
    expect(out.changed).toBe(false);
    expect(out.concept).toBe(tower);
    expect(out.violations).toEqual([]);
    expect(check.pass).toBe(check.total);
    expect(out.legalFloors).toBeGreaterThanOrEqual(out.base.floors - 1);
  });

  it(`+${FLOORS_OVER} floors over the legal stack fails the independent checker and paints red floors`, () => {
    const tower = byId('tower');
    const { out: base } = run(tower, null);
    const { out, check } = run(tower, { floors: base.legalFloors + FLOORS_OVER, slimPct: base.base.slimPct });
    expect(out.changed).toBe(true);
    expect(check.pass).toBeLessThan(check.total);
    const fails = failed(check);
    expect(fails.some((id) => id === 'height-plane' || id === 'far')).toBe(true);
    expect(out.violations.length).toBeGreaterThan(0);
    // violating volume sits at the top of the tuned stack
    const top = Math.max(...out.concept.design!.buildings.map((b) => b.roofZ));
    expect(Math.max(...out.violations.map((v) => v.z1))).toBeCloseTo(top, 1);
  });

  it('a slimmer shaft can legally climb at least as high as the generated plate', () => {
    const tower = byId('tower');
    const { out: base } = run(tower, null);
    const { out: slim } = run(tower, { floors: base.base.floors, slimPct: SLIM_MIN });
    expect(base.base.slimmable).toBe(true);
    expect(slim.legalFloors).toBeGreaterThanOrEqual(base.legalFloors);
    const plate = (c: Concept) => Math.max(...c.design!.buildings[0].prisms.filter((p) => p.use === 'residential').map((p) => p.footprint.outer.length ? 1 : 0));
    expect(plate(slim.concept)).toBe(1);
    expect(slim.concept.schedule!.gfaTotal).toBeLessThan(tower.schedule!.gfaTotal);
  });

  it('within the legal stack the tuned scheme passes the 2:1 height plane', () => {
    const slim = byId('tower-slim');
    const { out: base } = run(slim, null);
    const { out, check } = run(slim, { floors: Math.max(1, base.legalFloors - 2), slimPct: base.base.slimPct });
    expect(failed(check)).not.toContain('height-plane');
    expect(out.violations.filter((v) => v.ruleId === 'height-plane')).toEqual([]);
  });

  it('snap to legal (no params) restores the generated, fully passing scheme', () => {
    const tower = byId('tower');
    const { out: base } = run(tower, null);
    run(tower, { floors: base.legalFloors + FLOORS_OVER, slimPct: 60 });
    const { out, check } = run(tower, null);
    expect(out.changed).toBe(false);
    expect(check.pass).toBe(check.total);
  });

  it('runs fast enough for a live slider (cached envelope)', () => {
    const tower = byId('tower');
    run(tower, null);
    const times = [0, 1, 2, 3].map((i) => run(tower, { floors: 20 + i, slimPct: 60 + i * 5 }).ms);
    // generous bound for CI machines; the worker measures ~10–20 ms on a laptop
    expect(Math.min(...times)).toBeLessThan(150);
  });
});
