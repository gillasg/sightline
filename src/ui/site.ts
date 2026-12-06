/**
 * Read-only presentation metadata for the preset plots.
 *
 * Preset names come from the fixtures; zone and provenance come from the
 * store's resolved SiteContext.
 */
import { PRESETS as DATA_PRESETS } from '../data/presets';
import type { LazyFixtureId } from '../../fixtures/lazy';
import type { BuildingType } from '../contracts/engine';
import type { PresetId } from '../app/store';
import type { PresetPlot, SiteContext } from '../contracts/site';

export const PRESET_ORDER: PresetPlot['id'][] = ['soi22', 'narrow-soi', 'corner-l', 'soi26'];

export interface PresetInfo {
  id: PresetPlot['id'];
  name: string;
  shows: string;
}

const DISPLAY_NAME: Partial<Record<PresetPlot['id'], string>> = {
  soi22: 'Sukhumvit Soi 22',
};

export const PRESETS: PresetInfo[] = PRESET_ORDER.map((id) => ({
  id,
  name: DISPLAY_NAME[id] ?? DATA_PRESETS.find((p) => p.id === id)!.name,
  shows: DATA_PRESETS.find((p) => p.id === id)!.shows,
}));

export function fixtureIdFor(presetId: PresetId, buildingType: BuildingType): LazyFixtureId | null {
  if (presetId === 'custom') return null;
  if (presetId === 'soi22' && buildingType === 'retail') return 'soi22-retail';
  return presetId;
}

export interface SiteMeta {
  zoneId: string | null;
  zoneTh: string | null;
  provenance: string | null;
  presetName: string | null;
}

const EMPTY_SITE: SiteMeta = {
  zoneId: null,
  zoneTh: null,
  provenance: null,
  presetName: null,
};

/** Zone sub-zone and data provenance for the current site (from the store). */
export function siteMetaFor(site: SiteContext | null, presetId: PresetId): SiteMeta {
  if (!site) return EMPTY_SITE;
  const raw = site.zone.zoneId;
  return {
    zoneId: raw,
    zoneTh: raw ? raw.replace(/^Y10-/, 'ย.10-') : null,
    provenance: site.provenance,
    presetName: presetId === 'custom' ? null : PRESETS.find((p) => p.id === presetId)?.name ?? null,
  };
}

/** Short menu names for the starter examples (true to the fixture roads). */
export const PRESET_SHORT: Record<PresetPlot['id'], string> = {
  soi22: 'Soi 22',
  'narrow-soi': 'Narrow 5 m Soi',
  'corner-l': 'Corner L-Plot',
  soi26: 'Soi 26 Widening',
};

export function presetName(presetId: PresetId): string {
  if (presetId === 'custom') return 'Drawn plot';
  return PRESETS.find((p) => p.id === presetId)?.name ?? presetId;
}

export function presetShows(presetId: PresetId): string | null {
  if (presetId === 'custom') return null;
  return PRESETS.find((p) => p.id === presetId)?.shows ?? null;
}

/** True when the plot lies outside Zone Y.10: designs are a Y.10 preview, never legal there. */
export function isOutsideY10(result: { notices: { code: string }[] } | null | undefined): boolean {
  return !!result?.notices.some((n) => n.code === 'plot.outside-y10');
}
