/**
 * Plot → site context resolver.
 *
 * Pure float geometry in WORLD metres, no DOM. Road/zoning matching is
 * deliberately conservative: an edge only becomes a frontage when its whole
 * length sits near the road's ROW line and runs roughly parallel to the
 * centreline. Hysteresis keeps tags stable while corners are dragged.
 */
import Flatbush from 'flatbush';
import type { Polygon, Ring, Vec2 } from '../contracts/geometry';
import type {
  ContextBuilding,
  EdgeTag,
  Road,
  SiteContext,
  SpecialAreaHit,
  Station,
  ZoneHit,
  ZoneId,
} from '../contracts/site';
import {
  angleBetweenDeg,
  clamp01,
  distRingPolyline,
  mean,
  median,
  nearestOnPolyline,
  pointInPolygon,
  ringsOverlap,
  ringBBox,
  sampleRing,
  validRing,
} from './geom';
import type { SiteData, SpecialArea, ZoneFeature } from './types';

interface DataIndex {
  roads: Flatbush;
  roadItems: Road[];
  zones: Flatbush;
  zoneItems: ZoneFeature[];
  specials: Flatbush;
  specialItems: SpecialArea[];
  stations: Flatbush;
  stationItems: Station[];
}

const indexCache = new WeakMap<SiteData, DataIndex>();

function indexOf(items: Array<{ bbox: { minX: number; minY: number; maxX: number; maxY: number } }>): Flatbush {
  const idx = new Flatbush(Math.max(1, items.length));
  if (items.length === 0) {
    idx.add(0, 0, 0, 0);
  } else {
    for (const it of items) idx.add(it.bbox.minX, it.bbox.minY, it.bbox.maxX, it.bbox.maxY);
  }
  idx.finish();
  return idx;
}

function polygonBBox(p: Polygon) {
  return ringBBox(p.outer);
}

function indexes(data: SiteData): DataIndex {
  const hit = indexCache.get(data);
  if (hit) return hit;

  const zoneItems = data.zones;
  const specialItems = data.specialAreas;
  const roadItems = data.roads;
  const stationItems = data.stations;

  const idx: DataIndex = {
    roads: indexOf(roadItems.map((r) => ({ bbox: polylineBBox(r.centreline) }))),
    roadItems,
    zones: indexOf(zoneItems.map((z) => ({ bbox: polygonBBox(z.polygon) }))),
    zoneItems,
    specials: indexOf(specialItems.map((s) => ({ bbox: polygonBBox(s.polygon) }))),
    specialItems,
    stations: indexOf(
      stationItems.map((s) => ({
        bbox: { minX: s.pos[0], minY: s.pos[1], maxX: s.pos[0], maxY: s.pos[1] },
      })),
    ),
    stationItems,
  };
  indexCache.set(data, idx);
  return idx;
}

function polylineBBox(line: Vec2[]) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [x, y] of line) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  return { minX, minY, maxX, maxY };
}

function zoneHit(plot: Ring, idx: DataIndex, samples: Vec2[]): ZoneHit {
  if (samples.length === 0) return { zoneId: null, fractionInY10: 0, straddles: false };
  const bb = ringBBox(plot);
  const candidates = idx.zones
    .search(bb.minX, bb.minY, bb.maxX, bb.maxY)
    .map((i) => idx.zoneItems[i])
    .filter((z): z is ZoneFeature => Boolean(z));

  const counts = new Map<ZoneId, number>();
  let inside = 0;
  for (const [x, y] of samples) {
    for (const z of candidates) {
      const zb = polygonBBox(z.polygon);
      if (x < zb.minX || x > zb.maxX || y < zb.minY || y > zb.maxY) continue;
      if (pointInPolygon(x, y, z.polygon.outer, z.polygon.holes)) {
        counts.set(z.zoneId, (counts.get(z.zoneId) ?? 0) + 1);
        inside++;
        break;
      }
    }
  }
  const total = samples.length;
  const fractionInY10 = inside / total;

  let zoneId: ZoneId | null = null;
  let best = 0;
  for (const [id, count] of counts) {
    if (count > best) {
      best = count;
      zoneId = id;
    }
  }
  const distinct = [...counts.values()].filter((c) => c / total > 0.02).length;
  const straddles = fractionInY10 > 0.005 && (fractionInY10 < 0.995 || distinct > 1);
  return { zoneId, fractionInY10, straddles };
}

