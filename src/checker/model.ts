/**
 * The checker's own model of a design: prisms regrouped into buildings,
 * floor area, ground coverage, open space and parking — all re-derived from
 * the final geometry, never read from the recipe's schedule.
 */
import type {
  CheckInput,
  DesignBuilding,
  Polygon,
  Prism,
  ResolvedRoadEdge,
  Ring,
  Use,
  Vec2,
} from '../contracts';
import { HIGHRISE_HEIGHT_M, VERY_LARGE_GFA_M2, clamp } from '../law';
import {
  isFiniteNumber,
  polygonArea,
  polygonPolygonDistance,
  ringArea,
  sanitizePolygon,
  sanitizeRing,
  unionArea,
} from './geometry';

export interface PlotEdge {
  index: number;
  a: Vec2;
  b: Vec2;
  isRoad: boolean;
  roadId?: string;
}

export interface AnalyzedBuilding {
  id: string;
  prisms: Prism[];
  /** Highest occupied top, z1. */
  heightM: number;
  /** Σ footprint area × floors for prisms that count. */
  gfaM2: number;
  highrise: boolean;
  topZ: number;
  topPrism: Prism | null;
  roofDeck: Ring | null;
  roofZ: number;
}

export interface CheckModel {
  plot: Ring;
  plotAreaM2: number;
  plotEdges: PlotEdge[];
  roadEdges: ResolvedRoadEdge[];
  buildings: AnalyzedBuilding[];
  prisms: Prism[];
  aboveGroundPrisms: Prism[];
  totalGfa: number;
  gfaByUse: Partial<Record<Use, number>>;
  largestFloorM2: number;
  maxHeightM: number;
  coverageM2: number;
  openSpaceM2: number;
  permeableM2: number;
  parkingProvided: number;
  units: number;
  rooms: number;
  eiaUsableM2: number;
}

const VALID_USES: Use[] = ['residential', 'hotel', 'office', 'retail', 'lobby', 'parking', 'plant'];

function finiteOr(v: unknown, fallback: number): number {
  return isFiniteNumber(v) ? v : fallback;
}

function normalizePrism(p: Prism | null | undefined): Prism | null {
  if (!p) return null;
  const footprint = sanitizePolygon(p.footprint);
  if (footprint.outer.length < 3) return null;
  const z0 = finiteOr(p.z0, 0);
  const z1 = finiteOr(p.z1, z0);
  const floors = isFiniteNumber(p.floors) && p.floors > 0 ? p.floors : 0;
  const use: Use = VALID_USES.includes(p.use) ? p.use : 'residential';
  return {
    footprint,
    z0,
    z1,
    floors,
    use,
    countsGfa: p.countsGfa === true,
  };
}

function zRangesTouch(a: Prism, b: Prism): boolean {
  const lo = Math.max(Math.min(a.z0, a.z1), Math.min(b.z0, b.z1));
  const hi = Math.min(Math.max(a.z0, a.z1), Math.max(b.z0, b.z1));
  return lo <= hi + 0.05 + 1e-9;
}

/** Union-find over the flattened prisms (project #35: a basement can join blocks). */
function groupPrisms(prisms: Prism[]): number[][] {
  const n = prisms.length;
  const parent = Array.from({ length: n }, (_, i) => i);
  const find = (i: number): number => {
    let r = i;
    while (parent[r] !== r) r = parent[r];
    while (parent[i] !== i) {
      const next = parent[i];
      parent[i] = r;
      i = next;
    }
    return r;
  };
  const join = (i: number, j: number) => {
    const a = find(i);
    const b = find(j);
    if (a !== b) parent[b] = a;
  };
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const d = polygonPolygonDistance(prisms[i].footprint, prisms[j].footprint);
      if (!Number.isFinite(d) || d > 0.05 + 1e-9) continue;
      // Project #35: a basement (z1 <= 0) joins every block it touches, even
      // when its z band does not reach the block's ground floor.
      const basement = prisms[i].z1 <= 0 || prisms[j].z1 <= 0;
      if (basement || zRangesTouch(prisms[i], prisms[j])) join(i, j);
    }
  }
  const groups = new Map<number, number[]>();
  for (let i = 0; i < n; i++) {
    const root = find(i);
    const list = groups.get(root);
    if (list) list.push(i);
    else groups.set(root, [i]);
  }
  return [...groups.values()].sort((a, b) => a[0] - b[0]);
}

