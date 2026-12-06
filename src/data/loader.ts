/**
 * Static site-data loader.
 *
 * Fetches the top-level bake once (manifest, zones, roads, special areas,
 * stations) and loads 250 m context tiles on demand with an in-memory cache.
 * Browser- and worker-safe: no DOM APIs, only fetch/URL.
 */
import type { BBox } from '../contracts/geometry';
import type { ContextTile, DataManifest } from '../contracts/site';
import { emptyTile, tileKeysForBBox } from './tiles';
import type { SiteData, SpecialArea, ZoneFeature } from './types';
import type { Road, Station } from '../contracts/site';

export interface BakedManifest extends DataManifest {
  osmGapFill?: string;
  presets?: string[];
}

const DEFAULT_BASE = (() => {
  try {
    return import.meta.env.BASE_URL || '/';
  } catch {
    return '/';
  }
})();

/** Absolute or root-relative URL of the `data/` directory. */
export function dataBaseUrl(baseUrl: string = DEFAULT_BASE): string {
  const base = baseUrl || '/';
  return `${base.replace(/\/+$/, '')}/data/`;
}

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { headers: { accept: 'application/json' } });
  if (!res.ok) throw new Error(`Sightline data: ${res.status} ${res.statusText} for ${url}`);
  return (await res.json()) as T;
}

const siteCache = new Map<string, Promise<SiteData>>();
const tileCache = new Map<string, ContextTile>();
const tilePending = new Map<string, Promise<ContextTile>>();

/** Load the non-tile data pack. Repeated calls (and callers) share one fetch. */
export function loadSiteData(baseUrl?: string): Promise<SiteData> {
  const base = dataBaseUrl(baseUrl);
  const existing = siteCache.get(base);
  if (existing) return existing;

  const promise = (async (): Promise<SiteData> => {
    const [manifest, zones, roads, specialAreas, stations] = await Promise.all([
      fetchJson<BakedManifest>(`${base}manifest.json`),
      fetchJson<ZoneFeature[]>(`${base}zones.json`),
      fetchJson<Road[]>(`${base}roads.json`),
      fetchJson<SpecialArea[]>(`${base}special-areas.json`),
      fetchJson<Station[]>(`${base}stations.json`),
    ]);
    return {
      manifest,
      zones,
      roads,
      specialAreas,
      stations,
      tiles: [],
      bakedAt: manifest.bakedAt,
      osmGapFill: manifest.osmGapFill,
    };
  })();

  siteCache.set(base, promise);
  // A failed load should be retryable.
  promise.catch(() => siteCache.delete(base));
  return promise;
}

function normalizeTile(raw: ContextTile, key: string): ContextTile {
  if (!raw || raw.key !== key) return emptyTile(key);
  return {
    key,
    bbox: raw.bbox ?? emptyTile(key).bbox,
    buildings: Array.isArray(raw.buildings) ? raw.buildings : [],
    roadAreas: Array.isArray(raw.roadAreas) ? raw.roadAreas : [],
    water: Array.isArray(raw.water) ? raw.water : [],
  };
}

async function loadTile(key: string, base: string): Promise<ContextTile> {
  const cacheKey = `${base}|${key}`;
  const done = tileCache.get(cacheKey);
  if (done) return done;
  const pending = tilePending.get(cacheKey);
  if (pending) return pending;

  const p = (async () => {
    try {
      const raw = await fetchJson<ContextTile>(`${base}tiles/${key}.json`);
      const tile = normalizeTile(raw, key);
      tileCache.set(cacheKey, tile);
      return tile;
    } catch {
      // Missing/corrupt tiles are an empty square, never an exception.
      const tile = emptyTile(key);
      tileCache.set(cacheKey, tile);
      return tile;
    } finally {
      tilePending.delete(cacheKey);
    }
  })();

  tilePending.set(cacheKey, p);
  return p;
}

/** Load every 250 m tile intersecting `bbox`, with caching and empty fallbacks. */
export async function loadTiles(bbox: BBox, baseUrl?: string): Promise<ContextTile[]> {
  const keys = tileKeysForBBox(bbox);
  if (keys.length > 4096) {
    throw new Error(`Sightline data: refusing ${keys.length} tiles for one bbox`);
  }
  const base = dataBaseUrl(baseUrl);
  // Tiles outside the baked area are empty squares: skip the request (no 404 in the console).
  let known: Set<string> | null = null;
  try {
    const list = (await loadSiteData(baseUrl)).manifest?.tiles;
    if (Array.isArray(list) && list.length) known = new Set(list);
  } catch {
    /* no manifest: fetch every tile and fall back to empty ones */
  }
  return Promise.all(keys.map((key) => (known && !known.has(key) ? emptyTile(key) : loadTile(key, base))));
}

/** Test/debug hook: drop the in-memory caches. */
export function clearDataCache(): void {
  siteCache.clear();
  tileCache.clear();
  tilePending.clear();
}
