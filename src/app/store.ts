/**
 * App store (owned by the lead). UI components read state and call actions;
 * they never compute law or geometry. Presets paint an instant first frame
 * from their fixture; every change then goes to the engine worker.
 */
import { create } from 'zustand';
import { nearestRoadConnection, type RoadConnection } from './connectRoad';
import type { Ring } from '../contracts/geometry';
import type {
  AreaUnit, BuildingType, CheckResult, Concept, ConceptKind, EdgeOverride, EngineInput, EngineResult, Regime, Settings, TuneOut, TuneParams,
} from '../contracts/engine';
import type { Interpretations, RuleId } from '../contracts/rules';
import type { PresetPlot } from '../contracts/site';
import type { ContextBuilding, SiteContext, Road } from '../contracts/site';
import { defaultSettings } from '../contracts/defaults';
import { SOI22, loadFixture, type LazyFixtureId } from '../../fixtures/lazy';
import type { SiteData } from '../data/types';
import { resolveSite } from '../data/resolveSite';
import { EngineBridge } from './bridge';
import { reresolve } from './site';
import { expandStudyPlot } from './buildingPlot';

export type PresetId = PresetPlot['id'] | 'custom';
export type Mode = 'concepts' | 'allowed';
export type ViewKind = '3d' | 'map';
export type Tool3D = 'orbit';
export type CameraKind = 'perspective' | 'axonometric';
export type SheetSnap = 'peek' | 'half' | 'full';

export interface SunState {
  /** Bangkok local date, YYYY-MM-DD. */
  date: string;
  /** Minutes after Bangkok midnight (UTC+7), 08:00–17:00. */
  minutes: number;
}

/** Height provenance of the context buildings currently loaded/drawn. */
export interface ContextHeightCounts {
  /** Buildings whose height is a recorded BMA BL_HEIGHT (source 'bma', not estimated). */
  recordedBma: number;
  /** Buildings whose height is estimated (levels × 3.2 m, or default). */
  estimated: number;
}

export interface TunedState {
  seq: number;
  out: TuneOut;
  check: CheckResult;
  ms: number;
}

export interface AppState {
  presetId: PresetId;
  plot: Ring;
  buildingType: BuildingType;
  settings: Settings;
  overrides: EdgeOverride[];

  mode: Mode;
  /** Whether the docked right-edge Laws & Plan drawer is open. */
  lawsOpen: boolean;
  /** True when the current plot came directly from clicking an existing building's wall footprint. */
  plotFromBuilding: boolean;
  view: ViewKind;
  /** True once the user has entered the 3D study view (controls map return link & URL sync). */
  hasEntered3D: boolean;
  /** 3D interaction mode (orbit + plot editing; building picking lives on the 2D map). */
  tool: Tool3D;
  /** True when entering 2D map straight into custom polygon draw mode. */
  mapStartDraw: boolean;
  camera: CameraKind;
  /** One-shot camera preset request from the canvas toolbar (seq bumps on every click). */
  viewRequest: { kind: 'iso' | 'street' | 'top'; seq: number } | null;
  sheet: SheetSnap;
  /** Which envelope the 3D view shows in "Allowed Envelope". */
  regimeView: Regime | 'winner';
  selectedConcept: ConceptKind | null;
  /** The user picked the concept on this plot/type; otherwise the flagship is auto-selected. */
  conceptPicked: boolean;
  /** Rule tapped in the list/waterfall → its cutaway is highlighted. */
  focusRule: RuleId | null;
  /** Deep-link target in Laws & Plan (scrolled & briefly highlighted). */
  lawTarget: { ruleId: RuleId; seq: number } | null;
  /** Whether the 2:1 Section Cut accordion is open (shows 3D section cut plane/marks). */
  sectionOpen: boolean;
  /** Whether the side-by-side Concept Compare overlay is open. */
  compareOpen: boolean;
  sun: SunState;
  /** Section cut position across the frontage, 0..1. */
  sectionCut: number;
  /** Concepts panel layout (kept for compatibility with compare overlay). */
  conceptView: 'cards' | 'compare';
  /** Height provenance of the context buildings loaded/drawn. */
  contextHeights: ContextHeightCounts;

