/**
 * Read-only presentation metadata for the preset plots.
 *
 * The store currently serves fixtures and does not expose SiteContext, so the
 * zone / provenance lines are read from the matching fixture. When the engine
 * is wired in, these two helpers are the only places that need to change.
 * See CONTRACT-NOTES.md.
 */
import { FIXTURES, type FixtureId } from '../../fixtures';
import type { BuildingType } from '../contracts/engine';
import type { PresetId } from '../app/store';
import type { PresetPlot } from '../contracts/site';

export const PRESET_ORDER: PresetPlot['id'][] = ['soi22', 'narrow-soi', 'corner-l', 'soi26'];

export interface PresetInfo {
  id: PresetPlot['id'];
  name: string;
  shows: string;
}

export const PRESETS: PresetInfo[] = PRESET_ORDER.map((id) => ({
  id,
  name: FIXTURES[id].meta.name,
  shows: FIXTURES[id].meta.shows,
}));

export function fixtureIdFor(presetId: PresetId, buildingType: BuildingType): FixtureId | null {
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

/** Zone sub-zone and data provenance for the current preset, if it has one. */
export function siteMetaFor(presetId: PresetId, buildingType: BuildingType): SiteMeta {
  const fid = fixtureIdFor(presetId, buildingType);
  if (!fid) return EMPTY_SITE;
  const fixture = FIXTURES[fid];
  const raw = fixture.input.site.zone.zoneId;
  return {
    zoneId: raw,
    zoneTh: raw ? raw.replace(/^Y10-/, 'ย.10-') : null,
    provenance: fixture.input.site.provenance,
    presetName: fixture.meta.name,
  };
}

export function presetName(presetId: PresetId): string {
  if (presetId === 'custom') return 'Drawn plot';
  return PRESETS.find((p) => p.id === presetId)?.name ?? presetId;
}

export function presetShows(presetId: PresetId): string | null {
  if (presetId === 'custom') return null;
  return PRESETS.find((p) => p.id === presetId)?.shows ?? null;
}
