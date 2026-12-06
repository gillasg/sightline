/**
 * Engine fuzz: random / concave / spiky / tiny / huge / near-degenerate plots
 * with a road along one edge. Asserts the engine never throws, never emits
 * NaN, keeps every envelope slice inside the plot, keeps designs within FAR,
 * and that the independent checker runs clean on every concept.
 */
import { describe, it, expect } from 'vitest';
import { caseFor } from './cases';
import { solveEnvelope, solveConcepts, guardedSite } from '../../src/engine/solve';
import { checkConcept } from '../../src/checker';
import type { Ring, Vec2 } from '../../src/contracts/geometry';

const N = Number(process.env.FUZZ_N ?? 200);

function finiteDeep(v: unknown, path = ''): string | null {
  if (typeof v === 'number') return Number.isFinite(v) ? null : path;
  if (Array.isArray(v)) {
    for (let i = 0; i < v.length; i++) {
      const r = finiteDeep(v[i], `${path}[${i}]`);
      if (r) return r;
    }
    return null;
  }
  if (v && typeof v === 'object') {
    for (const [k, x] of Object.entries(v)) {
      const r = finiteDeep(x, `${path}.${k}`);
      if (r) return r;
    }
  }
  return null;
}

function pip(p: Vec2, r: Ring): boolean {
  let inside = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i];
    const [xj, yj] = r[j];
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function distSeg(p: Vec2, a: Vec2, b: Vec2): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const L2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}
const insideOrOn = (p: Vec2, r: Ring) => pip(p, r) || r.some((a, i) => distSeg(p, a, r[(i + 1) % r.length]) < 0.05);

describe('engine fuzz', () => {
  it(`${N} random plots: no throw, no NaN, envelope ⊆ plot, GFA ≤ FAR, checker clean`, () => {
    const problems: string[] = [];
    let designs = 0;
    for (let seed = 1; seed <= N; seed++) {
      const input = caseFor(seed);
      try {
        const res = solveEnvelope(input);
        const bad = finiteDeep(res);
        if (bad) problems.push(`#${seed} non-finite at ${bad}`);
        for (const env of [res.envelopes.ordinary, res.envelopes.highrise]) {
          for (const sl of env.slices) {
            for (const poly of sl.area) for (const p of poly.outer) if (!insideOrOn(p, input.plot)) { problems.push(`#${seed} ${env.regime} slice outside plot`); break; }
          }
          if (env.maxGfaLegal > res.farCap.total + 1) problems.push(`#${seed} ${env.regime} GFA ${env.maxGfaLegal} > cap ${res.farCap.total}`);
        }
        const cs = solveConcepts(input, res);
        for (const c of cs) {
          if (finiteDeep(c)) problems.push(`#${seed} concept ${c.id} non-finite ${finiteDeep(c)}`);
          if (c.status !== 'ok') continue;
          designs++;
          if (c.schedule!.gfaTotal > res.farCap.total + 1) problems.push(`#${seed} ${c.id} over FAR`);
          const chk = checkConcept({ plot: res.plot, plotAreaM2: res.plotAreaM2, buildingType: input.buildingType, settings: input.settings, roadEdges: res.roadEdges, site: guardedSite(input, res), farCapM2: res.farCap.total, concept: c });
          if (finiteDeep(chk)) problems.push(`#${seed} check non-finite`);
          if (chk.mismatches.length) problems.push(`#${seed} ${c.id} mismatch ${chk.mismatches.map((m) => `${m.field} ${m.recipe.toFixed(1)}≠${m.checker.toFixed(1)}`).join(',')}`);
          const fails = chk.rows.filter((r) => r.status === 'fail').map((r) => r.ruleId);
          if (fails.length) problems.push(`#${seed} ${c.id} (${input.buildingType}) fails ${fails.join(",")}` + (process.env.FUZZ_V ? " :: " + chk.rows.filter((r) => r.status === "fail").map((r) => r.text).join(" | ") : ""));
        }
      } catch (e) {
        problems.push(`#${seed} THREW ${(e as Error).stack?.split('\n').slice(0, 3).join(' | ')}`);
      }
    }
    console.log(problems.slice(0, 60).join("\n"), `\n… ${problems.length} problems, ${designs} designs over ${N} plots`);
    // Every concept must satisfy every independent-checker rule: a mismatch or
    // a failed row is a real failure, not a known edge case.
    expect(problems).toEqual([]);
  }, 600000);
});
