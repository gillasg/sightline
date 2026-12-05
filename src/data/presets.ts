/**
 * Four real hypothetical plots, picked from the baked data at build time.
 *
 * The rings are exact WORLD-frame metres, CCW, with no repeated closing
 * vertex, and were checked (in data-bake/bake.py) against every official road
 * ROW polygon: none overlaps a current carriageway.
 *
 * The preset 4 ring sits about 400 m north of the literal research anchor
 * (1770, −2970) because that point falls outside the official Y.10-7 polygon;
 * moving along the same Soi 26 keeps the planned-ข54 demonstration legal.
 */
import type { PresetPlot } from '../contracts/site';
import { ringCentroid } from './geom';

const SOI22: [number, number][] = [
  [1288.0, -2790.0],
  [1291.1, -2787.2],
  [1293.8, -2738.3],
  [1290.9, -2735.1],
  [1244.0, -2732.6],
  [1241.0, -2787.5],
];

const NARROW: [number, number][] = [
  [1174.0, -2845.8],
  [1176.3, -2807.9],
  [1142.4, -2805.9],
  [1140.1, -2843.8],
];

const CORNER: [number, number][] = [
  [1227.6, -2799.8],
  [1231.2, -2745.9],
  [1191.3, -2743.2],
  [1189.6, -2769.1],
  [1182.9, -2768.4],
  [1179.9, -2794.2],
];

const SOI26: [number, number][] = [
  [1853.8, -2636.6],
  [1875.2, -2587.0],
  [1829.3, -2567.2],
  [1807.9, -2616.8],
];

export const PRESETS: PresetPlot[] = [
  {
    id: 'soi22',
    name: 'Sukhumvit Soi 22 car park',
    shows:
      'ROW 11 m: high-rise allowed; hotel > 80 rooms / office > 10,000 m² / commercial > 5,000 m² fail (road < 12 m, BTS > 500 m).',
    plot: SOI22,
    focus: ringCentroid(SOI22),
    hypothetical: true,
  },
  {
    id: 'narrow-soi',
    name: 'Narrow soi plot — Soi Sai Nam Thip 3',
    shows: "5 m ROW: high-rise not allowed; the 'Under 23 m' envelope wins.",
    plot: NARROW,
    focus: ringCentroid(NARROW),
    hypothetical: true,
  },
  {
    id: 'corner-l',
    name: 'L-shaped corner plot — Soi 22 × Soi Sai Nam Thip 2',
    shows: "Two frontages; by default each edge's height plane is measured from its own road (Ord. 49); the wider-road reading (MR 55 ข้อ 45–46) is a switch.",
    plot: CORNER,
    focus: ringCentroid(CORNER),
    hypothetical: true,
  },
  {
    id: 'soi26',
    name: 'Sukhumvit Soi 26 widening plot',
    shows:
      'Planned widening ข54 (11.4 → 16 m): setbacks and height plane measured from the planned ROW line.',
    plot: SOI26,
    focus: ringCentroid(SOI26),
    hypothetical: true,
  },
];

export function presetById(id: PresetPlot['id']): PresetPlot | undefined {
  return PRESETS.find((p) => p.id === id);
}
