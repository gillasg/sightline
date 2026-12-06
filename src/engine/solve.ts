/**
 * Engine entry points. Pure and deterministic; run inside the worker.
 *   solveEnvelope(input)  → EngineResult with concepts = null (fast first frame)
 *   solveConcepts(input)  → Concept[] (recipes; slower)
 */
import type {
  EngineInput, EngineResult, Envelope, Notice, RuleApplication, Concept, Regime,
} from '../contracts/engine';
import type { EdgeTag, Road, SiteContext } from '../contracts/site';
import { RULES } from '../law/rules';
import { Y10 } from '../law/zones';
import { farCapM2, roadSetback, bcOpenSpacePct, MR33 } from '../law/numbers';
import { guardPlot, mapEdgesToInput } from './guard';
import { buildContext, solveRegime, accessCheck, cutaways, type RoadEdgeIn, type EnvelopeOut, type EnvelopeContext } from './envelope';
import { runRecipes, type RecipeEnv } from './recipes';
import { tuneConcept, type TuneOut, type TuneParams } from './tune';

interface Prepared {
  ctx: EnvelopeContext;
  far: ReturnType<typeof farCapM2>;
  ord: EnvelopeOut;
  hr: EnvelopeOut;
  access: { allowed: boolean; reason?: string; gfaCapM2?: number };
  notices: Notice[];
}

let cacheKey = '';
let cache: Prepared | null = null;

function emptyEnvelope(regime: Regime, reason: string): Envelope {
  return { regime, allowed: false, reason, footprint: [], footprintCapM2: 0, slices: [], heightCapM: 0, fullAtM: 0, maxGfaLegal: 0, maxGfaPractical: 0, floors: 0, waterfall: [] };
}

function invalid(input: EngineInput, notices: Notice[], t0: number): EngineResult {
  const reason = notices.find((n) => n.severity === 'error')?.text ?? 'Plot not usable';
  return {
    rev: input.rev, status: 'invalid', notices, plot: input.plot, plotAreaM2: 0, roadEdges: [],
    farCap: { base: 0, bonusPct: 0, bonusM2: 0, total: 0 }, rules: [],
    envelopes: { ordinary: emptyEnvelope('ordinary', reason), highrise: emptyEnvelope('highrise', reason) },
    winner: 'ordinary', cutaways: [], concepts: [], timingsMs: { envelope: performance.now() - t0 },
  };
}

/**
 * Resolve edge tags + overrides into engine road edges. Tags and overrides are indexed on the
 * submitted plot; `ring` is the guarded one, so each cleaned edge looks up its source edge.
 */
function roadEdges(input: EngineInput, ring: EngineInput['plot']): RoadEdgeIn[] {
  const byId = new Map<string, Road>(input.site.roads.map((r) => [r.id, r]));
  const src = mapEdgesToInput(input.plot, ring);
  const out: RoadEdgeIn[] = [];
  for (let j = 0; j < ring.length; j++) {
    const i = src[j];
    const tag = input.site.edges.find((e) => e.edgeIndex === i);
    const ov = input.overrides.find((o) => o.edgeIndex === i);
    const kind = ov?.kind ?? tag?.kind ?? 'boundary';
    if (kind !== 'road') continue;
    const id = ov?.roadId ?? tag?.roadId;
    const base = id ? byId.get(id) : undefined;
    if (!base) continue;
    const road: Road = ov?.rowWidth && ov.rowWidth > 0 ? { ...base, rowWidth: ov.rowWidth, rowSource: 'override' } : base;
    out.push({ edgeIndex: j, inputEdgeIndex: i, road });
  }
  return out;
}

