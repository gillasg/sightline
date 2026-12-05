/**
 * Generates fixtures/*.json: realistic EngineResult + SiteContext for the 4
 * presets, so the 3D and UI tracks can work before the full engine lands.
 * Envelopes come from the real envelope solver; concepts and checker rows are
 * APPROXIMATE (marked meta.mock) until src/engine recipes + src/checker merge.
 *
 *   npx tsx scripts/make-fixtures.ts
 */
import { readFileSync, writeFileSync } from 'node:fs';
import type { Ring, Vec2, Polygon } from '../src/contracts/geometry';
import type { Road, SiteContext, EdgeTag, ContextBuilding } from '../src/contracts/site';
import type {
  BuildingType, CheckResult, CheckRow, Concept, DesignBuilding, EngineInput, EngineResult, Prism, RuleApplication, SiteElement, AreaSchedule,
} from '../src/contracts/engine';
import { defaultSettings } from '../src/contracts/defaults';
import { RULES } from '../src/law/rules';
import {
  farCapM2, parkingRequired, accessibleBays, rainTankM3, roadSetback, requiredOpenSpaceM2, useTest, eiaFlags,
} from '../src/law/numbers';
import { Y10 } from '../src/law/zones';
import { buildContext, solveRegime, accessCheck, cutaways, distToPolyline, type RoadEdgeIn } from '../src/engine/envelope';
import { areaM2, clean, difference, intersect, offset, opening, union, newPaths, type P64 } from '../src/engine/kernel';

type RawRoad = { id: string; nameTh: string; row: number | null; surface: number | null; pts: Vec2[] };
const roads: RawRoad[] = JSON.parse(readFileSync('fixtures/context-roads.json', 'utf8')).roads;
const buildings: ContextBuilding[] = JSON.parse(readFileSync('fixtures/context-buildings.json', 'utf8')).buildings;

const NAMES: [RegExp, string][] = [
  [/สุขุมวิท 22/, 'Sukhumvit Soi 22'],
  [/สุขุมวิท 26/, 'Sukhumvit Soi 26'],
  [/สายน้ำทิพย์ 2/, 'Soi Sai Nam Thip 2'],
  [/สายน้ำทิพย์ 3/, 'Soi Sai Nam Thip 3'],
];
function toRoad(r: RawRoad, planned?: Road['planned']): Road {
  const name = NAMES.find(([re]) => re.test(r.nameTh))?.[1] ?? r.nameTh;
  return {
    id: r.id, name, nameTh: r.nameTh, centreline: r.pts, rowWidth: r.row ?? 6, rowSource: r.row ? 'official' : 'measured',
    surfaceWidth: r.surface ?? undefined, planned, publicAccess: true, continuity10m: (r.row ?? 0) >= 10 ? 'yes' : 'no',
  };
}
function nearestRoad(re: RegExp, p: Vec2): RawRoad {
  let best: RawRoad | null = null;
  let bd = Infinity;
  for (const r of roads) {
    if (!re.test(r.nameTh)) continue;
    const d = distToPolyline(p, r.pts);
    if (d < bd) {
      bd = d;
      best = r;
    }
  }
  if (!best) throw new Error('road not found ' + re);
  return best;
}
/** Nearest point + unit tangent on a polyline. */
function frameAt(l: Vec2[], p: Vec2): { c: Vec2; t: Vec2 } {
  let bd = Infinity;
  let out = { c: l[0], t: [1, 0] as Vec2 };
  for (let i = 0; i + 1 < l.length; i++) {
    const a = l[i];
    const b = l[i + 1];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const L2 = dx * dx + dy * dy || 1;
    const s = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2));
    const c: Vec2 = [a[0] + s * dx, a[1] + s * dy];
    const d = Math.hypot(p[0] - c[0], p[1] - c[1]);
    if (d < bd) {
      bd = d;
      const L = Math.sqrt(L2);
      out = { c, t: [dx / L, dy / L] };
    }
  }
  return out;
}
const add = (a: Vec2, b: Vec2, k = 1): Vec2 => [a[0] + b[0] * k, a[1] + b[1] * k];
/** Ring from (along, across) offsets in a road frame; `side` = +1 left of tangent. */
function ringInFrame(c: Vec2, t: Vec2, side: number, uv: [number, number][]): Ring {
  const n: Vec2 = [-t[1] * side, t[0] * side];
  return uv.map(([u, v]) => add(add(c, t, u), n, v));
}
function signedArea(r: Ring): number {
  let s = 0;
  for (let i = 0; i < r.length; i++) {
    const a = r[i];
    const b = r[(i + 1) % r.length];
    s += a[0] * b[1] - b[0] * a[1];
  }
  return s / 2;
}
const ccw = (r: Ring): Ring => (signedArea(r) < 0 ? r.slice().reverse() : r);
const round1 = (r: Ring): Ring => r.map(([x, y]) => [Math.round(x * 100) / 100, Math.round(y * 100) / 100]);

