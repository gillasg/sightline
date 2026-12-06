/**
 * What each legal-interpretation switch actually changes on THIS plot, measured, not guessed:
 * the plot is re-solved (envelope, concepts, independent checker) with the switch flipped
 * and compared with the current reading. Runs in its own worker (switchEffects.worker.ts).
 */
import type { CheckResult, ConceptKind, EngineInput } from '../contracts/engine';
import type { Interpretations } from '../contracts/rules';
import { solveConcepts, solveEnvelope, guardedSite } from '../engine/solve';
import { checkConcept } from '../checker';

export interface SwitchEffect {
  key: keyof Interpretations;
  /** One honest line: the measured change, or why nothing changes here. */
  text: string;
  changed: boolean;
}

interface Metrics {
  env: number;
  /** Selected (else first fitting) design: GFA, parking required, failing checks. */
  gfa: number | null;
  parking: number | null;
  fails: number | null;
  total: number | null;
  fits: number;
  roads: number;
  pavers: boolean;
  usePass: boolean | null;
  farBound: boolean;
}

function measure(input: EngineInput, conceptId: ConceptKind | null): Metrics {
  const r = solveEnvelope(input);
  const envSel = r.envelopes[r.winner];
  const concepts = r.status === 'invalid' ? [] : solveConcepts(input, r);
  const fitting = concepts.filter((c) => c.status === 'ok' && c.schedule);
  const c = fitting.find((k) => k.id === conceptId) ?? fitting[0] ?? null;
  let check: CheckResult | null = null;
  if (c) {
    check = checkConcept({
      plot: r.plot, plotAreaM2: r.plotAreaM2, buildingType: input.buildingType, settings: input.settings,
      roadEdges: r.roadEdges, site: guardedSite(input, r), farCapM2: r.farCap.total, concept: c,
    });
  }
  const use = check?.rows.find((x) => x.ruleId === 'use-permitted');
  return {
    env: envSel.allowed ? envSel.maxGfaPractical : 0,
    gfa: c?.schedule?.gfaTotal ?? null,
    parking: c?.schedule?.parkingRequired ?? null,
    fails: check ? check.rows.filter((x) => x.status === 'fail').length : null,
    total: check ? check.rows.length : null,
    fits: fitting.length,
    roads: new Set(r.roadEdges.map((e) => e.road.id)).size,
    pavers: !!c?.design?.site.some((s) => s.kind === 'pavers'),
    usePass: use ? use.status !== 'fail' : null,
    farBound: envSel.maxGfaLegal >= r.farCap.total - 1,
  };
}

const KEYS: Array<keyof Interpretations> = ['parkingBaseIncludesParking', 'roadReach', 'paversPermeable', 'permeableBase', 'cornerRule'];

function flip(it: Interpretations, k: keyof Interpretations): Interpretations {
  const v = it[k];
  const other =
    k === 'permeableBase' ? (v === 'provided' ? 'required' : 'provided')
      : k === 'cornerRule' ? (v === 'nearest' ? 'wider' : 'nearest')
        : k === 'roadReach' ? (v === 'fronting' ? 'via-soi' : 'fronting')
          : !v;
  return { ...it, [k]: other } as Interpretations;
}

const m2 = (v: number) => `${Math.round(v).toLocaleString('en-US')} m²`;
const signed = (v: number) => `${v > 0 ? '+' : '−'}${m2(Math.abs(v))}`;

export function switchEffects(input: EngineInput, conceptId: ConceptKind | null): SwitchEffect[] {
  const base = measure(input, conceptId);
  return KEYS.map((key) => {
    const alt = measure({ ...input, settings: { ...input.settings, interpretations: flip(input.settings.interpretations, key) } }, conceptId);
    const parts: string[] = [];
    if (Math.abs(alt.env - base.env) >= 1) parts.push(`${signed(alt.env - base.env)} allowed envelope`);
    if (base.gfa !== null && alt.gfa !== null && Math.abs(alt.gfa - base.gfa) >= 1) parts.push(`${signed(alt.gfa - base.gfa)} design floor area`);
    if (base.parking !== null && alt.parking !== null && alt.parking !== base.parking) parts.push(`parking required ${base.parking} → ${alt.parking}`);
    if (base.usePass !== null && alt.usePass !== null && alt.usePass !== base.usePass) parts.push(alt.usePass ? 'use test passes' : 'use test fails');
    if (base.fails !== null && alt.fails !== null && alt.fails !== base.fails) parts.push(`${alt.fails} failing check${alt.fails === 1 ? '' : 's'} (now ${base.fails})`);
    if (alt.fits !== base.fits) parts.push(`${alt.fits} fitting strategies (now ${base.fits})`);
    if (parts.length) return { key, changed: true, text: `Flipping it here: ${parts.join(' · ')}` };
    return { key, changed: false, text: `No change on this plot — ${whyNot(key, input, base)}` };
  });
}

/** Why the flip changes nothing here, from the measured state of this plot. */
function whyNot(key: keyof Interpretations, input: EngineInput, b: Metrics): string {
  switch (key) {
    case 'cornerRule':
      return b.roads < 2 ? 'only 1 road fronts this plot' : 'both height-plane readings allow the same floor area and design here';
    case 'roadReach':
      return input.buildingType === 'condo' ? 'condo has no road-width use test' : 'the road test comes out the same either way';
    case 'paversPermeable':
      return b.pavers ? 'the permeable requirement is already met' : 'this design uses no grass pavers';
    case 'permeableBase':
      return 'the permeable requirement is met under both readings';
    case 'parkingBaseIncludesParking':
      return b.farBound ? 'the parking count comes out the same' : 'the parking count comes out the same (and FAR is not the binding limit)';
  }
}
