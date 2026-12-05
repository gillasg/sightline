/**
 * Registry-driven presentation. Every label, checklist clause and waterfall
 * name comes from src/law — no rule prose is hand-written in a component.
 */
import type { CheckRow, RuleApplication, WaterfallStep } from '../contracts/engine';
import type { Interpretations, RuleCategory, RuleId, WaterfallStepId } from '../contracts/rules';
import { QUESTIONS, type OpenQuestion } from '../law/questions';
import { RULES, RULE_BY_ID, WATERFALL_STEPS, type RuleDef } from '../law/rules';

export interface RuleRow {
  app: RuleApplication;
  def: RuleDef;
}

/** Join the engine's applications with the registry, keeping engine order. */
export function buildRuleRows(
  applications: RuleApplication[],
  rules: RuleDef[] = RULES,
): RuleRow[] {
  const byId = new Map<RuleId, RuleDef>(rules.map((rule) => [rule.id, rule]));
  return applications.flatMap((app) => {
    const def = byId.get(app.ruleId);
    return def ? [{ app, def }] : [];
  });
}

export interface ChecklistRow {
  row: CheckRow;
  def: RuleDef;
}

/** Same join for the independent checker's rows. */
export function buildChecklist(
  rows: CheckRow[],
  rules: RuleDef[] = RULES,
): ChecklistRow[] {
  const byId = new Map<RuleId, RuleDef>(rules.map((rule) => [rule.id, rule]));
  return rows.flatMap((row) => {
    const def = byId.get(row.ruleId);
    return def ? [{ row, def }] : [];
  });
}

export interface WaterfallRow {
  step: WaterfallStep;
  label: string;
  /** True for the step that actually set the limit. */
  binding: boolean;
}

/** Labels come from WATERFALL_STEPS, not from the worker's copy. */
export function waterfallRows(
  waterfall: WaterfallStep[],
  defs: { id: WaterfallStepId; label: string }[] = WATERFALL_STEPS,
): WaterfallRow[] {
  const labels = new Map<WaterfallStepId, string>(defs.map((d) => [d.id, d.label]));
  return waterfall.map((step) => ({
    step,
    label: labels.get(step.id) ?? step.label,
    binding: step.binding,
  }));
}

export function bindingStep(waterfall: WaterfallStep[]): WaterfallStep | null {
  return waterfall.find((step) => step.binding) ?? null;
}

export function bindingStepId(waterfall: WaterfallStep[]): WaterfallStepId | null {
  return bindingStep(waterfall)?.id ?? null;
}

export const CATEGORY_LABEL: Record<RuleCategory, string> = {
  zoning: 'Zoning',
  shape: 'Shape and setbacks',
  highrise: 'High-rise and very large',
  parking: 'Parking',
  type: 'Building type',
  site: 'Site',
  info: 'Information',
};

export function ruleCategoryLabel(def: RuleDef): string {
  return CATEGORY_LABEL[def.category];
}

/** Questions that carry a live interpretation switch. */
export type SwitchQuestion = OpenQuestion & { switch: keyof Interpretations };

export function switchQuestions(questions: OpenQuestion[] = QUESTIONS): SwitchQuestion[] {
  return questions.filter((q): q is SwitchQuestion => typeof q.switch === 'string');
}

export const SWITCH_LABEL: Record<keyof Interpretations, string> = {
  permeableBase: 'Permeable base',
  cornerRule: 'Corner height plane',
  paversPermeable: 'Grass pavers',
  parkingBaseIncludesParking: 'Parking base',
  roadReach: 'Road-test reach',
};

export interface SwitchOption {
  value: string | boolean;
  label: string;
  hint?: string;
}

export const SWITCH_OPTIONS: Record<keyof Interpretations, SwitchOption[]> = {
  permeableBase: [
    { value: 'provided', label: 'Provided', hint: '50% of open space actually provided (literal)' },
    { value: 'required', label: 'Required', hint: '50% of open space required by rule' },
  ],
  cornerRule: [
    { value: 'nearest', label: 'Nearest road', hint: 'Ord. 49: nearest road sets the height plane' },
    { value: 'wider', label: 'Wider road', hint: 'MR 55 ข้อ 45–46: wider road sets it' },
  ],
  paversPermeable: [
    { value: false, label: 'Soil only', hint: 'Grass pavers do not count as permeable' },
    { value: true, label: 'Pavers count', hint: 'Grass pavers count as permeable' },
  ],
  parkingBaseIncludesParking: [
    { value: true, label: 'Include parking', hint: '1 per 120 m² includes parking floors (circular)' },
    { value: false, label: 'Exclude parking', hint: '1 per 120 m² excludes parking floors' },
  ],
  roadReach: [
    { value: 'fronting', label: 'Fronting road', hint: 'Only the road the plot fronts' },
    { value: 'via-soi', label: 'Via soi', hint: 'Road test may be met via a connecting soi' },
  ],
};

export { RULES, RULE_BY_ID, WATERFALL_STEPS };
export type { RuleDef };