  rev: number;
  site: SiteContext;
  /** All known roads (for re-matching edges after edits). */
  roads: Road[];
  solving: boolean;
  /** Concepts shown belong to an older revision (new ones computing). */
  conceptsStale: boolean;
  engineError: string | null;
  result: EngineResult | null;
  checks: CheckResult[];
  /** Last refusal message (e.g. self-intersecting drag), cleared on next good edit. */
  flash: string | null;
  /** Live tuner on the selected concept: requested parameters (null = as generated) and the checked result. */
  tune: TuneParams | null;
  tuned: TunedState | null;
  /** Rule row under the pointer / keyboard focus in "Allowed Envelope" (3D spotlight). */
  hoverRule: RuleId | null;

  setPreset(id: PresetId): void;
  setPlot(plot: Ring, opts?: { commit?: boolean; fromBuilding?: boolean }): void;
  expandBuildingLot(marginM?: number): void;
  setBuildingType(t: BuildingType): void;
  setSettings(p: Partial<Settings>): void;
  setInterpretation<K extends keyof Interpretations>(k: K, v: Interpretations[K]): void;
  toggleRuleOff(id: RuleId): void;
  setOverride(o: EdgeOverride): void;
  /** Tag the plot edge nearest to the closest public road as its frontage (no-frontage fix). */
  connectNearestRoad(): void;
  /** Tag `c.edgeIndex` as fronting `c.road` (a visible manual edge tag, like tapping the edge). */
  connectRoad(c: RoadConnection): void;
  /** Context buildings loaded around the plot (for the recovery hints). */
  contextBuildings: ContextBuilding[];
  setContextBuildings(b: ContextBuilding[]): void;
  clearOverride(edgeIndex: number): void;
  setAreaUnit(u: AreaUnit): void;
  setMode(m: Mode): void;
  setLawsOpen(open: boolean): void;
  openLaw(ruleId: RuleId): void;
  closeLaws(): void;
  setView(v: ViewKind): void;
  /** Coachmark under Concept Designs after entering 3D on a new plot in Allowed Envelope. */
  coachConcepts: boolean;
  /** Plot/preset when the 2D map was opened, to tell a new pick from "Back to 3D". */
  mapOpenedOn: { plot: Ring; presetId: PresetId } | null;
  dismissCoach(): void;
  setTool(t: Tool3D): void;
  enterMapDraw(): void;
  clearMapStartDraw(): void;
  setCamera(c: CameraKind): void;
  requestView(kind: 'iso' | 'street' | 'top'): void;
  setSheet(s: SheetSnap): void;
  setRegimeView(r: Regime | 'winner'): void;
  selectConcept(c: ConceptKind | null): void;
  setFocusRule(r: RuleId | null): void;
  setSectionOpen(o: boolean): void;
  setCompareOpen(o: boolean): void;
  setSun(s: Partial<SunState>): void;
  setSectionCut(c: number): void;
  setConceptView(v: 'cards' | 'compare'): void;
  setContextHeights(h: ContextHeightCounts): void;
  setFlash(msg: string | null): void;
  setRoads(roads: Road[]): void;
  /** Baked site pack (zones, roads, special areas, stations); null until loaded. */
  siteData: SiteData | null;
  setSiteData(d: SiteData): void;
  setSite(site: SiteContext): void;
  /** Push the current inputs to the engine worker. */
  solve(): void;
  /** Re-stack the selected concept (null = as generated) and run the checker on it. */
  requestTune(params: TuneParams | null): void;
  resetTune(): void;
  setHoverRule(r: RuleId | null): void;
}

let tuneSeq = 0;

export function engineInput(st: AppState): EngineInput {
  return { rev: st.rev, plot: st.plot, site: { ...st.site, plot: st.plot }, buildingType: st.buildingType, settings: st.settings, overrides: st.overrides };
}

function bangkokToday(): SunState {
  const now = new Date(Date.now() + 7 * 3600 * 1000);
  return { date: now.toISOString().slice(0, 10), minutes: 15 * 60 };
}

function fixtureFor(id: PresetId, t: BuildingType): LazyFixtureId | null {
  if (id === 'custom') return null;
  if (id === 'soi22' && t === 'retail') return 'soi22-retail';
  return id;
}

let bridge: EngineBridge | null = null;