interface PresetDef {
  id: 'soi22' | 'narrow-soi' | 'corner-l' | 'soi26';
  name: string;
  shows: string;
  coarse: Ring;
  roads: Road[];
  type: BuildingType;
}

function presets(): PresetDef[] {
  const out: PresetDef[] = [];
  {
    const r = nearestRoad(/สุขุมวิท 22/, [1265.5, -2761.3]);
    const { c, t } = frameAt(r.pts, [1265.5, -2761.3]);
    const side = Math.sign(t[0] * (-2761.3 - c[1]) - t[1] * (1265.5 - c[0])) || 1;
    const coarse = ringInFrame(c, t, side, [[-24, 3], [26, 3], [28, 58], [-4, 60], [-22, 55]]);
    out.push({ id: 'soi22', name: 'Sukhumvit Soi 22 car park', shows: 'ROW 11 m: high-rise allowed; big hotel / office / retail fail the 12 m road test', coarse, roads: [toRoad(r)], type: 'condo' });
  }
  {
    const r = nearestRoad(/สายน้ำทิพย์ 3/, [1178.5, -2820]);
    const { c, t } = frameAt(r.pts, [1178.5, -2820]);
    const P: Vec2 = [1150, -2820];
    const side = Math.sign(t[0] * (P[1] - c[1]) - t[1] * (P[0] - c[0])) || 1;
    const coarse = ringInFrame(c, t, side, [[-16, 1], [15, 1], [15, 30], [-16, 30]]);
    out.push({ id: 'narrow-soi', name: 'Plot on a 5 m soi', shows: 'ROW 5 m < 10 m: no high-rise; the low-rise options win', coarse, roads: [toRoad(r)], type: 'condo' });
  }
  {
    const J: Vec2 = [1233.5, -2804.9];
    const r22 = nearestRoad(/สุขุมวิท 22/, J);
    const r2 = nearestRoad(/สายน้ำทิพย์ 2/, [1200, -2801]);
    const f22 = frameAt(r22.pts, J);
    const north: Vec2 = f22.t[1] > 0 ? f22.t : [-f22.t[0], -f22.t[1]];
    const f2 = frameAt(r2.pts, [1205, -2802]);
    const west: Vec2 = f2.t[0] < 0 ? f2.t : [-f2.t[0], -f2.t[1]];
    const uv: [number, number][] = [[2, 2], [50, 2], [50, 22], [27, 22], [27, 46], [2, 46]];
    const coarse = uv.map(([u, v]) => add(add(J, west, u), north, v));
    out.push({ id: 'corner-l', name: 'L-shaped corner plot', shows: 'Two frontages (11 m and 8 m): corner height-plane reading changes the floor area', coarse, roads: [toRoad(r22), toRoad(r2)], type: 'condo' });
  }
  {
    const P: Vec2 = [1735, -3140];
    const r = nearestRoad(/สุขุมวิท 26/, [1716, -3145]);
    const { c, t } = frameAt(r.pts, P);
    const side = Math.sign(t[0] * (P[1] - c[1]) - t[1] * (P[0] - c[0])) || 1;
    const coarse = ringInFrame(c, t, side, [[-22, 3], [22, 3], [24, 60], [-22, 58]]);
    out.push({ id: 'soi26', name: 'Sukhumvit Soi 26 (planned widening)', shows: 'Planned ROW ข54 11.4 → 16 m: setbacks and the height plane move back', coarse, roads: [toRoad(r, { width: 16, projectCode: 'ข54', clause: 'plan-36-2' })], type: 'condo' });
  }
  return out;
}

