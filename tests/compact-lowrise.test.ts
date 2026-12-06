import { describe, expect, it } from 'vitest';
import soi22 from '../fixtures/soi22.json';
import type { BuildingType, EngineInput } from '../src/contracts/engine';
import { solveEnvelope, solveConcepts, guardedSite } from '../src/engine/solve';
import { checkConcept } from '../src/checker';
import { defaultSettings } from '../src/contracts/defaults';

/** A small rectangle W × D on the Soi 22 frontage (road edge kept on the road). */
function small(W: number, D: number, type: BuildingType): EngineInput {
  const input = JSON.parse(JSON.stringify((soi22 as unknown as { input: EngineInput }).input)) as EngineInput;
  const r = input.plot;
  const a = r[2];
  const b = r[3];
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
  const c = [r.reduce((s, p) => s + p[0], 0) / 4, r.reduce((s, p) => s + p[1], 0) / 4];
  let v = [-u[1], u[0]];
  if ((c[0] - a[0]) * v[0] + (c[1] - a[1]) * v[1] < 0) v = [-v[0], -v[1]];
  const P = (s: number, t: number): [number, number] => [a[0] + u[0] * s + v[0] * t, a[1] + u[1] * s + v[1] * t];
  input.plot = [P(0, 0), P(W, 0), P(W, D), P(0, D)];
  input.site.plot = input.plot;
  input.site.edges = input.plot.map((_, i) => (i === 0 ? { edgeIndex: 0, kind: 'road' as const, roadId: 'r-L0-565-0', score: 0.9, manual: false } : { edgeIndex: i, kind: 'boundary' as const, score: 0, manual: false }));
  input.buildingType = type;
  input.settings = defaultSettings(type);
  return input;
}

describe('small plots still get a legal low-rise building', () => {
  for (const [W, D] of [[11, 23], [14, 18], [12, 30]] as const) {
    for (const type of ['condo', 'office'] as BuildingType[]) {
      it(`${W} × ${D} m (${W * D} m²) ${type}: a fully passing design exists`, () => {
        const input = small(W, D, type);
        const r = solveEnvelope(input);
        const cs = solveConcepts(input, r).filter((c) => c.status === 'ok');
        const passing = cs.filter((c) => {
          const chk = checkConcept({ plot: r.plot, plotAreaM2: r.plotAreaM2, buildingType: type, settings: input.settings, roadEdges: r.roadEdges, site: guardedSite(input, r), farCapM2: r.farCap.total, concept: c });
          return !chk.rows.some((x) => x.status === 'fail');
        });
        expect(passing.length, cs.map((c) => c.name).join(',')).toBeGreaterThan(0);
      });
    }
  }
});
