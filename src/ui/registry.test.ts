import { describe, expect, it } from 'vitest';
import type { RuleApplication } from '../contracts/engine';
import type { RuleId } from '../contracts/rules';
import { RULES, WATERFALL_STEPS, type RuleDef } from '../law/rules';
import { FIXTURES } from '../../fixtures';
import {
  bindingStepId,
  buildChecklist,
  buildRuleRows,
  switchQuestions,
  waterfallRows,
} from './registry';

const FIXTURE_NAMES = Object.keys(FIXTURES) as (keyof typeof FIXTURES)[];

function application(ruleId: RuleId): RuleApplication {
  return { ruleId, status: 'applies', value: 'test value' };
}

describe('registry-driven generation', () => {
  it('resolves every engine rule in every fixture to a registry entry', () => {
    for (const name of FIXTURE_NAMES) {
      const fixture = FIXTURES[name];
      const rows = buildRuleRows(fixture.result.rules);
      expect(rows).toHaveLength(fixture.result.rules.length);
      expect(rows.every((row) => RULES.some((rule) => rule.id === row.app.ruleId))).toBe(true);
      expect(rows.every((row) => row.def.title.length > 0)).toBe(true);
    }
  });

  it('resolves every checker row in every fixture to a registry entry', () => {
    for (const name of FIXTURE_NAMES) {
      for (const check of FIXTURES[name].checks) {
        const rows = buildChecklist(check.rows);
        expect(rows).toHaveLength(check.rows.length);
      }
    }
  });

  it('renders a row for a rule newly added to a copy of the registry', () => {
    const fake: RuleDef = {
      ...RULES[0],
      id: 'fake-new-rule' as RuleId,
      title: 'Fake new rule',
      summary: 'Added only in the test registry.',
      clauses: [{ short: 'Fake 1', full: 'Fake instrument, clause 1', th: 'ข้อสมมติ 1' }],
    };
    const rules = [...RULES, fake];
    const rows = buildRuleRows([application('fake-new-rule' as RuleId)], rules);
    expect(rows).toHaveLength(1);
    expect(rows[0].def.title).toBe('Fake new rule');
    expect(rows[0].def.clauses[0].short).toBe('Fake 1');
  });

  it('drops an application with no registry definition instead of inventing prose', () => {
    const rows = buildRuleRows([application('ghost-rule' as RuleId)]);
    expect(rows).toEqual([]);
  });
});

describe('waterfall', () => {
  it('detects the binding step from fixture output', () => {
    const ordinary = FIXTURES.soi22.result.envelopes.ordinary.waterfall;
    expect(bindingStepId(ordinary)).toBe('open-space');
    const highrise = FIXTURES.soi22.result.envelopes.highrise.waterfall;
    expect(bindingStepId(highrise)).toBeNull();
    expect(bindingStepId(FIXTURES['narrow-soi'].result.envelopes.highrise.waterfall)).toBe('permeable-fireroad');
  });

  it('takes labels from WATERFALL_STEPS, not from the worker copy', () => {
    const waterfall = FIXTURES.soi22.result.envelopes.ordinary.waterfall.map((step) => ({
      ...step,
      label: 'worker label that must not render',
    }));
    const rows = waterfallRows(waterfall);
    expect(rows).toHaveLength(WATERFALL_STEPS.length);
    expect(rows[0].label).toBe(WATERFALL_STEPS[0].label);
    expect(rows.every((row) => row.label !== 'worker label that must not render')).toBe(true);
    expect(rows.filter((row) => row.binding)).toHaveLength(1);
  });
});

describe('interpretation switches', () => {
  it('finds the five registry questions with live switches', () => {
    const questions = switchQuestions();
    expect(questions.map((q) => q.id)).toEqual([18, 25, 28, 36, 37]);
    expect(questions.map((q) => q.switch)).toEqual([
      'parkingBaseIncludesParking',
      'paversPermeable',
      'roadReach',
      'permeableBase',
      'cornerRule',
    ]);
  });
});
