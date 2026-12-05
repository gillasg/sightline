/**
 * App store (owned by the lead). UI components read state and call actions;
 * they never compute law or geometry. Until the engine worker is wired in,
 * `solve` serves fixtures for presets (fixture mode).
 */
import { create } from 'zustand';
import type { Ring } from '../contracts/geometry';
import type {
  AreaUnit, BuildingType, CheckResult, ConceptKind, EdgeOverride, EngineResult, Regime, Settings,
} from '../contracts/engine';
import type { Interpretations, RuleId } from '../contracts/rules';
import type { PresetPlot } from '../contracts/site';
import { defaultSettings } from '../contracts/defaults';
import { FIXTURES, type FixtureId } from '../../fixtures';

export type PresetId = PresetPlot['id'] | 'custom';
export type Mode = 'allowed' | 'concepts';
export type ViewKind = '3d' | 'map';
export type CameraKind = 'perspective' | 'axonometric';
export type SheetSnap = 'peek' | 'half' | 'full';

export interface SunState {
  /** Bangkok local date, YYYY-MM-DD. */
  date: string;
  /** Minutes after Bangkok midnight (UTC+7). */
  minutes: number;
}

export interface AppState {
  presetId: PresetId;
  plot: Ring;
  buildingType: BuildingType;
  settings: Settings;
  overrides: EdgeOverride[];

  mode: Mode;
  view: ViewKind;
  camera: CameraKind;
  sheet: SheetSnap;
  /** Which envelope the 3D view shows in "What's allowed". */
  regimeView: Regime | 'winner';
  selectedConcept: ConceptKind | null;
  /** Rule tapped in the list/waterfall → its cutaway is highlighted. */
  focusRule: RuleId | null;
  referenceOpen: boolean;
  sun: SunState;

  rev: number;
  solving: boolean;
  result: EngineResult | null;
  checks: CheckResult[];
  /** Last refusal message (e.g. self-intersecting drag), cleared on next good edit. */
  flash: string | null;

  setPreset(id: PresetId): void;
  setPlot(plot: Ring, opts?: { commit?: boolean }): void;
  setBuildingType(t: BuildingType): void;
  setSettings(p: Partial<Settings>): void;
  setInterpretation<K extends keyof Interpretations>(k: K, v: Interpretations[K]): void;
  toggleRuleOff(id: RuleId): void;
  setOverride(o: EdgeOverride): void;
  clearOverride(edgeIndex: number): void;
  setAreaUnit(u: AreaUnit): void;
  setMode(m: Mode): void;
  setView(v: ViewKind): void;
  setCamera(c: CameraKind): void;
  setSheet(s: SheetSnap): void;
  setRegimeView(r: Regime | 'winner'): void;
  selectConcept(c: ConceptKind | null): void;
  setFocusRule(r: RuleId | null): void;
  setReferenceOpen(o: boolean): void;
  setSun(s: Partial<SunState>): void;
  setFlash(msg: string | null): void;
}

function bangkokToday(): SunState {
  const now = new Date(Date.now() + 7 * 3600 * 1000);
  return { date: now.toISOString().slice(0, 10), minutes: 15 * 60 };
}

function fixtureFor(id: PresetId, t: BuildingType): FixtureId | null {
  if (id === 'custom') return null;
  if (id === 'soi22' && t === 'retail') return 'soi22-retail';
  return id;
}

export const useApp = create<AppState>((set, get) => {
  const loadFixture = () => {
    const { presetId, buildingType } = get();
    const fid = fixtureFor(presetId, buildingType);
    if (!fid) return;
    const fx = FIXTURES[fid];
    set({ result: fx.result, checks: fx.checks, solving: false, selectedConcept: get().selectedConcept ?? firstOk(fx.result) });
  };
  const initial = FIXTURES.soi22;
  return {
    presetId: 'soi22',
    plot: initial.input.plot,
    buildingType: 'condo',
    settings: defaultSettings('condo'),
    overrides: [],
    mode: 'allowed',
    view: '3d',
    camera: 'perspective',
    sheet: 'peek',
    regimeView: 'winner',
    selectedConcept: firstOk(initial.result),
    focusRule: null,
    referenceOpen: false,
    sun: bangkokToday(),
    rev: 1,
    solving: false,
    result: initial.result,
    checks: initial.checks,
    flash: null,

    setPreset(id) {
      const fid = fixtureFor(id, get().buildingType);
      const plot = fid ? FIXTURES[fid].input.plot : get().plot;
      set({ presetId: id, plot, overrides: [], selectedConcept: null, focusRule: null, rev: get().rev + 1 });
      loadFixture();
    },
    setPlot(plot) {
      set({ plot, presetId: 'custom', rev: get().rev + 1, flash: null });
    },
    setBuildingType(t) {
      const s = defaultSettings(t);
      set({ buildingType: t, settings: { ...s, interpretations: get().settings.interpretations, rainBonusPct: get().settings.rainBonusPct, areaUnit: get().settings.areaUnit }, selectedConcept: null, rev: get().rev + 1 });
      loadFixture();
    },
    setSettings(p) {
      set({ settings: { ...get().settings, ...p }, rev: get().rev + 1 });
    },
    setInterpretation(k, v) {
      const s = get().settings;
      set({ settings: { ...s, interpretations: { ...s.interpretations, [k]: v } }, rev: get().rev + 1 });
    },
    toggleRuleOff(id) {
      const s = get().settings;
      const off = s.rulesOff.includes(id) ? s.rulesOff.filter((r) => r !== id) : [...s.rulesOff, id];
      set({ settings: { ...s, rulesOff: off }, rev: get().rev + 1 });
    },
    setOverride(o) {
      const rest = get().overrides.filter((x) => x.edgeIndex !== o.edgeIndex);
      set({ overrides: [...rest, o], rev: get().rev + 1 });
    },
    clearOverride(i) {
      set({ overrides: get().overrides.filter((x) => x.edgeIndex !== i), rev: get().rev + 1 });
    },
    setAreaUnit(u) {
      set({ settings: { ...get().settings, areaUnit: u } });
    },
    setMode(m) {
      set({ mode: m });
    },
    setView(v) {
      set({ view: v });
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
      set({ selectedConcept: c });
    },
    setFocusRule(r) {
      set({ focusRule: r });
    },
    setReferenceOpen(o) {
      set({ referenceOpen: o });
    },
    setSun(s) {
      set({ sun: { ...get().sun, ...s } });
    },
    setFlash(msg) {
      set({ flash: msg });
    },
  };
});

function firstOk(r: EngineResult): ConceptKind | null {
  return r.concepts?.find((c) => c.status === 'ok')?.id ?? null;
}

/** Envelope currently shown (winner or forced regime). */
export function shownRegime(s: Pick<AppState, 'regimeView' | 'result'>): Regime {
  if (s.regimeView !== 'winner') return s.regimeView;
  return s.result?.winner ?? 'ordinary';
}
