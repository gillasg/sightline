import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { Ring } from '../contracts/geometry';
import type { ContextTile, Road, SiteContext, Station, ZoneId } from '../contracts/site';
import { PRESETS } from './presets';
import { resolveSite } from './resolveSite';
import { emptyTile, tileKeysForBBox } from './tiles';
import type { SiteData, SpecialArea, ZoneFeature } from './types';

const DATA_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'public', 'data');

function readJson<T>(file: string): T {
  return JSON.parse(readFileSync(join(DATA_DIR, file), 'utf8')) as T;
}

const zones = readJson<ZoneFeature[]>('zones.json');
const roads = readJson<Road[]>('roads.json');
const specialAreas = readJson<SpecialArea[]>('special-areas.json');
const stations = readJson<Station[]>('stations.json');

function expand(ring: Ring, d: number) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [x, y] of ring) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  return { minX: minX - d, minY: minY - d, maxX: maxX + d, maxY: maxY + d };
}

function tilesFor(ring: Ring): ContextTile[] {
  const bbox = expand(ring, 180);
  return tileKeysForBBox(bbox).map((key) => {
    try {
      return JSON.parse(readFileSync(join(DATA_DIR, 'tiles', `${key}.json`), 'utf8')) as ContextTile;
    } catch {
      return emptyTile(key);
    }
  });
}

function dataFor(ring: Ring): SiteData {
  return { zones, roads, specialAreas, stations, tiles: tilesFor(ring) };
}

function roadOf(ctx: SiteContext, tagIndex: number): Road {
  const tag = ctx.edges[tagIndex]!;
  const road = ctx.roads.find((r) => r.id === tag.roadId);
  expect(road, `edge ${tagIndex} has road ${tag.roadId}`).toBeDefined();
  return road!;
}

function roadEdges(ctx: SiteContext): Array<{ tag: (typeof ctx.edges)[number]; road: Road }> {
  return ctx.edges
    .filter((e) => e.kind === 'road' && e.roadId)
    .map((tag) => ({ tag, road: roadOf(ctx, tag.edgeIndex) }));
}

function tagsSignature(ctx: SiteContext): string[] {
  return ctx.edges.map((e) => `${e.edgeIndex}:${e.kind}:${e.roadId ?? ''}`);
}

describe('resolveSite on the four presets', () => {
  it('soi22: a road edge faces Soi 22 (ROW 11 m) inside Y.10-7', () => {
    const preset = PRESETS.find((p) => p.id === 'soi22')!;
    const ctx = resolveSite(preset.plot, dataFor(preset.plot));
    expect(ctx.zone.zoneId).toBe<ZoneId>('Y10-7');
    expect(ctx.zone.fractionInY10).toBeGreaterThan(0.99);
    expect(ctx.zone.straddles).toBe(false);
    const hit = roadEdges(ctx).find((r) => r.road.name.includes('Sukhumvit Soi 22'));
    expect(hit, 'Soi 22 frontage').toBeDefined();
    expect(hit!.road.rowWidth).toBe(11);
    expect(hit!.road.rowSource).toBe('official');
    expect(hit!.tag.score).toBeGreaterThan(0.35);
    expect(ctx.roads.length).toBeGreaterThan(0);
    expect(ctx.provenance).toContain('BMA CPUD');
    expect(ctx.provenance).toContain('baked');
  });

  it('narrow-soi: the frontage is Soi Sai Nam Thip 3 (ROW 5 m)', () => {
    const preset = PRESETS.find((p) => p.id === 'narrow-soi')!;
    const ctx = resolveSite(preset.plot, dataFor(preset.plot));
    expect(ctx.zone.zoneId).toBe<ZoneId>('Y10-7');
    const hit = roadEdges(ctx).find((r) => r.road.name.includes('Sai Nam Thip 3'));
    expect(hit, 'Soi Sai Nam Thip 3 frontage').toBeDefined();
    expect(hit!.road.rowWidth).toBe(5);
  });

  it('corner-l: two road edges with ROW 11 and 8', () => {
    const preset = PRESETS.find((p) => p.id === 'corner-l')!;
    const ctx = resolveSite(preset.plot, dataFor(preset.plot));
    expect(ctx.zone.zoneId).toBe<ZoneId>('Y10-7');
    const rows = roadEdges(ctx)
      .map((r) => r.road.rowWidth)
      .sort((a, b) => a - b);
    expect(rows).toEqual([8, 11]);
    const names = roadEdges(ctx).map((r) => r.road.name);
    expect(names.some((n) => n.includes('Sukhumvit Soi 22'))).toBe(true);
    expect(names.some((n) => n.includes('Sai Nam Thip 2'))).toBe(true);
  });

  it('soi26: the frontage carries planned ข54 widening to 16 m', () => {
    const preset = PRESETS.find((p) => p.id === 'soi26')!;
    const ctx = resolveSite(preset.plot, dataFor(preset.plot));
    expect(ctx.zone.zoneId).toBe<ZoneId>('Y10-7');
    const hit = roadEdges(ctx).find((r) => r.road.name.includes('Sukhumvit Soi 26'));
    expect(hit, 'Soi 26 frontage').toBeDefined();
    expect(hit!.road.rowWidth).toBe(11.4);
    expect(hit!.road.planned?.width).toBe(16);
    expect(hit!.road.planned?.projectCode).toContain('54');
    expect(hit!.road.planned?.clause).toBe('plan-36-2');
  });
});

