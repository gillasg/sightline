/**
 * Typed access to the preset fixtures (plots from scripts/make-fixtures.ts,
 * results re-solved by scripts/refresh-fixtures.ts with the real engine and
 * checker). They give the app an instant first frame before the worker runs.
 */
import type { EngineInput, EngineResult, CheckResult } from '../src/contracts/engine';
import type { ContextBuilding } from '../src/contracts/site';
import type { Vec2 } from '../src/contracts/geometry';
import soi22 from './soi22.json';
import narrow from './narrow-soi.json';
import corner from './corner-l.json';
import soi26 from './soi26.json';
import soi22Retail from './soi22-retail.json';

export interface Fixture {
  meta: { preset: string; name: string; shows: string; generatedAt: string; mock: Record<string, unknown> };
  input: EngineInput;
  result: EngineResult;
  checks: CheckResult[];
}

export const FIXTURES = {
  soi22: soi22 as unknown as Fixture,
  'narrow-soi': narrow as unknown as Fixture,
  'corner-l': corner as unknown as Fixture,
  soi26: soi26 as unknown as Fixture,
  'soi22-retail': soi22Retail as unknown as Fixture,
} as const;

export type FixtureId = keyof typeof FIXTURES;

/** Real BMA context around the presets (≈3,900 buildings, 1.3 km box). Lazy: ~870 KB. */
export async function loadContextBuildings(): Promise<ContextBuilding[]> {
  const m = await import('./context-buildings.json');
  return (m.default as unknown as { buildings: ContextBuilding[] }).buildings;
}
/** Road centrelines (with ROW width) around the presets. */
export async function loadContextRoads(): Promise<{ id: string; nameTh: string; row: number | null; surface: number | null; pts: Vec2[] }[]> {
  const m = await import('./context-roads.json');
  return (m.default as unknown as { roads: { id: string; nameTh: string; row: number | null; surface: number | null; pts: Vec2[] }[] }).roads;
}
