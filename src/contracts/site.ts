/**
 * Site data contracts (frozen). Produced by src/data (baked tiles + resolveSite),
 * consumed by src/engine, src/checker, src/view3d and src/ui.
 */
import type { Polygon, Polyline, Ring, Vec2, BBox } from './geometry';

/** Where a road's right-of-way width came from. */
export type RowSource =
  | 'official' // CPUD ROAD_WIDTH (ความกว้างเขตถนน)
  | 'measured' // road-area polygon width ⟂ centreline (flagged ochre)
  | 'override'; // user typed it

export interface PlannedRow {
  /** Planned ROW width, metres (e.g. 16 for ข54). */
  width: number;
  /** Project code from the 2556 transport-projects map, e.g. "ข54". */
  projectCode: string;
  /** Plan clause that applies it (ข้อ 36 para 2 for widening, ข้อ 45 for new roads). */
  clause: 'plan-36-2' | 'plan-45';
}

export interface Road {
  id: string;
  /** English/romanised name, e.g. "Sukhumvit Soi 22". */
  name: string;
  /** Thai name as published (docs/UI tooltips only). */
  nameTh?: string;
  /** Official centreline (CPUD basemap / ROAD_BMA), WORLD metres. */
  centreline: Polyline;
  /** Current right-of-way width, metres. */
  rowWidth: number;
  rowSource: RowSource;
  /** Carriageway (surface) width if known. */
  surfaceWidth?: number;
  /** Planned widening that moves the ROW line (applies to setbacks + height plane). */
  planned?: PlannedRow;
  /** False for a private soi not confirmed open to the public (open question #22). */
  publicAccess: boolean;
  /**
   * Does this road connect onward to another public road keeping ≥ 10 m ROW
   * (MR 33 ข้อ 2 continuity)? 'unknown' when the network has gaps.
   */
  continuity10m: 'yes' | 'no' | 'unknown';
}

export type EdgeKind = 'road' | 'boundary';

/** One tag per plot edge i (from vertex i to vertex i+1). */
export interface EdgeTag {
  edgeIndex: number;
  kind: EdgeKind;
  /** Road id when kind === 'road'. */
  roadId?: string;
  /** 0..1 confidence of the edge→road match (used for hysteresis). */
  score: number;
  /** True when the user forced this tag. */
  manual: boolean;
}

export type ZoneId =
  | 'Y10-1' | 'Y10-2' | 'Y10-3' | 'Y10-4' | 'Y10-5' | 'Y10-6' | 'Y10-7'
  | 'Y10-8' | 'Y10-9' | 'Y10-10' | 'Y10-11' | 'Y10-12' | 'Y10-13';

export interface ZoneHit {
  /** Sub-zone holding the largest share of the plot, or null if none. */
  zoneId: ZoneId | null;
  /** Share of plot area inside Y.10 (any sub-zone), 0..1. */
  fractionInY10: number;
  /** Plot crosses a Y.10 boundary (open question #29). */
  straddles: boolean;
}

export type SpecialAreaKind = 'heightCap' | 'useBan' | 'roadsideStrip' | 'info';

export interface SpecialAreaHit {
  /** CPUD layer code, e.g. "7.1", "2.1". */
  code: string;
  name: string;
  kind: SpecialAreaKind;
  /** Height cap in metres, when kind === 'heightCap'. */
  capM?: number;
  /** Gazette reference as published. */
  gazette?: string;
  /** Share of plot area inside, 0..1. */
  fraction: number;
}

export interface Station {
  id: string;
  name: string;
  line: string;
  pos: Vec2;
}

export interface ContextBuilding {
  id: string;
  footprint: Ring;
  /** Height in metres (BMA BL_HEIGHT, else OSM height/levels). */
  height: number;
  storeys?: number;
  source: 'bma' | 'osm';
  /** True when the height is estimated (levels × 3.2 m, or default). */
  estimated: boolean;
  name?: string;
}

/** Tile of baked context (one 250 m square), as loaded by src/data. */
export interface ContextTile {
  key: string; // "ix_iy" in 250 m units from DATA_ORIGIN
  bbox: BBox;
  buildings: ContextBuilding[];
  /** Road-area polygons (carriageway surfaces) for ground rendering. */
  roadAreas: Polygon[];
  /** Water bodies / canals for ground rendering. */
  water: Polygon[];
}

/** Everything the engine needs to know about where the plot sits. */
export interface SiteContext {
  plot: Ring;
  zone: ZoneHit;
  edges: EdgeTag[];
  /** Roads within ~60 m of the plot (the ones edges may reference). */
  roads: Road[];
  specialAreas: SpecialAreaHit[];
  nearestStation: { station: Station; distM: number } | null;
  /** Existing buildings overlapping the plot (rendered as ghosts). */
  ghosts: ContextBuilding[];
  /** Data provenance line for the UI footer. */
  provenance: string;
}

export interface PresetPlot {
  id: 'soi22' | 'narrow-soi' | 'corner-l' | 'soi26';
  name: string;
  /** One line on what the preset demonstrates. */
  shows: string;
  plot: Ring;
  /** Suggested camera target (plot centroid) — convenience only. */
  focus: Vec2;
  /** Always true: hypothetical plots on real land. */
  hypothetical: true;
}

export interface DataManifest {
  version: string;
  bakedAt: string; // ISO date
  origin: { E: number; N: number };
  tileSize: number; // 250
  tiles: string[]; // available tile keys
  sources: { name: string; url: string; surveyed: string; licence: string }[];
  counts: Record<string, number>;
}
