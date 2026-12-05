/**
 * Rule identifiers and interpretation switches (frozen contract).
 * The rule *definitions* (clauses, summaries, numbers) live in src/law/.
 * Adding a rule = add its id here + a RuleDef in src/law/rules.ts +
 * its geometry in src/engine/rules/ + its row in src/checker/.
 */

export type RuleId =
  // zoning (2556 plan)
  | 'zone' // plot lies in Y.10 (ข้อ 17)
  | 'far' // FAR 8 (ข้อ 17)
  | 'far-bonus-rain' // rainwater retention bonus (ข้อ 55, cap ข้อ 57)
  | 'osr' // OSR 4% of total floor area (ข้อ 17)
  | 'permeable' // ≥ 50% of open space permeable (ข้อ 17) — interplay with fire road (#36)
  | 'use-permitted' // building-type road/station tests (ข้อ 17 + ข้อ 36)
  | 'planned-road' // planned ROW line (ข้อ 36 para 2) / project road (ข้อ 45)
  // building control: shape
  | 'open-space-bc' // 30% residential / 10% other (Ord. 52, MR 55 ข้อ 33, MR 33 ข้อ 6)
  | 'road-setback' // Ord. 50 / MR 55 ข้อ 41
  | 'side-rear' // Ord. 54–55 / MR 55 ข้อ 50
  | 'rear-walkway' // 2 m rear walkway, commercial/public (Ord. 52(7))
  | 'height-plane' // 2:1 sightline (Ord. 49 / MR 55 ข้อ 44–46)
  | 'building-spacing' // between buildings on one plot (MR 55 ข้อ 48 / Ord. 55)
  | 'floor-height' // minimum floor-to-floor by use (MR 55 ข้อ 22)
  // high-rise / very large (MR 33 as amended)
  | 'regime' // < 23 m and < 10,000 m² per building, or high-rise/very large
  | 'highrise-access' // 12 m frontage on ≥ 10 m ROW, ≥ 18 m if > 30,000 m² (ข้อ 2)
  | 'highrise-clearance' // 6 m from every boundary, above and below ground (ข้อ 4)
  | 'fire-road' // 6 m road around the building (ข้อ 3)
  | 'roof-deck' // 10 × 10 m open roof deck (ข้อ 29)
  | 'emergency-pads' // fire truck 3 × 10 m, ambulance 2.4 × 7 m (ข้อ 29/1)
  // parking
  | 'parking' // Ord. 83–85 vs MR 7, larger wins
  | 'accessible-parking' // MR 2548 (as amended 2564) ข้อ 12
  // type-specific
  | 'shophouse-form' // unit ≥ 4 m, depth ≤ 24 m, ≤ 10 units / 40 m, 3 m rear, light court
  | 'hotel-room' // Hotel MR 2566 room size / height
  // site / info
  | 'special-area' // CPUD special-area ordinances
  | 'plate-width' // design check, NOT law
  | 'eia' // EIA notification 2566 (info)
  | 'excavation' // excavation notice (info)
  | 'not-checked'; // honest list of things we don't check

export type RuleCategory = 'zoning' | 'shape' | 'highrise' | 'parking' | 'type' | 'site' | 'info';

/** The rule-waterfall steps, in order (SPEC §11 + #36). */
export type WaterfallStepId =
  | 'far-cap' // plot × FAR (+ bonus)
  | 'open-space' // − open-space cap on footprint (OSR / 30% / 10%)
  | 'permeable-fireroad' // − 50% permeable vs 6 m fire road balance (#36)
  | 'setbacks' // − road setback, side/rear, 6 m clearance
  | 'height-plane' // − 2:1 sightline
  | 'highrise-rules' // − regime caps (23 m / 10,000 m² / road access)
  | 'plate-width'; // − impractical plates → practical GFA

/** Open-question ids from research/04 that have a live switch in the UI. */
export type OpenQuestionId = number;

export interface Interpretations {
  /** #36: 50% permeable measured against open space PROVIDED (literal, default) or REQUIRED. */
  permeableBase: 'provided' | 'required';
  /** #37: corner height plane — Ord. 49 nearest road (default) or MR 55 ข้อ 45–46 wider road. */
  cornerRule: 'nearest' | 'wider';
  /** #25: grass pavers count as permeable (default false: soil only). */
  paversPermeable: boolean;
  /** #18: 1-per-120 m² parking base includes the parking floors (default true, circular, solved). */
  parkingBaseIncludesParking: boolean;
  /** #28: road-test reach — only the fronting road (default) or via a soi. */
  roadReach: 'fronting' | 'via-soi';
}

export const DEFAULT_INTERPRETATIONS: Interpretations = {
  permeableBase: 'provided',
  cornerRule: 'nearest',
  paversPermeable: false,
  parkingBaseIncludesParking: true,
  roadReach: 'fronting',
};
