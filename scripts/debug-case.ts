// Debug one fuzz seed: node --import tsx scripts/debug-case.ts <seed> [conceptId]
import { solveEnvelope, solveConcepts } from '../src/engine/solve.ts';
import { checkConcept } from '../src/checker/index.ts';
import { buildModel } from '../src/checker/model.ts';
import { caseFor } from '../tests/fuzz/cases.ts';
const seed = Number(process.argv[2]);
const want = process.argv[3];
const input = caseFor(seed);
const res = solveEnvelope(input);
const concepts = solveConcepts(input, res);
console.log('type', input.buildingType, 'plot', res.plotAreaM2.toFixed(0), 'road W', input.site.roads[0].rowWidth);
for (const c of concepts) {
  if (want && c.id !== want) continue;
  if (!c.design) { console.log(c.id, 'unavailable', c.reason); continue; }
  const ci = { plot: res.plot, plotAreaM2: res.plotAreaM2, buildingType: input.buildingType, settings: input.settings, roadEdges: res.roadEdges, site: input.site, farCapM2: res.farCap.total, concept: c };
  const m = buildModel(ci as never);
  console.log(c.id, 'sched', JSON.stringify({ gfa: c.schedule!.gfaTotal.toFixed(0), open: c.schedule!.openSpaceM2.toFixed(0), perm: c.schedule!.permeableM2.toFixed(0), h: c.schedule!.heightM }));
  console.log(' buildings', m.buildings.map((b) => `${b.id} h${b.heightM.toFixed(1)} gfa${b.gfaM2.toFixed(0)} hr${b.highrise} n${b.prisms.length}`).join('; '));
  const site: Record<string, number> = {};
  for (const e of c.design.site) site[e.kind] = (site[e.kind] ?? 0) + 1;
  console.log(' site', JSON.stringify(site));
  for (const r of checkConcept(ci).rows) if (r.status === 'fail') console.log('  FAIL', r.ruleId, r.text);
}
if (process.argv[4] === 'areas') {
  const { polygonArea } = await import('../src/checker/geometry.ts');
  for (const c of concepts) {
    if (want && c.id !== want) continue;
    for (const e of c.design?.site ?? []) console.log('  el', e.kind, polygonArea(e.area).toFixed(0), 'holes', e.area.holes.length);
    for (const b of c.design?.buildings ?? []) for (const p of b.prisms) console.log('  prism', p.use, polygonArea(p.footprint).toFixed(0), p.z0, p.z1);
  }
}