function prepare(input: EngineInput, ring: EngineInput['plot'], notices: Notice[]): Prepared {
  const key = JSON.stringify([ring, input.site.edges, input.site.roads.map((r) => [r.id, r.rowWidth, r.planned?.width]), input.overrides, input.buildingType, input.settings]);
  if (key === cacheKey && cache) return cache;
  const edges = roadEdges(input, ring);
  const ctx = buildContext(ring, edges);
  const s = input.settings;
  const far = farCapM2(ctx.plotAreaM2, Y10.far, s.rainBonusPct);
  const off = new Set<string>(s.rulesOff);
  if (off.has('far')) far.total = ctx.plotAreaM2 * 100;
  let access: Prepared['access'] = off.has('highrise-access') ? { allowed: true } : accessCheck(ctx, far.total);
  // MR 33 §2 asks for an 18 m road only when the building itself exceeds 30,000 m². The plot's FAR
  // potential is not the building: on a 10–18 m road a high-rise is still allowed, capped at 30,000 m².
  if (!access.allowed && far.total > MR33.accessLargeGfaM2) {
    const small = accessCheck(ctx, MR33.accessLargeGfaM2);
    if (small.allowed) access = { allowed: true, gfaCapM2: MR33.accessLargeGfaM2 };
  }
  const ord = solveRegime(ctx, 'ordinary', input.buildingType, s, far.total, { allowed: true }, off);
  const hr = solveRegime(ctx, 'highrise', input.buildingType, s, far.total, access, off, access.gfaCapM2);
  cache = { ctx, far, ord, hr, access, notices };
  cacheKey = key;
  return cache;
}

export function solveEnvelope(input: EngineInput): EngineResult {
  const t0 = performance.now();
  const g = guardPlot(input.plot);
  const notices: Notice[] = [...g.notices];
  if (!g.ok) return invalid(input, notices, t0);
  const z = input.site.zone;
  // Outside Y.10: never a blank dead end. Solve under Y.10 rules as a hypothetical preview;
  // the independent checker still fails the zone row, so no design reads as legal.
  if (!z || z.fractionInY10 <= 0.001) {
    notices.push({ severity: 'warn', code: 'plot.outside-y10', text: "Outside Zone Y.10 — Sightline covers Bangkok's 13 Zone Y.10 (brown) areas. Previewing under Y.10 rules." });
  }
  if (z?.straddles) notices.push({ severity: 'warn', code: 'plot.straddles', text: `Only ${(z.fractionInY10 * 100).toFixed(0)}% of the plot is in Y.10; Y.10 rules applied to all of it.` });
  const p = prepare(input, g.ring, notices);
  const { ctx, far, ord, hr } = p;
  if (p.access.gfaCapM2) notices.push({ severity: 'info', code: 'highrise.capped', text: `High-rise capped at ${Math.round(p.access.gfaCapM2).toLocaleString('en-US')} m²: an 18 m road is needed above that (MR 33 §2).` });
  if (!ctx.roadEdges.length) notices.push({ severity: 'warn', code: 'road.none', text: `Capped at ${p.ord.envelope.floors} fl (23 m) — no public road touches this plot (MR 33 §2).` });
  for (const e of ctx.roadEdges) {
    if (e.road.planned) notices.push({ severity: 'info', code: 'road.planned', text: `Planned widening on ${e.road.name}: setbacks and the height plane use the ${e.road.planned.width} m ROW line (Plan §36).` });
    if (e.road.rowSource === 'measured') notices.push({ severity: 'warn', code: 'road.measured', text: `${e.road.name}: ROW measured from the road surface, not official. Confirm.` });
  }
  for (const sa of input.site.specialAreas) {
    if (sa.kind === 'useBan' && input.buildingType !== 'condo') notices.push({ severity: 'error', code: 'special.use-ban', text: 'Inside a BMA special area that bans non-residential use: only housing (condo) is allowed here.' });
    if (sa.kind === 'heightCap') notices.push({ severity: 'warn', code: 'special.height', text: `${sa.name}: height cap ${sa.capM ?? '?'} m applies.` });
  }
  if (input.settings.rulesOff.length) notices.push({ severity: 'warn', code: 'rules.off', text: 'Rule off: not a legal result.' });
  if (ctx.plotAreaM2 < 50) notices.push({ severity: 'warn', code: 'plot.road-only', text: 'Almost all of this plot lies inside the road right-of-way.' });
  // dedupe notices by code+text
  const seen = new Set<string>();
  const uniq = notices.filter((n) => (seen.has(n.code + n.text) ? false : (seen.add(n.code + n.text), true)));

  const winner: Regime = hr.envelope.allowed && hr.envelope.maxGfaPractical > ord.envelope.maxGfaPractical + 1 ? 'highrise' : 'ordinary';
  const win = winner === 'highrise' ? hr : ord;
  const cuts = cutaways(ctx, winner, win.tops.slice(0, Math.max(1, win.envelope.floors)), win.envelope.heightCapM);
  const empty = ord.envelope.maxGfaLegal < 1 && hr.envelope.maxGfaLegal < 1;
  if (empty) uniq.push({ severity: 'warn', code: 'envelope.empty', text: 'Nothing buildable: setbacks and clearances leave no floor area on this plot.' });

  return {
    rev: input.rev, status: empty ? 'empty' : 'ok', notices: uniq, plot: g.ring, plotAreaM2: ctx.plotAreaM2,
    roadEdges: ctx.roadEdges, farCap: far, rules: ruleApplications(input, p, winner),
    envelopes: { ordinary: ord.envelope, highrise: hr.envelope }, winner, cutaways: cuts, concepts: null,
    timingsMs: { envelope: performance.now() - t0 },
  };
}

