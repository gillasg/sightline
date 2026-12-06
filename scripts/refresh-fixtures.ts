/**
 * Re-solve every preset fixture with the real engine + checker so the app's
 * instant first frame matches what the worker will produce.
 *   npx tsx scripts/refresh-fixtures.ts
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { solveEnvelope, solveConcepts, guardedSite } from '../src/engine/solve.ts';
import { checkConcept } from '../src/checker/index.ts';
import type { EngineInput } from '../src/contracts/engine.ts';
import { tagEdges } from '../src/app/site.ts';

const r3 = (_k: string, v: unknown) => (typeof v === 'number' ? Math.round(v * 1000) / 1000 : v);
for (const id of ['soi22', 'narrow-soi', 'corner-l', 'soi26', 'soi22-retail']) {
  const file = `fixtures/${id}.json`;
  const fx = JSON.parse(readFileSync(file, 'utf8'));
  const input = fx.input as EngineInput;
  let result = solveEnvelope(input);
  if (result.notices.some((n) => n.code === 'plot.merged')) {
    // store the cleaned ring so presets open without a "vertices merged" notice
    input.plot = result.plot;
    input.site = { ...input.site, plot: result.plot, edges: tagEdges(result.plot, input.site.roads) };
    result = solveEnvelope(input);
  }
  result.concepts = solveConcepts(input, result);
  const checks = result.concepts.filter((c) => c.status === 'ok').map((c) =>
    checkConcept({ plot: result.plot, plotAreaM2: result.plotAreaM2, buildingType: input.buildingType, settings: input.settings, roadEdges: result.roadEdges, site: guardedSite(input, result), farCapM2: result.farCap.total, concept: c }),
  );
  fx.result = result;
  fx.checks = checks;
  fx.meta.generatedAt = new Date().toISOString();
  fx.meta.mock = {};
  writeFileSync(file, JSON.stringify(fx, r3));
  console.log(id, result.concepts.map((c) => `${c.id}:${c.status}`).join(' '), checks.map((k) => `${k.pass}/${k.total}`).join(' '));
}
