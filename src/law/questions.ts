/**
 * Our calls on unclear points (mirrors research/04-open-questions.md).
 * Shown in the Reference drawer; entries with `switch` get an ochre toggle.
 */
import type { Interpretations } from '../contracts/rules';

export interface OpenQuestion {
  id: number;
  question: string;
  call: string;
  status: 'resolved' | 'call';
  switch?: keyof Interpretations;
}

export const QUESTIONS: OpenQuestion[] = [
  { id: 1, status: 'resolved', question: 'Which plan version?', call: '2556 plan in force; no successor gazetted as of Dec 2026. Zone Y.10.' },
  { id: 2, status: 'resolved', question: 'Does parking floor area count toward FAR?', call: 'Yes. Basements and podium parking count.' },
  { id: 3, status: 'resolved', question: 'Front open space (Ord. 52(6)) vs frontage (Ord. 53) for a building on a road?', call: 'Ord. 53 applies to road-facing plots; 52(6) only when the plot has no public-road frontage.' },
  { id: 4, status: 'resolved', question: '6 m around a high-rise: setback or fire lane?', call: 'Real setback from every boundary and the road, basements included (MR 33 §4). The fire road may run inside it.' },
  { id: 5, status: 'resolved', question: 'Where does road ROW width come from?', call: 'Official CPUD ROAD_WIDTH; fallback measured road surface (ochre); user can override.' },
  { id: 6, status: 'resolved', question: 'Height plane on irregular plots and curved roads?', call: 'Shortest distance from each point to the far ROW polyline (a distance field).' },
  { id: 7, status: 'resolved', question: 'Is the 2544 Ordinance copy current?', call: 'Yes; matched an independent copy; no amendment found.' },
  { id: 8, status: 'resolved', question: 'Condo parking: per unit vs per 120 m²?', call: 'max(floor area ÷ 120, 1 per unit when units ≥ 60 m²).' },
  { id: 9, status: 'call', question: 'Station distance from the platform edge?', call: 'Measured to official station points; ±50 m tolerance noted.' },
  { id: 10, status: 'resolved', question: 'Special-area ordinances?', call: 'Official CPUD layer (147 areas) checked everywhere.' },
  { id: 11, status: 'resolved', question: 'Planned widening?', call: 'From the official transport-projects layer; applied automatically.' },
  { id: 12, status: 'call', question: 'Which retail falls under the BMA 2548 retail ordinance?', call: 'Supermarket / daily-goods only; malls, fashion and F&B excluded.' },
  { id: 13, status: 'call', question: 'Old Bangkok municipal area (MR 7 column)?', call: 'Apply the stricter column.' },
  { id: 14, status: 'call', question: 'L-shaped high-rise: fire road through the inside corner?', call: 'Require ≥ 6 m between facing wings.' },
  { id: 15, status: 'resolved', question: 'Is all of Y.10 in Area 3 of the retail ordinance?', call: 'Yes: the CPUD special-area layer (code 7.1, area 3) covers all 13 sub-zones.' },
  { id: 16, status: 'call', question: 'Plate-width minimums?', call: '12 m condo/hotel, 15 m office, 20 m retail. Design assumption, not law; adjustable.' },
  { id: 17, status: 'call', question: 'Voids and shafts in floor area?', call: 'Excluded; floor around them counted.' },
  { id: 18, status: 'call', question: 'Does the 1-per-120 m² base include parking floors?', call: 'Include (conservative), solved exactly.', switch: 'parkingBaseIncludesParking' },
  { id: 19, status: 'call', question: 'Roof deck in floor area?', call: 'Uncovered decks excluded; anything roofed counts.' },
  { id: 20, status: 'call', question: 'Open space under cantilevers?', call: 'Projection of all floors counts as covered.' },
  { id: 21, status: 'call', question: 'EIA for multi-building projects?', call: 'Units/rooms counted across the project.' },
  { id: 22, status: 'call', question: 'Private soi as a public road?', call: 'Only if the user confirms it is open to the public.' },
  { id: 23, status: 'call', question: 'Balconies in setbacks?', call: 'Count as building; fins ≤ 0.50 m ignored.' },
  { id: 24, status: 'call', question: 'Fire road around a closed courtyard?', call: 'Outer perimeter only.' },
  { id: 25, status: 'call', question: 'Do grass pavers count as permeable?', call: 'Soil only by default.', switch: 'paversPermeable' },
  { id: 26, status: 'call', question: 'Gap between two high-rises?', call: 'One shared 6 m fire road: 6 m.' },
  { id: 27, status: 'call', question: 'Open space with several buildings?', call: 'Land-based % once per plot at the strictest rate.' },
  { id: 28, status: 'call', question: '§36 road-test reach (200/300/500 m)?', call: 'Strict: only the road the plot fronts.', switch: 'roadReach' },
  { id: 29, status: 'call', question: 'Plot split across two zones?', call: 'Flagged; Y.10 rules applied to the whole plot.' },
  { id: 30, status: 'call', question: 'bb02/bb25 residential-only zones?', call: 'Binding (stricter): non-residential uses fail inside.' },
  { id: 31, status: 'call', question: 'CAAT navaid zones?', call: 'Not checked; flagged.' },
  { id: 32, status: 'call', question: 'Plan annex road lists?', call: 'Official ROW widths used, flagged "subject to the annex list".' },
  { id: 33, status: 'call', question: '2505 residential-only areas (Phaya Thai)?', call: 'Treated like the other 2505 residential-only areas until the 2505 text is read.' },
  { id: 34, status: 'call', question: 'ROW edge position?', call: 'Centreline ± ROW/2 (assumes a centred ROW).' },
  { id: 35, status: 'call', question: 'Does a shared basement join two blocks into one building?', call: 'Yes (conservative). Low-rise recipes use surface or podium parking only.' },
  { id: 36, status: 'call', question: '50% permeable: of open space provided or required? And the fire road?', call: '50% of open space provided (literal, stricter); the paved 6 m fire road never counts.', switch: 'permeableBase' },
  { id: 37, status: 'call', question: 'Corner plot height plane: nearest road or wider road?', call: 'Ord. 49 nearest road (strict) by default; MR 55 §45–46 wider road as a switch, with narrower-road frontage ≤ 60 m.', switch: 'cornerRule' },
  { id: 38, status: 'call', question: 'With a FAR bonus, is OSR computed on base or total floor area?', call: 'On the actual total including the bonus: 4% × (base + bonus).' },
];
