/** Deterministic engine fuzz case for a seed (shared by the fuzz test and scripts/debug-case.ts). */
import { randomPlot, mulberry32 } from './plots';
import { defaultSettings } from '../../src/contracts/defaults';
import type { BuildingType, EngineInput } from '../../src/contracts/engine';
import type { Road, SiteContext } from '../../src/contracts/site';
import type { Vec2 } from '../../src/contracts/geometry';

const TYPES: BuildingType[] = ['condo', 'hotel', 'office', 'retail'];

export function caseFor(seed: number): EngineInput {
  const rnd = mulberry32(seed * 7919 + 13);
  const plot = randomPlot(seed);
  // road along the longest edge, outside the plot
  let bi = 0;
  let bl = 0;
  for (let i = 0; i < plot.length; i++) {
    const a = plot[i];
    const b = plot[(i + 1) % plot.length];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (L > bl) {
      bl = L;
      bi = i;
    }
  }
  const a = plot[bi];
  const b = plot[(bi + 1) % plot.length];
  const u: Vec2 = [(b[0] - a[0]) / (bl || 1), (b[1] - a[1]) / (bl || 1)];
  const outN: Vec2 = [u[1], -u[0]]; // CCW ring → right normal is outside
  const W = [4, 5, 8, 10, 11, 12, 16, 24, 30][Math.floor(rnd() * 9)];
  const off = W / 2 - rnd() * 1.5; // sometimes the plot overlaps the ROW a little
  const c0: Vec2 = [a[0] + outN[0] * off - u[0] * 200, a[1] + outN[1] * off - u[1] * 200];
  const c1: Vec2 = [b[0] + outN[0] * off + u[0] * 200, b[1] + outN[1] * off + u[1] * 200];
  const road: Road = { id: 'r', name: 'Fuzz road', centreline: [c0, c1], rowWidth: W, rowSource: 'official', publicAccess: true, continuity10m: W >= 10 ? 'yes' : 'no' };
  const site: SiteContext = {
    plot, zone: { zoneId: 'Y10-7', fractionInY10: 1, straddles: false },
    edges: plot.map((_, i) => (i === bi ? { edgeIndex: i, kind: 'road', roadId: 'r', score: 1, manual: false } : { edgeIndex: i, kind: 'boundary', score: 1, manual: false })),
    roads: [road], specialAreas: [], nearestStation: null, ghosts: [], provenance: 'fuzz',
  };
  const type = TYPES[seed % TYPES.length];
  const settings = defaultSettings(type);
  settings.rainBonusPct = [0, 5, 20][seed % 3];
  if (seed % 5 === 0) settings.interpretations = { ...settings.interpretations, cornerRule: 'wider', permeableBase: 'required' };
  return { rev: seed, plot, site, buildingType: type, settings, overrides: [] };
}
