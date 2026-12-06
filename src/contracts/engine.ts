/**
 * Engine input/output (frozen contract). The engine runs in a Web Worker;
 * everything here must be structured-clone safe (plain data, no classes).
 */
import type { MultiPolygon, Polygon, Ring, Vec2, Vec3, Polyline } from './geometry';
import type { SiteContext, Road } from './site';
import type { Interpretations, RuleId, WaterfallStepId } from './rules';

export type BuildingType = 'condo' | 'hotel' | 'office' | 'retail';

/** Use of a prism / floor band. */
export type Use = 'residential' | 'hotel' | 'office' | 'retail' | 'lobby' | 'parking' | 'plant';

export type Regime = 'ordinary' | 'highrise';

export type AreaUnit = 'm2' | 'sqwah' | 'sqft';

export interface Settings {
  /** Ground-floor floor-to-floor, metres. Condo default 3.6. */
  groundFloorM: number;
  /** Upper-floor floor-to-floor, metres. Condo default 2.7 (≥ 2.60 legal, MR 55 ข้อ 22). */
  upperFloorM: number;
  /** Podium parking floor-to-floor, metres (≥ 2.10 clear → 3.0 default). */
  parkingFloorM: number;
  /** Rainwater retention FAR bonus, 0..20 (%). Plan ข้อ 55, total cap ข้อ 57. */
  rainBonusPct: number;
  /** Minimum practical plate width, metres (design assumption, NOT law). */
  minPlateWidthM: number;
  /** Net saleable / lettable ÷ GFA of the use floors, % (design assumption). */
  efficiencyPct: number;
  /** Average unit (condo) or key (hotel) net size, m² (design assumption). */
  avgUnitM2: number;
  /** Parking area per car incl. aisle share, m² (plan ข้อ 54 uses 30). */
  parkingM2PerCar: number;
  /** Display unit for areas. */
  areaUnit: AreaUnit;
  interpretations: Interpretations;
  /** Rules switched off in "explain" mode (never for concepts' legal result). */
  rulesOff: RuleId[];
}

/** Per-edge user overrides layered on top of SiteContext.edges / roads. */
export interface EdgeOverride {
  edgeIndex: number;
  kind?: 'road' | 'boundary';
  roadId?: string;
  rowWidth?: number;
}

export interface EngineInput {
  /** Monotonic revision; results carry it back so stale frames are dropped. */
  rev: number;
  plot: Ring;
  site: SiteContext;
  buildingType: BuildingType;
  settings: Settings;
  overrides: EdgeOverride[];
}

export type Severity = 'info' | 'warn' | 'error';

export interface Notice {
  severity: Severity;
  code: string; // stable machine code, e.g. "plot.outside-y10"
  text: string; // short English sentence for the UI
}

/** A horizontal band of the envelope: everything between z0 and z1 may hold this area. */
export interface EnvelopeSlice {
  z0: number;
  z1: number;
  /** Allowed area at this band (already intersected with every shape rule). */
  area: MultiPolygon;
  areaM2: number;
  /** Area surviving morphological opening by minPlateWidth (practical). */
  practical: MultiPolygon;
  practicalM2: number;
  /** 2 × max inscribed radius, metres. */
  plateWidthM: number;
}

export interface WaterfallStep {
  id: WaterfallStepId;
  label: string;
  /** Max GFA after this step, m². */
  gfaAfter: number;
  /** Change vs the previous step (≤ 0), m². */
  delta: number;
  binding: boolean;
  rules: RuleId[];
}

export interface Envelope {
  regime: Regime;
  /** False when the regime is not available at all (e.g. high-rise on a 5 m soi). */
  allowed: boolean;
  reason?: string;
  /** Ground-level buildable footprint (after setbacks / insets). */
  footprint: MultiPolygon;
  /** Max footprint area after the open-space cap, m². */
  footprintCapM2: number;
  slices: EnvelopeSlice[];
  /** Legal height ceiling of this regime: top of the highest floor the shape rules allow
   *  (< 23 m for ordinary; height plane / special area for high-rise). Independent of FAR. */
  heightCapM: number;
  /** Height at which the slices (filled up to the FAR / 9,999 m² cap at full footprint) stop. */
  fullAtM: number;
  maxGfaLegal: number;
  maxGfaPractical: number;
  floors: number;
  waterfall: WaterfallStep[];
  /** Outlines between the FAR-filled stack and the legal height ceiling (high-rise), for a wireframe. */
  capOutlines?: { z: number; area: MultiPolygon }[];
}

