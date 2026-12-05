/**
 * Checklist rows. Every row is the checker's own measurement; values the
 * recipe claims are never trusted here (see index.ts for the mismatch list).
 */
import type {
  CheckInput,
  CheckRow,
  CheckStatus,
  Polygon,
  Prism,
  ResolvedRoadEdge,
  Ring,
  RuleId,
  SiteElementKind,
  Vec2,
  Vec3,
} from '../contracts';
import type { CheckModel, PlotEdge } from './model';
import {
  HEIGHT_PLANE_RATIO,
  HIGHRISE_SPACING_M,
  MIN_FLOOR_M,
  MR33,
  RULES,
  accessibleBays,
  buildingSpacingM,
  clamp,
  eiaFlags,
  highriseAccessRowM,
  parkingRequired,
  shophouseParking,
  rainTankM3,
  requiredOpenSpaceM2,
  roadSetback,
  sideRearInsetM,
  useTest,
} from '../law';
import {
  centroidOfRing,
  closestPolygonPolygon,
  closestPolygonPolyline,
  closestPolygonSegment,
  minRectDims,
  maxInscribedWidth,
  midpoint,
  offsetRingSamples,
  pointInPolygon,
  pointPolylineDistance,
  polygonArea,
  polygonContainsRing,
  polygonPolylineDistance,
  samplePolygonInterior,
  squareFits,
} from './geometry';

/** Geometric tolerance: engine output is mm-rounded with ~2 cm arc approximation. */
const EPS = 0.02;

function num(v: number | null | undefined): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 1e6) / 1e6 : null;
}

function fmt(v: number | null | undefined): string {
  const n = num(v);
  if (n === null) return '—';
  const r = Math.round(n * 100) / 100;
  return Number.isInteger(r) ? String(r) : r.toFixed(2).replace(/0$/, '').replace(/\.$/, '');
}

function pin(x: number, y: number, z: number): Vec3 | null {
  return Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z) ? [x, y, z] : null;
}

function row(
  ruleId: RuleId,
  status: CheckStatus,
  measured: number | null,
  limit: number | null,
  unit: CheckRow['unit'],
  op: CheckRow['op'],
  text: string,
  pins: (Vec3 | null)[] = [],
): CheckRow {
  return {
    ruleId,
    status,
    measured: num(measured),
    limit: num(limit),
    unit,
    op,
    text,
    pins: pins.filter((p): p is Vec3 => p !== null && p.every((c) => Number.isFinite(c))),
  };
}

function passFail(ok: boolean): CheckStatus {
  return ok ? 'pass' : 'fail';
}

function frontageOf(model: CheckModel, edgeIndex: number): number {
  const edge = model.plotEdges.find((e) => e.index === edgeIndex);
  if (!edge) return 0;
  return Math.hypot(edge.b[0] - edge.a[0], edge.b[1] - edge.a[1]);
}

function stationDistance(input: CheckInput): number | null {
  const d = input?.site?.nearestStation?.distM;
  return typeof d === 'number' && Number.isFinite(d) ? d : null;
}

function nearLine(edge: ResolvedRoadEdge): Vec2[] | null {
  if (Array.isArray(edge.nearRow) && edge.nearRow.length >= 2) return edge.nearRow;
  if (Array.isArray(edge.road?.centreline) && edge.road.centreline.length >= 2) return edge.road.centreline;
  return null;
}

function farLine(edge: ResolvedRoadEdge): Vec2[] | null {
  if (Array.isArray(edge.farRow) && edge.farRow.length >= 2) return edge.farRow;
  return null;
}

function datumLine(edge: ResolvedRoadEdge): Vec2[] | null {
  if (Array.isArray(edge.setbackDatum) && edge.setbackDatum.length >= 2) return edge.setbackDatum;
  return nearLine(edge);
}

function widestRoad(roads: ResolvedRoadEdge[]): ResolvedRoadEdge | null {
  let best: ResolvedRoadEdge | null = null;
  let bestWidth = -Infinity;
  for (const e of roads) {
    const w = typeof e.widthUsed === 'number' && Number.isFinite(e.widthUsed) ? e.widthUsed : 0;
    if (w > bestWidth) {
      bestWidth = w;
      best = e;
    }
  }
  return best;
}

