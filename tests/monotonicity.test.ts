/**
 * Statutory-cliff and monotonicity audit.
 *
 * The law has hard thresholds (10,000 m² very-large building, 23 m high-rise, 30,000 m² for the
 * 18 m road, 80 hotel rooms, 5,000 / 10,000 m² retail and office). A correct engine caps at each
 * threshold; it never drops to a smaller regime or to zero when the plot or road gets bigger.
 *
 *  1. Plot scale: growing a plot on the same road never lowers the floor area allowed.
 *  2. Road width: a wider road never lowers it either.
 *  3. Corner plots: a side soi never downgrades high-rise access or the 30,000 m² cap.
 *  4. Rule toggles: switching any one rule off never lowers it.
 *
 * "Allowed" = the larger of the two regimes' practical floor area (what the UI shows), further
 * capped by the building type's use test (hotel rooms, office/retail m²).
 */
import { describe, it, expect } from 'vitest';
import { solveEnvelope, solveConcepts, guardedSite } from '../src/engine/solve';
import { checkConcept } from '../src/checker';
import { defaultSettings } from '../src/contracts/defaults';
import { roadSetback, useTest } from '../src/law/numbers';
import { RULES } from '../src/law/rules';
import type { BuildingType, EngineInput, EngineResult, Use } from '../src/contracts/engine';
import type { Road, SiteContext } from '../src/contracts/site';
import type { Ring, Vec2 } from '../src/contracts/geometry';
import soi22 from '../fixtures/soi22.json';
import soi26 from '../fixtures/soi26.json';
import narrow from '../fixtures/narrow-soi.json';
import corner from '../fixtures/corner-l.json';