function specialHits(samples: Vec2[], plot: Ring, idx: DataIndex): SpecialAreaHit[] {
  if (samples.length === 0 || idx.specialItems.length === 0) return [];
  const bb = ringBBox(plot);
  const candidates = idx.specials
    .search(bb.minX, bb.minY, bb.maxX, bb.maxY)
    .map((i) => idx.specialItems[i])
    .filter((s): s is SpecialArea => Boolean(s));

  const out: SpecialAreaHit[] = [];
  for (const s of candidates) {
    const sb = polygonBBox(s.polygon);
    let count = 0;
    for (const [x, y] of samples) {
      if (x < sb.minX || x > sb.maxX || y < sb.minY || y > sb.maxY) continue;
      if (pointInPolygon(x, y, s.polygon.outer, s.polygon.holes)) count++;
    }
    const fraction = count / samples.length;
    if (fraction <= 0.005) continue;
    const hit: SpecialAreaHit = {
      code: s.code,
      name: s.name,
      kind: s.kind,
      fraction,
    };
    if (s.capM !== undefined) hit.capM = s.capM;
    if (s.gazette !== undefined) hit.gazette = s.gazette;
    out.push(hit);
  }
  out.sort((a, b) => b.fraction - a.fraction || a.code.localeCompare(b.code));
  return out;
}

function roadsWithin(plot: Ring, idx: DataIndex, maxDist = 60): Road[] {
  const bb = ringBBox(plot);
  const candidates = idx.roads
    .search(bb.minX - maxDist, bb.minY - maxDist, bb.maxX + maxDist, bb.maxY + maxDist)
    .map((i) => idx.roadItems[i])
    .filter((r): r is Road => Boolean(r));
  const scored: Array<{ road: Road; d: number }> = [];
  for (const road of candidates) {
    if (road.centreline.length < 2) continue;
    const d = distRingPolyline(plot, road.centreline);
    if (d <= maxDist) scored.push({ road, d });
  }
  scored.sort((a, b) => a.d - b.d || a.road.id.localeCompare(b.road.id));
  return scored.map((s) => s.road);
}

interface RoadMatch {
  road: Road;
  score: number;
}

/**
 * Score every road as a frontage for edge a→b. Roads are centrelines, so the edge is
 * compared with the near ROW (curb) line at rowWidth / 2: it must sit from 3 m inside it
 * to 7 m behind it (a plot drawn along the sidewalk) along at least 60% of samples, and the road must be
 * roughly parallel (angle < 25°) for at least 60% of samples.
 */
function scoreEdge(a: Vec2, b: Vec2, roads: Road[]): RoadMatch[] {
  const ex = b[0] - a[0];
  const ey = b[1] - a[1];
  const len = Math.hypot(ex, ey);
  if (len < 2) return [];
  const samples: Vec2[] = [];
  for (let k = 1; k <= 7; k++) {
    const t = k / 8;
    samples.push([a[0] + ex * t, a[1] + ey * t]);
  }

  const matches: RoadMatch[] = [];
  for (const road of roads) {
    if (road.centreline.length < 2) continue;
    const half = road.rowWidth / 2;
    const ds: number[] = [];
    const angles: number[] = [];
    for (const [x, y] of samples) {
      const near = nearestOnPolyline(x, y, road.centreline);
      ds.push(near.dist);
      angles.push(angleBetweenDeg(ex, ey, near.dir[0], near.dir[1]));
    }
    const n = samples.length;
    const fitN = ds.filter((d) => d >= half - 3 && d <= half + 7).length;
    const parN = angles.filter((ang) => ang < 25).length;
    if (fitN / n < 0.6 || parN / n < 0.6) continue;

    const avgD = mean(ds);
    // full marks within 1 m of the curb, fading to 0 at 3 m inside / 8 m behind it
    const off = avgD - half;
    const fit = clamp01(1 - Math.max(0, off < 0 ? -off - 1 : off - 1) / (off < 0 ? 2 : 7));
    const align = clamp01(1 - median(angles) / 25);
    const cover = Math.min(fitN, parN) / n;
    const score = 0.45 * fit + 0.25 * align + 0.3 * cover;
    if (score >= 0.35) matches.push({ road, score });
  }
  matches.sort((x, y) => y.score - x.score || x.road.id.localeCompare(y.road.id));
  return matches;
}

