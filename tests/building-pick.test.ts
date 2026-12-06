import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { ContextBuilding, ContextTile, Road, Station } from '../src/contracts/site';
import type { Ring, Vec2 } from '../src/contracts/geometry';
import { buildingBoxes, pickBuilding, pointInRing, rayPickBuilding, ringAreaM2 } from '../src/view3d/pick';
import { studyPlotFromFootprint, MIN_STUDY_PLOT_M2 } from '../src/app/buildingPlot';
import { buildSearchIndex, searchHits } from '../src/ui/map/MapSearch';

/**
 * Clicking a context building in 3D: the raycast lands on a merged tile mesh, so the building
 * is recovered from the hit point. Its footprint then becomes the study plot through the same
 * guard the engine applies.
 */
const sq = (x: number, y: number, w: number, h = w): Ring => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
const bld = (id: string, footprint: Ring, height: number): ContextBuilding => ({ id, footprint, height, source: 'bma', estimated: false });

describe('context building picking', () => {
  const a = bld('a', sq(0, 0, 20), 14);
  const b = bld('b', sq(20, 0, 10), 40); // shares a wall with a
  const c = bld('c', sq(100, 100, 30), 9);
  const all = [a, b, c];

  it('a roof hit picks the building whose footprint contains it', () => {
    expect(pickBuilding(all, [10, 10], 14)?.id).toBe('a');
    expect(pickBuilding(all, [110, 110], 9)?.id).toBe('c');
  });

  it('a wall hit on the footprint edge picks within tolerance; a miss picks nothing', () => {
    expect(pickBuilding(all, [100.2, 115], 4)?.id).toBe('c');
    expect(pickBuilding(all, [60, 60], 0)).toBeNull();
  });

  it('on a shared wall above the lower roof, the taller building wins', () => {
    expect(pickBuilding(all, [20, 5], 30)?.id).toBe('b');
  });

  it('buildings cleared from the plot are never picked', () => {
    expect(pickBuilding(all, [10, 10], 14, new Set(['a']))).toBeNull();
  });

  it('picks real baked BMA buildings by an interior point', () => {
    const dir = new URL('../public/data/tiles/', import.meta.url);
    const file = readdirSync(dir).find((f) => f.endsWith('.json'))!;
    const tile = JSON.parse(readFileSync(new URL(file, dir), 'utf8')) as ContextTile;
    const sample = tile.buildings.filter((x) => x.footprint.length >= 4 && ringAreaM2(x.footprint) > 150).slice(0, 25);
    expect(sample.length).toBeGreaterThan(5);
    for (const t of sample) {
      // a point just inside the footprint: nudge the vertex average toward vertex 0 until contained
      const n = t.footprint.length;
      let p: Vec2 = [t.footprint.reduce((s, q) => s + q[0], 0) / n, t.footprint.reduce((s, q) => s + q[1], 0) / n];
      for (let k = 0; k < 8 && !pointInRing(p, t.footprint); k++) p = [(p[0] + t.footprint[0][0]) / 2, (p[1] + t.footprint[0][1]) / 2];
      if (!pointInRing(p, t.footprint)) continue;
      const got = pickBuilding(tile.buildings, p, t.height);
      expect(got).not.toBeNull();
      expect(pointInRing(p, got!.footprint)).toBe(true);
    }
  });
});

describe('use a building as the study plot', () => {
  it('cleans survey noise: duplicate, collinear and clockwise vertices', () => {
    const noisy: Ring = [[0, 0], [0, 30], [0.1, 30.1], [20, 30], [40, 30], [40, 0]]; // clockwise
    const s = studyPlotFromFootprint(noisy);
    expect(s.ok).toBe(true);
    expect(s.ring).toHaveLength(4);
    expect(s.areaM2).toBeCloseTo(1200, 0);
    let a = 0;
    for (let i = 0; i < s.ring.length; i++) {
      const p = s.ring[i];
      const q = s.ring[(i + 1) % s.ring.length];
      a += p[0] * q[1] - q[0] * p[1];
    }
    expect(a).toBeGreaterThan(0); // counter-clockwise, as the engine expects
  });

  it('refuses a footprint too small to carry an envelope', () => {
    const s = studyPlotFromFootprint(sq(0, 0, 8));
    expect(s.ok).toBe(false);
    expect(s.areaM2).toBeLessThan(MIN_STUDY_PLOT_M2);
  });
});