/** Volume removed by one rule, for the red hatched cutaways. */
export interface Cutaway {
  ruleId: RuleId;
  label: string; // "Road setback 6 m · Ord. 50"
  /** Removed volume as stacked bands. */
  bands: { z0: number; z1: number; area: MultiPolygon }[];
  /** Floor area this rule costs, m² (positive). */
  costM2: number;
}

/** A road edge as the engine resolved it (for road chips + checker). */
export interface ResolvedRoadEdge {
  /** Edge index in the guarded plot (`EngineResult.plot`). */
  edgeIndex: number;
  /** The same edge in the submitted plot: site tags and overrides use this index. */
  inputEdgeIndex?: number;
  road: Road;
  /** Width used (planned if any, else current/override). */
  widthUsed: number;
  /** ROW line on the plot side (current, or planned if widening applies). */
  nearRow: Polyline;
  /** Far side of the ROW (height-plane datum). */
  farRow: Polyline;
  /** Line from which the road setback is measured (centreline < 10 m, ROW line otherwise). */
  setbackDatum: Polyline;
  setbackM: number;
  /** Plot area lost to the ROW / planned ROW, m². */
  clippedM2: number;
}

// ---------- Designs ----------

export interface Prism {
  footprint: Polygon;
  z0: number;
  z1: number;
  floors: number;
  use: Use;
  /** Counts toward floor area (false only for open roof decks etc.). */
  countsGfa: boolean;
}

export interface DesignBuilding {
  id: string;
  /** Regime the recipe designed it for (the checker re-derives it). */
  regime: Regime;
  prisms: Prism[];
  /** Open 10 × 10 m roof deck square, for high-rises. */
  roofDeck?: Ring;
  /** Roof-deck level (top of highest occupied floor), metres. */
  roofZ: number;
  /** Highest point incl. parapet/roof structures, metres. */
  topZ: number;
}

export type SiteElementKind =
  | 'fire-road'
  | 'fire-truck-pad'
  | 'ambulance-pad'
  | 'surface-parking'
  | 'permeable'
  | 'pavers'
  | 'paved'
  | 'driveway'
  | 'rear-lane'
  | 'light-court'
  | 'courtyard';

export interface SiteElement {
  kind: SiteElementKind;
  area: Polygon;
}

export interface Design {
  buildings: DesignBuilding[];
  site: SiteElement[];
  /** Parking spaces provided, by placement. */
  parking: { podium: number; surface: number; basement: number };
}

export type ConceptKind =
  | 'tower' // Sukhumvit Tower: podium + tower
  | 'tower-slim' // Slim Point Tower: slender shaft centred on a podium terrace
  | 'lowrise-block' // single < 23 m / < 10,000 m² block
  | 'lowrise-cluster' // several < 23 m blocks around courts
  | 'courtyard' // < 23 m U-shaped block around a landscaped court
  | 'shophouse-row' // retail: 4 m bays along frontage
  | 'retail-block'; // retail: low-rise block

export interface AreaSchedule {
  gfaTotal: number;
  gfaByUse: Partial<Record<Use, number>>;
  far: number;
  footprintM2: number;
  openSpaceM2: number;
  permeableM2: number;
  heightM: number;
  floors: number;
  parkingRequired: number;
  parkingProvided: number;
  accessibleBays: number;
  parkingAreaM2: number;
  /** Net saleable / lettable area, m², and the efficiency used. */
  netM2: number;
  efficiencyPct: number;
  /** Units (condo), keys (hotel), or tenancies (retail/office). */
  units: number;
  unitsLabel: string;
  /** Usable area for EIA (item 30/31 4,000 m² test). */
  eiaUsableM2: number;
  /** Rainwater tank volume required by the chosen bonus, m³. */
  rainTankM3: number;
}

export interface Concept {
  id: ConceptKind;
  name: string;
  /** 'ok' = produced a design; 'unavailable' = greyed card with reason. */
  status: 'ok' | 'unavailable';
  reason?: string;
  design: Design | null;
  schedule: AreaSchedule | null;
  /** The recipe's own claims, compared with the checker to flag mismatches. */
  claims: { gfa: number; heightM: number; openSpaceM2: number; parkingProvided: number };
}