describe('hysteresis', () => {
  it('keeps edge→road tags while one vertex is wiggled sub-metre amounts', () => {
    const preset = PRESETS.find((p) => p.id === 'soi22')!;
    const data = dataFor(preset.plot);
    let prev = resolveSite(preset.plot, data);
    const base = tagsSignature(prev);
    for (let i = 0; i < 20; i++) {
      const dx = i % 2 === 0 ? 0.5 : -0.5;
      const dy = i % 3 === 0 ? 0.4 : -0.4;
      const moved: Ring = preset.plot.map((p, j) => (j === 0 ? [p[0] + dx, p[1] + dy] : p));
      const ctx = resolveSite(moved, data, prev);
      expect(tagsSignature(ctx)).toEqual(base);
      prev = ctx;
    }
  });

  it('keeps a manual tag even when the geometry no longer matches', () => {
    const preset = PRESETS.find((p) => p.id === 'soi22')!;
    const data = dataFor(preset.plot);
    const ctx = resolveSite(preset.plot, data);
    const roadTag = ctx.edges.find((e) => e.kind === 'road')!;
    const prev: SiteContext = {
      ...ctx,
      edges: ctx.edges.map((e) =>
        e.edgeIndex === roadTag.edgeIndex ? { ...e, manual: true, roadId: 'manual-road' } : e,
      ),
    };
    const moved: Ring = preset.plot.map((p, j) => (j === 0 ? [p[0] + 6, p[1] + 6] : p));
    const next = resolveSite(moved, data, prev);
    const kept = next.edges.find((e) => e.edgeIndex === roadTag.edgeIndex)!;
    expect(kept.manual).toBe(true);
    expect(kept.roadId).toBe('manual-road');
  });
});

describe('guards', () => {
  it('returns a null zone and 0 fraction outside Y.10', () => {
    const plot: Ring = [
      [9000, 9000],
      [9050, 9000],
      [9050, 9050],
      [9000, 9050],
    ];
    const ctx = resolveSite(plot, dataFor(plot));
    expect(ctx.zone.zoneId).toBeNull();
    expect(ctx.zone.fractionInY10).toBe(0);
    expect(ctx.zone.straddles).toBe(false);
  });

  it('does not throw on empty, line and NaN rings', () => {
    const data = dataFor(PRESETS[0]!.plot);
    for (const bad of [[], [[0, 0]], [[0, 0], [1, 0]], [[NaN, 0], [1, 0], [1, 1]]] as Ring[]) {
      expect(() => resolveSite(bad, data)).not.toThrow();
      const ctx = resolveSite(bad, data);
      expect(ctx.zone.zoneId).toBeNull();
      expect(ctx.zone.fractionInY10).toBe(0);
      expect(ctx.roads).toEqual([]);
    }
  });
});