const PRESETS = { soi22, soi26, 'narrow-soi': narrow, 'corner-l': corner } as unknown as Record<string, { input: EngineInput }>;
const TYPES: BuildingType[] = ['condo', 'hotel', 'office', 'retail'];
const FACTORS = [0.6, 0.8, 1, 1.25, 1.5, 2, 3, 4];
const WIDTHS = [5, 6, 8, 9.9, 10, 11, 12, 16, 18, 24, 30, 40];
/** Rounding slack, m². Clipper works on a 1 mm grid; a real cliff is hundreds of m². */
const EPS = 1;

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const useOf = (t: BuildingType): Use => (t === 'condo' ? 'residential' : t);
const withType = (input: EngineInput, type: BuildingType): EngineInput => ({
  ...clone(input),
  buildingType: type,
  settings: defaultSettings(type),
});
const best = (r: EngineResult) => {
  const o = r.envelopes.ordinary;
  const h = r.envelopes.highrise;
  return Math.max(o.allowed ? o.maxGfaPractical : 0, h.allowed ? h.maxGfaPractical : 0);
};
/** Distance from near ROW line to the Ord. 50 road-setback line, metres. */
function setbackFromRowM(rowWidth: number): number {
  const sb = roadSetback(rowWidth);
  return sb.datum === 'row' ? sb.distanceM : Math.max(0, sb.distanceM - rowWidth / 2);
}
function frontages(r: EngineResult): Map<string, number> {
  const m = new Map<string, number>();
  for (const e of r.roadEdges) {
    const a = r.plot[e.edgeIndex];
    const b = r.plot[(e.edgeIndex + 1) % r.plot.length];
    m.set(e.road.id, (m.get(e.road.id) ?? 0) + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  return m;
}
/** Use-test cap for the type on this site (Infinity when the type passes outright). */
function useCapM2(input: EngineInput, r: EngineResult): number {
  const t = input.buildingType;
  if (t === 'condo') return Infinity;
  const frByRoad = frontages(r);
  let row = 0;
  let fr = 0;
  for (const e of r.roadEdges) {
    const w = e.widthUsed;
    const len = frByRoad.get(e.road.id) ?? 0;
    if (w > row || (w === row && len > fr)) {
      row = w;
      fr = len;
    }
  }
  const st = input.site.nearestStation?.distM ?? null;
  if (t === 'hotel') {
    if (useTest('hotel', 81, row, fr, st).ok) return Infinity;
    return (80.4 * input.settings.avgUnitM2 * 100) / input.settings.efficiencyPct;
  }
  const u = useTest(t, 1e9, row, fr, st);
  return u.ok ? Infinity : u.cap ?? Infinity;
}
const allowed = (input: EngineInput, r: EngineResult) => Math.min(best(r), useCapM2(input, r));
const run = (input: EngineInput) => {
  const r = solveEnvelope(input);
  return { r, max: allowed(input, r), env: best(r) };
};

/** Best concept that the independent checker passes outright (both total GFA and primary-use area). */
function bestPassing(input: EngineInput, r: EngineResult) {
  let topGfa = 0;
  let topSingleGfa = 0;
  let topUse = 0;
  const use = useOf(input.buildingType);
  for (const c of solveConcepts(input, r)) {
    if (c.status !== 'ok' || !c.schedule || !c.design) continue;
    const chk = checkConcept({ plot: r.plot, plotAreaM2: r.plotAreaM2, buildingType: input.buildingType, settings: input.settings, roadEdges: r.roadEdges, site: guardedSite(input, r), farCapM2: r.farCap.total, concept: c });
    if (chk.rows.some((x) => x.status === 'fail')) continue;
    topGfa = Math.max(topGfa, c.schedule.gfaTotal);
    if (c.design.buildings.length === 1) topSingleGfa = Math.max(topSingleGfa, c.schedule.gfaTotal);
    topUse = Math.max(topUse, c.schedule.gfaByUse[use] ?? 0);
  }
  return { topGfa, topSingleGfa, topUse };
}

// --------------------------------------------------------------------------------------------
// geometry helpers
// --------------------------------------------------------------------------------------------
const sub = (a: Vec2, b: Vec2): Vec2 => [a[0] - b[0], a[1] - b[1]];
const dot = (a: Vec2, b: Vec2) => a[0] * b[0] + a[1] * b[1];
const centroid = (r: Ring): Vec2 => [r.reduce((s, p) => s + p[0], 0) / r.length, r.reduce((s, p) => s + p[1], 0) / r.length];

/** Frame on a plot edge: origin at its midpoint, u along it, n pointing into the plot. */
function edgeFrame(ring: Ring, i: number) {
  const a = ring[i];
  const b = ring[(i + 1) % ring.length];
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const u: Vec2 = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
  let n: Vec2 = [-u[1], u[0]];
  const o: Vec2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  if (dot(sub(centroid(ring), o), n) < 0) n = [-n[0], -n[1]];
  return { o, u, n, L };
}
const at = (f: ReturnType<typeof edgeFrame>, s: number, t: number): Vec2 => [f.o[0] + s * f.u[0] + t * f.n[0], f.o[1] + s * f.u[1] + t * f.n[1]];

/** Scale a preset plot about its frontage: sx along the road, sy away from it. The road edge stays on the road. */
function scalePlot(input: EngineInput, sx: number, sy: number): EngineInput {
  const out = clone(input);
  const front = input.site.edges.find((e) => e.kind === 'road')!.edgeIndex;
  const f = edgeFrame(input.plot, front);
  out.plot = input.plot.map((p) => {
    const d = sub(p, f.o);
    return at(f, sx * dot(d, f.u), sy * dot(d, f.n));
  });
  out.site.plot = out.plot;
  return out;
}

/** A straight public road along a plot edge whose near ROW line sits exactly on that edge. */
function roadAlong(ring: Ring, i: number, width: number, id: string, extra = 200): Road {
  const f = edgeFrame(ring, i);
  const half = f.L / 2 + extra;
  return { id, name: id, centreline: [at(f, -half, -width / 2), at(f, half, -width / 2)], rowWidth: width, rowSource: 'official', publicAccess: true, continuity10m: 'yes' } as Road;
}

/** Synthetic rectangular site (W along the road, D deep) on the soi22 zone, no station. */
function rectSite(type: BuildingType, W: number, D: number, roads: Array<{ edge: number; width: number }>, station: number | null = null): EngineInput {
  const base = clone(PRESETS.soi22.input);
  const plot: Ring = [[0, 0], [W, 0], [W, D], [0, D]];
  const site: SiteContext = {
    ...base.site,
    plot,
    roads: roads.map((r, k) => roadAlong(plot, r.edge, r.width, `road-${k}`)),
    edges: plot.map((_, j) => {
      const k = roads.findIndex((r) => r.edge === j);
      return k >= 0 ? { edgeIndex: j, kind: 'road' as const, roadId: `road-${k}`, score: 1, manual: false } : { edgeIndex: j, kind: 'boundary' as const, score: 0, manual: false };
    }),
    nearestStation: station == null ? null : { ...(base.site.nearestStation ?? { station: { id: 's', name: 's', line: 'x', position: [0, 0] } }), distM: station } as SiteContext['nearestStation'],
    ghosts: [],
    specialAreas: [],
  };
  return { ...base, plot, site, buildingType: type, settings: defaultSettings(type), overrides: [], rev: 1 };
}

const fmt = (v: number) => (Number.isFinite(v) ? Math.round(v).toLocaleString('en-US') : '∞');

// --------------------------------------------------------------------------------------------
// 1. plot scale
// --------------------------------------------------------------------------------------------
describe('monotonicity: plot scale on the same road', () => {
  for (const [name, fx] of Object.entries(PRESETS)) {
    for (const type of TYPES) {
      for (const axis of ['width', 'depth', 'both'] as const) {
        it(`${name} · ${type} · ${axis}: bigger plot never allows less`, () => {
          const bad: string[] = [];
          let prev: { k: number; max: number; area: number } | null = null;
          for (const k of FACTORS) {
            const [sx, sy] = axis === 'width' ? [k, 1] : axis === 'depth' ? [1, k] : [Math.sqrt(k), Math.sqrt(k)];
            const input = withType(scalePlot(fx.input, sx, sy), type);
            const { r, max } = run(input);
            expect(r.status).not.toBe('invalid');
            if (prev && r.plotAreaM2 >= prev.area - EPS && max < prev.max - EPS)
              bad.push(`×${prev.k} → ×${k}: plot ${fmt(prev.area)} → ${fmt(r.plotAreaM2)} m², allowed ${fmt(prev.max)} → ${fmt(max)} m²`);
            prev = { k, max, area: r.plotAreaM2 };
          }
          expect(bad).toEqual([]);
        });
      }
    }
  }
});

describe('monotonicity: statutory thresholds cap cleanly, never drop', () => {
  // Plot areas straddling every threshold: FAR 8 × area crosses 10,000 / 30,000 m²; rooms and use caps.
  const AREAS = [600, 900, 1000, 1200, 1250, 1300, 2000, 2500, 3500, 3750, 3800, 5000, 8000, 10000, 12000, 30000];
  const BANDS = [6, 8, 10, 11, 12, 16, 18, 24, 30];
  for (const type of TYPES) {
    for (const w of BANDS) {
      it(`${type} on a ${w} m road: plot 600 → 30,000 m² is non-decreasing and use caps hold`, () => {
        const bad: string[] = [];
        let prev: { a: number; max: number } | null = null;
        for (const a of AREAS) {
          const W = Math.max(20, Math.sqrt(a * 1.2));
          const input = rectSite(type, W, a / W, [{ edge: 0, width: w }]);
          const { r, max, env } = run(input);
          const cap = useCapM2(input, r);
          if (prev && max < prev.max - EPS) bad.push(`${fmt(prev.a)} → ${fmt(a)} m²: allowed ${fmt(prev.max)} → ${fmt(max)}`);
          // a use cap is a ceiling, never a floor drop: allowed = min(envelope, cap) exactly
          if (Number.isFinite(cap) && Math.abs(max - Math.min(env, cap)) > EPS) bad.push(`${fmt(a)} m²: use cap ${fmt(cap)} misapplied`);
          if (a >= 1000 && max <= 0) bad.push(`${fmt(a)} m²: nothing allowed`);
          prev = { a, max };
        }
        expect(bad).toEqual([]);
      });
    }
  }

  it('use caps match the statute by road class (no station)', () => {
    const rows: string[] = [];
    for (const w of [8, 11, 12, 16, 18, 30]) {
      for (const type of ['hotel', 'office', 'retail'] as const) {
        const input = rectSite(type, 80, 80, [{ edge: 0, width: w }]);
        const r = solveEnvelope(input);
        rows.push(`${type}@${w}:${fmt(useCapM2(input, r))}`);
      }
    }
    const hotelSettings = defaultSettings('hotel');
    const hotel80 = fmt((80.4 * hotelSettings.avgUnitM2 * 100) / hotelSettings.efficiencyPct);
    expect(rows).toEqual([
      `hotel@8:${hotel80}`, 'office@8:10,000', 'retail@8:5,000',
      `hotel@11:${hotel80}`, 'office@11:10,000', 'retail@11:5,000',
      'hotel@12:∞', 'office@12:∞', 'retail@12:10,000',
      'hotel@16:∞', 'office@16:∞', 'retail@16:∞',
      'hotel@18:∞', 'office@18:∞', 'retail@18:∞',
      'hotel@30:∞', 'office@30:∞', 'retail@30:∞',
    ]);
  });

  it('high-rise on a 10–17.9 m road caps at exactly 30,000 m², ≥ 18 m lifts the cap', () => {
    for (const type of TYPES) {
      for (const w of [10, 11, 12, 16, 18, 24, 30]) {
        const input = rectSite(type, 100, 100, [{ edge: 0, width: w }], 300); // FAR 80,000 m², station near
        const r = solveEnvelope(input);
        const h = r.envelopes.highrise;
        expect(h.allowed, `${type}@${w}`).toBe(true);
        if (w < 18) {
          expect(h.maxGfaLegal, `${type}@${w}`).toBeLessThanOrEqual(30000 + EPS);
          expect(h.maxGfaLegal, `${type}@${w}`).toBeGreaterThan(30000 - EPS);
        } else expect(h.maxGfaLegal, `${type}@${w}`).toBeGreaterThan(30000 + EPS);
      }
    }
  });
});

describe('monotonicity: best passing concept scales with the plot', () => {
  for (const [name, fx] of Object.entries(PRESETS)) {
    for (const type of TYPES) {
      it(`${name} · ${type}: concept yield grows without collapsing and stays legally capped`, () => {
        const bad: string[] = [];
        let prevUse = 0;
        let prevGfa = 0;
        for (const k of [1, 1.5, 2, 3]) {
          const input = withType(scalePlot(fx.input, Math.sqrt(k), Math.sqrt(k)), type);
          const { r } = run(input);
          const uCap = useCapM2(input, r);
          const { topGfa, topSingleGfa, topUse } = bestPassing(input, r);
          // Every passing concept must stay within FAR; single-building concepts within the legal
          // regime envelope (podium parking uses 3.0 m floors vs 3.6 m office upper floors);
          // primary business/hotel use area within the zoning use cap.
          const legalEnv = Math.max(
            r.envelopes.ordinary.allowed ? r.envelopes.ordinary.maxGfaLegal : 0,
            r.envelopes.highrise.allowed ? r.envelopes.highrise.maxGfaLegal : 0,
          );
          if (topGfa > r.farCap.total + EPS) bad.push(`×${k}: concept GFA ${fmt(topGfa)} > FAR ${fmt(r.farCap.total)}`);
          if (topSingleGfa > legalEnv + EPS) bad.push(`×${k}: single-building GFA ${fmt(topSingleGfa)} > legal envelope ${fmt(legalEnv)}`);
          if (Number.isFinite(uCap) && topUse > uCap + EPS) bad.push(`×${k}: use area ${fmt(topUse)} > use cap ${fmt(uCap)}`);
          // Primary use area never collapses when the plot grows (10% search-discretisation slack).
          if (topUse < prevUse * 0.9 - EPS) bad.push(`×${k}: use area ${fmt(prevUse)} → ${fmt(topUse)} m²`);
          // When uncapped by zoning use limits, total GFA also never collapses.
          if (!Number.isFinite(uCap) && topGfa < prevGfa * 0.9 - EPS) bad.push(`×${k}: GFA ${fmt(prevGfa)} → ${fmt(topGfa)} m²`);
          if (k >= 1.5 && topGfa <= 0) bad.push(`×${k}: no passing concept`);
          prevUse = Math.max(prevUse, topUse);
          prevGfa = Math.max(prevGfa, topGfa);
        }
        expect(bad).toEqual([]);
      });
    }
  }

  it('large-plot recipes stay healthy: hotel hits 80 rooms, courtyard & cluster do not collapse', () => {
    // soi22 × 3 hotel (8,251 m², 11 m road, no station ≤ 500 m): low-rise block packs ~80 rooms & courtyard works
    const hInput = withType(scalePlot(PRESETS.soi22.input, Math.sqrt(3), Math.sqrt(3)), 'hotel');
    const hRes = solveEnvelope(hInput);
    const hConcepts = solveConcepts(hInput, hRes);
    const hBlock = hConcepts.find((c) => c.id === 'lowrise-block')!;
    const hCourt = hConcepts.find((c) => c.id === 'courtyard')!;
    expect(hBlock.status).toBe('ok');
    expect(hBlock.schedule!.units).toBeGreaterThanOrEqual(75);
    expect(hBlock.schedule!.units).toBeLessThanOrEqual(80);
    expect(hCourt.status).toBe('ok');
    // 110×110 m condo on narrow road: cluster clamps strip count instead of failing
    const bigCondo = rectSite('condo', 110, 110, [{ edge: 0, width: 6 }]);
    const bigRes = solveEnvelope(bigCondo);
    const bigCluster = solveConcepts(bigCondo, bigRes).find((c) => c.id === 'lowrise-cluster')!;
    expect(bigCluster.status).toBe('ok');
    expect(bigCluster.schedule!.gfaTotal).toBeGreaterThan(20000);
  });
});

// --------------------------------------------------------------------------------------------
// 2. road width
// --------------------------------------------------------------------------------------------
describe('monotonicity: wider road never allows less', () => {
  const PLOTS: Array<[string, number, number]> = [['small 30×40', 30, 40], ['mid 50×60', 50, 60], ['large 80×70', 80, 70], ['deep 40×120', 40, 120]];
  for (const type of TYPES) {
    for (const [label, W, D] of PLOTS) {
      for (const station of [null, 300]) {
        it(`${type} · ${label} · ${station ? 'station' : 'no station'}: 5 → 40 m road`, () => {
          const bad: string[] = [];
          let prev: { w: number; max: number; hrLegal: number; hrPrac: number; noSb: number } | null = null;
          for (const w of WIDTHS) {
            const inp = rectSite(type, W, D, [{ edge: 0, width: w }], station);
            const { r, max } = run(inp);
            const hr = r.envelopes.highrise;
            const hrLegal = hr.allowed ? hr.maxGfaLegal : 0;
            const hrPrac = hr.allowed ? hr.maxGfaPractical : 0;
            // With Ord. 50 road-setback off, height plane + high-rise access + 30k cap + use caps
            // must be strictly non-decreasing on EVERY plot size.
            const inpNoSb = clone(inp);
            inpNoSb.settings.rulesOff = ['road-setback'];
            const noSb = run(inpNoSb).max;
            if (prev) {
              if (hrLegal < prev.hrLegal - EPS) bad.push(`hrLegal ${prev.w}→${w} m: ${fmt(prev.hrLegal)}→${fmt(hrLegal)}`);
              if (hrPrac < prev.hrPrac - EPS) bad.push(`hrPrac ${prev.w}→${w} m: ${fmt(prev.hrPrac)}→${fmt(hrPrac)}`);
              if (noSb < prev.noSb - EPS) bad.push(`no-setback ${prev.w}→${w} m: ${fmt(prev.noSb)}→${fmt(noSb)}`);
              // With all rules ON: Ord. 50 setback deepens at 5→6 m (0.5→3.0 m) and 10→20 m (1/10 ROW: 1→2 m).
              // On plots where ordinary wins, any dip cannot exceed the exact Ord. 50 setback strip;
              // everywhere else (and whenever setback does not deepen) it must be strictly non-decreasing.
              const dSb = Math.max(0, setbackFromRowM(w) - setbackFromRowM(prev.w));
              const ordWin = r.winner === 'ordinary' && dSb > 0;
              const sbBound = ordWin ? W * dSb * Math.max(1, r.envelopes.ordinary.floors) : 0;
              if (max < prev.max - sbBound - EPS) bad.push(`${prev.w} → ${w} m: ${fmt(prev.max)} → ${fmt(max)} m² (Ord. 50 bound ${fmt(sbBound)})`);
            }
            prev = { w, max, hrLegal, hrPrac, noSb };
          }
          expect(bad).toEqual([]);
        });
      }
    }
  }

  for (const [name, fx] of Object.entries(PRESETS)) {
    it(`${name} preset: widening its frontage road never allows less`, () => {
      const front = fx.input.site.edges.find((e) => e.kind === 'road')!.edgeIndex;
      const frontLen = edgeFrame(fx.input.plot, front).L;
      for (const type of TYPES) {
        let prev: { w: number; max: number; hrPrac: number; noSb: number } | null = null;
        for (const w of WIDTHS) {
          const input = withType(fx.input, type);
          const road = roadAlong(input.plot, front, w, 'swept');
          input.site.roads = [...input.site.roads, road];
          input.site.edges = input.site.edges.map((e) => (e.edgeIndex === front ? { ...e, roadId: 'swept' } : e));
          const { r, max } = run(input);
          const hrPrac = r.envelopes.highrise.allowed ? r.envelopes.highrise.maxGfaPractical : 0;
          const inpNoSb = clone(input);
          inpNoSb.settings.rulesOff = ['road-setback'];
          const noSb = run(inpNoSb).max;
          if (prev) {
            expect(hrPrac, `${type} hrPrac ${prev.w} → ${w} m`).toBeGreaterThanOrEqual(prev.hrPrac - EPS);
            expect(noSb, `${type} no-setback ${prev.w} → ${w} m`).toBeGreaterThanOrEqual(prev.noSb - EPS);
            const dSb = Math.max(0, setbackFromRowM(w) - setbackFromRowM(prev.w));
            const sbBound = r.winner === 'ordinary' && dSb > 0 ? frontLen * dSb * Math.max(1, r.envelopes.ordinary.floors) : 0;
            expect(max, `${type} ${prev.w} → ${w} m`).toBeGreaterThanOrEqual(prev.max - sbBound - EPS);
          }
          prev = { w, max, hrPrac, noSb };
        }
      }
    });
  }
});

// --------------------------------------------------------------------------------------------
// 3. corner plots
// --------------------------------------------------------------------------------------------
describe('monotonicity: a side soi never downgrades the main road', () => {
  for (const type of TYPES) {
    for (const wide of [11, 18, 30]) {
      for (const [W, D] of [[40, 40], [60, 60], [100, 90]] as const) {
        it(`${type} · ${W}×${D} on ${wide} m + 5 m soi`, () => {
          const single = solveEnvelope(rectSite(type, W, D, [{ edge: 0, width: wide }]));
          // soi listed FIRST so any first-road-wins shortcut would bite
          const both = rectSite(type, W, D, [{ edge: 1, width: 5 }, { edge: 0, width: wide }]);
          const dual = solveEnvelope(both);
          const tag = `${type} ${W}×${D} ${wide} m`;
          expect(dual.envelopes.highrise.allowed, tag).toBe(single.envelopes.highrise.allowed);
          // the 30,000 m² cap is set by the widest qualifying road, not the soi
          const capS = single.notices.find((n) => n.code === 'highrise.capped')?.text ?? 'none';
          const capD = dual.notices.find((n) => n.code === 'highrise.capped')?.text ?? 'none';
          expect(capD, tag).toBe(capS);
          if (wide >= 18) expect(capD, tag).toBe('none');
          // use eligibility also follows the wider road
          expect(useCapM2(both, dual), tag).toBe(useCapM2(rectSite(type, W, D, [{ edge: 0, width: wide }]), single));
          // the high-rise regime still clears the ordinary one when it did before
          if (single.winner === 'highrise' && W * D >= 3600) expect(dual.envelopes.highrise.maxGfaLegal, tag).toBeGreaterThan(0);
        });
      }
    }
  }
});

// --------------------------------------------------------------------------------------------
// 4. rule toggles
// --------------------------------------------------------------------------------------------
describe('monotonicity: switching one rule off never allows less', () => {
  const SITES: Array<[string, (t: BuildingType) => EngineInput]> = [
    ...Object.entries(PRESETS).map(([n, fx]) => [n, (t: BuildingType) => withType(fx.input, t)] as [string, (t: BuildingType) => EngineInput]),
    ['rect 100×90 on 11 m', (t) => rectSite(t, 100, 90, [{ edge: 0, width: 11 }])],
    ['rect 30×30 on 6 m', (t) => rectSite(t, 30, 30, [{ edge: 0, width: 6 }])],
  ];
  for (const [name, mk] of SITES) {
    for (const type of TYPES) {
      it(`${name} · ${type}`, () => {
        const base = mk(type);
        const on = run(base).max;
        const bad: string[] = [];
        for (const rule of RULES) {
          if (rule.types && !rule.types.includes(type)) continue;
          const input = clone(base);
          input.settings.rulesOff = [rule.id];
          const { r, max } = run(input);
          // a rule off can only remove a constraint; the use test is the 'use-permitted' rule itself
          const off = rule.id === 'use-permitted' ? best(r) : max;
          if (off < on - EPS) bad.push(`${rule.id} off: ${fmt(on)} → ${fmt(off)} m²`);
        }
        expect(bad).toEqual([]);
      });
    }
  }
});