/**
 * The site as the guarded plot sees it, for the independent checker: `plot` is `result.plot` and each
 * edge tag carries that ring's index, taken from the engine's resolved road edges. Passing the raw
 * `input.site` with `result.plot` mislabels edges whenever guardPlot merged, dropped or reversed vertices.
 */
export function guardedSite(input: EngineInput, result: Pick<EngineResult, 'plot' | 'roadEdges'>): SiteContext {
  const ring = result.plot;
  if (!ring?.length) return input.site;
  const edges: EdgeTag[] = ring.map((_, j) => {
    const re = result.roadEdges.find((e) => e.edgeIndex === j);
    const src = input.site.edges.find((e) => e.edgeIndex === (re?.inputEdgeIndex ?? -1));
    return re
      ? { edgeIndex: j, kind: 'road', roadId: re.road.id, score: src?.score ?? 1, manual: src?.manual ?? false }
      : { edgeIndex: j, kind: 'boundary', score: 1, manual: false };
  });
  return { ...input.site, plot: ring, edges };
}

function recipeEnv(input: EngineInput, p: Prepared): RecipeEnv {
  return {
    ctx: p.ctx, type: input.buildingType, s: input.settings, farTotal: p.far.total, hrGfaCap: p.access.gfaCapM2 ?? Infinity, ord: p.ord, hr: p.hr, access: p.access,
    stationM: input.site.nearestStation?.distM ?? null,
  };
}

/**
 * Re-stack a generated concept for the live tuner. Uses the cached envelope context, and returns
 * what the independent checker needs alongside the tuned concept.
 */
export function tuneFor(input: EngineInput, base: Concept, params: TuneParams | null): {
  out: TuneOut;
  checkInput: { plot: EngineResult['plot']; plotAreaM2: number; roadEdges: EngineResult['roadEdges']; site: SiteContext; farCapM2: number };
} | null {
  const g = guardPlot(input.plot);
  if (!g.ok) return null;
  const p = prepare(input, g.ring, []);
  const out = tuneConcept(recipeEnv(input, p), base, params);
  const res = { plot: g.ring, roadEdges: p.ctx.roadEdges };
  return { out, checkInput: { plot: g.ring, plotAreaM2: p.ctx.plotAreaM2, roadEdges: p.ctx.roadEdges, site: guardedSite(input, res), farCapM2: p.far.total } };
}

