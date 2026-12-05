/** 250 m tile key maths. All coordinates are WORLD-frame metres. */
import type { BBox } from '../contracts/geometry';
import type { ContextTile as Tile } from '../contracts/site';

export const TILE_SIZE = 250;

/** "ix_iy" for the 250 m square containing (x, y). */
export function tileKey(x: number, y: number): string {
  return `${Math.floor(x / TILE_SIZE)}_${Math.floor(y / TILE_SIZE)}`;
}

/** Parse a tile key back to its integer indices. Returns null for junk. */
export function parseTileKey(key: string): { ix: number; iy: number } | null {
  const m = /^(-?\d+)_(-?\d+)$/.exec(key);
  if (!m) return null;
  return { ix: Number(m[1]), iy: Number(m[2]) };
}

/** Stable bbox for a tile key, even when the file is missing. */
export function tileBBox(key: string): BBox {
  const parsed = parseTileKey(key);
  const ix = parsed?.ix ?? 0;
  const iy = parsed?.iy ?? 0;
  return {
    minX: ix * TILE_SIZE,
    minY: iy * TILE_SIZE,
    maxX: (ix + 1) * TILE_SIZE,
    maxY: (iy + 1) * TILE_SIZE,
  };
}

/** An all-empty tile; loadTiles returns this for a missing/corrupt file. */
export function emptyTile(key: string): Tile {
  return {
    key,
    bbox: tileBBox(key),
    buildings: [],
    roadAreas: [],
    water: [],
  };
}

/**
 * Every tile key whose square intersects a bbox, inclusive of the max edge.
 * Row-major (iy ascending, then ix) so load order is deterministic.
 */
export function tileKeysForBBox(bbox: BBox): string[] {
  const ix0 = Math.floor(bbox.minX / TILE_SIZE);
  const iy0 = Math.floor(bbox.minY / TILE_SIZE);
  const ix1 = Math.floor(bbox.maxX / TILE_SIZE);
  const iy1 = Math.floor(bbox.maxY / TILE_SIZE);
  const keys: string[] = [];
  for (let iy = iy0; iy <= iy1; iy++) {
    for (let ix = ix0; ix <= ix1; ix++) keys.push(`${ix}_${iy}`);
  }
  return keys;
}