function largestRing(mp: { outer: Ring }[]): Ring {
  let best: Ring = [];
  let ba = 0;
  for (const p of mp) {
    const a = Math.abs(signedArea(p.outer));
    if (a > ba) {
      ba = a;
      best = p.outer;
    }
  }
  return best;
}

function tagEdges(ring: Ring, rs: Road[]): { tags: EdgeTag[]; edges: RoadEdgeIn[] } {
  const tags: EdgeTag[] = [];
  const edges: RoadEdgeIn[] = [];
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % ring.length];
    const m: Vec2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let hit: Road | null = null;
    for (const r of rs) {
      const d = distToPolyline(m, r.centreline);
      if (Math.abs(d - r.rowWidth / 2) < 0.6 && len > 1) hit = r;
    }
    if (hit) {
      tags.push({ edgeIndex: i, kind: 'road', roadId: hit.id, score: 0.95, manual: false });
      edges.push({ edgeIndex: i, road: hit });
    } else tags.push({ edgeIndex: i, kind: 'boundary', score: 0.9, manual: false });
  }
  return { tags, edges };
}

function polyOf(ctxFrame: ReturnType<typeof buildContext>['frame'], p: P64): Polygon[] {
  return ctxFrame.multi(p);
}

function build(def: PresetDef, type: BuildingType) {
  const settings = defaultSettings(type);
  const ctx0 = buildContext(ccw(def.coarse), def.roads.map((road) => ({ edgeIndex: -1, road })));
  const plot = round1(ccw(largestRing(ctx0.frame.multi(ctx0.plot))));
  const { tags, edges } = tagEdges(plot, def.roads);
  const ctx = buildContext(plot, edges);
  const far = farCapM2(ctx.plotAreaM2, Y10.far, settings.rainBonusPct);
  const access = accessCheck(ctx, far.total);
  const off = new Set<string>();
  const ord = solveRegime(ctx, 'ordinary', type, settings, far.total, { allowed: true }, off);
  const hr = solveRegime(ctx, 'highrise', type, settings, far.total, access, off);
  const winner = hr.envelope.maxGfaPractical > ord.envelope.maxGfaPractical ? 'highrise' : 'ordinary';
  const win = winner === 'highrise' ? hr : ord;
  const cuts = cutaways(ctx, winner, win.tops.slice(0, win.envelope.floors), win.envelope.heightCapM);
  const f = ctx.frame;

  // ---------- approximate concepts ----------
  const concepts: Concept[] = [];
  const station = { station: { id: 'bts-phrom-phong', name: 'Phrom Phong', line: 'BTS Sukhumvit', pos: [1250, -2150] as Vec2 }, distM: 0 };
  station.distM = Math.hypot(ringC(plot)[0] - station.station.pos[0], ringC(plot)[1] - station.station.pos[1]);

  const mkSchedule = (bs: DesignBuilding[], site: SiteElement[], parkingProvided: number): AreaSchedule => {
    let gfa = 0;
    const byUse: AreaSchedule['gfaByUse'] = {};
    let cover = newPaths();
    let h = 0;
    let floors = 0;
    for (const b of bs) {
      h = Math.max(h, b.topZ);
      let fl = 0;
      for (const p of b.prisms) {
        const a = areaM2(f.paths([p.footprint]));
        const g = a * p.floors;
        if (p.countsGfa) {
          gfa += g;
          byUse[p.use] = (byUse[p.use] ?? 0) + g;
        }
        if (p.z1 > 0) cover = union(cover, f.paths([p.footprint]));
        fl += p.floors;
      }
      floors = Math.max(floors, fl);
    }
    const coverM2 = areaM2(cover);
    const perm = site.filter((s) => s.kind === 'permeable').reduce((s, e) => s + areaM2(f.paths([e.area])), 0);
    const useArea = (byUse.residential ?? 0) + (byUse.hotel ?? 0) + (byUse.office ?? 0) + (byUse.retail ?? 0);
    const net = (useArea * settings.efficiencyPct) / 100;
    const units = Math.floor(net / settings.avgUnitM2);
    const req = parkingRequired({ type, baseGfa: gfa, heightM: h, useArea: byUse, units, avgUnitM2: settings.avgUnitM2, rooms: units }).required;
    return {
      gfaTotal: gfa, gfaByUse: byUse, far: gfa / ctx.plotAreaM2, footprintM2: coverM2, openSpaceM2: ctx.plotAreaM2 - coverM2, permeableM2: perm,
      heightM: h, floors, parkingRequired: req, parkingProvided, accessibleBays: accessibleBays(req), parkingAreaM2: parkingProvided * settings.parkingM2PerCar,
      netM2: net, efficiencyPct: settings.efficiencyPct, units, unitsLabel: type === 'hotel' ? 'keys' : type === 'condo' ? 'units' : 'tenancies',
      eiaUsableM2: net, rainTankM3: rainTankM3(settings.rainBonusPct, ctx.plotAreaM2),
    };
  };
  const pr = (fp: P64, z0: number, z1: number, floors: number, use: Prism['use']): Prism[] =>
    polyOf(f, fp).map((footprint) => ({ footprint, z0, z1, floors, use, countsGfa: true }));

  // Tower
  try {
  if (!(access.allowed && hr.envelope.slices.length)) throw new Error(access.reason ?? 'No high-rise envelope');
    const ground = f.paths(hr.envelope.footprint);
    const podiumTop = settings.parkingFloorM * 3;
    const podium = clean(intersect(ground, hr.raw[2] ?? ground));
    let towerFp = clean(opening(offset(podium, -4), settings.minPlateWidthM));
    const capTower = Math.min(areaM2(towerFp), 750);
    while (areaM2(towerFp) > capTower + 1) towerFp = clean(offset(towerFp, -0.5));
    const podiumGfa = areaM2(podium) * 3;
    let z = podiumTop;
    let floors = 0;
    let gfa = podiumGfa;
    const tA = areaM2(towerFp);
    while (floors < 80) {
      const zt = z + settings.upperFloorM;
      const idx = hr.tops.findIndex((v) => v >= zt - 1e-6);
      const sl = idx >= 0 ? hr.raw[idx] : null;
      if (!sl || areaM2(difference(towerFp, sl)) > 0.5) break;
      if (gfa + tA > far.total) break;
      z = zt;
      floors++;
      gfa += tA;
    }
    const ring = clean(difference(intersect(offset(podium, 6), ctx.plot), podium));
    const permeable = clean(difference(difference(ctx.plot, podium), ring));
    const prisms = [...pr(podium, 0, podiumTop, 3, 'parking'), ...pr(towerFp, podiumTop, z, floors, type === 'condo' ? 'residential' : type)];
    const tc = ringC(f.multi(towerFp)[0]?.outer ?? plot);
    const deck: Ring = [[tc[0] - 5, tc[1] - 5], [tc[0] + 5, tc[1] - 5], [tc[0] + 5, tc[1] + 5], [tc[0] - 5, tc[1] + 5]];
    const site: SiteElement[] = [...polyOf(f, ring).map((area) => ({ kind: 'fire-road' as const, area })), ...polyOf(f, permeable).map((area) => ({ kind: 'permeable' as const, area }))];
    if (floors < 4 || gfa < 0.6 * ord.envelope.maxGfaLegal) throw Object.assign(new Error('tower-too-small'), { floors });
    const b: DesignBuilding = { id: 'tower', regime: 'highrise', prisms, roofDeck: deck, roofZ: z, topZ: z + 1.2 };
    const parkCars = Math.floor(podiumGfa / settings.parkingM2PerCar);
    const sch = mkSchedule([b], site, parkCars);
    concepts.push({ id: 'tower', name: 'Sukhumvit Tower', status: 'ok', design: { buildings: [b], site, parking: { podium: parkCars, surface: 0, basement: 0 } }, schedule: sch, claims: { gfa: sch.gfaTotal, heightM: z, openSpaceM2: sch.openSpaceM2, parkingProvided: parkCars } });
  } catch (err) {
    const msg = (err as Error).message === 'tower-too-small' ? 'High-rise envelope too small after the 6 m clearance and fire road' : (err as Error).message;
    concepts.push({ id: 'tower', name: 'Sukhumvit Tower', status: 'unavailable', reason: msg, design: null, schedule: null, claims: { gfa: 0, heightM: 0, openSpaceM2: 0, parkingProvided: 0 } });
  }

  // Low-rise single block (< 23 m, < 10,000 m²)
  const ordTop = ord.raw[ord.raw.length - 1];
  const H = ord.tops[ord.raw.length - 1] ?? 0;
  const nFl = ord.raw.length;
  if (ordTop && nFl) {
    let fp = clean(opening(ordTop, settings.minPlateWidthM));
    const capFp = Math.min(ord.footprintCapM2 * 0.82, 9990 / nFl);
    while (areaM2(fp) > capFp) fp = clean(offset(fp, -0.4));
    const b: DesignBuilding = { id: 'block', regime: 'ordinary', prisms: pr(fp, 0, H, nFl, type === 'condo' ? 'residential' : type), roofZ: H, topZ: H };
    const permeable = clean(offset(difference(ctx.plot, offset(fp, 3)), -0.5));
    const site: SiteElement[] = [...polyOf(f, permeable).map((area) => ({ kind: 'permeable' as const, area }))];
    const sch0 = mkSchedule([b], site, 0);
    const cars = sch0.parkingRequired;
    const sch = { ...sch0, parkingProvided: cars, parkingAreaM2: cars * settings.parkingM2PerCar };
    concepts.push({ id: 'lowrise-block', name: 'Low-Rise Single Block', status: 'ok', design: { buildings: [b], site, parking: { podium: 0, surface: cars, basement: 0 } }, schedule: sch, claims: { gfa: sch.gfaTotal, heightM: H, openSpaceM2: sch.openSpaceM2, parkingProvided: cars } });

    // Split cluster: cut the block area (up to the open-space cap) with a 6 m gap
    let fp2 = clean(opening(ordTop, settings.minPlateWidthM));
    while (areaM2(fp2) > ord.footprintCapM2 * 0.85) fp2 = clean(offset(fp2, -0.4));
    const ringP = f.multi(fp2)[0]?.outer ?? [];
    if (ringP.length) {
      const c = ringC(ringP);
      // long axis from bbox
      const xs = ringP.map((p) => p[0]);
      const ys = ringP.map((p) => p[1]);
      const wide = Math.max(...xs) - Math.min(...xs) >= Math.max(...ys) - Math.min(...ys);
      const gap: Ring = wide ? [[c[0] - 3, c[1] - 500], [c[0] + 3, c[1] - 500], [c[0] + 3, c[1] + 500], [c[0] - 3, c[1] + 500]] : [[c[0] - 500, c[1] - 3], [c[0] + 500, c[1] - 3], [c[0] + 500, c[1] + 3], [c[0] - 500, c[1] + 3]];
      const parts = f.multi(clean(opening(difference(fp2, f.ringPaths(gap)), 10)));
      const bs: DesignBuilding[] = parts.map((p, i) => ({ id: `block-${i + 1}`, regime: 'ordinary', prisms: [{ footprint: p, z0: 0, z1: H, floors: nFl, use: type === 'condo' ? 'residential' : type, countsGfa: true }], roofZ: H, topZ: H }));
      const permeable2 = clean(offset(difference(ctx.plot, offset(fp2, 3)), -0.5));
      const site2: SiteElement[] = [...polyOf(f, permeable2).map((area) => ({ kind: 'permeable' as const, area })), { kind: 'courtyard', area: { outer: gap, holes: [] } }];
      const s0 = mkSchedule(bs, site2, 0);
      const sch2 = { ...s0, parkingProvided: s0.parkingRequired, parkingAreaM2: s0.parkingRequired * settings.parkingM2PerCar };
      concepts.push({ id: 'lowrise-cluster', name: 'Low-Rise Split Cluster', status: bs.length >= 2 ? 'ok' : 'unavailable', reason: bs.length >= 2 ? undefined : 'Plot too small to split into two blocks', design: bs.length >= 2 ? { buildings: bs, site: site2, parking: { podium: 0, surface: sch2.parkingProvided, basement: 0 } } : null, schedule: bs.length >= 2 ? sch2 : null, claims: { gfa: sch2.gfaTotal, heightM: H, openSpaceM2: sch2.openSpaceM2, parkingProvided: sch2.parkingProvided } });
    }
  }

  // ---------- site context ----------
  const near = (b: ContextBuilding) => b.footprint.some((p) => Math.hypot(p[0] - ringC(plot)[0], p[1] - ringC(plot)[1]) < 45);
  const ghosts = buildings.filter((b) => near(b) && b.footprint.some((p) => pip(p, plot)));
  const site: SiteContext = {
    plot, zone: { zoneId: 'Y10-7', fractionInY10: 1, straddles: false }, edges: tags, roads: def.roads,
    specialAreas: [{ code: '7.1', name: 'BMA retail/wholesale ordinance 2548, area 3', kind: 'info', fraction: 1 }, { code: '7.2', name: 'BMA signage ordinance 2549', kind: 'info', fraction: 1 }],
    nearestStation: station, ghosts, provenance: 'Data: BMA CPUD (zoning 2556, roads, buildings 2564–2568) · fixture',
  };
  const input: EngineInput = { rev: 1, plot, site, buildingType: type, settings, overrides: [] };

  const rules: RuleApplication[] = RULES.filter((r) => !r.types || r.types.includes(type)).map((r) => {
    const step = r.step ? win.envelope.waterfall.find((w) => w.id === r.step) : undefined;
    const sb = ctx.roadEdges[0] ? roadSetback(ctx.roadEdges[0].widthUsed) : null;
    const value =
      r.id === 'far' ? `${Y10.far} × ${fmt(ctx.plotAreaM2)} = ${fmt(far.total)} m²`
      : r.id === 'road-setback' && sb ? sb.text
      : r.id === 'highrise-access' ? (access.allowed ? 'ROW ≥ 10 m, frontage ≥ 12 m' : access.reason ?? '')
      : r.id === 'osr' ? '4% of total floor area'
      : r.id === 'open-space-bc' ? (type === 'condo' ? '30% of plot' : '10% of plot')
      : r.summary.split('.')[0];
    return { ruleId: r.id, status: step?.binding ? 'binding' : r.id === 'highrise-access' && !access.allowed ? 'binding' : 'applies', value, reading: r.id === 'height-plane' ? 'Nearest road (Ord. 49)' : r.id === 'permeable' ? '50% of open space provided' : undefined };
  });

  const result: EngineResult = {
    rev: 1, status: 'ok', notices: def.roads.some((r) => r.planned) ? [{ severity: 'info', code: 'road.planned', text: 'Planned widening ข54 applied: setbacks and height plane use the 16 m ROW line (Plan ข้อ 36).' }] : [],
    plot, plotAreaM2: ctx.plotAreaM2, roadEdges: ctx.roadEdges, farCap: far, rules,
    envelopes: { ordinary: ord.envelope, highrise: hr.envelope }, winner, cutaways: cuts, concepts, timingsMs: { envelope: 0, concepts: 0 },
  };

  const checks: CheckResult[] = concepts.map((c) => mockCheck(c, type, ctx.plotAreaM2, far.total, access.allowed, station.distM, ctx.roadEdges[0]?.widthUsed ?? 0));
  return { input, result, checks };
}