function governingRoad(
  roads: ResolvedRoadEdge[],
  footprint: Polygon,
  cornerRule: 'nearest' | 'wider',
): ResolvedRoadEdge | null {
  const withFar = roads.filter((e) => farLine(e) !== null);
  const pool = withFar.length ? withFar : roads;
  if (!pool.length) return null;
  if (cornerRule === 'wider') return widestRoad(pool);
  let best: ResolvedRoadEdge | null = null;
  let bestDist = Infinity;
  for (const e of pool) {
    const line = nearLine(e);
    if (!line) continue;
    const d = polygonPolylineDistance(footprint, line);
    if (Number.isFinite(d) && d < bestDist) {
      bestDist = d;
      best = e;
    }
  }
  return best ?? pool[0];
}

function sitePolygons(input: CheckInput, kinds: SiteElementKind[]): Polygon[] {
  const out: Polygon[] = [];
  const site = input?.concept?.design?.site;
  if (!Array.isArray(site)) return out;
  for (const el of site) {
    if (!el || !kinds.includes(el.kind)) continue;
    const poly = el.area as Polygon | undefined;
    if (poly && Array.isArray(poly.outer) && poly.outer.length >= 3) out.push(poly);
  }
  return out;
}

function rectFits(ring: Ring, a: number, b: number): boolean {
  const dims = minRectDims(ring);
  const lo = Math.min(dims.w, dims.h);
  const hi = Math.max(dims.w, dims.h);
  return hi >= Math.max(a, b) - EPS && lo >= Math.min(a, b) - EPS;
}

function rearEdge(nonRoad: PlotEdge[], roads: ResolvedRoadEdge[]): PlotEdge | null {
  if (!nonRoad.length) return null;
  if (!roads.length) return nonRoad[nonRoad.length - 1];
  const roadMids: Vec2[] = [];
  for (const e of roads) {
    const line = nearLine(e);
    if (line && line.length) roadMids.push(midpoint(line[0], line[line.length - 1]));
  }
  if (!roadMids.length) return nonRoad[nonRoad.length - 1];
  let best = nonRoad[0];
  let bestScore = -Infinity;
  for (const edge of nonRoad) {
    const mid = midpoint(edge.a, edge.b);
    let nearest = Infinity;
    for (const rm of roadMids) {
      const d = Math.hypot(mid[0] - rm[0], mid[1] - rm[1]);
      if (d < nearest) nearest = d;
    }
    if (nearest > bestScore) {
      bestScore = nearest;
      best = edge;
    }
  }
  return best;
}

