/**
 * Rule registry: the single source the checklist, rule list, waterfall,
 * red cutaways and Reference drawer are generated from.
 *
 * Adding / changing a rule is a 3-file edit:
 *   1. src/law/rules.ts       — this definition (clause, summary)
 *   2. src/engine/rules/*.ts   — what geometry it removes
 *   3. src/checker/rows/*.ts   — how the checker re-measures it
 * (plus its id in src/contracts/rules.ts if it is new).
 */
import type { RuleCategory, RuleId, OpenQuestionId, WaterfallStepId } from '../contracts/rules';
import type { BuildingType } from '../contracts/engine';

export interface ClauseRef {
  /** Short citation as shown in chips, e.g. "Ord. 50". */
  short: string;
  /** Full instrument + clause, English. */
  full: string;
  /** Thai clause label, e.g. "ข้อบัญญัติ กทม. 2544 ข้อ 50" (docs/Reference drawer only). */
  th: string;
}

export interface RuleDef {
  id: RuleId;
  title: string;
  category: RuleCategory;
  /** One-line plain-English summary for the rule list. */
  summary: string;
  /** Longer note for the Reference drawer. */
  detail: string;
  clauses: ClauseRef[];
  /** False for design checks we add (plate width) — UI labels them "not law". */
  isLaw: boolean;
  /** Does switching it off in explain mode change the envelope? */
  shapesEnvelope: boolean;
  /** Waterfall step this rule feeds, if any. */
  step?: WaterfallStepId;
  /** Open question(s) behind its interpretation. */
  questions?: OpenQuestionId[];
  /** Building types it applies to (all if omitted). */
  types?: BuildingType[];
}

const PLAN = 'Bangkok Comprehensive Plan B.E. 2556 (MR, Royal Gazette vol. 130 part 41 ก)';
const ORD = 'BMA Building Control Ordinance B.E. 2544';
const MR55 = 'Ministerial Regulation No. 55 (B.E. 2543), as amended';
const MR33 = 'Ministerial Regulation No. 33 (B.E. 2535), as amended by MR 50 and MR 69';
const MR7 = 'Ministerial Regulation No. 7 (B.E. 2517), as amended by MR 64';