function tagEdges(plot: Ring, roads: Road[], prev?: SiteContext): EdgeTag[] {
  const prevByIndex = new Map<number, EdgeTag>();
  if (prev) for (const tag of prev.edges) prevByIndex.set(tag.edgeIndex, tag);

  const tags: EdgeTag[] = [];
  for (let i = 0; i < plot.length; i++) {
    const a = plot[i]!;
    const b = plot[(i + 1) % plot.length]!;
    const candidates = scoreEdge(a, b, roads);
    const best = candidates[0] ?? null;
    const prevTag = prevByIndex.get(i);

    if (prevTag?.manual) {
      tags.push({ ...prevTag, edgeIndex: i, manual: true });
      continue;
    }

    if (prevTag && prevTag.kind === 'road' && prevTag.roadId) {
      const prevCand = candidates.find((c) => c.road.id === prevTag.roadId);
      if (prevCand) {
        // Keep the previous tag unless another road clearly beats it.
        if (
          !best ||
          best.road.id === prevTag.roadId ||
          best.score <= prevCand.score + 0.25
        ) {
          tags.push({
            edgeIndex: i,
            kind: 'road',
            roadId: prevTag.roadId,
            score: prevCand.score,
            manual: false,
          });
          continue;
        }
      }
    }

    if (best) {
      tags.push({
        edgeIndex: i,
        kind: 'road',
        roadId: best.road.id,
        score: best.score,
        manual: false,
      });
    } else {
      tags.push({ edgeIndex: i, kind: 'boundary', score: 0, manual: false });
    }
  }
  return tags;
}

function ghostsFor(plot: Ring, tiles: SiteData['tiles']): ContextBuilding[] {
  const out: ContextBuilding[] = [];
  const seen = new Set<string>();
  for (const tile of tiles) {
    for (const b of tile.buildings) {
      if (seen.has(b.id)) continue;
      if (ringsOverlap(b.footprint, plot)) {
        seen.add(b.id);
        out.push(b);
      }
    }
  }
  return out;
}

function nearestStation(plot: Ring, idx: DataIndex): { station: Station; distM: number } | null {
  if (idx.stationItems.length === 0) return null;
  const bb = ringBBox(plot);
  const reach = 5000;
  const candidates = idx.stations
    .search(bb.minX - reach, bb.minY - reach, bb.maxX + reach, bb.maxY + reach)
    .map((i) => idx.stationItems[i])
    .filter((s): s is Station => Boolean(s));
  let best: { station: Station; distM: number } | null = null;
  for (const station of candidates) {
    const d = pointToRing(station.pos[0], station.pos[1], plot);
    if (!best || d < best.distM) best = { station, distM: d };
  }
  if (!best) return null;
  best.distM = Math.round(best.distM * 10) / 10;
  return best;
}

function pointToRing(x: number, y: number, ring: Ring): number {
  if (pointInPolygon(x, y, ring)) return 0;
  let best = Infinity;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i]!;
    const b = ring[(i + 1) % ring.length]!;
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len2 = dx * dx + dy * dy;
    let t = len2 === 0 ? 0 : ((x - a[0]) * dx + (y - a[1]) * dy) / len2;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    best = Math.min(best, Math.hypot(x - (a[0] + t * dx), y - (a[1] + t * dy)));
  }
  return best;
}

function provenance(data: SiteData): string {
  const baked = data.bakedAt ?? data.manifest?.bakedAt ?? 'unknown';
  const osmLabel = /^(applied|complete)/i.test(data.osmGapFill ?? '')
    ? 'OSM gap-fill (Geofabrik, ODbL)'
    : 'OSM gap-fill skipped';
  return `Data: BMA CPUD (zoning 2556, roads, buildings 2564–2568) · ${osmLabel} · baked ${baked}`;
}

const EMPTY_ZONE: ZoneHit = { zoneId: null, fractionInY10: 0, straddles: false };

/**
 * Resolve one plot against the baked pack.
 *
 * Never throws for degenerate input; an empty envelope is a valid answer.
 * `prev` carries manual tags and hysteresis from the previous drag frame.
 */
export function resolveSite(plot: Ring, data: SiteData, prev?: SiteContext): SiteContext {
  const safePlot: Ring = Array.isArray(plot) ? plot : [];

  if (!validRing(safePlot)) {
    const edges: EdgeTag[] = safePlot.map((_, i) => ({
      edgeIndex: i,
      kind: 'boundary',
      score: 0,
      manual: false,
    }));
    return {
      plot: safePlot,
      zone: { ...EMPTY_ZONE },
      edges,
      roads: [],
      specialAreas: [],
      nearestStation: null,
      ghosts: [],
      provenance: provenance(data),
    };
  }

  const idx = indexes(data);
  const samples = sampleRing(safePlot).points;
  const roads = roadsWithin(safePlot, idx);
  const edges = tagEdges(safePlot, roads, prev);
  const ghosts = ghostsFor(safePlot, data.tiles ?? []);

  return {
    plot: safePlot,
    zone: zoneHit(safePlot, idx, samples),
    edges,
    roads,
    specialAreas: specialHits(samples, safePlot, idx),
    nearestStation: nearestStation(safePlot, idx),
    ghosts,
    provenance: provenance(data),
  };
}