export function buildRows(input: CheckInput, model: CheckModel): CheckRow[] {
  const rows: CheckRow[] = [];
  const type = input.buildingType;
  const settings = input.settings;
  const plotArea = model.plotAreaM2;
  const totalGfa = model.totalGfa;
  const openSpace = model.openSpaceM2;
  const reqOpen = requiredOpenSpaceM2(type, plotArea, totalGfa, model.largestFloorM2);
  const roads = model.roadEdges;
  const highrises = model.buildings.filter((b) => b.highrise);
  const ordinary = model.buildings.filter((b) => !b.highrise);
  const nonRoad = model.plotEdges.filter((e) => !e.isRoad);
  const interp = settings?.interpretations;
  const permeableBase = interp?.permeableBase === 'required' ? 'required' : 'provided';
  const cornerRule = interp?.cornerRule === 'wider' ? 'wider' : 'nearest';
  const cap = num(input.farCapM2);

  const push = (r: CheckRow) => rows.push(r);

  // ---------------------------------------------------------------- zoning
  push((() => {
    const zone = input?.site?.zone;
    const frac =
      typeof zone?.fractionInY10 === 'number' && Number.isFinite(zone.fractionInY10)
        ? clamp(zone.fractionInY10, 0, 1)
        : 0;
    const inside = !!zone?.zoneId && frac > 0;
    const status: CheckStatus = inside && frac >= 0.999 ? 'pass' : inside ? 'info' : 'fail';
    const note = zone?.straddles ? '; straddles a zone boundary' : '';
    return row(
      'zone',
      status,
      frac * 100,
      100,
      '%',
      '>=',
      `Plot zone ${zone?.zoneId ?? 'outside Y.10'} — ${fmt(frac * 100)}% inside Y.10${note}.`,
    );
  })());

  push((() => {
    const far = plotArea > 0 ? totalGfa / plotArea : 0;
    const ok = cap === null ? false : totalGfa <= cap + EPS;
    return row(
      'far',
      cap === null ? 'na' : passFail(ok),
      totalGfa,
      cap,
      'm2',
      '<=',
      `GFA ${fmt(totalGfa)} m² (FAR ${far.toFixed(3)}) vs cap ${fmt(cap)} m² (FAR 8).`,
    );
  })());

  push((() => {
    const bonusPct = clamp(
      typeof settings?.rainBonusPct === 'number' && Number.isFinite(settings.rainBonusPct)
        ? settings.rainBonusPct
        : 0,
      0,
      20,
    );
    const tank = rainTankM3(bonusPct, plotArea);
    return row(
      'far-bonus-rain',
      'info',
      bonusPct,
      20,
      '%',
      '<=',
      `Rainwater retention bonus ${fmt(bonusPct)}% (tank ${fmt(tank)} m³); all bonuses cap at 20% (Plan ข้อ 57).`,
    );
  })());

  push((() => {
    if (totalGfa <= 0) {
      return row('osr', 'na', null, 4, '%', '>=', 'No floor area, so the open-space ratio does not apply.');
    }
    const osrPct = (openSpace / totalGfa) * 100;
    return row(
      'osr',
      passFail(osrPct + EPS >= 4),
      osrPct,
      4,
      '%',
      '>=',
      `OSR ${fmt(osrPct)}% (${fmt(openSpace)} m² open ÷ ${fmt(totalGfa)} m² GFA) vs 4% (Plan ข้อ 17).`,
    );
  })());

  push(row(
    'open-space-bc',
    passFail(openSpace + EPS >= reqOpen.required),
    openSpace,
    reqOpen.required,
    'm2',
    '>=',
    `Open space ${fmt(openSpace)} m² vs ${fmt(reqOpen.required)} m² required ` +
      `(OSR ${fmt(reqOpen.osr)}; land ${fmt(reqOpen.bcLand)}; largest floor ${fmt(reqOpen.bcFloor)}).`,
  ));

  push((() => {
    const base = permeableBase === 'required' ? reqOpen.required : openSpace;
    const limit = 0.5 * base;
    return row(
      'permeable',
      passFail(model.permeableM2 + EPS >= limit),
      model.permeableM2,
      limit,
      'm2',
      '>=',
      `Permeable ${fmt(model.permeableM2)} m² vs ${fmt(limit)} m² (50% of open space ${permeableBase === 'required' ? 'required' : 'provided'}).`,
    );
  })());

  push((() => {
    const widest = widestRoad(roads);
    const roadM = widest && Number.isFinite(widest.widthUsed) ? widest.widthUsed : 0;
    const frontage = widest ? frontageOf(model, widest.edgeIndex) : 0;
    const station = stationDistance(input);
    let size: number;
    let unit: CheckRow['unit'];
    if (type === 'hotel') {
      size = model.rooms;
      unit = 'count';
    } else if (type === 'office') {
      size = model.gfaByUse.office ?? 0;
      unit = 'm2';
    } else if (type === 'retail') {
      size = model.gfaByUse.retail ?? 0;
      unit = 'm2';
    } else {
      size = totalGfa;
      unit = 'm2';
    }
    const test = useTest(type, size, roadM, frontage, station);
    return row(
      'use-permitted',
      passFail(test.ok),
      size,
      test.cap,
      unit,
      test.cap === null ? '' : '<=',
      `${test.text} (widest road ${fmt(roadM)} m, frontage ${fmt(frontage)} m` +
        `${station !== null ? `, station ${fmt(station)} m` : ''}).`,
    );
  })());

  push((() => {
    const planned = roads.filter((e) => e.road?.planned);
    return row(
      'planned-road',
      'info',
      planned.length ? planned.length : null,
      null,
      planned.length ? 'count' : '',
      '',
      planned.length
        ? `Planned widening applies to ${planned.length} fronting road(s): ${planned
            .map((e) => `${e.road?.name ?? 'road'} → ${e.road?.planned?.width ?? '?'} m (${e.road?.planned?.clause ?? 'plan'})`)
            .join('; ')}.`
        : 'No planned road widening on the fronting roads.',
    );
  })());

  // ---------------------------------------------------------------- shape
  push((() => {
    if (!roads.length || !model.aboveGroundPrisms.length) {
      return row('road-setback', 'na', null, null, 'm', '>=', 'No fronting road or no above-ground building.');
    }
    let bestMargin = Infinity;
    let worstDist = 0;
    let worstLimit = 0;
    let worstPrism: Prism | null = null;
    let worstLine: Vec2[] | null = null;
    for (const edge of roads) {
      const line = datumLine(edge);
      if (!line) continue;
      const setback =
        typeof edge.setbackM === 'number' && Number.isFinite(edge.setbackM)
          ? Math.max(0, edge.setbackM)
          : roadSetback(typeof edge.widthUsed === 'number' ? edge.widthUsed : 0).distanceM;
      for (const p of model.aboveGroundPrisms) {
        const c = closestPolygonPolyline(p.footprint, line);
        if (!Number.isFinite(c.dist)) continue;
        const margin = c.dist - setback;
        if (margin < bestMargin) {
          bestMargin = margin;
          worstDist = c.dist;
          worstLimit = setback;
          worstPrism = p;
          worstLine = line;
        }
      }
    }
    if (!Number.isFinite(bestMargin)) {
      return row('road-setback', 'na', null, null, 'm', '>=', 'No measurable road setback datum.');
    }
    let pinPoint: Vec3 | null = null;
    if (bestMargin < -EPS && worstPrism && worstLine) {
      const c = closestPolygonPolyline(worstPrism.footprint, worstLine);
      if (c.polygonPoint) pinPoint = pin(c.polygonPoint[0], c.polygonPoint[1], 0);
    }
    return row(
      'road-setback',
      passFail(bestMargin >= -EPS),
      worstDist,
      worstLimit,
      'm',
      '>=',
      `Closest above-ground footprint is ${fmt(worstDist)} m from the setback datum; needs ${fmt(worstLimit)} m (Ord. 50).`,
      [pinPoint],
    );
  })());

  push((() => {
    if (!ordinary.length) {
      return row('side-rear', 'na', null, null, 'm', '>=', 'No ordinary (< 23 m / < 10,000 m²) building; high-rise clearance applies instead.');
    }
    if (!nonRoad.length) {
      return row('side-rear', 'na', null, null, 'm', '>=', 'Plot has no non-road boundary edge.');
    }
    let bestMargin = Infinity;
    let worstDist = 0;
    let worstLimit = 0;
    let farthestDist = 0;
    let worstPrism: Prism | null = null;
    let worstEdge: PlotEdge | null = null;
    for (const b of ordinary) {
      for (const p of b.prisms) {
        if (p.z1 <= 0) continue;
        const limit = sideRearInsetM(p.z1, b.heightM);
        for (const edge of nonRoad) {
          const c = closestPolygonSegment(p.footprint, edge.a, edge.b);
          if (!Number.isFinite(c.dist)) continue;
          if (c.dist > farthestDist) farthestDist = c.dist;
          const margin = c.dist - limit;
          if (margin < bestMargin) {
            bestMargin = margin;
            worstDist = c.dist;
            worstLimit = limit;
            worstPrism = p;
            worstEdge = edge;
          }
        }
      }
    }
    if (!Number.isFinite(bestMargin)) {
      return row('side-rear', 'na', null, null, 'm', '>=', 'No measurable side/rear boundary.');
    }
    let pinPoint: Vec3 | null = null;
    if (bestMargin < -EPS && worstPrism && worstEdge) {
      const c = closestPolygonSegment(worstPrism.footprint, worstEdge.a, worstEdge.b);
      if (c.polygonPoint) pinPoint = pin(c.polygonPoint[0], c.polygonPoint[1], 0);
    }
    return row(
      'side-rear',
      passFail(bestMargin >= -EPS),
      worstDist,
      worstLimit,
      'm',
      '>=',
      `Side/rear distances ${fmt(worstDist)}–${fmt(farthestDist)} m vs inset ${fmt(worstLimit)} m (Ord. 54–55 / MR 55 ข้อ 50).`,
      [pinPoint],
    );
  })());

  push((() => {
    const rear = rearEdge(nonRoad, roads);
    if (!rear || !model.aboveGroundPrisms.length) {
      return row('rear-walkway', 'na', null, MR33.fireRoadM, 'm', '>=', 'No rear boundary edge to measure.');
    }
    let best = Infinity;
    let at: Vec2 | null = null;
    for (const p of model.aboveGroundPrisms) {
      const c = closestPolygonSegment(p.footprint, rear.a, rear.b);
      if (Number.isFinite(c.dist) && c.dist < best) {
        best = c.dist;
        at = c.polygonPoint;
      }
    }
    if (!Number.isFinite(best)) {
      return row('rear-walkway', 'na', null, 2, 'm', '>=', 'No measurable rear boundary.');
    }
    return row(
      'rear-walkway',
      passFail(best + EPS >= 2),
      best,
      2,
      'm',
      '>=',
      `Rear boundary clear walkway ${fmt(best)} m vs 2 m (Ord. 52(7)).`,
      [at ? pin(at[0], at[1], 0) : null],
    );
  })());

  push((() => {
    if (!model.aboveGroundPrisms.length || !roads.length) {
      return row('height-plane', 'na', null, null, 'm', '<=', 'No above-ground building or fronting road.');
    }
    let worstExcess = -Infinity;
    let worstZ = 0;
    let worstAllowed = 0;
    let worstPoint: Vec2 | null = null;
    let measuredAny = false;
    for (const p of model.aboveGroundPrisms) {
      const gov = governingRoad(roads, p.footprint, cornerRule);
      if (!gov) continue;
      const far = farLine(gov);
      if (!far) continue;
      for (const s of samplePolygonInterior(p.footprint, 1)) {
        const d = pointPolylineDistance(s, far);
        if (!Number.isFinite(d)) continue;
        measuredAny = true;
        const allowed = HEIGHT_PLANE_RATIO * d;
        const excess = p.z1 - allowed;
        if (excess > worstExcess || worstPoint === null) {
          worstExcess = excess;
          worstZ = p.z1;
          worstAllowed = allowed;
          worstPoint = s;
        }
      }
    }
    if (!measuredAny) {
      return row('height-plane', 'na', null, null, 'm', '<=', 'No far ROW line to measure the sightline from.');
    }
    const over = Math.max(0, worstExcess);
    return row(
      'height-plane',
      passFail(worstExcess <= EPS),
      worstZ,
      worstAllowed,
      'm',
      '<=',
      worstExcess > EPS
        ? `Height plane exceeded by ${fmt(over)} m: ${fmt(worstZ)} m at a point where only ${fmt(worstAllowed)} m is allowed (2:1 sightline).`
        : `Worst point ${fmt(worstZ)} m vs ${fmt(worstAllowed)} m allowed (2 × distance to the far ROW line).`,
      [worstPoint ? pin(worstPoint[0], worstPoint[1], worstZ) : null],
    );
  })());

  push((() => {
    if (model.buildings.length < 2) {
      return row('building-spacing', 'na', null, null, 'm', '>=', 'One building on the plot; no spacing between buildings.');
    }
    let bestMargin = Infinity;
    let worstDist = 0;
    let worstLimit = 0;
    let worstAt: Vec2 | null = null;
    let worstHr = false;
    for (let i = 0; i < model.buildings.length; i++) {
      for (let j = i + 1; j < model.buildings.length; j++) {
        const a = model.buildings[i];
        const b = model.buildings[j];
        const limit =
          a.highrise && b.highrise ? HIGHRISE_SPACING_M : buildingSpacingM(a.heightM, b.heightM);
        let pairDist = Infinity;
        let pairAt: Vec2 | null = null;
        for (const pa of a.prisms) {
          for (const pb of b.prisms) {
            const c = closestPolygonPolygon(pa.footprint, pb.footprint);
            if (!Number.isFinite(c.dist)) continue;
            if (c.dist < pairDist) {
              pairDist = c.dist;
              pairAt = c.aPoint && c.bPoint ? midpoint(c.aPoint, c.bPoint) : null;
            }
          }
        }
        if (!Number.isFinite(pairDist)) continue;
        const margin = pairDist - limit;
        if (margin < bestMargin) {
          bestMargin = margin;
          worstDist = pairDist;
          worstLimit = limit;
          worstAt = pairAt;
          worstHr = a.highrise && b.highrise;
        }
      }
    }
    if (!Number.isFinite(bestMargin)) {
      return row('building-spacing', 'na', null, null, 'm', '>=', 'No measurable distance between buildings.');
    }
    return row(
      'building-spacing',
      passFail(bestMargin >= -EPS),
      worstDist,
      worstLimit,
      'm',
      '>=',
      `Closest gap between buildings ${fmt(worstDist)} m vs ${fmt(worstLimit)} m (MR 55 ข้อ 48${worstHr ? '; shared high-rise fire road' : ''}).`,
      [worstAt ? pin(worstAt[0], worstAt[1], 0) : null],
    );
  })());

  push((() => {
    const valid = model.prisms.filter((p) => p.floors > 0 && p.z1 > p.z0);
    if (!valid.length) {
      return row('floor-height', 'na', null, null, 'm', '>=', 'No measurable storeys.');
    }
    let bestMargin = Infinity;
    let worstRatio = 0;
    let worstLimit = 0;
    let worstPrism: Prism | null = null;
    for (const p of valid) {
      const ratio = (p.z1 - p.z0) / p.floors;
      const limit = MIN_FLOOR_M[p.use] ?? MIN_FLOOR_M.residential;
      const margin = ratio - limit;
      if (margin < bestMargin) {
        bestMargin = margin;
        worstRatio = ratio;
        worstLimit = limit;
        worstPrism = p;
      }
    }
    let at: Vec3 | null = null;
    if (worstPrism) {
      const c = centroidOfRing(worstPrism.footprint.outer);
      if (c) at = pin(c[0], c[1], (worstPrism.z0 + worstPrism.z1) / 2);
    }
    return row(
      'floor-height',
      passFail(bestMargin >= -EPS),
      worstRatio,
      worstLimit,
      'm',
      '>=',
      `Lowest average floor-to-floor ${fmt(worstRatio)} m vs ${fmt(worstLimit)} m (MR 55 ข้อ 22).`,
      [at],
    );
  })());

  // -------------------------------------------------------------- high-rise
  push((() => {
    const parts = model.buildings.map(
      (b) =>
        `${b.id}: ${fmt(b.heightM)} m, ${fmt(b.gfaM2)} m² → ${b.highrise ? 'high-rise / very large' : 'ordinary'}`,
    );
    return row(
      'regime',
      'info',
      model.maxHeightM,
      23,
      'm',
      '<',
      parts.length
        ? `Per building — ${parts.join('; ')}. Ordinary is strictly < 23 m AND < 10,000 m².`
        : 'No buildings to classify.',
    );
  })());

  push((() => {
    if (!highrises.length) {
      return row('highrise-access', 'na', null, null, 'm', '>=', 'No high-rise / very large building.');
    }
    const required = highriseAccessRowM(totalGfa);
    let bestWidth = 0;
    let ok = false;
    let unknownNote = false;
    let detail = '';
    for (const e of roads) {
      const width = typeof e.widthUsed === 'number' && Number.isFinite(e.widthUsed) ? e.widthUsed : 0;
      if (width > bestWidth) bestWidth = width;
      const frontage = frontageOf(model, e.edgeIndex);
      const isPublic = e.road?.publicAccess === true;
      const continuity = e.road?.continuity10m ?? 'unknown';
      const passes = width + EPS >= required && isPublic && frontage + EPS >= 12 && continuity !== 'no';
      if (passes) {
        ok = true;
        if (continuity === 'unknown') unknownNote = true;
        detail = `${e.road?.name ?? 'road'} ${fmt(width)} m ROW, ${fmt(frontage)} m frontage`;
        break;
      }
    }
    return row(
      'highrise-access',
      passFail(ok),
      bestWidth,
      required,
      'm',
      '>=',
      `High-rise access needs a public road ≥ ${fmt(required)} m ROW with ≥ 12 m frontage; best fronting ROW ${fmt(bestWidth)} m.` +
        (detail ? ` Met on ${detail}.` : '') +
        (unknownNote ? ' Road continuity is unknown (passes with a note).' : ''),
    );
  })());

  push((() => {
    if (!highrises.length) {
      return row('highrise-clearance', 'na', null, MR33.clearanceM, 'm', '>=', 'No high-rise / very large building; 6 m clearance does not apply.');
    }
    if (!model.plotEdges.length) {
      return row('highrise-clearance', 'na', null, MR33.clearanceM, 'm', '>=', 'No plot boundary to measure against.');
    }
    let best = Infinity;
    let at: Vec3 | null = null;
    for (const b of highrises) {
      for (const p of b.prisms) {
        for (const edge of model.plotEdges) {
          const c = closestPolygonSegment(p.footprint, edge.a, edge.b);
          if (!Number.isFinite(c.dist)) continue;
          if (c.dist < best) {
            best = c.dist;
            at = c.polygonPoint ? pin(c.polygonPoint[0], c.polygonPoint[1], p.z1) : null;
          }
        }
      }
    }
    if (!Number.isFinite(best)) {
      return row('highrise-clearance', 'na', null, MR33.clearanceM, 'm', '>=', 'No measurable clearance.');
    }
    return row(
      'highrise-clearance',
      passFail(best + EPS >= MR33.clearanceM),
      best,
      MR33.clearanceM,
      'm',
      '>=',
      `Closest part (above or below ground) ${fmt(best)} m from a plot edge vs 6 m (MR 33 ข้อ 4).`,
      [at],
    );
  })());

  push((() => {
    if (!highrises.length) {
      return row('fire-road', 'na', null, 100, '%', '>=', 'No high-rise / very large building.');
    }
    const allowed = sitePolygons(input, ['fire-road', 'paved', 'driveway']);
    let total = 0;
    let covered = 0;
    let miss: Vec2 | null = null;
    let missZ = 0;
    for (const b of highrises) {
      let ground = b.prisms.filter((p) => p.z0 <= 0.5 && p.z1 > 0);
      if (!ground.length) ground = b.prisms.filter((p) => p.z1 > 0);
      for (const p of ground) {
        for (const s of offsetRingSamples(p.footprint.outer, 3, 1)) {
          total++;
          let inside = false;
          for (const poly of allowed) {
            if (pointInPolygon(s, poly)) {
              inside = true;
              break;
            }
          }
          if (inside) covered++;
          else if (!miss) {
            miss = s;
            missZ = p.z1;
          }
        }
      }
    }
    if (!total) {
      return row('fire-road', 'na', null, 100, '%', '>=', 'No above-ground high-rise prism to ring.');
    }
    const pct = (covered / total) * 100;
    return row(
      'fire-road',
      passFail(pct + EPS >= 100),
      pct,
      100,
      '%',
      '>=',
      `6 m fire-road clearance: ${fmt(pct)}% of the 3 m outward ring sits in fire-road / paved / driveway (MR 33 ข้อ 3).`,
      [miss ? pin(miss[0], miss[1], missZ) : null],
    );
  })());

  push((() => {
    if (!highrises.length) {
      return row('roof-deck', 'na', null, MR33.roofDeckM, 'm', '>=', 'No high-rise / very large building.');
    }
    let ok = true;
    let worstDim = Infinity;
    let at: Vec3 | null = null;
    for (const b of highrises) {
      const top = b.topPrism;
      if (!top || !b.roofDeck || b.roofDeck.length < 3) {
        ok = false;
        worstDim = 0;
        if (top) {
          const c = centroidOfRing(top.footprint.outer);
          if (c) at = pin(c[0], c[1], b.topZ);
        }
        continue;
      }
      const deck: Polygon = { outer: b.roofDeck, holes: [] };
      const dims = minRectDims(b.roofDeck);
      const dim = Math.min(dims.w, dims.h);
      if (Number.isFinite(dim)) worstDim = Math.min(worstDim, dim);
      const fits =
        dims.w + EPS >= MR33.roofDeckM &&
        dims.h + EPS >= MR33.roofDeckM &&
        squareFits(deck, MR33.roofDeckM) &&
        polygonContainsRing(top.footprint, b.roofDeck);
      if (!fits) {
        ok = false;
        const c = centroidOfRing(top.footprint.outer);
        if (c) at = pin(c[0], c[1], b.topZ);
      }
    }
    const measured = Number.isFinite(worstDim) ? worstDim : 0;
    return row(
      'roof-deck',
      passFail(ok),
      measured,
      MR33.roofDeckM,
      'm',
      '>=',
      `Roof must hold a clear 10 × 10 m open deck inside the top plate; narrowest deck side ${fmt(measured)} m (MR 33 ข้อ 29).`,
      [ok ? null : at],
    );
  })());

  push((() => {
    if (!highrises.length) {
      return row('emergency-pads', 'na', null, 2, 'count', '>=', 'No high-rise / very large building.');
    }
    const truck = sitePolygons(input, ['fire-truck-pad']).some((p) => rectFits(p.outer, 3, 10));
    const ambulance = sitePolygons(input, ['ambulance-pad']).some((p) => rectFits(p.outer, 2.4, 7));
    const count = (truck ? 1 : 0) + (ambulance ? 1 : 0);
    return row(
      'emergency-pads',
      passFail(count === 2),
      count,
      2,
      'count',
      '>=',
      `Fire-truck pad ≥ 3 × 10 m: ${truck ? 'yes' : 'no'}; ambulance pad ≥ 2.4 × 7 m: ${ambulance ? 'yes' : 'no'} (MR 33 ข้อ 29/1).`,
    );
  })());

  // ---------------------------------------------------------------- parking
  push((() => {
    if (input.concept.id === 'shophouse-row') {
      // Ord. 84(11): 1 per unit (unit > 240 m² → 1 per 120 m²); units = ground-floor shop prisms.
      const prisms = (input.concept.design?.buildings ?? []).flatMap((b) => b.prisms);
      const key = (p: Prism) => p.footprint.outer.map((v) => `${v[0].toFixed(2)},${v[1].toFixed(2)}`).join(';');
      const ground = prisms.filter((p) => p.use === 'retail' && p.z0 <= 0.01);
      const areas = ground.map((g) => prisms.filter((p) => key(p) === key(g)).reduce((s, p) => s + polygonArea(p.footprint) * p.floors, 0));
      const req = shophouseParking(ground.length, areas, totalGfa, model.maxHeightM);
      return row('parking', passFail(model.parkingProvided + EPS >= req), model.parkingProvided, req, 'spaces', '>=', `Provided ${model.parkingProvided} vs ${req} required (shophouse: 1 per unit, Ord. 84(11)).`);
    }
    // Q18 switch: the 1-per-120 m² base includes parking floors unless the user reads it otherwise
    const includeParking = settings?.interpretations?.parkingBaseIncludesParking !== false;
    const parkingGfa = model.gfaByUse.parking ?? 0;
    const demand = parkingRequired({
      type,
      baseGfa: includeParking ? totalGfa : Math.max(0, totalGfa - parkingGfa),
      heightM: model.maxHeightM,
      useArea: model.gfaByUse,
      units: model.units,
      avgUnitM2: typeof settings?.avgUnitM2 === 'number' && Number.isFinite(settings.avgUnitM2) ? settings.avgUnitM2 : 0,
      rooms: model.rooms,
    });
    return row(
      'parking',
      passFail(model.parkingProvided + EPS >= demand.required),
      model.parkingProvided,
      demand.required,
      'spaces',
      '>=',
      `Provided ${model.parkingProvided} vs ${demand.required} required (${demand.basis}).`,
    );
  })());

  push((() => {
    const bays = accessibleBays(model.parkingProvided);
    return row(
      'accessible-parking',
      'info',
      bays,
      null,
      'spaces',
      '',
      `Accessible bays within the ${model.parkingProvided} provided spaces: ${bays} (MR 2548 as amended 2564, ข้อ 12).`,
    );
  })());

  // ----------------------------------------------------------- type-specific
  push(row(
    'shophouse-form',
    'info',
    null,
    null,
    '',
    '',
    'Shophouse per-unit form (≥ 4 m wide, ≤ 24 m deep, rows ≤ 10 units / 40 m, 3 m rear, light court) is a design check on the row geometry; not modelled for arbitrary prisms.',
  ));

  push(row(
    'hotel-room',
    'info',
    null,
    null,
    '',
    '',
    'Hotel room sizes (≥ 6 m² single / 8 m² double) and ≥ 2.60 m room height are interior-design checks, not derivable from prism footprints.',
  ));

  // ------------------------------------------------------------------- info
  push((() => {
    const areas = Array.isArray(input?.site?.specialAreas) ? input.site.specialAreas : [];
    const text = areas.length
      ? `Special-area layers on the plot: ${areas
          .map((a) => `${a.name}${typeof a.capM === 'number' ? ` (cap ${fmt(a.capM)} m)` : ''}`)
          .join('; ')}.`
      : 'No special-area ordinance polygons affect this plot.';
    return row('special-area', 'info', areas.length, null, 'count', '', text);
  })());

  push((() => {
    let minWidth = Infinity;
    for (const b of model.buildings) {
      if (!b.topPrism) continue;
      const w = maxInscribedWidth(b.topPrism.footprint);
      if (Number.isFinite(w)) minWidth = Math.min(minWidth, w);
    }
    const measured = Number.isFinite(minWidth) ? minWidth : 0;
    const limit =
      typeof settings?.minPlateWidthM === 'number' && Number.isFinite(settings.minPlateWidthM)
        ? settings.minPlateWidthM
        : null;
    return row(
      'plate-width',
      'info',
      measured,
      limit,
      'm',
      '>=',
      `Design check, not law: narrowest top-floor inscribed width ${fmt(measured)} m vs design minimum ${fmt(limit)} m.`,
    );
  })());

  push((() => {
    const unitsForEia = type === 'hotel' ? model.rooms : model.units;
    const flags = eiaFlags(type, unitsForEia, model.eiaUsableM2, highrises.length > 0);
    return row(
      'eia',
      'info',
      model.eiaUsableM2,
      null,
      'm2',
      '',
      flags.length ? flags.join('; ') : 'No EIA trigger on the checker’s numbers (MoNRE 2566 annex).',
    );
  })());

  push((() => {
    let minZ = 0;
    let pitArea = 0;
    for (const p of model.prisms) {
      if (p.z0 < minZ) minZ = p.z0;
      if (p.z0 < 0) pitArea += polygonArea(p.footprint);
    }
    const deep = minZ < -2.5;
    const big = pitArea >= 1600;
    return row(
      'excavation',
      'info',
      pitArea,
      1600,
      'm2',
      '<=',
      `Deepest excavation ${fmt(minZ)} m (${deep ? '> 2.50 m: notice required' : '≤ 2.50 m'}); basement pit ${fmt(pitArea)} m² (${big ? '≥ 1,600 m²: notice required' : '< 1,600 m²'}).`,
    );
  })());

  push(row(
    'not-checked',
    'info',
    null,
    null,
    '',
    '',
    'Not checked: mass-transit / expressway controls, power lines, Fine Arts monuments, CAAT navaid zones. Confirm with the relevant authority.',
  ));

  // Keep the registry order and skip rules whose `types` exclude this use.
  const applicable = new Set(
    RULES.filter((r) => !r.types || r.types.includes(type)).map((r) => r.id),
  );
  return rows.filter((r) => applicable.has(r.ruleId));
}