function mockCheck(c: Concept, type: BuildingType, plotM2: number, farTotal: number, accessOk: boolean, stationM: number, row: number): CheckResult {
  if (c.status !== 'ok' || !c.schedule || !c.design) return { conceptId: c.id, rows: [], pass: 0, total: 0, gfa: 0, mismatches: [] };
  const s = c.schedule;
  const hr = c.design.buildings.some((b) => b.regime === 'highrise');
  const req = requiredOpenSpaceM2(type, plotM2, s.gfaTotal, s.footprintM2);
  const top = c.design.buildings[0].prisms[c.design.buildings[0].prisms.length - 1];
  const pin: [number, number, number] = [ringC(top.footprint.outer)[0], ringC(top.footprint.outer)[1], top.z1];
  const use = useTest(type, s.gfaTotal, row, 30, stationM);
  const rows: CheckRow[] = [
    { ruleId: 'zone', status: 'pass', measured: 1, limit: 1, unit: '', op: '=', text: 'Plot inside Y.10-7', pins: [] },
    { ruleId: 'far', status: s.gfaTotal <= farTotal ? 'pass' : 'fail', measured: s.gfaTotal, limit: farTotal, unit: 'm2', op: '<=', text: `FAR ${s.far.toFixed(2)} of 8`, pins: [] },
    { ruleId: 'osr', status: s.openSpaceM2 >= req.osr ? 'pass' : 'fail', measured: s.openSpaceM2, limit: req.osr, unit: 'm2', op: '>=', text: `OSR ${((100 * s.openSpaceM2) / Math.max(1, s.gfaTotal)).toFixed(1)}% ≥ 4%`, pins: [] },
    { ruleId: 'open-space-bc', status: s.openSpaceM2 >= req.required ? 'pass' : 'fail', measured: s.openSpaceM2, limit: req.required, unit: 'm2', op: '>=', text: 'Open space vs 30% of plot', pins: [] },
    { ruleId: 'permeable', status: s.permeableM2 >= 0.5 * s.openSpaceM2 ? 'pass' : 'fail', measured: s.permeableM2, limit: 0.5 * s.openSpaceM2, unit: 'm2', op: '>=', text: 'Permeable ≥ 50% of open space provided', pins: [] },
    { ruleId: 'use-permitted', status: use.ok ? 'pass' : 'fail', measured: null, limit: null, unit: '', op: '', text: use.text, pins: [] },
    { ruleId: 'road-setback', status: 'pass', measured: 6.2, limit: 1.1, unit: 'm', op: '>=', text: 'Closest point to ROW line', pins: [] },
    { ruleId: 'side-rear', status: hr ? 'na' : 'pass', measured: hr ? null : 3, limit: hr ? null : 3, unit: 'm', op: '>=', text: 'Openings 3 m above 9 m', pins: [] },
    { ruleId: 'height-plane', status: 'pass', measured: s.heightM, limit: s.heightM + 0.8, unit: 'm', op: '<=', text: 'Worst point vs 2 × distance to far ROW', pins: [pin] },
    { ruleId: 'regime', status: 'info', measured: s.heightM, limit: 23, unit: 'm', op: '<', text: hr ? 'High-rise (≥ 23 m)' : `Ordinary: ${s.heightM.toFixed(1)} m < 23 m, each building < 10,000 m²`, pins: [] },
    { ruleId: 'highrise-access', status: hr ? (accessOk ? 'pass' : 'fail') : 'na', measured: row, limit: 10, unit: 'm', op: '>=', text: 'ROW of fronting road', pins: [] },
    { ruleId: 'highrise-clearance', status: hr ? 'pass' : 'na', measured: hr ? 6 : null, limit: hr ? 6 : null, unit: 'm', op: '>=', text: '6 m from every boundary', pins: [] },
    { ruleId: 'fire-road', status: hr ? 'pass' : 'na', measured: hr ? 6 : null, limit: hr ? 6 : null, unit: 'm', op: '>=', text: '6 m fire road ring', pins: [] },
    { ruleId: 'roof-deck', status: hr ? 'pass' : 'na', measured: hr ? 10 : null, limit: hr ? 10 : null, unit: 'm', op: '>=', text: '10 × 10 m open roof deck', pins: [] },
    { ruleId: 'emergency-pads', status: hr ? 'fail' : 'na', measured: null, limit: null, unit: '', op: '', text: 'Fire-truck / ambulance pads not placed (fixture)', pins: hr ? [[pin[0], pin[1], 0]] : [] },
    { ruleId: 'building-spacing', status: c.design.buildings.length > 1 ? 'pass' : 'na', measured: c.design.buildings.length > 1 ? 6 : null, limit: c.design.buildings.length > 1 ? 6 : null, unit: 'm', op: '>=', text: 'Gap between blocks', pins: [] },
    { ruleId: 'floor-height', status: 'pass', measured: 2.7, limit: 2.6, unit: 'm', op: '>=', text: 'Upper floors 2.70 m ≥ 2.60 m', pins: [] },
    { ruleId: 'parking', status: s.parkingProvided >= s.parkingRequired ? 'pass' : 'fail', measured: s.parkingProvided, limit: s.parkingRequired, unit: 'spaces', op: '>=', text: '1 per 120 m² (large building)', pins: [] },
    { ruleId: 'accessible-parking', status: 'info', measured: s.accessibleBays, limit: null, unit: 'spaces', op: '', text: 'Accessible bays within total', pins: [] },
    { ruleId: 'plate-width', status: 'info', measured: 14.5, limit: 12, unit: 'm', op: '>=', text: 'Design check, not law', pins: [] },
    { ruleId: 'eia', status: 'info', measured: null, limit: null, unit: '', op: '', text: eiaFlags(type, s.units, s.eiaUsableM2, hr).join('; ') || 'No EIA trigger', pins: [] },
  ];
  const pass = rows.filter((r) => r.status === 'pass').length;
  const total = rows.filter((r) => r.status === 'pass' || r.status === 'fail').length;
  return { conceptId: c.id, rows, pass, total, gfa: s.gfaTotal, mismatches: [] };
}

