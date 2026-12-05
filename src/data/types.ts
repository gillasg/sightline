/**
 * Baked site-data types shared by the loader and the site resolver.
 *
 * The public contracts live in src/contracts/site.ts; these are the extra
 * shapes that only the static data pack needs (zones and special areas with
 * their polygons, plus the envelope that carries loaded tiles into a resolve).
 */
import type { BBox, Polygon } from '../contracts/geometry';
import type {
  ContextTile,
  DataManifest,
  Road,
  SpecialAreaKind,
  Station,
  ZoneId,
} from '../contracts/site';

/** One official Y.10 sub-zone polygon and its published label. */
export interface ZoneFeature {
  zoneId: ZoneId;
  nameTh: string;
  polygon: Polygon;
}

/** Special-area ordinance polygon; the resolver turns this into a SpecialAreaHit. */
export interface SpecialArea {
  code: string;
  name: string;
  nameTh?: string;
  kind: SpecialAreaKind;
  capM?: number;
  gazette?: string;
  polygon: Polygon;
}

/** Everything resolveSite needs. `tiles` are the tiles already loaded for the view. */
export interface SiteData {
  manifest?: DataManifest | null;
  zones: ZoneFeature[];
  roads: Road[];
  specialAreas: SpecialArea[];
  stations: Station[];
  tiles: ContextTile[];
  bakedAt?: string;
  /** Manifest note about the optional OSM gap-fill pass. */
  osmGapFill?: string;
}

export type { BBox, ContextTile, DataManifest, Road, Station };