export const RULES: RuleDef[] = [
  {
    id: 'zone', title: 'Zone Y.10', category: 'zoning', isLaw: true, shapesEnvelope: false,
    summary: 'Plot must lie in one of the 13 Y.10 sub-zones (high-density residential, brown).',
    detail: 'Zone from the official CPUD land-use plan layer (2556). FAR/OSR from our reading of ข้อ 17, not the layer attributes. A plot crossing the zone edge is flagged (open question #29).',
    clauses: [{ short: 'Plan ข้อ 17', full: `${PLAN}, clause 17`, th: 'ผังเมืองรวม กทม. 2556 ข้อ 17' }],
    questions: [29],
  },
  {
    id: 'far', title: 'Floor area ratio 8', category: 'zoning', isLaw: true, shapesEnvelope: true, step: 'far-cap',
    summary: 'Total floor area of all buildings ≤ 8 × plot area.',
    detail: 'Floor area counts every usable storey to the outer face of walls, including basements, parking floors and balconies; uncovered roof decks are excluded (research/06).',
    clauses: [{ short: 'Plan ข้อ 17', full: `${PLAN}, clause 17 (FAR); clause 4 (definition)`, th: 'ผังเมืองรวม กทม. 2556 ข้อ 4, ข้อ 17' }],
    questions: [2, 17, 19],
  },
  {
    id: 'far-bonus-rain', title: 'Rainwater bonus', category: 'zoning', isLaw: true, shapesEnvelope: true, step: 'far-cap',
    summary: 'Retain ≥ 1 m³ per 50 m² of land for +5% FAR, proportionally more up to +20%.',
    detail: 'Plan ข้อ 55; all bonuses together capped at +20% (ข้อ 57). Required open space is then computed from the actual total floor area including the bonus.',
    clauses: [
      { short: 'Plan ข้อ 55', full: `${PLAN}, clause 55`, th: 'ผังเมืองรวม กทม. 2556 ข้อ 55' },
      { short: 'Plan ข้อ 57', full: `${PLAN}, clause 57 (20% cap)`, th: 'ผังเมืองรวม กทม. 2556 ข้อ 57' },
    ],
  },
  {
    id: 'osr', title: 'Open space ratio 4%', category: 'zoning', isLaw: true, shapesEnvelope: true, step: 'open-space',
    summary: 'Uncovered open ground ≥ 4% of total floor area (not of plot area).',
    detail: 'OSR is measured against floor area, so the more you build the more ground must stay open. It may not fall below the building-control open space.',
    clauses: [{ short: 'Plan ข้อ 17', full: `${PLAN}, clause 17; clause 4 (definition)`, th: 'ผังเมืองรวม กทม. 2556 ข้อ 17' }],
    questions: [20],
  },
  {
    id: 'open-space-bc', title: 'Building-control open space', category: 'shape', isLaw: true, shapesEnvelope: true, step: 'open-space',
    summary: 'Residential: ≥ 30% of plot (and of largest floor). Other uses: ≥ 10%.',
    detail: 'Ord. 52(1)/(2) measure against land; MR 55 ข้อ 33 against the largest floor; MR 33 ข้อ 6 repeats 30% for residential high-rises. The tool applies all and takes the strictest. Open-air parking counts as open space.',
    clauses: [
      { short: 'Ord. 52', full: `${ORD}, clause 52`, th: 'ข้อบัญญัติ กทม. 2544 ข้อ 52' },
      { short: 'MR 55 ข้อ 33', full: `${MR55}, clause 33`, th: 'กฎกระทรวง ฉบับที่ 55 ข้อ 33' },
      { short: 'MR 33 ข้อ 6', full: `${MR33}, clause 6`, th: 'กฎกระทรวง ฉบับที่ 33 ข้อ 6' },
    ],
    questions: [27],
  },
  {
    id: 'permeable', title: '50% permeable + fire road', category: 'zoning', isLaw: true, shapesEnvelope: true, step: 'permeable-fireroad',
    summary: 'Half the open space must be permeable planting ground; a paved 6 m fire road cannot count.',
    detail: 'Every zone clause requires ≥ 50% of open space to be permeable. Default reading: 50% of the open space actually provided (literal, stricter). Switch: 50% of the open space required. On high-rises the 6 m fire road ring eats the inset, so the footprint shrinks to make room (#36).',
    clauses: [{ short: 'Plan ข้อ 17', full: `${PLAN}, clause 17 (permeable 50%)`, th: 'ผังเมืองรวม กทม. 2556 ข้อ 17' }],
    questions: [25, 36],
  },
  {
    id: 'use-permitted', title: 'Use permitted here', category: 'zoning', isLaw: true, shapesEnvelope: false,
    summary: 'Hotels > 80 rooms, offices > 10,000 m², commerce > 5,000 m² need a wider road or a station within 500 m.',
    detail: 'Road classes per ข้อ 36: a plot side ≥ 12/16 m on that road, which runs on to another public road. Reach reading #28 (strict: the fronting road). Station distance from official station points (#9).',
    clauses: [
      { short: 'Plan ข้อ 17', full: `${PLAN}, clause 17(8)–(10)`, th: 'ผังเมืองรวม กทม. 2556 ข้อ 17' },
      { short: 'Plan ข้อ 36', full: `${PLAN}, clause 36`, th: 'ผังเมืองรวม กทม. 2556 ข้อ 36' },
      { short: 'Plan ข้อ 37', full: `${PLAN}, clause 37 (station distance)`, th: 'ผังเมืองรวม กทม. 2556 ข้อ 37' },
    ],
    questions: [9, 28, 32],
  },
  {
    id: 'planned-road', title: 'Planned road widening', category: 'zoning', isLaw: true, shapesEnvelope: true, step: 'setbacks',
    summary: 'Where a road is due to be widened, setbacks and the height plane use the planned ROW line.',
    detail: 'Plan ข้อ 36 para 2 (widening of listed roads) and ข้อ 45 (land inside a planned road is for transport only). Planned ROW from the official 2556 transport-projects layer, e.g. ข54 Soi 26 → 16 m.',
    clauses: [
      { short: 'Plan ข้อ 36', full: `${PLAN}, clause 36 para 2`, th: 'ผังเมืองรวม กทม. 2556 ข้อ 36 วรรคสอง' },
      { short: 'Plan ข้อ 45', full: `${PLAN}, clause 45`, th: 'ผังเมืองรวม กทม. 2556 ข้อ 45' },
    ],
  },
  {
    id: 'road-setback', title: 'Road setback', category: 'shape', isLaw: true, shapesEnvelope: true, step: 'setbacks',
    summary: 'ROW < 6 m: 3 m from centreline; < 10 m: 6 m from centreline; 10–20 m: 1/10 ROW from ROW line; > 20 m: 2 m.',
    detail: 'Measured by buffering the road geometry itself (centreline or ROW line), so curves, splays and widening lines are followed exactly.',
    clauses: [
      { short: 'Ord. 50', full: `${ORD}, clause 50`, th: 'ข้อบัญญัติ กทม. 2544 ข้อ 50' },
      { short: 'MR 55 ข้อ 41', full: `${MR55}, clause 41`, th: 'กฎกระทรวง ฉบับที่ 55 ข้อ 41' },
    ],
    questions: [34],
  },
  {
    id: 'side-rear', title: 'Side and rear distances', category: 'shape', isLaw: true, shapesEnvelope: true, step: 'setbacks',
    summary: 'Walls with openings: 2 m to the boundary up to 9 m high, 3 m above; clear space 1 m (≤ 15 m) or 2 m.',
    detail: 'Ord. 54–55 and MR 55 ข้อ 50. The tool assumes walls with windows on every side (the usual case for condos).',
    clauses: [
      { short: 'Ord. 54–55', full: `${ORD}, clauses 54–55`, th: 'ข้อบัญญัติ กทม. 2544 ข้อ 54–55' },
      { short: 'MR 55 ข้อ 50', full: `${MR55}, clause 50`, th: 'กฎกระทรวง ฉบับที่ 55 ข้อ 50' },
    ],
    questions: [23],
  },
  {
    id: 'rear-walkway', title: 'Rear walkway 2 m', category: 'shape', isLaw: true, shapesEnvelope: true, step: 'setbacks',
    types: ['hotel', 'office', 'retail'],
    summary: 'Commercial and public buildings keep a clear walkway ≥ 2 m behind the building.',
    detail: 'Ord. 52(7). Hotels count as public buildings (Ord. definition 109).',
    clauses: [{ short: 'Ord. 52(7)', full: `${ORD}, clause 52(7)`, th: 'ข้อบัญญัติ กทม. 2544 ข้อ 52(7)' }],
  },
  {
    id: 'height-plane', title: 'Height plane (the sightline)', category: 'shape', isLaw: true, shapesEnvelope: true, step: 'height-plane',
    summary: 'Height at any point ≤ 2 × its distance to the far side of the road.',
    detail: 'Computed as a distance field from the far ROW line (planned line if widening applies), so curved roads give curved surfaces. Corner plots: default Ord. 49 nearest road (strict); switch to MR 55 ข้อ 45–46 wider road, with the narrower-road frontage ≤ 60 m (#37). Basements are never cut.',
    clauses: [
      { short: 'Ord. 49', full: `${ORD}, clause 49`, th: 'ข้อบัญญัติ กทม. 2544 ข้อ 49' },
      { short: 'MR 55 ข้อ 44–46', full: `${MR55}, clauses 44–46`, th: 'กฎกระทรวง ฉบับที่ 55 ข้อ 44–46' },
    ],
    questions: [6, 37],
  },
  {
    id: 'building-spacing', title: 'Spacing between buildings', category: 'shape', isLaw: true, shapesEnvelope: false,
    summary: 'Separate buildings on one plot: 4–6 m apart (walls with windows), more if clear spaces would overlap.',
    detail: 'MR 55 ข้อ 48 by height band; Ord. 55 forbids sharing clear space. Two high-rises share one 6 m fire road (#26).',
    clauses: [
      { short: 'MR 55 ข้อ 48', full: `${MR55}, clause 48`, th: 'กฎกระทรวง ฉบับที่ 55 ข้อ 48' },
      { short: 'Ord. 55', full: `${ORD}, clause 55`, th: 'ข้อบัญญัติ กทม. 2544 ข้อ 55' },
    ],
    questions: [26, 35],
  },
  {
    id: 'floor-height', title: 'Minimum floor-to-floor', category: 'shape', isLaw: true, shapesEnvelope: false,
    summary: 'Dwelling/hotel rooms ≥ 2.60 m, offices ≥ 3.00 m, shops ≥ 3.50 m floor-to-floor.',
    detail: 'MR 55 ข้อ 22. Turns the 23 m and height-plane limits from metres into floors. Condo default: 3.6 m ground + 2.7 m upper, so 8 storeys = 22.5 m < 23 m.',
    clauses: [{ short: 'MR 55 ข้อ 22', full: `${MR55}, clause 22`, th: 'กฎกระทรวง ฉบับที่ 55 ข้อ 22' }],
  },
  {
    id: 'regime', title: 'Ordinary vs high-rise', category: 'highrise', isLaw: true, shapesEnvelope: true, step: 'highrise-rules',
    summary: 'Ordinary means < 23 m AND < 10,000 m² per building. Anything else is high-rise / very large.',
    detail: 'Judged per building: connected prisms (podium + tower) are one building; a shared basement joins blocks into one building (#35).',
    clauses: [
      { short: 'Ord. 5', full: `${ORD}, clause 5 (definitions)`, th: 'ข้อบัญญัติ กทม. 2544 ข้อ 5' },
      { short: 'MR 33 ข้อ 1', full: `${MR33}, clause 1`, th: 'กฎกระทรวง ฉบับที่ 33 ข้อ 1' },
    ],
    questions: [35],
  },
  {
    id: 'highrise-access', title: 'High-rise road access', category: 'highrise', isLaw: true, shapesEnvelope: true, step: 'highrise-rules',
    summary: 'High-rise needs a ≥ 12 m plot side on a public road with ROW ≥ 10 m (≥ 18 m above 30,000 m²).',
    detail: 'MR 33 ข้อ 2. The ≥ 10 m width must continue to another ≥ 10 m road (Supreme Administrative Court อ.588/2557, Soi Ruamrudee).',
    clauses: [{ short: 'MR 33 ข้อ 2', full: `${MR33}, clause 2`, th: 'กฎกระทรวง ฉบับที่ 33 ข้อ 2' }],
    questions: [5, 22],
  },
  {
    id: 'highrise-clearance', title: '6 m clearance', category: 'highrise', isLaw: true, shapesEnvelope: true, step: 'setbacks',
    summary: 'High-rise / very large: every part, above or below ground, ≥ 6 m from neighbours and the road.',
    detail: 'MR 33 ข้อ 4 as amended by MR 50 (gazette scan checked). Foundations excluded.',
    clauses: [{ short: 'MR 33 ข้อ 4', full: `${MR33}, clause 4`, th: 'กฎกระทรวง ฉบับที่ 33 ข้อ 4' }],
    questions: [4],
  },
  {
    id: 'fire-road', title: '6 m fire road', category: 'highrise', isLaw: true, shapesEnvelope: true, step: 'permeable-fireroad',
    summary: 'High-rise: a clear ≥ 6 m road all round the building for fire trucks.',
    detail: 'MR 33 ข้อ 3. Runs inside the 6 m clearance strip; paved, so it does not count as permeable. Inside corners of an L must be ≥ 6 m apart (#14).',
    clauses: [{ short: 'MR 33 ข้อ 3', full: `${MR33}, clause 3`, th: 'กฎกระทรวง ฉบับที่ 33 ข้อ 3' }],
    questions: [14, 24, 36],
  },
  {
    id: 'roof-deck', title: '10 × 10 m roof deck', category: 'highrise', isLaw: true, shapesEnvelope: true, step: 'plate-width',
    summary: 'High-rise: the roof must hold a clear, open 10 × 10 m deck (air escape).',
    detail: 'MR 33 ข้อ 29 (from MR 50 ข้อ 13). Checked with a 5 m inset aligned to the top plate.',
    clauses: [{ short: 'MR 33 ข้อ 29', full: `${MR33}, clause 29`, th: 'กฎกระทรวง ฉบับที่ 33 ข้อ 29' }],
  },
  {
    id: 'emergency-pads', title: 'Fire truck and ambulance pads', category: 'highrise', isLaw: true, shapesEnvelope: false,
    summary: 'High-rise: an open 3 × 10 m fire-truck pad and a 2.4 × 7 m ambulance bay (≥ 2.85 m headroom, ≤ 60 m walk).',
    detail: 'MR 33 ข้อ 29/1 (added by MR 69, B.E. 2564; via consolidation).',
    clauses: [{ short: 'MR 33 ข้อ 29/1', full: `${MR33}, clause 29/1`, th: 'กฎกระทรวง ฉบับที่ 33 ข้อ 29/1' }],
  },
  {
    id: 'parking', title: 'Parking', category: 'parking', isLaw: true, shapesEnvelope: false,
    summary: 'Large buildings: max(1 per 120 m², per-use sum). Office 1/60 m², retail 1/20 m², condo 1/unit if units ≥ 60 m².',
    detail: 'Ord. 83–85 and MR 7 ข้อ 3(1); the larger wins. Parking floors count as floor area; the 1-per-120 m² base includes them by default (circular, solved exactly; #18).',
    clauses: [
      { short: 'Ord. 83–85', full: `${ORD}, clauses 83–85`, th: 'ข้อบัญญัติ กทม. 2544 ข้อ 83–85' },
      { short: 'MR 7 ข้อ 3', full: `${MR7}, clause 3(1)`, th: 'กฎกระทรวง ฉบับที่ 7 ข้อ 3(1)' },
    ],
    questions: [8, 13, 18],
  },
  {
    id: 'accessible-parking', title: 'Accessible bays', category: 'parking', isLaw: true, shapesEnvelope: false,
    summary: '1 accessible bay per 25 spaces up to 6 at 200, then +1 per 100; counted within the total.',
    detail: 'MR on facilities for disabled and elderly persons B.E. 2548 as amended B.E. 2564, ข้อ 12.',
    clauses: [{ short: 'MR 2548 ข้อ 12', full: 'Ministerial Regulation on accessibility facilities B.E. 2548 (amended 2564), clause 12', th: 'กฎกระทรวง สิ่งอำนวยความสะดวก 2548 ข้อ 12' }],
  },
  {
    id: 'shophouse-form', title: 'Shophouse form', category: 'type', isLaw: true, shapesEnvelope: false, types: ['retail'],
    summary: 'Units ≥ 4 m wide, ≤ 24 m deep, ≤ 10 units or 40 m per row, 3 m clear at the rear, light court if > 16 m deep.',
    detail: 'MR 55 / Ord. shophouse provisions (research/07 §1.2). A row providing the rear space and road setback does not also need the ordinary open space (MR 55 ข้อ 35).',
    clauses: [{ short: 'MR 55 ข้อ 35', full: `${MR55}, shophouse clauses incl. 35`, th: 'กฎกระทรวง ฉบับที่ 55' }],
  },
  {
    id: 'hotel-room', title: 'Hotel rooms', category: 'type', isLaw: true, shapesEnvelope: false, types: ['hotel'],
    summary: 'Rooms ≥ 6 m² (1 guest) / 8 m² (2 guests); room floor-to-floor ≥ 2.60 m.',
    detail: 'Hotel MR B.E. 2566 ข้อ 14–16, plus 10% of the largest floor as open space (ข้อ 18).',
    clauses: [{ short: 'Hotel MR 2566', full: 'Ministerial Regulation on hotel buildings B.E. 2566, clauses 14–18', th: 'กฎกระทรวง อาคารโรงแรม 2566' }],
  },
  {
    id: 'special-area', title: 'Special-area ordinances', category: 'site', isLaw: true, shapesEnvelope: true,
    summary: 'Official CPUD special-area polygons: height caps, roadside strips, use bans.',
    detail: 'All 147 areas checked against the plot. Sukhumvit sub-zones only get the retail (7.1) and signage (7.2) ordinances.',
    clauses: [{ short: 'BMA special areas', full: 'BMA special-area building ordinances (CPUD layer)', th: 'ข้อบัญญัติ กทม. บริเวณห้ามก่อสร้าง' }],
    questions: [10, 12, 30, 33],
  },
  {
    id: 'plate-width', title: 'Practical plate width', category: 'info', isLaw: false, shapesEnvelope: true, step: 'plate-width',
    summary: 'Design check, not law: floors narrower than the minimum plate (12 m condo/hotel, 15 m office, 20 m retail) are not practical.',
    detail: 'Practical area = morphological opening of each floor (shrink by W/2, grow by W/2); partial surviving slices count.',
    clauses: [],
    questions: [16],
  },
  {
    id: 'eia', title: 'EIA', category: 'info', isLaw: true, shapesEnvelope: false,
    summary: 'Condo/hotel ≥ 80 units or ≥ 4,000 m² usable; high-rise retail or office: EIA needed.',
    detail: 'MoNRE notification B.E. 2566 annex items 27, 30, 31 (read off gazette page images).',
    clauses: [{ short: 'EIA 2566', full: 'MoNRE notification on projects requiring EIA, B.E. 2566', th: 'ประกาศ ทส. 2566' }],
    questions: [21],
  },
  {
    id: 'excavation', title: 'Excavation notice', category: 'info', isLaw: true, shapesEnvelope: false,
    summary: 'Basements deeper than 2.50 m or pits ≥ 1,600 m² need a notice to BMA.',
    detail: 'Excavation and Filling Act B.E. 2543; BMA notice B.E. 2545.',
    clauses: [{ short: 'Excavation Act', full: 'Excavation and Filling Act B.E. 2543 s. 17; BMA notice 2545', th: 'พ.ร.บ.การขุดดินและถมดิน 2543' }],
  },
  {
    id: 'not-checked', title: 'Not checked', category: 'info', isLaw: false, shapesEnvelope: false,
    summary: 'Mass-transit/expressway controls, power lines, Fine Arts monuments, CAAT navaid zones.',
    detail: 'Named honestly (research/08 §8). Confirm with the relevant authority.',
    clauses: [],
    questions: [31],
  },
];

export const RULE_BY_ID: Record<RuleId, RuleDef> = Object.fromEntries(RULES.map((r) => [r.id, r])) as Record<RuleId, RuleDef>;

export const WATERFALL_STEPS: { id: WaterfallStepId; label: string }[] = [
  { id: 'far-cap', label: 'Plot × FAR (+ bonus)' },
  { id: 'open-space', label: 'Open-space cap' },
  { id: 'permeable-fireroad', label: '50% permeable + fire road' },
  { id: 'setbacks', label: 'Setbacks and clearances' },
  { id: 'height-plane', label: 'Height plane' },
  { id: 'highrise-rules', label: 'Regime limits' },
  { id: 'plate-width', label: 'Practical plate width' },
];

export function rulesForType(t: BuildingType): RuleDef[] {
  return RULES.filter((r) => !r.types || r.types.includes(t));
}