export const useApp = create<AppState>((set, get) => {
  const getBridge = () => {
    if (bridge || typeof Worker === 'undefined') return bridge;
    bridge = new EngineBridge({
      onEnvelope(result) {
        if (result.rev < get().rev) return;
        set({ result: { ...result, concepts: get().result?.concepts ?? null }, conceptsStale: true, engineError: null });
      },
      onConcepts(rev, concepts, checks) {
        if (rev < get().rev) return;
        const r = get().result;
        const sel = get().selectedConcept;
        const keep = get().conceptPicked && sel && concepts.some((c) => c.id === sel && c.status === 'ok') ? sel : flagship(concepts, checks);
        tuneSeq++;
        set({ result: r ? { ...r, concepts } : r, checks, conceptsStale: false, selectedConcept: keep, tune: null, tuned: null });
      },
      onError(_rev, message) {
        set({ engineError: message });
      },
      onBusy(busy) {
        set({ solving: busy });
      },
      onTuned(seq, out, check, ms) {
        if (seq !== tuneSeq) return; // superseded or reset
        set({ tuned: { seq, out, check, ms } });
      },
    });
    return bridge;
  };
  /** Bump revision and solve. */
  const bump = (patch: Partial<AppState>) => {
    tuneSeq++;
    set({ tune: null, tuned: null, ...patch, rev: get().rev + 1 });
    get().solve();
  };
  /** Paint the preset's fixture frame (lazy chunk), then solve live. */
  // a concept the user (or a deep link) picked survives a preset frame that still offers it fitted
  const keepOrFlagship = (concepts: Concept[], checks: CheckResult[]): ConceptKind | null => {
    const sel = get().selectedConcept;
    return get().conceptPicked && sel && concepts.some((c) => c.id === sel && c.status === 'ok') ? sel : flagship(concepts, checks);
  };
  const showPreset = (id: PresetId, t: BuildingType) => {
    const fid = fixtureFor(id, t);
    if (!fid) {
      bump({});
      return;
    }
    loadFixture(fid)
      .then((fx) => {
        if (get().presetId !== id) return; // user moved on
        const same = fx.input.buildingType === t;
        set({ result: same ? fx.result : { ...fx.result, concepts: null }, checks: same ? fx.checks : [], site: fx.input.site, plot: fx.input.plot, conceptsStale: true, ...(same && fx.result.concepts ? { selectedConcept: keepOrFlagship(fx.result.concepts, fx.checks) } : {}) });
        bump({});
      })
      .catch(() => bump({}));
  };
  const initial = SOI22;
  return {
    presetId: 'soi22',
    plot: initial.input.plot,
    buildingType: 'condo',
    settings: defaultSettings('condo'),
    overrides: [],
    mode: 'concepts',
    lawsOpen: false,
    plotFromBuilding: false,
    view: '3d', // land in 3D on the Soi 22 example; the toolbar Map button opens the 2D map
    hasEntered3D: true,
    tool: 'orbit',
    mapStartDraw: false,
    camera: 'perspective',
    viewRequest: null,
    sheet: 'peek',
    regimeView: 'winner',
    selectedConcept: initial.result.concepts ? flagship(initial.result.concepts, initial.checks) : firstOk(initial.result),
    conceptPicked: false,
    focusRule: null,
    lawTarget: null,
    sectionOpen: false,
    compareOpen: false,
    tune: null,
    tuned: null,
    hoverRule: null,
    sun: bangkokToday(),
    sectionCut: 0.5,
    conceptView: 'cards',
    contextHeights: { recordedBma: 0, estimated: 0 },
    rev: 1,
    site: initial.input.site,
    roads: initial.input.site.roads,
    siteData: null,
    solving: false,
    conceptsStale: false,
    engineError: null,
    result: initial.result,
    checks: initial.checks,
    flash: null,

    solve() {
      const st = get();
      const b = getBridge();
      if (!b) return;
      b.solve(engineInput(st));
    },
    setPreset(id) {
      set({
        presetId: id,
        overrides: [],
        focusRule: null,
        conceptPicked: false,
        plotFromBuilding: false,
        lawsOpen: false,
        tool: 'orbit',
        ...(id !== 'custom' ? { view: '3d' as const, hasEntered3D: true } : {}),
        // picked from the 2D map straight into 3D: same coachmark rule as setView
        ...(id !== 'custom' && get().view === 'map'
          ? { coachConcepts: get().mode === 'allowed' && get().mapOpenedOn?.presetId !== id, mapOpenedOn: null }
          : {}),
      });
      showPreset(id, get().buildingType);
    },
    setPlot(plot, opts) {
      const data = get().siteData;
      // baked resolver once the pack is in; nearby-road matcher until then
      const site = data ? resolveSite(plot, data, get().site) : reresolve(plot, get().site, get().roads);
      bump({
        plot,
        site,
        presetId: 'custom',
        flash: null,
        conceptPicked: false,
        plotFromBuilding: Boolean(opts?.fromBuilding),
        ...(opts?.commit ? { tool: 'orbit' as const } : {}),
      });
    },
    expandBuildingLot(marginM = 5) {
      const expanded = expandStudyPlot(get().plot, marginM);
      if (!expanded.ok) {
        set({ flash: expanded.reason ?? 'Could not expand plot boundary.' });
        return;
      }
      get().setPlot(expanded.ring, { commit: true, fromBuilding: false });
    },
    setSiteData(d) {
      set({ siteData: d, roads: d.roads });
      // a custom plot set before the data pack arrived (deep link, quick draw) still carries the
      // preset's zone and roads: resolve it properly now, or an outside-Y.10 plot would read as inside
      const st = get();
      if (st.presetId === 'custom') bump({ site: resolveSite(st.plot, d, st.site) });
    },
    setBuildingType(t) {
      const s = defaultSettings(t);
      bump({ conceptPicked: false, buildingType: t, settings: { ...s, interpretations: get().settings.interpretations, rainBonusPct: get().settings.rainBonusPct, areaUnit: get().settings.areaUnit, rulesOff: get().settings.rulesOff } });
    },
    setSettings(p) {
      bump({ settings: { ...get().settings, ...p } });
    },
    setInterpretation(k, v) {
      const s = get().settings;
      bump({ settings: { ...s, interpretations: { ...s.interpretations, [k]: v } } });
    },
    toggleRuleOff(id) {
      const s = get().settings;
      const off = s.rulesOff.includes(id) ? s.rulesOff.filter((r) => r !== id) : [...s.rulesOff, id];
      bump({ settings: { ...s, rulesOff: off } });
    },
    setOverride(o) {
      const rest = get().overrides.filter((x) => x.edgeIndex !== o.edgeIndex);
      bump({ overrides: [...rest, o] });
    },
    connectNearestRoad() {
      const st = get();
      const c = nearestRoadConnection(st.plot, [...st.site.roads, ...st.roads]);
      if (!c) {
        set({ flash: 'No public road found within 250 m of this plot.' });
        return;
      }
      get().connectRoad(c);
    },
    contextBuildings: [],
    setContextBuildings(b) {
      set({ contextBuildings: b });
    },
    connectRoad(c) {
      const st = get();
      const roads = st.site.roads.some((r) => r.id === c.road.id) ? st.site.roads : [...st.site.roads, c.road];
      const rest = st.overrides.filter((x) => x.edgeIndex !== c.edgeIndex);
      bump({ site: { ...st.site, roads }, overrides: [...rest, { edgeIndex: c.edgeIndex, kind: 'road', roadId: c.road.id }] });
    },
    clearOverride(i) {
      bump({ overrides: get().overrides.filter((x) => x.edgeIndex !== i) });
    },
    setAreaUnit(u) {
      set({ settings: { ...get().settings, areaUnit: u } });
    },
    setMode(m) {
      set({
        coachConcepts: false,
        mode: m,
        view: '3d',
        hasEntered3D: true,
        hoverRule: null,
        compareOpen: false,
      });
    },
    setLawsOpen(open) {
      set({
        lawsOpen: open,
        hoverRule: null,
        compareOpen: false,
        ...(!open ? { lawTarget: null } : {}),
      });
    },
    openLaw(ruleId) {
      const st = get();
      set({
        lawsOpen: true,
        hoverRule: null,
        compareOpen: false,
        lawTarget: { ruleId, seq: (st.lawTarget?.seq ?? 0) + 1 },
      });
    },
    closeLaws() {
      set({
        lawsOpen: false,
        lawTarget: null,
      });
    },
    coachConcepts: false,
    mapOpenedOn: null,
    dismissCoach() {
      set({ coachConcepts: false });
    },
    setView(v) {
      const st = get();
      const fromMap = v === '3d' && st.view === 'map';
      const opened = st.mapOpenedOn;
      const changed = !opened || opened.plot !== st.plot || opened.presetId !== st.presetId;
      set({
        view: v,
        hoverRule: null,
        ...(v === '3d' ? { hasEntered3D: true, mapStartDraw: false } : {}),
        ...(v === 'map' ? { coachConcepts: false, mapOpenedOn: { plot: st.plot, presetId: st.presetId } } : {}),
        ...(fromMap ? { coachConcepts: st.mode === 'allowed' && changed, mapOpenedOn: null } : {}),
      });
    },
    setTool(t) {
      set({ tool: t });
    },
    enterMapDraw() {
      const st = get();
      set({
        coachConcepts: false,
        mapOpenedOn: { plot: st.plot, presetId: st.presetId },
        view: 'map',
        mapStartDraw: true,
        lawsOpen: false,
        hoverRule: null,
        compareOpen: false,
      });
    },
    clearMapStartDraw() {
      set({ mapStartDraw: false });
    },
    requestView(kind) {
      set({ viewRequest: { kind, seq: (get().viewRequest?.seq ?? 0) + 1 } });
    },
    setCamera(c) {
      set({ camera: c });
    },
    setSheet(s) {
      set({ sheet: s });
    },
    setRegimeView(r) {
      set({ regimeView: r });
    },
    selectConcept(c) {
      tuneSeq++;
      set({ selectedConcept: c, conceptPicked: c !== null, tune: null, tuned: null });
    },
    requestTune(params) {
      const st = get();
      const concept = st.result?.concepts?.find((c) => c.id === st.selectedConcept && c.status === 'ok');
      const b = getBridge();
      if (!concept || !b) return;
      const seq = ++tuneSeq;
      set({ tune: params });
      b.tune({ seq, input: engineInput(st), concept, params });
    },
    resetTune() {
      tuneSeq++;
      set({ tune: null, tuned: null });
    },
    setHoverRule(r) {
      if (get().hoverRule !== r) set({ hoverRule: r });
    },
    setFocusRule(r) {
      set({ focusRule: r });
    },
    setSectionOpen(o) {
      set({ sectionOpen: o });
    },
    setCompareOpen(o) {
      set({ compareOpen: o, conceptView: o ? 'compare' : 'cards' });
    },
    setSectionCut(c) {
      set({ sectionCut: Math.min(1, Math.max(0, c)) });
    },
    setConceptView(v) {
      set({ conceptView: v, compareOpen: v === 'compare' });
    },
    setSun(s) {
      const prev = get().sun;
      const nextMin = s.minutes !== undefined ? Math.min(17 * 60, Math.max(8 * 60, s.minutes)) : prev.minutes;
      set({ sun: { date: s.date ?? prev.date, minutes: nextMin } });
    },
    setContextHeights(h) {
      set({ contextHeights: h });
    },
    setFlash(msg) {
      set({ flash: msg });
    },
    setRoads(roads) {
      const m = new Map<string, Road>(get().roads.map((r) => [r.id, r]));
      for (const r of roads) m.set(r.id, r);
      set({ roads: [...m.values()] });
    },
    setSite(site) {
      bump({ site, plot: site.plot });
    },
  };
});

/** The flagship concept: fully passing first, then the largest floor area. */
function flagship(concepts: Concept[], checks: CheckResult[]): ConceptKind | null {
  const score = (c: Concept) => {
    const k = checks.find((x) => x.conceptId === c.id);
    const pass = k ? k.pass === k.total : false;
    return (pass ? 1e9 : 0) + (c.schedule?.gfaTotal ?? 0);
  };
  const ok = concepts.filter((c) => c.status === 'ok');
  if (!ok.length) return null;
  return ok.reduce((a, b) => (score(b) > score(a) ? b : a)).id;
}

function firstOk(r: EngineResult): ConceptKind | null {
  return r.concepts?.find((c) => c.status === 'ok')?.id ?? null;
}

/** Envelope currently shown (winner or forced regime). */
export function shownRegime(s: Pick<AppState, 'regimeView' | 'result'>): Regime {
  if (s.regimeView !== 'winner') return s.regimeView;
  return s.result?.winner ?? 'ordinary';
}