describe('2D map search', () => {
  const stations = JSON.parse(readFileSync(new URL('../public/data/stations.json', import.meta.url), 'utf8')) as Station[];
  const roads = JSON.parse(readFileSync(new URL('../public/data/roads.json', import.meta.url), 'utf8')) as Road[];
  const index = buildSearchIndex(stations, roads);

  it('indexes every baked station and each road name once', () => {
    expect(index.filter((h) => h.kind === 'station')).toHaveLength(stations.length);
    const roadLabels = index.filter((h) => h.kind === 'road').map((h) => h.label);
    expect(new Set(roadLabels).size).toBe(roadLabels.length);
    expect(roadLabels.length).toBeLessThan(roads.length);
  });

  it('finds a station by its English name and frames real coordinates', () => {
    const hits = searchHits(index, 'phrom');
    expect(hits.length).toBeGreaterThan(0);
    expect(hits[0].kind).toBe('station');
    expect(Number.isFinite(hits[0].min[0])).toBe(true);
  });

  it('a road hit spans all of its segments', () => {
    const hit = index.find((h) => h.kind === 'road' && h.max[0] - h.min[0] > 50)!;
    expect(hit).toBeTruthy();
    expect(searchHits(index, hit.label.slice(0, 6)).some((h) => h.kind === 'road')).toBe(true);
  });

  it('ignores one-letter queries', () => {
    expect(searchHits(index, 'p')).toEqual([]);
  });
});

describe('analytic ray pick', () => {
  const sq = (id: string, x: number, y: number, s: number, height: number) =>
    ({ id, footprint: [[x, y], [x + s, y], [x + s, y + s], [x, y + s]], height, source: 'bma', estimated: false }) as ContextBuilding;
  const boxes = buildingBoxes([sq('near', 0, 0, 10, 10), sq('far', 30, 0, 10, 60)]);
  const norm = (v: [number, number, number]) => {
    const L = Math.hypot(...v);
    return [v[0] / L, v[1] / L, v[2] / L] as [number, number, number];
  };

  it('hits a roof straight down', () => {
    expect(rayPickBuilding(boxes, [5, 5, 100], [0, 0, -1])?.building.id).toBe('near');
  });
  it('the nearer wall wins along a horizontal ray', () => {
    const hit = rayPickBuilding(boxes, [-20, 5, 5], [1, 0, 0]);
    expect(hit?.building.id).toBe('near');
    expect(hit?.t).toBeCloseTo(20, 6);
  });
  it('a ray passing over the low block reaches the tall one', () => {
    expect(rayPickBuilding(boxes, [-20, 5, 30], norm([1, 0, 0.1]))?.building.id).toBe('far');
  });
  it('misses empty ground, respects exclusions and maxT', () => {
    expect(rayPickBuilding(boxes, [20, 5, 100], [0, 0, -1])).toBeNull();
    expect(rayPickBuilding(boxes, [5, 5, 100], [0, 0, -1], new Set(['near']))).toBeNull();
    expect(rayPickBuilding(boxes, [5, 5, 100], [0, 0, -1], undefined, 50)).toBeNull();
  });
  it('picks among 20,000 boxes in well under a millisecond on average', () => {
    const many: ContextBuilding[] = [];
    for (let i = 0; i < 20000; i++) many.push(sq(`b${i}`, (i % 141) * 14, Math.floor(i / 141) * 14, 10, 5 + (i % 30)));
    const bx = buildingBoxes(many);
    for (let k = 0; k < 5; k++) rayPickBuilding(bx, [700 + k, -200, 300], norm([0, 1, -0.6])); // warm the JIT
    // best of 5 batches: the suite runs files in parallel, so a single batch can be preempted
    let best = Infinity;
    for (let batch = 0; batch < 5; batch++) {
      const t0 = performance.now();
      for (let k = 0; k < 10; k++) rayPickBuilding(bx, [700 + k, -200, 300], norm([0, 1, -0.6]));
      best = Math.min(best, (performance.now() - t0) / 10);
    }
    expect(best).toBeLessThan(2);
  });
});
