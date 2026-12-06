/** Runs engine + independent checker on every preset × building type and prints a table. */
import { FIXTURES } from '../fixtures/index.ts';
import { solveEnvelope, solveConcepts, guardedSite } from '../src/engine/solve.ts';
import { checkConcept } from '../src/checker/index.ts';
import { defaultSettings } from '../src/contracts/defaults.ts';
import type { BuildingType } from '../src/contracts/engine.ts';
const types: BuildingType[] = (process.argv[2]?.split(',') as BuildingType[]) ?? ['condo', 'hotel', 'office', 'retail'];
for (const id of ['soi22', 'narrow-soi', 'corner-l', 'soi26'] as const) {
  const fx = FIXTURES[id];
  for (const type of types) {
    const input = { ...fx.input, buildingType: type, settings: defaultSettings(type) };
    const t0 = performance.now();
    const res = solveEnvelope(input);
    const t1 = performance.now();
    const cs = solveConcepts(input, res);
    const t2 = performance.now();
    const e = res.envelopes;
    console.log(`\n${id}/${type} ${res.status} plot ${res.plotAreaM2.toFixed(0)} ord ${e.ordinary.maxGfaLegal.toFixed(0)} hr ${e.highrise.allowed ? e.highrise.maxGfaLegal.toFixed(0) : 'no'} win ${res.winner} env ${(t1 - t0).toFixed(0)}ms concepts ${(t2 - t1).toFixed(0)}ms`);
    let ok = 0;
    for (const c of cs) {
      if (c.status !== 'ok') { console.log(`  ${c.id}: UNAVAILABLE ${c.reason}`); continue; }
      const r = checkConcept({ plot: res.plot, plotAreaM2: res.plotAreaM2, buildingType: type, settings: input.settings, roadEdges: res.roadEdges, site: guardedSite(input, res), farCapM2: res.farCap.total, concept: c });
      const fails = r.rows.filter((x) => x.status === 'fail').map((x) => `${x.ruleId}(${x.measured?.toFixed?.(1)}/${x.limit?.toFixed?.(1)})`);
      if (!fails.length) ok++;
      console.log(`  ${c.id}: ${r.pass}/${r.total} gfa ${Math.round(r.gfa)} h ${c.schedule!.heightM.toFixed(1)} park ${c.schedule!.parkingProvided}/${c.schedule!.parkingRequired}${r.mismatches.length ? ' MISMATCH ' + r.mismatches.map((m) => `${m.field}:${m.recipe.toFixed(1)}vs${m.checker.toFixed(1)}`).join(',') : ''} ${fails.join(' ')} ${c.reason ?? ''}`);
    }
    console.log(`  => fully passing: ${ok}`);
  }
}