export interface RuleApplication {
  ruleId: RuleId;
  /** binding = this rule set the limit; applies = active but not binding. */
  status: 'binding' | 'applies' | 'na' | 'off';
  /** Short value text for the rule list, e.g. "6.0 m from centreline". */
  value: string;
  /** Interpretation used, if the rule has a switch. */
  reading?: string;
}

export interface EngineResult {
  rev: number;
  /** 'ok' normal; 'empty' nothing buildable (valid); 'invalid' plot refused. */
  status: 'ok' | 'empty' | 'invalid';
  notices: Notice[];
  /** Guarded plot ring (edge indices match roadEdges); plotAreaM2 is net of the road ROW. */
  plot: Ring;
  plotAreaM2: number;
  roadEdges: ResolvedRoadEdge[];
  farCap: { base: number; bonusPct: number; bonusM2: number; total: number };
  rules: RuleApplication[];
  envelopes: { ordinary: Envelope; highrise: Envelope };
  /** Regime with the larger practical GFA. */
  winner: Regime;
  cutaways: Cutaway[];
  /** Concepts arrive in a second message; null until then. */
  concepts: Concept[] | null;
  timingsMs: Record<string, number>;
}

// ---------- Worker protocol ----------

// ---------- Live massing tuner ----------

export interface TuneParams {
  /** Upper (use) floors of the main building. */
  floors: number;
  /** Shaft plate as % of the full envelope plate (35–100). */
  slimPct: number;
}

/** Live tuner ranges: slimness as % of the full envelope plate, floors past the legal stack. */
export const TUNE_SLIM_MIN = 35;
export const TUNE_SLIM_MAX = 100;
export const TUNE_FLOORS_OVER = 6;

export interface TuneBase {
  floors: number;
  slimPct: number;
  /** Slimness only applies to single-building schemes. */
  slimmable: boolean;
}

export interface TuneViolation {
  footprint: Polygon;
  z0: number;
  z1: number;
  ruleId: 'height-plane' | 'far' | 'regime';
}

export interface TuneOut {
  concept: Concept;
  base: TuneBase;
  params: TuneParams;
  /** Upper floors the envelope (2:1 plane, FAR, regime) allows at this slimness. */
  legalFloors: number;
  /** False when params equal the generated concept (the concept is returned untouched). */
  changed: boolean;
  violations: TuneViolation[];
}

export interface TuneRequest {
  seq: number;
  input: EngineInput;
  concept: Concept;
  /** null = the generated concept's own parameters (snap to legal). */
  params: TuneParams | null;
}

export type WorkerRequest = { type: 'solve'; input: EngineInput } | { type: 'tune'; req: TuneRequest };

export type WorkerResponse =
  | { type: 'envelope'; rev: number; result: EngineResult } // concepts === null
  | { type: 'concepts'; rev: number; concepts: Concept[]; checks: CheckResult[]; timingsMs: Record<string, number> }
  | { type: 'error'; rev: number; message: string }
  | { type: 'tuned'; seq: number; out: TuneOut; check: CheckResult; ms: number };

// ---------- Checker ----------

export type CheckStatus = 'pass' | 'fail' | 'info' | 'na';

export interface CheckRow {
  ruleId: RuleId;
  status: CheckStatus;
  /** Checker's own measurement and the limit, in `unit`. */
  measured: number | null;
  limit: number | null;
  unit: 'm2' | 'm' | 'ratio' | '%' | 'spaces' | 'count' | '';
  /** "≤" | "≥" | "<" — how measured compares with limit. */
  op: '<=' | '>=' | '<' | '>' | '=' | '';
  text: string;
  /** 3D positions to pin failures at. */
  pins: Vec3[];
}

export interface Mismatch {
  field: 'gfa' | 'heightM' | 'openSpaceM2' | 'parkingProvided';
  recipe: number;
  checker: number;
}

export interface CheckResult {
  conceptId: ConceptKind;
  rows: CheckRow[];
  pass: number;
  /** Rows that are pass or fail (info / na excluded). */
  total: number;
  gfa: number;
  mismatches: Mismatch[];
}

/** What the checker needs: the final design plus the legal context. */
export interface CheckInput {
  plot: Ring;
  plotAreaM2: number;
  buildingType: BuildingType;
  settings: Settings;
  roadEdges: ResolvedRoadEdge[];
  site: SiteContext;
  farCapM2: number;
  concept: Concept;
}

export type { Vec2 };
