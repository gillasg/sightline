/**
 * Build the preset fixtures from the baked data pack (public/data) with the real
 * site resolver, engine and checker. Fixtures give the app an instant first frame.
 *   npx tsx scripts/build-fixtures.ts
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolveSite } from '../src/data/resolveSite.ts';
import { PRESETS } from '../src/data/presets.ts';
import { tileKeysForBBox } from '../src/data/tiles.ts';
import type { SiteData } from '../src/data/types.ts';
import { solveEnvelope, solveConcepts, guardedSite } from '../src/engine/solve.ts';
import { checkConcept } from '../src/checker/index.ts';
import { defaultSettings } from '../src/contracts/defaults.ts';
import type { BuildingType, EngineInput } from '../src/contracts/engine.ts';
import type { ContextTile } from '../src/contracts/site.ts';

const D = 'public/data/';
const j = <T>(f: string): T => JSON.parse(readFileSync(D + f, 'utf8')) as T;
const manifest = j<SiteData['manifest'] & { bakedAt: string; osmGapFill?: string }>('manifest.json');
const base: SiteData = {
  manifest, zones: j('zones.json'), roads: j('roads.json'), specialAreas: j('special-areas.json'),
  stations: j('stations.json'), tiles: [], bakedAt: manifest.bakedAt, osmGapFill: manifest.osmGapFill,
};
const r3 = (_k: string, v: unknown) => (typeof v === 'number' ? Math.round(v * 1000) / 1000 : v);

function build(id: string, type: BuildingType) {
  const p = PRESETS.find((x) => x.id === id)!;
  const xs = p.plot.map((q) => q[0]);
  const ys = p.plot.map((q) => q[1]);
  const bbox = { minX: Math.min(...xs) - 60, minY: Math.min(...ys) - 60, maxX: Math.max(...xs) + 60, maxY: Math.max(...ys) + 60 };
  const tiles: ContextTile[] = tileKeysForBBox(bbox).filter((k) => existsSync(`${D}tiles/${k}.json`)).map((k) => j(`tiles/${k}.json`));
  let site = resolveSite(p.plot, { ...base, tiles });
  const settings = defaultSettings(type);
  let input: EngineInput = { rev: 1, plot: p.plot, site, buildingType: type, settings, overrides: [] };
  let result = solveEnvelope(input);
  if (result.notices.some((n) => n.code === 'plot.merged')) {
    site = resolveSite(result.plot, { ...base, tiles });
    input = { ...input, plot: result.plot, site };
    result = solveEnvelope(input);
  }
  result.concepts = solveConcepts(input, result);
  const checks = result.concepts.filter((c) => c.status === 'ok').map((c) =>
    checkConcept({ plot: result.plot, plotAreaM2: result.plotAreaM2, buildingType: type, settings, roadEdges: result.roadEdges, site: guardedSite(input, result), farCapM2: result.farCap.total, concept: c }));
  return { p, input, result, checks };
}

const report: string[] = [];
for (const p of PRESETS) {
  for (const type of ['condo', 'hotel', 'office', 'retail'] as BuildingType[]) {
    const { input, result, checks } = build(p.id, type);
    const full = checks.filter((c) => c.pass === c.total).length;
    report.push(`${p.id}/${type}: plot ${result.plotAreaM2.toFixed(0)} m², zone ${input.site.zone.zoneId}, roads ${result.roadEdges.map((e) => `${e.road.name} ${e.widthUsed}m`).join(' + ')}, ${full} fully passing (${result.concepts!.map((c) => `${c.id}:${c.status === 'ok' ? 'ok' : 'n/a'}`).join(' ')})`);
    if (type === 'condo' || (p.id === 'soi22' && type === 'retail')) {
      const file = type === 'condo' ? p.id : `${p.id}-retail`;
      const meta = { preset: p.id, name: p.name + (type === 'retail' ? ' (retail)' : ''), shows: p.shows, generatedAt: new Date().toISOString(), mock: {} };
      writeFileSync(`fixtures/${file}.json`, JSON.stringify({ meta, input, result, checks }, r3));
    }
  }
}
console.log(report.join('\n'));
