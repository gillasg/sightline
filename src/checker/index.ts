/**
 * Independent design checker: re-measures the final 3D prisms from scratch and
 * emits one checklist row per applicable rule. It never trusts the recipe's
 * schedule — differences surface as `mismatches`.
 *
 * This module must not import src/engine or Clipper2 (enforced by ESLint);
 * all geometry here is pure float TypeScript.
 */
import type {
  CheckInput,
  CheckResult,
  ConceptKind,
  Mismatch,
} from '../contracts';
import { buildRows } from './rows';
import { buildModel } from './model';

const EMPTY = (conceptId: ConceptKind): CheckResult => ({
  conceptId,
  rows: [],
  pass: 0,
  total: 0,
  gfa: 0,
  mismatches: [],
});

function areaTolerance(value: number): number {
  return Math.max(1, Math.abs(value) * 0.005);
}

function compareClaims(input: CheckInput, gfa: number, heightM: number, openSpaceM2: number, parkingProvided: number): Mismatch[] {
  const claims = input?.concept?.claims;
  if (!claims) return [];
  const out: Mismatch[] = [];
  const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
  const add = (
    field: Mismatch['field'],
    recipe: unknown,
    checker: number,
    tolerance: number,
  ) => {
    if (!finite(recipe) || !finite(checker)) return;
    if (Math.abs(recipe - checker) > tolerance + 1e-9) {
      out.push({ field, recipe, checker });
    }
  };
  add('gfa', claims.gfa, gfa, areaTolerance(gfa));
  add('heightM', claims.heightM, heightM, 0.05);
  add('openSpaceM2', claims.openSpaceM2, openSpaceM2, areaTolerance(openSpaceM2));
  add('parkingProvided', claims.parkingProvided, parkingProvided, 0);
  return out;
}

/** Re-measure a concept's final design. Never throws and never emits NaN. */
export function checkConcept(input: CheckInput): CheckResult {
  const concept = input?.concept;
  const conceptId: ConceptKind = concept?.id ?? 'tower';
  if (!concept || concept.status === 'unavailable' || !concept.design) return EMPTY(conceptId);

  try {
    const model = buildModel(input);
    const rows = buildRows(input, model);
    let pass = 0;
    let fail = 0;
    for (const row of rows) {
      if (row.status === 'pass') pass++;
      else if (row.status === 'fail') fail++;
    }
    const mismatches = compareClaims(
      input,
      model.totalGfa,
      model.maxHeightM,
      model.openSpaceM2,
      model.parkingProvided,
    );
    return {
      conceptId,
      rows,
      pass,
      total: pass + fail,
      gfa: Number.isFinite(model.totalGfa) && model.totalGfa > 0 ? model.totalGfa : 0,
      mismatches,
    };
  } catch {
    // A malformed design must degrade to "nothing checked", never crash the UI.
    return EMPTY(conceptId);
  }
}

export { buildModel } from './model';
export type { AnalyzedBuilding, CheckModel, PlotEdge } from './model';
export * as checkerGeometry from './geometry';