export function buildModel(input: CheckInput): CheckModel {
  const plot = sanitizeRing(input?.plot);
  const ringAreaM2 = Math.abs(ringArea(plot));
  const providedArea = finiteOr(input?.plotAreaM2, 0);
  // engine-reported area is net of the road ROW; prefer it, never above the ring itself
  const plotAreaM2 = providedArea > 0 ? Math.min(providedArea, ringAreaM2 > 1e-9 ? ringAreaM2 : providedArea) : ringAreaM2 > 1e-9 ? ringAreaM2 : 0;

  const tags = Array.isArray(input?.site?.edges) ? input.site.edges : [];
  const plotEdges: PlotEdge[] = [];
  const n = plot.length;
  for (let i = 0; i < n; i++) {
    const tag = tags.find((t) => t && t.edgeIndex === i);
    plotEdges.push({
      index: i,
      a: plot[i],
      b: plot[(i + 1) % n],
      isRoad: tag?.kind === 'road',
      roadId: tag?.roadId,
    });
  }

  const design = input?.concept?.design;
  const entries: { prism: Prism; source: DesignBuilding }[] = [];
  if (design && Array.isArray(design.buildings)) {
    for (const source of design.buildings) {
      if (!source || !Array.isArray(source.prisms)) continue;
      for (const raw of source.prisms) {
        const prism = normalizePrism(raw);
        if (prism) entries.push({ prism, source });
      }
    }
  }
  const prisms = entries.map((e) => e.prism);
  const groups = groupPrisms(prisms);

  const gfaByUse: Partial<Record<Use, number>> = {};
  let totalGfa = 0;
  let largestFloorM2 = 0;
  for (const p of prisms) {
    const area = polygonArea(p.footprint);
    if (area > largestFloorM2) largestFloorM2 = area;
    if (!p.countsGfa) continue;
    const floorArea = area * p.floors;
    if (!Number.isFinite(floorArea) || floorArea <= 0) continue;
    totalGfa += floorArea;
    gfaByUse[p.use] = (gfaByUse[p.use] ?? 0) + floorArea;
  }

  const buildings: AnalyzedBuilding[] = groups.map((indices, index) => {
    let heightM = 0;
    let gfaM2 = 0;
    let topZ = 0;
    let topPrism: Prism | null = null;
    let roofDeck: Ring | null = null;
    let roofZ = 0;
    for (const i of indices) {
      const p = prisms[i];
      if (p.z1 > heightM) heightM = p.z1;
      if (p.z1 > topZ) {
        topZ = p.z1;
        topPrism = p;
      }
      if (p.countsGfa) {
        const a = polygonArea(p.footprint) * p.floors;
        if (Number.isFinite(a) && a > 0) gfaM2 += a;
      }
    }
    for (const i of indices) {
      const source = entries[i].source;
      if (roofDeck) break;
      if (source && Array.isArray(source.roofDeck) && source.roofDeck.length >= 3) {
        roofDeck = sanitizeRing(source.roofDeck);
        roofZ = finiteOr(source.roofZ, topZ);
      }
    }
    const highrise = heightM >= HIGHRISE_HEIGHT_M || gfaM2 >= VERY_LARGE_GFA_M2;
    return {
      id: `B${index + 1}`,
      prisms: indices.map((i) => prisms[i]),
      heightM,
      gfaM2,
      highrise,
      topZ,
      topPrism,
      roofDeck,
      roofZ,
    };
  });

  const aboveGroundPrisms = prisms.filter((p) => p.z1 > 0);
  const covered = unionArea(aboveGroundPrisms.map((p) => p.footprint));
  const coverageM2 = clamp(Number.isFinite(covered) ? covered : 0, 0, plotAreaM2);
  const openSpaceM2 = Math.max(0, plotAreaM2 - coverageM2);

  const interp = input?.settings?.interpretations;
  const paversCount = interp?.paversPermeable === true;
  const permeablePolys: Polygon[] = [];
  if (design && Array.isArray(design.site)) {
    for (const el of design.site) {
      if (!el) continue;
      if (el.kind !== 'permeable' && !(paversCount && el.kind === 'pavers')) continue;
      const poly = sanitizePolygon(el.area);
      if (polygonArea(poly) > 1e-9) permeablePolys.push(poly);
    }
  }
  const permeableArea = unionArea(permeablePolys);
  const permeableM2 = Number.isFinite(permeableArea) && permeableArea > 0 ? permeableArea : 0;

  let parkingProvided = 0;
  if (design && design.parking) {
    for (const v of [design.parking.podium, design.parking.surface, design.parking.basement]) {
      if (isFiniteNumber(v) && v > 0) parkingProvided += v;
    }
  }

  const settings = input?.settings;
  const avgUnitM2 = isFiniteNumber(settings?.avgUnitM2) && settings.avgUnitM2 > 0 ? settings.avgUnitM2 : 0;
  const efficiency = clamp(finiteOr(settings?.efficiencyPct, 100), 0, 100);
  const units =
    avgUnitM2 > 0
      ? Math.max(0, Math.round((((gfaByUse.residential ?? 0) * efficiency) / 100) / avgUnitM2))
      : 0;
  const rooms =
    avgUnitM2 > 0 ? Math.max(0, Math.round((((gfaByUse.hotel ?? 0) * efficiency) / 100) / avgUnitM2)) : 0;
  const eiaUsableM2 = Math.max(0, (totalGfa * efficiency) / 100);

  let maxHeightM = 0;
  for (const b of buildings) if (b.heightM > maxHeightM) maxHeightM = b.heightM;

  return {
    plot,
    plotAreaM2,
    plotEdges,
    roadEdges: Array.isArray(input?.roadEdges) ? input.roadEdges.filter((e) => e && e.road) : [],
    buildings,
    prisms,
    aboveGroundPrisms,
    totalGfa: Number.isFinite(totalGfa) ? totalGfa : 0,
    gfaByUse,
    largestFloorM2,
    maxHeightM,
    coverageM2,
    openSpaceM2,
    permeableM2,
    parkingProvided,
    units,
    rooms,
    eiaUsableM2,
  };
}