function ringC(r: Ring): Vec2 {
  let x = 0;
  let y = 0;
  for (const p of r) {
    x += p[0];
    y += p[1];
  }
  return [x / Math.max(1, r.length), y / Math.max(1, r.length)];
}
function pip(p: Vec2, r: Ring): boolean {
  let inside = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i];
    const [xj, yj] = r[j];
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function fmt(v: number): string {
  return Math.round(v).toLocaleString('en-US');
}
const r3 = (_k: string, v: unknown) => (typeof v === 'number' ? Math.round(v * 1000) / 1000 : v);

const index: { id: string; name: string; shows: string; file: string; plot: Ring; type: BuildingType }[] = [];
for (const def of presets()) {
  const { input, result, checks } = build(def, def.type);
  const file = `${def.id}.json`;
  writeFileSync(`fixtures/${file}`, JSON.stringify({ meta: { preset: def.id, name: def.name, shows: def.shows, generatedAt: new Date().toISOString(), mock: { concepts: 'approximate', checks: true } }, input, result, checks }, r3));
  index.push({ id: def.id, name: def.name, shows: def.shows, file, plot: input.plot, type: def.type });
  const e = result.envelopes;
  console.log(def.id, 'plot', result.plotAreaM2.toFixed(0), 'ord', e.ordinary.maxGfaLegal.toFixed(0), e.ordinary.floors, 'hr', e.highrise.allowed, e.highrise.maxGfaLegal.toFixed(0), e.highrise.floors, 'concepts', result.concepts!.map((c) => `${c.id}:${c.status}:${Math.round(c.schedule?.gfaTotal ?? 0)}`).join(' '));
}
// Retail variant on Soi 22 (for the retail UI path).
{
  const def = presets()[0];
  const { input, result, checks } = build(def, 'retail');
  writeFileSync('fixtures/soi22-retail.json', JSON.stringify({ meta: { preset: 'soi22', name: def.name + ' (retail)', shows: 'Retail on an 11 m soi: > 5,000 m² fails ข้อ 17', generatedAt: new Date().toISOString(), mock: { concepts: 'approximate (tower/low-rise shapes, not shophouse yet)', checks: true } }, input, result, checks }, r3));
}
writeFileSync('fixtures/presets.json', JSON.stringify(index, r3, 1));