export function solveConcepts(input: EngineInput, result: EngineResult): Concept[] {
  if (result.status === 'invalid') return [];
  const g = guardPlot(input.plot);
  const p = prepare(input, g.ring, []);
  const env = recipeEnv(input, p);
  try {
    return runRecipes(env);
  } catch (e) {
    return [{ id: 'lowrise-block', name: 'Concepts', status: 'unavailable', reason: `Recipe error: ${(e as Error).message}`, design: null, schedule: null, claims: { gfa: 0, heightM: 0, openSpaceM2: 0, parkingProvided: 0 } }];
  }
}

function ruleApplications(input: EngineInput, p: Prepared, winner: Regime): RuleApplication[] {
  const t = input.buildingType;
  const win = winner === 'highrise' ? p.hr.envelope : p.ord.envelope;
  const off = new Set(input.settings.rulesOff);
  const it = input.settings.interpretations;
  const e0 = p.ctx.roadEdges[0];
  const fmt = (v: number) => Math.round(v).toLocaleString('en-US');
  return RULES.filter((r) => !r.types || r.types.includes(t)).map((r) => {
    const step = r.step ? win.waterfall.find((w) => w.id === r.step) : undefined;
    let status: RuleApplication['status'] = off.has(r.id) ? 'off' : step?.binding ? 'binding' : 'applies';
    let value = r.summary.split('. ')[0];
    let reading: string | undefined;
    switch (r.id) {
      case 'far':
        value = `${Y10.far} × ${fmt(p.ctx.plotAreaM2)} m² = ${fmt(p.far.base)} m²`;
        break;
      case 'far-bonus-rain':
        value = p.far.bonusPct > 0 ? `+${p.far.bonusPct}% = +${fmt(p.far.bonusM2)} m²` : 'Not used';
        if (!p.far.bonusPct) status = 'na';
        break;
      case 'osr':
        value = `4% of floor area (${fmt(0.04 * Math.min(p.far.total, win.maxGfaLegal))} m² at max)`;
        break;
      case 'open-space-bc':
        value = `${bcOpenSpacePct(t)}% of plot = ${fmt((bcOpenSpacePct(t) / 100) * p.ctx.plotAreaM2)} m²`;
        break;
      case 'road-setback':
        value = e0 ? roadSetback(e0.widthUsed).text : 'No road frontage';
        if (!e0) status = 'na';
        break;
      case 'planned-road':
        if (!p.ctx.roadEdges.some((e) => e.road.planned)) status = 'na';
        else value = p.ctx.roadEdges.filter((e) => e.road.planned).map((e) => `ROW ${e.road.rowWidth} → ${e.road.planned!.width} m planned`)[0];
        break;
      case 'height-plane':
        reading = it.cornerRule === 'nearest' ? 'Nearest road (Ord. 49)' : 'Wider road (MR 55 §45–46)';
        value = e0 ? `2 × distance to far side of ${e0.road.name} (${e0.widthUsed} m)` : 'No road';
        break;
      case 'permeable':
        reading = it.permeableBase === 'provided' ? '50% of open space provided' : '50% of open space required';
        break;
      case 'highrise-access':
        value = !p.access.allowed
          ? p.access.reason ?? 'Not met'
          : p.access.gfaCapM2
            ? `Met up to ${fmt(p.access.gfaCapM2)} m²: road under 18 m caps the building`
            : 'Met: ROW ≥ 10 m, frontage ≥ 12 m';
        if (!p.access.allowed) status = 'binding';
        break;
      case 'regime':
        value = winner === 'highrise' ? 'High-rise envelope gives more floor area' : 'Under 23 m and 10,000 m² gives more (or high-rise not allowed)';
        break;
      case 'use-permitted':
        value = t === 'condo' ? 'Condo: no size cap in Y.10' : r.summary.split('. ')[0];
        break;
    }
    return { ruleId: r.id, status, value, reading };
  });
}
