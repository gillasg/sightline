import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { mapEdgesToInput } from '../src/engine/guard';
import { solveEnvelope } from '../src/engine/solve';
import type { EngineInput } from '../src/contracts/engine';
import type { EdgeTag } from '../src/contracts/site';
import type { Ring, Vec2 } from '../src/contracts/geometry';

/**
 * guardPlot may drop collinear vertices (a midpoint-handle insert), merge vertices closer than
 * 0.5 m or reverse the winding. Site tags and overrides are indexed on the submitted ring, so the
 * engine must map them onto the guarded ring by geometry, never by position.
 */
const fx = JSON.parse(readFileSync(new URL('../fixtures/soi22.json', import.meta.url), 'utf8')) as { input: EngineInput };
const base = fx.input;
const plot = base.plot;
const n = plot.length;
const roadEdge = base.site.edges.find((e) => e.kind === 'road')!.edgeIndex;
const roadId = base.site.edges.find((e) => e.kind === 'road')!.roadId!;
const ROAD_A = plot[roadEdge];
const ROAD_B = plot[(roadEdge + 1) % n];

const near = (p: Vec2, q: Vec2, tol = 0.01) => Math.hypot(p[0] - q[0], p[1] - q[1]) <= tol;
const roadTag = (i: number): EdgeTag => ({ edgeIndex: i, kind: 'road', roadId, score: 1, manual: false });
const boundary = (i: number): EdgeTag => ({ edgeIndex: i, kind: 'boundary', score: 1, manual: false });

function solve(ring: Ring, roadIdx: number[], overrides: EngineInput['overrides'] = []) {
  const edges = ring.map((_, i) => (roadIdx.includes(i) ? roadTag(i) : boundary(i)));
  return solveEnvelope({ ...base, plot: ring, site: { ...base.site, plot: ring, edges }, overrides });
}

/** The guarded road edges, as endpoint pairs in the guarded ring. */
function roadSegments(r: ReturnType<typeof solve>): [Vec2, Vec2][] {
  return r.roadEdges.map((e) => [r.plot[e.edgeIndex], r.plot[(e.edgeIndex + 1) % r.plot.length]]);
}

function expectOnlyTheRealRoad(r: ReturnType<typeof solve>) {
  const segs = roadSegments(r);
  expect(segs).toHaveLength(1);
  const [a, b] = segs[0];
  expect((near(a, ROAD_A) && near(b, ROAD_B)) || (near(a, ROAD_B) && near(b, ROAD_A))).toBe(true);
}

function insertMid(ring: Ring, edge: number): Ring {
  const a = ring[edge];
  const b = ring[(edge + 1) % ring.length];
  return [...ring.slice(0, edge + 1), [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] as Vec2, ...ring.slice(edge + 1)];
}

describe('road edge tags survive guardPlot cleanup', () => {
  it('baseline: the preset resolves exactly its road edge', () => {
    expectOnlyTheRealRoad(solve(plot, [roadEdge]));
  });

  it('collinear midpoint inserted before the road edge shifts tags; the road stays on the road', () => {
    const before = (roadEdge + n - 1) % n;
    const ring = insertMid(plot, before);
    const shifted = roadEdge + 1; // the road edge moves up one index in the 5-vertex ring
    const r = solve(ring, [shifted]);
    expect(r.plot).toHaveLength(n); // the collinear vertex is dropped
    expectOnlyTheRealRoad(r);
    expect(r.roadEdges[0].inputEdgeIndex).toBe(shifted);
  });

  it('collinear midpoint on the road edge: both halves fold back into one road edge, no side edge tagged', () => {
    const ring = insertMid(plot, roadEdge);
    const r = solve(ring, [roadEdge, roadEdge + 1]);
    expect(r.plot).toHaveLength(n);
    expectOnlyTheRealRoad(r);
  });

  it('clockwise input is reversed by the guard; the road tag follows the geometry', () => {
    const rev = [...plot].reverse() as Ring;
    // edge i of rev runs rev[i] -> rev[i+1]; find the one lying on the road
    const revRoad = rev.findIndex((p, i) => {
      const q = rev[(i + 1) % n];
      return (near(p, ROAD_A) && near(q, ROAD_B)) || (near(p, ROAD_B) && near(q, ROAD_A));
    });
    expect(revRoad).toBeGreaterThanOrEqual(0);
    expectOnlyTheRealRoad(solve(rev, [revRoad]));
  });

  it('a vertex within the 0.5 m merge distance is merged without shifting the road tag', () => {
    const k = (roadEdge + 2) % n; // a corner away from the road
    const p = plot[k];
    const ring = [...plot.slice(0, k + 1), [p[0] + 0.2, p[1] + 0.1] as Vec2, ...plot.slice(k + 1)];
    const roadIdx = roadEdge < k + 1 ? roadEdge : roadEdge + 1;
    const r = solve(ring, [roadIdx]);
    expect(r.plot).toHaveLength(n);
    expectOnlyTheRealRoad(r);
  });

  it('a ROW override on the submitted edge reaches the same road after cleanup', () => {
    const before = (roadEdge + n - 1) % n;
    const ring = insertMid(plot, before);
    const shifted = roadEdge + 1;
    const r = solve(ring, [shifted], [{ edgeIndex: shifted, rowWidth: 14 }]);
    expectOnlyTheRealRoad(r);
    expect(r.roadEdges[0].road.rowWidth).toBe(14);
    expect(r.roadEdges[0].inputEdgeIndex).toBe(shifted);
  });

  it('mapEdgesToInput is the identity when nothing was cleaned', () => {
    expect(mapEdgesToInput(plot, plot)).toEqual(plot.map((_, i) => i));
  });
});
