/**
 * Deterministic concept recipes (no optimiser). Each recipe re-solves from the
 * envelope on every change and either returns a design or a greyed card with
 * the reason. The independent checker then re-measures the result.
 *
 * Envelope as a height field: H(x,y) = min(2 × far-edge distance, regime cap).
 * Recipes try 2–4 orientations, place plates at the rear (where H is highest),
 * size parking in closed form, balance fire road vs 50% permeable, then trim to FAR.
 */
import type { Ring, Vec2, Polygon } from '../contracts/geometry';
import type {
  AreaSchedule, BuildingType, Concept, ConceptKind, DesignBuilding, Prism, SiteElement, Settings, Use, Design,
} from '../contracts/engine';
import {
  parkingRequired, accessibleBays, rainTankM3, useTest, requiredOpenSpaceM2, VERY_LARGE_GFA_M2, HIGHRISE_HEIGHT_M,
  MR33, buildingSpacingM, SHOPHOUSE, SHOPHOUSE_GROUND_MIN_M, SHOPHOUSE_UPPER_MIN_M, REAR_WALKWAY_M, needsRearWalkway,
  roadSetback, sideRearInsetM, shophouseParking, HEIGHT_PLANE_RATIO,
} from '../law/numbers';
import {
  areaM2, clean, closing, difference, intersect, offset, opening, union, newPaths, bufferLines, JoinType, type P64,
} from './kernel';
import { type EnvelopeContext, type EnvelopeOut, sliceAt, floorTops, frontageByRoad } from './envelope';

const ORD_MAX = VERY_LARGE_GFA_M2 - 10; // per building, strictly < 10,000 with margin
const MAX_PLATE: Record<BuildingType, number> = { condo: 1100, hotel: 1200, office: 1600, retail: 2500 };
const LOBBY_M2 = 120;

export interface RecipeEnv {
  ctx: EnvelopeContext;
  type: BuildingType;
  s: Settings;
  farTotal: number;
  /** High-rise building GFA ceiling from road width (30,000 m² on a 10–18 m road), else Infinity. */
  hrGfaCap: number;
  ord: EnvelopeOut;
  hr: EnvelopeOut;
  access: { allowed: boolean; reason?: string };
  stationM: number | null;
}

// ---------------------------------------------------------------------------
// frames and small geometry
// ---------------------------------------------------------------------------
export interface Axis {
  u: Vec2; // along
  v: Vec2; // across (away from road)
}
function norm(v: Vec2): Vec2 {
  const L = Math.hypot(v[0], v[1]) || 1;
  return [v[0] / L, v[1] / L];
}
function dot(a: Vec2, b: Vec2): number {
  return a[0] * b[0] + a[1] * b[1];
}

/** Candidate axes: along the main road (v away from it), plus the plot's long axis. */
export function axes(ctx: EnvelopeContext): Axis[] {
  const out: Axis[] = [];
  const c = centroid(ctx.plotRing);
  if (ctx.roadEdges.length) {
    // longest road edge
    let best = ctx.roadEdges[0];
    let bl = -1;
    for (const e of ctx.roadEdges) {
      const a = ctx.plotRing[e.edgeIndex];
      const b = ctx.plotRing[(e.edgeIndex + 1) % ctx.plotRing.length];
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (L > bl) {
        bl = L;
        best = e;
      }
    }
    const a = ctx.plotRing[best.edgeIndex];
    const b = ctx.plotRing[(best.edgeIndex + 1) % ctx.plotRing.length];
    const u = norm([b[0] - a[0], b[1] - a[1]]);
    let v: Vec2 = [-u[1], u[0]];
    if (dot(v, [c[0] - a[0], c[1] - a[1]]) < 0) v = [-v[0], -v[1]];
    out.push({ u, v });
  }
  // long axis via min-area bounding rectangle over hull edges
  const hull = convexHull(ctx.plotRing);
  let bestA = Infinity;
  let bu: Vec2 = [1, 0];
  for (let i = 0; i < hull.length; i++) {
    const p = hull[i];
    const q = hull[(i + 1) % hull.length];
    const u = norm([q[0] - p[0], q[1] - p[1]]);
    const v: Vec2 = [-u[1], u[0]];
    const us = hull.map((h) => dot(h, u));
    const vs = hull.map((h) => dot(h, v));
    const A = (Math.max(...us) - Math.min(...us)) * (Math.max(...vs) - Math.min(...vs));
    if (A < bestA) {
      bestA = A;
      const W = Math.max(...us) - Math.min(...us);
      const D = Math.max(...vs) - Math.min(...vs);
      bu = W >= D ? u : v;
    }
  }
  const lv: Vec2 = [-bu[1], bu[0]];
  if (!out.length || Math.abs(dot(out[0].u, bu)) < 0.985) out.push({ u: bu, v: lv }, { u: lv, v: [-bu[0], -bu[1]] });
  return out;
}

export function centroid(r: Ring): Vec2 {
  let x = 0;
  let y = 0;
  for (const p of r) {
    x += p[0];
    y += p[1];
  }
  return [x / Math.max(1, r.length), y / Math.max(1, r.length)];
}

function convexHull(pts: Vec2[]): Vec2[] {
  const p = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const cr = (o: Vec2, a: Vec2, b: Vec2) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo: Vec2[] = [];
  for (const q of p) {
    while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop();
    lo.push(q);
  }
  const up: Vec2[] = [];
  for (let i = p.length - 1; i >= 0; i--) {
    const q = p[i];
    while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop();
    up.push(q);
  }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}

/** Oriented rectangle as a world ring. */
function orect(c: Vec2, ax: Axis, u0: number, u1: number, v0: number, v1: number): Ring {
  const P = (uu: number, vv: number): Vec2 => [c[0] + ax.u[0] * uu + ax.v[0] * vv, c[1] + ax.u[1] * uu + ax.v[1] * vv];
  return [P(u0, v0), P(u1, v0), P(u1, v1), P(u0, v1)];
}

/** Extent of paths along an axis. */
function extent(env: RecipeEnv, p: P64, dir: Vec2): [number, number] {
  let lo = Infinity;
  let hi = -Infinity;
  for (const poly of env.ctx.frame.multi(p)) {
    for (const q of poly.outer) {
      const d = dot(q, dir);
      lo = Math.min(lo, d);
      hi = Math.max(hi, d);
    }
  }
  return [lo, hi];
}

/** Keep the part of p in the rear band (furthest along ax.v) with about `target` m². */
function rearBand(env: RecipeEnv, p: P64, ax: Axis, target: number): P64 {
  const A = areaM2(p);
  if (A <= target) return p;
  const [lo, hi] = extent(env, p, ax.v);
  const [ulo, uhi] = extent(env, p, ax.u);
  const o: Vec2 = [0, 0];
  let a = 0;
  let b = hi - lo;
  let best = p;
  for (let i = 0; i < 18; i++) {
    const d = (a + b) / 2;
    const band = env.ctx.frame.ringPaths(orect(o, ax, ulo - 5, uhi + 5, hi - d, hi + 5));
    const cut = clean(intersect(p, band));
    if (areaM2(cut) > target) {
      b = d;
      best = cut;
    } else a = d;
  }
  return best;
}

/**
 * A compact point-tower shaft of ~`target` m² (1.2 : 1 along the frontage), pushed as far from the road
 * as the practical podium allows: the 2:1 plane rises with distance, so the shaft climbs higher than a
 * centred inset, and on a wide podium it stays a point tower instead of a uniform-inset slab.
 */
function rearShaft(env: RecipeEnv, prac: P64, ax: Axis, target: number): P64 | null {
  const su = Math.sqrt(target * 1.2);
  const sv = target / su;
  const [lo, hi] = extent(env, prac, ax.v);
  const [ulo, uhi] = extent(env, prac, ax.u);
  if (hi - lo < sv || uhi - ulo < su) return null;
  const um = (ulo + uhi) / 2;
  const o: Vec2 = [0, 0];
  for (let top = hi; top - sv >= lo - 1e-6; top -= 0.5) {
    for (const du of [0, -0.25, 0.25, -0.5, 0.5]) {
      const uc = um + du * (uhi - ulo - su);
      const box = env.ctx.frame.ringPaths(orect(o, ax, uc - su / 2, uc + su / 2, top - sv, top));
      const cut = clean(intersect(prac, box));
      if (areaM2(cut) >= target * 0.97) return cut;
    }
  }
  return null;
}

/** Largest z such that fp ⊆ allowed(z) for a regime (bisection, 5 cm). */
function zMax(env: RecipeEnv, fp: P64, regime: 'ordinary' | 'highrise', H: number, hi = 300): number {
  const fits = (z: number) => areaM2(difference(fp, sliceAt(env.ctx, z, { regime, buildingHeightM: H, heightPlane: true, setbacks: true }))) < 0.05;
  if (!fits(3)) return 0;
  let lo = 3;
  let top = hi;
  if (fits(top)) return top;
  for (let i = 0; i < 16; i++) {
    const m = (lo + top) / 2;
    if (fits(m)) lo = m;
    else top = m;
  }
  return lo;
}

function hasSquare(p: P64, side: number): boolean {
  return areaM2(offset(p, -side / 2, JoinType.Miter)) > 0.01;
}

const useOf = (t: BuildingType): Use => (t === 'condo' ? 'residential' : t);

export function prismsOf(env: RecipeEnv, fp: P64, z0: number, z1: number, floors: number, use: Use): Prism[] {
  if (floors <= 0 || z1 <= z0) return [];
  return env.ctx.frame.multi(fp).map((footprint) => ({ footprint, z0, z1, floors, use, countsGfa: true }));
}

function siteEls(env: RecipeEnv, kind: SiteElement['kind'], p: P64): SiteElement[] {
  return env.ctx.frame.multi(clean(p, 0.5)).map((area) => ({ kind, area }));
}

function pointInRingLocal(px: number, py: number, ring: Ring): boolean {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

function pointInPolygonLocal(p: Vec2, poly: Polygon): boolean {
  if (!pointInRingLocal(p[0], p[1], poly.outer)) return false;
  for (const h of poly.holes) if (pointInRingLocal(p[0], p[1], h)) return false;
  return true;
}

/** True when a 3 m outward sample of any edge falls inside the footprint. */
function fireRoadTrapped(f: EnvelopeContext['frame'], fp: P64): boolean {
  for (const poly of f.multi(fp)) {
    const r = poly.outer;
    for (let i = 0; i < r.length; i++) {
      const a = r[i];
      const b = r[(i + 1) % r.length];
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      const len = Math.hypot(dx, dy);
      if (len < 1e-9) continue;
      const nx = dy / len;
      const ny = -dx / len;
      const steps = Math.max(1, Math.ceil(len));
      for (let k = 0; k < steps; k++) {
        const t = (k + 0.5) / steps;
        const s: Vec2 = [a[0] + dx * t + nx * (MR33.fireRoadM / 2), a[1] + dy * t + ny * (MR33.fireRoadM / 2)];
        if (pointInPolygonLocal(s, poly)) return true;
      }
    }
  }
  return false;
}

/**
 * Inset a footprint just enough that its 6 m fire-road ring is not trapped by a
 * narrow acute notch. The whole point of the ring is that a truck can drive
 * round every edge; where the plot envelope leaves a razor-thin concave slot the
 * building must pull back rather than wrap around it. Normal footprints are
 * returned untouched (the check is exact and costs one pass).
 */
function fireRoadSafeFootprint(f: EnvelopeContext['frame'], fp: P64): P64 {
  let out = fp;
  for (let i = 0; i < 12 && areaM2(out) > 100; i++) {
    if (!fireRoadTrapped(f, out)) return out;
    out = clean(offset(out, -0.5, JoinType.Round), 0.5);
  }
  return out;
}


// ---------------------------------------------------------------------------
// parking
// ---------------------------------------------------------------------------
/** Spaces required for a design with use floor area U and parking area P (circular base solved by iteration). */
function spacesFor(env: RecipeEnv, useArea: number, parkingArea: number, heightM: number, units: number, rooms: number, otherArea = 0): number {
  // base = all floor area (lobby etc. in otherArea), parking floors only under the #18 "include" reading
  const base = (env.s.interpretations.parkingBaseIncludesParking ? useArea + parkingArea : useArea) + otherArea;
  return parkingRequired({
    type: env.type, baseGfa: base, heightM, useArea: { [useOf(env.type)]: useArea }, units, avgUnitM2: env.s.avgUnitM2, rooms,
  }).required;
}

function unitsFor(env: RecipeEnv, useArea: number): number {
  return Math.max(0, Math.floor((useArea * env.s.efficiencyPct) / 100 / env.s.avgUnitM2));
}

/** Use-area cap from the zoning use test (hotel rooms, office/retail m²). */
function useCap(env: RecipeEnv): { cap: number; reason?: string } {
  if (env.type === 'condo') return { cap: Infinity };
  const frByRoad = frontageByRoad(env.ctx);
  let row = 0;
  let fr = 0;
  for (const e of env.ctx.roadEdges) {
    const w = e.widthUsed;
    const len = frByRoad.get(e.road.id) ?? 0;
    if (w > row || (w === row && len > fr)) {
      row = w;
      fr = len;
    }
  }
  if (env.type === 'hotel') {
    const t = useTest('hotel', 81, row, fr, env.stationM);
    if (t.ok) return { cap: Infinity };
    const gross = (80.4 * env.s.avgUnitM2 * 100) / env.s.efficiencyPct; // checker rounds rooms
    return { cap: gross, reason: 'Capped at 80 rooms: road < 12 m and no station within 500 m (§17(8))' };
  }
  const t = useTest(env.type, 1e9, row, fr, env.stationM);
  if (t.ok) return { cap: Infinity };
  const cap = t.cap ?? Infinity;
  return { cap, reason: `Capped at ${cap.toLocaleString('en-US')} m²: ${t.text}` };
}

// ---------------------------------------------------------------------------
// schedule
// ---------------------------------------------------------------------------
export function schedule(env: RecipeEnv, d: Design): AreaSchedule {
  const f = env.ctx.frame;
  let gfa = 0;
  const byUse: AreaSchedule['gfaByUse'] = {};
  let cover = newPaths();
  let h = 0;
  let floors = 0;
  for (const b of d.buildings) {
    h = Math.max(h, b.roofZ);
    // storeys = distinct above-ground floor levels (side-by-side prisms, e.g. shophouse units, share levels)
    const levels = new Set<number>();
    for (const p of b.prisms) {
      const a = areaM2(f.paths([p.footprint])) * p.floors;
      if (p.countsGfa) {
        gfa += a;
        byUse[p.use] = (byUse[p.use] ?? 0) + a;
      }
      if (p.z1 > 0) cover = union(cover, f.paths([p.footprint]));
      if (p.z0 >= 0 && p.floors > 0) {
        const fh = (p.z1 - p.z0) / p.floors;
        for (let k = 0; k < p.floors; k++) levels.add(Math.round((p.z0 + k * fh) * 10));
      }
    }
    floors = Math.max(floors, levels.size);
  }
  const coverM2 = areaM2(cover);
  const permKinds = env.s.interpretations.paversPermeable ? ['permeable', 'pavers'] : ['permeable'];
  const perm = d.site.filter((e) => permKinds.includes(e.kind)).reduce((s, e) => s + areaM2(f.paths([e.area])), 0);
  const useArea = (byUse.residential ?? 0) + (byUse.hotel ?? 0) + (byUse.office ?? 0) + (byUse.retail ?? 0);
  const net = (useArea * env.s.efficiencyPct) / 100;
  const units = Math.floor(net / env.s.avgUnitM2);
  const parkingProvided = d.parking.podium + d.parking.surface + d.parking.basement;
  const req = spacesFor(env, useArea, byUse.parking ?? 0, h, units, units, (byUse.lobby ?? 0) + (byUse.plant ?? 0));
  return {
    gfaTotal: gfa, gfaByUse: byUse, far: gfa / Math.max(1, env.ctx.plotAreaM2), footprintM2: coverM2,
    openSpaceM2: env.ctx.plotAreaM2 - coverM2, permeableM2: perm, heightM: h, floors,
    parkingRequired: req, parkingProvided, accessibleBays: accessibleBays(Math.max(req, parkingProvided)),
    parkingAreaM2: (byUse.parking ?? 0) + d.parking.surface * env.s.parkingM2PerCar,
    netM2: net, efficiencyPct: env.s.efficiencyPct, units,
    unitsLabel: env.type === 'hotel' ? 'keys' : env.type === 'condo' ? 'units' : 'tenancies',
    eiaUsableM2: net, rainTankM3: rainTankM3(env.s.rainBonusPct, env.ctx.plotAreaM2),
  };
}

export function concept(env: RecipeEnv, id: ConceptKind, name: string, d: Design | null, reason?: string): Concept {
  if (!d || !d.buildings.length) {
    return { id, name, status: 'unavailable', reason: reason ?? 'Nothing fits', design: null, schedule: null, claims: { gfa: 0, heightM: 0, openSpaceM2: 0, parkingProvided: 0 } };
  }
  const sc = schedule(env, d);
  return {
    id, name, status: 'ok', reason, design: d, schedule: sc,
    claims: { gfa: sc.gfaTotal, heightM: sc.heightM, openSpaceM2: sc.openSpaceM2, parkingProvided: sc.parkingProvided },
  };
}

// ---------------------------------------------------------------------------
// site layout helpers
// ---------------------------------------------------------------------------
/** Surface parking near the road, up to `cars`, inside `open`; returns polygon and cars placed. */
function surfaceParking(env: RecipeEnv, open: P64, cars: number): { area: P64; cars: number } {
  if (cars <= 0 || !env.ctx.roadEdges.length || areaM2(open) < 30) return { area: newPaths(), cars: 0 };
  const f = env.ctx.frame;
  const lines = env.ctx.roadEdges.map((e) => f.line(e.nearRow));
  const need = cars * env.s.parkingM2PerCar;
  let lo = 0;
  let hi = 200;
  let best = newPaths();
  for (let i = 0; i < 16; i++) {
    const r = (lo + hi) / 2;
    const cut = clean(intersect(open, bufferLines(lines, r)), 1);
    if (areaM2(cut) >= need) {
      hi = r;
      best = cut;
    } else lo = r;
  }
  if (!best.length) best = clean(intersect(open, bufferLines(lines, hi)), 1);
  const placed = Math.min(cars, Math.floor(areaM2(best) / env.s.parkingM2PerCar));
  return { area: best, cars: placed };
}

/** Fire-truck and ambulance pads inside the fire-road ring, next to the longest building edge. */
function pads(env: RecipeEnv, building: P64, ring: P64): SiteElement[] {
  const f = env.ctx.frame;
  const out: SiteElement[] = [];
  const polys = f.multi(building);
  const edges: [Vec2, Vec2, number][] = [];
  for (const p of polys) {
    for (let i = 0; i < p.outer.length; i++) {
      const a = p.outer[i];
      const b = p.outer[(i + 1) % p.outer.length];
      edges.push([a, b, Math.hypot(b[0] - a[0], b[1] - a[1])]);
    }
  }
  edges.sort((x, y) => y[2] - x[2]);
  const want: [SiteElement['kind'], number, number][] = [
    ['fire-truck-pad', MR33.fireTruckPad[1], MR33.fireTruckPad[0]],
    ['ambulance-pad', MR33.ambulancePad[1], MR33.ambulancePad[0]],
  ];
  const used: P64[] = [];
  for (const [kind, len, wid] of want) {
    let placed = false;
    for (const [a, b, L] of edges) {
      if (placed || L < len + 1) continue;
      const u = norm([b[0] - a[0], b[1] - a[1]]);
      const outN: Vec2 = [u[1], -u[0]]; // CCW outer → right-hand normal points outside
      for (const t0 of [0.5, 0.25, 0.75, 0.1, 0.9]) {
        const mid = L * t0;
        if (mid - len / 2 < 0 || mid + len / 2 > L) continue;
        const c: Vec2 = [a[0] + u[0] * mid, a[1] + u[1] * mid];
        const r = orect(c, { u, v: outN }, -len / 2, len / 2, 1.0, 1.0 + wid);
        const rp = f.ringPaths(r);
        const outside = areaM2(difference(rp, ring));
        const overlap = used.reduce((s, q) => s + areaM2(intersect(q, rp)), 0);
        if (outside < 0.05 && overlap < 0.05) {
          out.push({ kind, area: { outer: r, holes: [] } });
          used.push(rp);
          placed = true;
          break;
        }
      }
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// 1. Sukhumvit Tower (podium + tower)
// ---------------------------------------------------------------------------
export function towerRecipe(env: RecipeEnv, slim = false): Concept {
  const id: ConceptKind = slim ? 'tower-slim' : 'tower';
  const name = slim ? 'Slim Point Tower' : env.type === 'hotel' ? 'Hotel Tower' : env.type === 'office' ? 'Office Tower' : 'Sukhumvit Tower';
  const tooSmall = 'High-rise envelope too small after the 6 m clearance and fire road';
  if (!env.access.allowed) return concept(env, id, name, null, env.access.reason);
  const { ctx, s } = env;
  const ground = env.hr.raw.length ? clean(intersect(env.hr.raw[0], ctx.frame.paths(env.hr.envelope.footprint))) : newPaths();
  // podium can't cover more than the open-space rules leave (Ord. 33 / Plan OSR)
  const groundCapped = areaM2(ground) > env.hr.footprintCapM2 ? shrinkTo(ground, env.hr.footprintCapM2 - 1, s.minPlateWidthM) : ground;
  if (areaM2(ground) < 150) return concept(env, id, name, null, tooSmall);
  // A concave slit narrower than the fire road traps the 3 m ring inside the
  // footprint. Close those slits (fill them) and keep the added area inside the
  // ground-level envelope; then re-cap to the open-space footprint budget.
  let podium = clean(intersect(closing(groundCapped, MR33.fireRoadM + 0.4), ground), 0.5);
  if (areaM2(podium) < areaM2(groundCapped)) podium = groundCapped;
  if (areaM2(podium) > env.hr.footprintCapM2) podium = shrinkTo(podium, env.hr.footprintCapM2 - 1, s.minPlateWidthM);
  podium = fireRoadSafeFootprint(ctx.frame, podium);
  // one connected podium: stray pieces on lobed plots are separate buildings < 6 m apart (MR 55 §48)
  podium = largestPiece(ctx.frame, podium);
  if (areaM2(podium) < 150) return concept(env, id, name, null, tooSmall);
  const cap = useCap(env);
  const use = useOf(env.type);
  let best: { d: Design; gfa: number; z: number } | null = null;
  let lastRingCut = false;
  const H = 300;
  for (const ax of slim ? axes(ctx).slice(0, 1) : axes(ctx)) {
    // Tower plate: rear band of the practical ground footprint, capped by plate size.
    // Slim: a point tower ~55–65% of the podium plate, centred on the podium deck.
    const prac = clean(opening(podium, s.minPlateWidthM));
    if (areaM2(prac) < 100) continue;
    const pracA = areaM2(prac);
    const targets = slim
      ? [Math.min(pracA * 0.62, MAX_PLATE[env.type] * 0.72), Math.min(pracA * 0.55, MAX_PLATE[env.type] * 0.6)]
      : [MAX_PLATE[env.type], MAX_PLATE[env.type] * 0.7];
    // slim: try the rear compact shaft and the centred inset, keep whichever climbs higher
    const trials = targets.flatMap((t) => (slim ? [{ t, rear: true }, { t, rear: false }] : [{ t, rear: false }]));
    for (const { t: plateTarget, rear } of trials) {
      const rs = rear ? rearShaft(env, prac, ax, plateTarget) : null;
      if (rear && !rs) continue;
      let plate = rs ?? (slim ? shrinkTo(prac, plateTarget, s.minPlateWidthM) : rearBand(env, prac, ax, plateTarget));
      plate = clean(opening(plate, s.minPlateWidthM));
      // a point tower is one shaft: inset on a concave podium can split it, keep the largest piece
      if (slim) plate = largestPiece(ctx.frame, plate);
      if (areaM2(plate) < 100 || !hasSquare(plate, MR33.roofDeckM + 0.4)) continue;
      const Ap = areaM2(podium);
      const carsPerFloor = Math.max(1, Math.floor(Ap / s.parkingM2PerCar));
      // Stepped tower: each floor's plate is the high-rise envelope at that floor's top,
      // clipped to the floor below (so the tower steps back under the 2:1 plane).
      const plateMemo = new Map<string, P64>();
      const plateAt = (z: number, below: P64): P64 => {
        const key = z.toFixed(2);
        let slice = plateMemo.get(key);
        if (!slice) {
          slice = sliceAt(ctx, z, { regime: 'highrise', buildingHeightM: H, heightPlane: true, setbacks: true });
          plateMemo.set(key, slice);
        }
        const p = clean(opening(intersect(below, slice), s.minPlateWidthM));
        // Keep identical floors identical only when the slice really is a
        // no-op; a loose area tolerance here lets the tower creep outside the
        // 2:1 plane by a fraction of a metre.
        return areaM2(difference(below, slice)) < 0.05 ? below : p;
      };
      const stack = (podH: number): P64[] => {
        const out: P64[] = [];
        let below = plate;
        for (let j = 1; j <= 120; j++) {
          const p = plateAt(podH + j * s.upperFloorM, below);
          if (areaM2(p) < 100 || !hasSquare(p, MR33.roofDeckM + 0.4)) break;
          out.push(p);
          below = p;
        }
        // step back in tiers of 3 floors (each tier takes its smallest, i.e. top, plate):
        // reads as setbacks, not a staircase, and stays inside the envelope
        for (let t = 0; t < out.length; t += 3) {
          const top = out[Math.min(t + 2, out.length - 1)];
          for (let j = t; j < Math.min(t + 3, out.length); j++) out[j] = top;
        }
        return out;
      };
      if (areaM2(intersect(podium, sliceAt(ctx, s.groundFloorM + s.parkingFloorM, { regime: 'highrise', buildingHeightM: H, heightPlane: true, setbacks: true }))) < Ap - 1) continue;
      // choose podium parking floors k and tower floors n: most use area with parking met, within FAR
      let chosen: { n: number; k: number; U: number; plates: P64[] } | null = null;
      for (let k = 1; k <= 10; k++) {
        const podH = s.groundFloorM + k * s.parkingFloorM;
        // the whole podium, up to its roof, must stay under the 2:1 plane (deeper podiums only get worse)
        const atTop = sliceAt(ctx, podH, { regime: 'highrise', buildingHeightM: H, heightPlane: true, setbacks: true });
        if (areaM2(difference(podium, atTop)) > 0.05) break;
        const plates = stack(podH);
        const cum: number[] = [];
        let acc = 0;
        for (const p of plates) cum.push((acc += areaM2(p)));
        const P = Ap * k + (Ap - LOBBY_M2);
        for (let n = plates.length; n >= 1; n--) {
          const U = cum[n - 1];
          if (U > cap.cap + 0.5) continue;
          if (U + P + LOBBY_M2 > Math.min(env.farTotal, env.hrGfaCap)) continue;
          const units = unitsFor(env, U);
          const need = spacesFor(env, U, P, podH + n * s.upperFloorM, units, units, LOBBY_M2);
          const have = carsPerFloor * k + Math.floor((Ap - LOBBY_M2) / s.parkingM2PerCar);
          if (have >= need) {
            if (!chosen || U > chosen.U + 0.5) chosen = { n, k, U, plates: plates.slice(0, n) };
            break;
          }
        }
        if (chosen && chosen.k < k - 1) break; // more parking floors only lowers the tower now
      }
      if (!chosen) continue;
      const { k, plates } = chosen;
      const podH = s.groundFloorM + k * s.parkingFloorM;
      const prisms: Prism[] = [
        ...prismsOf(env, podium, 0, s.groundFloorM, 1, 'lobby'),
        ...prismsOf(env, podium, s.groundFloorM, podH, k, 'parking'),
      ];
      // one prism per floor while searching for the deck; grouped below
      for (let j = 0; j < plates.length; j++) prisms.push(...prismsOf(env, plates[j], podH + j * s.upperFloorM, podH + (j + 1) * s.upperFloorM, 1, use));
      // roof deck (MR 33 §29): a clear 10 × 10 m square on the top plate; drop top floors until one fits
      let deck: Ring | null = null;
      while (plates.length && !(deck = deckOn(env, plates[plates.length - 1], ax))) {
        plates.pop();
        prisms.pop();
      }
      if (!deck || !plates.length) continue;
      const z = podH + plates.length * s.upperFloorM;
      // group runs of identical plates into one prism each
      prisms.length = 0;
      prisms.push(...prismsOf(env, podium, 0, s.groundFloorM, 1, 'lobby'), ...prismsOf(env, podium, s.groundFloorM, podH, k, 'parking'));
      let j0 = 0;
      for (let j = 1; j <= plates.length; j++) {
        if (j === plates.length || plates[j] !== plates[j0]) {
          prisms.push(...prismsOf(env, plates[j0], podH + j0 * s.upperFloorM, podH + j * s.upperFloorM, j - j0, use));
          j0 = j;
        }
      }
      const bldg: DesignBuilding = { id: slim ? 'tower-slim' : 'tower', regime: 'highrise', prisms, roofDeck: deck, roofZ: z, topZ: z + 1.5 };
      // 6 m ring; the 3.2 m mitre (limit 4×) also covers acute podium corners
      const ringOut = union(offset(podium, MR33.fireRoadM, JoinType.Miter), offset(podium, MR33.fireRoadM / 2 + 0.2, JoinType.Miter));
      const ringP = clean(difference(intersect(ringOut, ctx.plot), podium), 0.5);
      // the 6 m ring must close inside the plot (MR 33 §3); a ring cut by the boundary or ROW is no fire road
      const ringNeed = difference(offset(podium, MR33.fireRoadM / 2, JoinType.Miter), podium);
      if (areaM2(difference(ringNeed, ringP)) > 1) { lastRingCut = true; continue; }
      const perm = clean(difference(difference(ctx.plot, podium), ringP), 0.5);
      const site: SiteElement[] = [...siteEls(env, 'fire-road', ringP), ...siteEls(env, 'permeable', perm), ...pads(env, podium, ringP)];
      const cars = carsPerFloor * k + Math.floor((Ap - LOBBY_M2) / s.parkingM2PerCar);
      const d: Design = { buildings: [bldg], site, parking: { podium: cars, surface: 0, basement: 0 } };
      const gfa = plates.reduce((t, p) => t + areaM2(p), 0) + Ap * (k + 1);
      // the max-yield tower keeps the most floor area; the slim tower the tallest silhouette (then area)
      const better = !best || (slim ? z > best.z + 0.05 || (Math.abs(z - best.z) <= 0.05 && gfa > best.gfa) : gfa > best.gfa);
      if (better) best = { d, gfa, z };
    }
  }
  if (!best) return concept(env, id, name, null, lastRingCut ? 'The 6 m fire-road ring around the podium would leave the plot (MR 33 §3)' : 'No tower plate ≥ ' + s.minPlateWidthM + ' m wide with a 10 × 10 m roof deck fits under the height plane');
  const tb = best.d.buildings[0];
  if (tb.roofZ < HIGHRISE_HEIGHT_M && best.gfa < VERY_LARGE_GFA_M2) {
    return concept(env, id, name, null, `Stays under 23 m and 10,000 m², so it is not a high-rise (${cap.reason ?? 'parking and FAR limits'}); see the low-rise designs`);
  }
  return concept(env, id, name, best.d, [slim ? 'Slender shaft on a podium terrace: more open roof, taller silhouette' : '', cap.reason].filter(Boolean).join(' · ') || undefined);
}

// ---------------------------------------------------------------------------
// 2–3. Low-rise single block and split cluster (< 23 m, < 10,000 m² each)
// ---------------------------------------------------------------------------
function lowriseFloors(env: RecipeEnv): number[] {
  return floorTops(env.s, HIGHRISE_HEIGHT_M - 0.01, 40);
}

interface LowBlock {
  fp: P64;
  floors: number;
  H: number;
}

/** Open-space + permeable compatible footprint area for given total GFA → cap. */
function lowFootprintCap(env: RecipeEnv, gfaGuess: number, largest: number): number {
  const req = requiredOpenSpaceM2(env.type, env.ctx.plotAreaM2, gfaGuess, largest).required;
  return env.ctx.plotAreaM2 - req;
}

function buildLow(env: RecipeEnv, blocksIn: LowBlock[], id: ConceptKind, name: string, extraReason?: string): Concept {
  const { ctx, s } = env;
  // a block is one connected piece; stray fragments would read as extra buildings too close together
  const blocks = blocksIn.map((b) => ({ ...b, fp: largestPiece(ctx.frame, b.fp) })).filter((b) => areaM2(b.fp) > 1);
  const use = useOf(env.type);
  const cap = useCap(env);
  let footAll = newPaths();
  for (const b of blocks) footAll = union(footAll, b.fp);
  const open = clean(difference(ctx.plot, footAll), 1);
  const openM2 = ctx.plotAreaM2 - areaM2(footAll);
  // Use area per block, parking: surface first (≤ half of open space minus walkway), then ground-floor parking in blocks.
  let totalGfa = 0;
  let maxH = 0;
  for (const b of blocks) {
    const A = areaM2(b.fp);
    totalGfa += A * b.floors;
    maxH = Math.max(maxH, b.H);
  }
  const gfaUse = Math.min(totalGfa, cap.cap);
  const units = unitsFor(env, gfaUse);
  let need = spacesFor(env, gfaUse, 0, maxH, units, units);
  const pavedBudget = Math.max(0, 0.47 * openM2);
  const surfCars = Math.min(need, Math.floor(pavedBudget / s.parkingM2PerCar));
  const surf = surfaceParking(env, open, surfCars);
  // Allocate ground-floor parking per block until supply meets the (circular, #18) requirement.
  const As = blocks.map((b) => areaM2(b.fp));
  const cpf = As.map((A) => Math.floor(A / s.parkingM2PerCar));
  const ks = blocks.map(() => 0);
  for (let it = 0; it < 60; it++) {
    const useA = Math.min(cap.cap, blocks.reduce((t, b, i) => t + As[i] * (b.floors - ks[i]), 0));
    const parkA = blocks.reduce((t, _b, i) => t + As[i] * ks[i], 0);
    const u = unitsFor(env, useA);
    const req = spacesFor(env, useA, parkA, maxH, u, u);
    const have = surf.cars + ks.reduce((t, k, i) => t + k * cpf[i], 0);
    if (have >= req) break;
    let bi = -1;
    for (let i = 0; i < blocks.length; i++) if (ks[i] < blocks[i].floors - 1 && cpf[i] > 0 && (bi < 0 || cpf[i] > cpf[bi])) bi = i;
    if (bi < 0) break;
    ks[bi]++;
  }
  const buildings: DesignBuilding[] = [];
  let usedFoot = newPaths();
  let parkPodium = 0;
  let useLeft = gfaUse;
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    const A = As[i];
    const tops = lowriseFloors(env).slice(0, b.floors);
    const k = ks[i];
    parkPodium += k * cpf[i];
    const usefl = b.floors - k;
    const fullUse = A * usefl;
    const take = Math.min(fullUse, useLeft);
    useLeft -= take;
    const nUse = Math.max(0, Math.min(usefl, take < fullUse ? Math.floor(take / A + 1e-9) : usefl));
    const zP = k ? tops[k - 1] : 0;
    const zU = nUse ? tops[k + nUse - 1] : zP;
    const prisms: Prism[] = [...prismsOf(env, b.fp, 0, zP, k, 'parking'), ...prismsOf(env, b.fp, zP, zU, nUse, use)];
    if (!prisms.length) continue;
    usedFoot = union(usedFoot, b.fp);
    buildings.push({ id: blocks.length > 1 ? `block-${i + 1}` : 'block', regime: 'ordinary', prisms, roofZ: zU, topZ: zU });
  }
  // recompute requirement with the parking floors now counted in the base (#18)
  const parkArea = parkPodium * s.parkingM2PerCar;
  need = spacesFor(env, gfaUse - Math.max(0, useLeft), parkArea, maxH, units, units);
  const walk = needsRearWalkway(env.type) ? REAR_WALKWAY_M : 0;
  void walk;
  // blocks left empty by the use cap go back to open (permeable) ground
  const openUsed = clean(difference(ctx.plot, usedFoot), 1);
  const perm = clean(difference(openUsed, surf.area), 0.5);
  const site: SiteElement[] = [...siteEls(env, 'surface-parking', surf.area), ...siteEls(env, 'permeable', perm)];
  if (id === 'lowrise-cluster' && buildings.length < 2) {
    return concept(env, id, name, null, `The ${cap.reason ? 'use cap' : 'floor-area cap'} fits in one block; see the single-block design`);
  }
  const d: Design = { buildings, site, parking: { podium: parkPodium, surface: surf.cars, basement: 0 } };
  const c = concept(env, id, name, d, [cap.reason, extraReason].filter(Boolean).join(' · ') || undefined);
  if (c.schedule && c.schedule.parkingProvided < c.schedule.parkingRequired) {
    c.reason = [c.reason, `Parking short by ${c.schedule.parkingRequired - c.schedule.parkingProvided}`].filter(Boolean).join(' · ');
  }
  void need;
  return c;
}

/** A 10.2 m square inside plate p: tries the tower axis and each plate edge direction, centroid and core vertices. */
export function deckOn(env: RecipeEnv, p: P64, ax: { u: Vec2; v: Vec2 }): Ring | null {
  const f = env.ctx.frame;
  const cores = f.multi(offset(p, -(MR33.roofDeckM / 2 + 0.2), JoinType.Miter));
  if (!cores.length) return null;
  const cands: Vec2[] = [...cores.map((c) => centroid(c.outer)), ...cores.flatMap((c) => c.outer)];
  const dirs: { u: Vec2; v: Vec2 }[] = [ax];
  for (const poly of f.multi(p)) {
    const r = poly.outer;
    for (let i = 0; i < r.length; i++) {
      const a = r[i];
      const b = r[(i + 1) % r.length];
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (L < 3) continue;
      const u: Vec2 = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
      dirs.push({ u, v: [-u[1], u[0]] });
    }
  }
  const h = MR33.roofDeckM / 2 + 0.1;
  // test against the plate inset 5 cm, so the checker's exact containment test agrees on thin tapered tops
  const inner = offset(p, -0.05, JoinType.Miter);
  for (const d of dirs) {
    for (const c of cands) {
      const sq = orect(c, d, -h, h, -h, h);
      if (areaM2(difference(f.ringPaths(sq), inner)) < 0.01) return sq;
    }
  }
  return null;
}

function largestPiece(f: RecipeEnv['ctx']['frame'], p: P64): P64 {
  const pieces = f.multi(p);
  if (pieces.length <= 1) return p;
  let best = pieces[0];
  let bestA = -1;
  for (const pc of pieces) {
    const a = areaM2(f.polygonPaths(pc));
    if (a > bestA) { bestA = a; best = pc; }
  }
  return f.polygonPaths(best);
}

/** Shrink fp by inward offsets until area ≤ target (and opening keeps it practical). */
function shrinkTo(fp: P64, target: number, minW: number): P64 {
  if (areaM2(fp) <= target) return fp;
  let lo = 0;
  let hi = 40;
  while (hi < 640 && areaM2(clean(opening(offset(fp, -hi, JoinType.Miter), minW))) > target) hi *= 2;
  let best = newPaths();
  for (let i = 0; i < 20; i++) {
    const m = (lo + hi) / 2;
    const c = clean(opening(offset(fp, -m, JoinType.Miter), minW));
    if (areaM2(c) <= target) {
      hi = m;
      best = c;
    } else lo = m;
  }
  return best;
}

export function lowriseBlockRecipe(env: RecipeEnv, maxFloors = Infinity): Concept {
  const tops = lowriseFloors(env);
  const top = env.ord.raw[Math.min(env.ord.raw.length, tops.length, maxFloors) - 1];
  if (!top) return concept(env, 'lowrise-block', 'Low-Rise Single Block', null, 'No buildable area under 23 m');
  const n = Math.min(env.ord.raw.length, tops.length, maxFloors);
  const H = tops[n - 1];
  const baseFp = clean(opening(top, env.s.minPlateWidthM));
  if (areaM2(baseFp) < 50) return concept(env, 'lowrise-block', 'Low-Rise Single Block', null, `No floor plate ≥ ${env.s.minPlateWidthM} m wide fits`);
  // permeable budget: footprint ≤ cap, and ≥ 50% of open space permeable leaves room for surface parking
  const capArea = Math.min(lowFootprintCap(env, Math.min(env.farTotal, ORD_MAX), areaM2(baseFp)), ORD_MAX / n, env.farTotal / n);
  const fp = shrinkTo(baseFp, capArea, env.s.minPlateWidthM);
  if (areaM2(fp) < 50) return concept(env, 'lowrise-block', 'Low-Rise Single Block', null, 'Open-space cap leaves no practical plate');
  let best = buildLow(env, [{ fp, floors: n, H }], 'lowrise-block', 'Low-Rise Single Block');
  // When a zoning use cap (e.g. 80 hotel rooms, 5,000 m² retail) is tighter than ORD_MAX, a full
  // capArea plate can waste a whole floor to rounding (floor(cap / A)). Try floor-matched plates.
  const uCap = useCap(env).cap;
  if (Number.isFinite(uCap) && uCap < ORD_MAX && areaM2(fp) * n > uCap) {
    const use = useOf(env.type);
    const score = (c: Concept) => {
      if (c.status !== 'ok' || !c.schedule) return -1;
      const okPark = c.schedule.parkingProvided >= c.schedule.parkingRequired ? 1 : 0;
      const uArea = c.schedule.gfaByUse[use] ?? 0;
      return okPark * 1e9 + uArea * 1e3 + c.schedule.gfaTotal;
    };
    let bestScore = score(best);
    for (let m = 1; m <= n; m++) {
      const target = Math.min(capArea, uCap / m - 0.5);
      if (target < 50 || target >= areaM2(fp) - 1) continue;
      const candFp = shrinkTo(baseFp, target, env.s.minPlateWidthM);
      if (areaM2(candFp) < 50) continue;
      const cand = buildLow(env, [{ fp: candFp, floors: n, H }], 'lowrise-block', 'Low-Rise Single Block');
      const sc = score(cand);
      if (sc > bestScore + 1) {
        best = cand;
        bestScore = sc;
      }
    }
  }
  return best;
}

export function lowriseClusterRecipe(env: RecipeEnv): Concept {
  const name = 'Low-Rise Split Cluster';
  const tops = lowriseFloors(env);
  const nFull = Math.min(env.ord.raw.length, tops.length);
  if (!nFull) return concept(env, 'lowrise-cluster', name, null, 'No buildable area under 23 m');
  // Try full height first; on tight plots fall back to blocks ≤ 9 m (4 m gap, MR 55 §48).
  const nLow = tops.filter((z) => z <= 9 + 1e-9).length;
  const tries = [nFull, ...(nLow > 0 && nLow < nFull ? [nLow] : [])];
  let lastGap = 6;
  let lastReason: string | undefined;
  for (const n of tries) {
    const c = clusterAt(env, n, tops[n - 1]);
    if (c.ok) return c.ok;
    lastGap = c.gap;
    if (c.reason) lastReason = c.reason;
  }
  return concept(env, 'lowrise-cluster', name, null, lastReason ?? `Plot too small to split into two blocks ≥ ${env.s.minPlateWidthM} m wide with a ${lastGap} m gap`);
}

function clusterAt(env: RecipeEnv, n: number, H: number): { ok: Concept | null; gap: number; reason?: string } {
  const name = 'Low-Rise Split Cluster';
  const top = env.ord.raw[n - 1];
  const gap = buildingSpacingM(H, H) + 0.1;
  const base = clean(opening(top, env.s.minPlateWidthM));
  const capArea = Math.min(lowFootprintCap(env, env.farTotal, areaM2(base)), env.farTotal / n);
  let bestC: Concept | null = null;
  let singleBlockReason: string | undefined;
  for (const ax of axes(env.ctx)) {
    const [ulo, uhi] = extent(env, base, ax.u);
    const len = uhi - ulo;
    const total = Math.min(areaM2(base), capArea) * n;
    const maxFit = Math.floor((len + gap) / (env.s.minPlateWidthM + gap));
    if (maxFit < 2) continue;
    const nStart = Math.min(maxFit, Math.max(2, Math.ceil(total / ORD_MAX)));
    for (let N = nStart; N >= 2; N--) {
      let cut = base;
      for (let i = 1; i < N; i++) {
        const uc = ulo + (len * i) / N;
        cut = difference(cut, env.ctx.frame.ringPaths(orect([0, 0], ax, uc - gap / 2, uc + gap / 2, -1e5, 1e5)));
      }
      const parts = env.ctx.frame.multi(clean(opening(cut, env.s.minPlateWidthM), 50)).map((p) => env.ctx.frame.polygonPaths(p));
      if (parts.length < 2) continue;
      const sumA = parts.reduce((s, p) => s + areaM2(p), 0);
      const scale = Math.min(1, capArea / sumA);
      const blocks: LowBlock[] = parts.map((p) => {
        const target = Math.min(areaM2(p) * scale, ORD_MAX / n);
        return { fp: shrinkTo(p, target, env.s.minPlateWidthM), floors: n, H };
      }).filter((b) => areaM2(b.fp) >= 50 && zMax(env, b.fp, 'ordinary', H, H) >= H - 1e-6); // every block must sit inside the envelope at full height
      // concave plots can leave pieces closer than the gap: keep the larger of any too-close pair
      blocks.sort((a, b) => areaM2(b.fp) - areaM2(a.fp));
      const kept: LowBlock[] = [];
      for (const b of blocks) {
        const grow = offset(b.fp, gap / 2 - 0.05, JoinType.Miter);
        if (kept.every((k) => areaM2(intersect(grow, offset(k.fp, gap / 2 - 0.05, JoinType.Miter))) < 0.01)) kept.push(b);
      }
      blocks.length = 0;
      blocks.push(...kept);
      if (blocks.length < 2) continue;
      const c = buildLow(env, blocks, 'lowrise-cluster', name, n < 8 && H <= 9 ? 'Blocks kept ≤ 9 m so a 4 m gap is enough (MR 55 §48)' : undefined);
      if (c.status === 'ok' && (!bestC || (c.schedule!.gfaTotal > (bestC.schedule?.gfaTotal ?? 0)))) bestC = c;
      else if (c.status !== 'ok' && c.reason) singleBlockReason = c.reason;
      if (blocks.length >= N) break; // full strip count fit cleanly on this axis
    }
  }
  return { ok: bestC, gap, reason: singleBlockReason };
}

// ---------------------------------------------------------------------------
// Courtyard mid-rise: a < 23 m U-shaped block whose arms (≥ 12 m) wrap a
// landscaped court opening to the road, for light and cross-ventilation
// ---------------------------------------------------------------------------
export function courtyardRecipe(env: RecipeEnv, name = 'Courtyard Mid-Rise'): Concept {
  const id: ConceptKind = 'courtyard';
  const tops = lowriseFloors(env);
  const n = Math.min(env.ord.raw.length, tops.length);
  if (!n) return concept(env, id, name, null, 'No buildable area under 23 m');
  const H = tops[n - 1];
  const minW = Math.max(12, env.s.minPlateWidthM);
  const fp0 = clean(opening(env.ord.raw[n - 1], minW));
  const fp0A = areaM2(fp0);
  if (fp0A < 300) return concept(env, id, name, null, `No plate wide enough for a courtyard with ${minW} m arms`);
  const capArea = Math.min(lowFootprintCap(env, Math.min(env.farTotal, ORD_MAX), fp0A), ORD_MAX / n, env.farTotal / n);
  // the court must be at least the facing-wall spacing wide (MR 55 §48), and never under 8 m
  const courtMin = Math.max(8, buildingSpacingM(H, H) + 0.1);
  const f = env.ctx.frame;
  const o: Vec2 = [0, 0];
  let best = null as { fp: P64; shape: 'U' | 'L' } | null;
  const outerScales = [1, 0.85, 0.72];
  if (fp0A > capArea * 2.2) {
    const s1 = Math.min(0.65, (capArea * 2.1) / fp0A);
    const s2 = Math.min(s1 * 0.75, (capArea * 1.55) / fp0A);
    if (s1 > 0.05) outerScales.push(s1);
    if (s2 > 0.05) outerScales.push(s2);
  }
  // U first (court open to the road between two arms), then an L around a corner court on tight plots
  for (const shape of ['U', 'L+', 'L-'] as const) {
    for (const ax of axes(env.ctx)) {
      for (const outerScale of outerScales) {
        const outer = outerScale === 1 ? fp0 : shrinkTo(fp0, fp0A * outerScale, minW);
        if (areaM2(outer) < 300) continue;
        const [vlo, vhi] = extent(env, outer, ax.v);
        const [ulo, uhi] = extent(env, outer, ax.u);
        // arm width a: rear bar and side arm(s) a deep; the court runs through to the road side
        const carve = (a: number): P64 | null => {
          const u0 = shape === 'L-' ? ulo - 5 : ulo + a;
          const u1 = shape === 'L+' ? uhi + 5 : uhi - a;
          if (u1 - u0 < courtMin || vhi - a - vlo < courtMin) return null;
          const court = f.ringPaths(orect(o, ax, u0, u1, vlo - 5, vhi - a));
          if (!hasSquare(clean(intersect(court, outer)), courtMin)) return null;
          const blk = largestPiece(f, clean(opening(difference(outer, court), minW), 1));
          // a real court: it takes ≥ 12% of the outer plate and the block stays one piece
          if (areaM2(blk) < 200 || areaM2(blk) > areaM2(outer) * 0.88 || f.multi(blk).length !== 1) return null;
          return blk;
        };
        // widest arms whose block still fits the footprint cap
        // a little over the minimum so the opening that checks arm width keeps the arms
        let lo = minW + 0.5;
        let hi = Math.max(lo, Math.min(uhi - ulo, vhi - vlo));
        let found = carve(lo);
        if (!found || areaM2(found) > capArea) continue;
        for (let k = 0; k < 10; k++) {
          const m = (lo + hi) / 2;
          const c = carve(m);
          if (c && areaM2(c) <= capArea) {
            found = c;
            lo = m;
          } else hi = m;
        }
        if (zMax(env, found, 'ordinary', H, H) < H - 1e-6) continue;
        if (!best || areaM2(found) > areaM2(best.fp)) best = { fp: found, shape: shape === 'U' ? 'U' : 'L' };
        break; // the largest outer plate that carves cleanly is the one to keep on this axis
      }
    }
    if (best) break;
  }
  if (!best) return concept(env, id, name, null, `Plot too narrow for a courtyard: needs ${minW} m arms around a court ≥ ${formatM(courtMin)} m`);
  return buildLow(env, [{ fp: best.fp, floors: n, H }], id, name, best.shape === 'U' ? 'U-shaped block around a landscaped court' : 'L-shaped block around a corner court (too narrow for a full U)');
}

const formatM = (v: number) => (Math.round(v * 10) / 10).toString();

// ---------------------------------------------------------------------------
// 4. Shophouse row (retail)
// ---------------------------------------------------------------------------
export function shophouseRecipe(env: RecipeEnv, unitLimit = Infinity, storeyCap = 4): Concept {
  const name = 'Shophouse Row';
  const { ctx } = env;
  if (!ctx.roadEdges.length) return concept(env, 'shophouse-row', name, null, 'Shophouses need a road frontage');
  const f = ctx.frame;
  // Storeys: up to 4, limited by the height plane at the front of the row.
  const e0 = ctx.roadEdges[0];
  const sb0 = roadSetback(e0.widthUsed);
  const frontToFar = sb0.datum === 'row' ? sb0.distanceM + e0.widthUsed : sb0.distanceM + e0.widthUsed / 2;
  const hAllowed = HEIGHT_PLANE_RATIO * frontToFar - 0.1;
  let storeys = storeyCap;
  while (storeys > 1 && SHOPHOUSE_GROUND_MIN_M + (storeys - 1) * SHOPHOUSE_UPPER_MIN_M > hAllowed) storeys--;
  const H = SHOPHOUSE_GROUND_MIN_M + (storeys - 1) * SHOPHOUSE_UPPER_MIN_M;
  const side = sideRearInsetM(H, H) + 0.05; // walls with openings: 3 m above 9 m (Ord. 54)
  const buildable = clean(difference(difference(ctx.plot, ctx.setbackCut), bufferLines(ctx.boundaryEdges.map((e) => f.line(e)), side)), 0.5);
  const prisms: Prism[] = [];
  let units = 0;
  const unitAreas: number[] = [];
  const lanes: P64[] = [];
  const courts: P64[] = [];
  let row = newPaths();
  for (const e of ctx.roadEdges) {
    const a = ctx.plotRing[e.edgeIndex];
    const b = ctx.plotRing[(e.edgeIndex + 1) % ctx.plotRing.length];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (L < SHOPHOUSE.minUnitWidthM * 2) continue;
    const u = norm([b[0] - a[0], b[1] - a[1]]);
    let v: Vec2 = [-u[1], u[0]];
    const c = centroid(ctx.plotRing);
    if (dot(v, [c[0] - a[0], c[1] - a[1]]) < 0) v = [-v[0], -v[1]];
    const ax = { u, v };
    // start at the setback line: distance from ROW line to setback line
    const sb = roadSetback(e.widthUsed);
    const start = sb.datum === 'row' ? sb.distanceM : Math.max(0, sb.distanceM - e.widthUsed / 2);
    // depth available: until buildable ends, leaving the 3 m rear space
    let depth = SHOPHOUSE.maxDepthM;
    while (depth >= 8) {
      const test = f.ringPaths(orect(a, ax, 0, L, start, start + depth + SHOPHOUSE.rearSpaceM));
      const inside = areaM2(intersect(test, buildable)) / areaM2(test);
      if (inside > 0.6) break;
      depth -= 2;
    }
    if (depth < 8) continue;
    // units of 4 m, rows ≤ 10 units / 40 m, then a break
    let s0 = 0;
    while (s0 + SHOPHOUSE.minUnitWidthM <= L) {
      const nRow = Math.min(SHOPHOUSE.maxUnitsPerRow, Math.floor((L - s0) / SHOPHOUSE.minUnitWidthM));
      if (nRow < 2) break;
      for (let i = 0; i < nRow && units < unitLimit; i++) {
        const u0 = s0 + i * SHOPHOUSE.minUnitWidthM;
        let unit = clean(intersect(f.ringPaths(orect(a, ax, u0, u0 + SHOPHOUSE.minUnitWidthM, start, start + depth)), buildable), 0.5);
        if (areaM2(unit) < 0.8 * SHOPHOUSE.minUnitWidthM * 8) continue;
        if (depth > SHOPHOUSE.lightCourtDepthM) {
          // uncovered light court between 12 and 16 m deep, ≥ 10% of the unit's ground floor, 1 m side link kept
          const courtDepth = Math.max(1.5, Math.min(4, (0.1 * areaM2(unit)) / (SHOPHOUSE.minUnitWidthM - 1)));
          const court = f.ringPaths(orect(a, ax, u0 + 1, u0 + SHOPHOUSE.minUnitWidthM, start + 12, start + 12 + courtDepth));
          courts.push(court);
          unit = clean(difference(unit, court), 0.5);
        }
        // one connected piece per unit (keep the largest)
        const pieces = f.multi(unit);
        if (pieces.length > 1) {
          pieces.sort((x, y) => areaM2(f.polygonPaths(y)) - areaM2(f.polygonPaths(x)));
          unit = f.polygonPaths(pieces[0]);
        }
        prisms.push(...prismsOf(env, unit, 0, SHOPHOUSE_GROUND_MIN_M, 1, 'retail'));
        if (storeys > 1) prisms.push(...prismsOf(env, unit, SHOPHOUSE_GROUND_MIN_M, H, storeys - 1, 'residential'));
        row = union(row, unit);
        unitAreas.push(areaM2(unit) * storeys);
        units++;
      }
      lanes.push(clean(intersect(f.ringPaths(orect(a, ax, s0, s0 + nRow * SHOPHOUSE.minUnitWidthM, start + depth, start + depth + SHOPHOUSE.rearSpaceM)), ctx.plot), 0.5));
      // row break: shophouse 4 m break, or the MR 55 §48 spacing between buildings if wider
      s0 += nRow * SHOPHOUSE.minUnitWidthM + Math.max(SHOPHOUSE.rowGapM, buildingSpacingM(H, H) + 0.1);
    }
    break; // one frontage keeps rows clear of each other
  }
  if (!units) return concept(env, 'shophouse-row', name, null, 'No straight frontage ≥ 8 m with 8 m depth after setbacks');
  const lane = lanes.reduce((s, p) => union(s, p), newPaths());
  const open = clean(difference(difference(ctx.plot, row), lane), 0.5);
  const rowGfa = areaM2(row) * storeys;
  const need = shophouseParking(units, unitAreas, rowGfa, H);
  const openM2 = ctx.plotAreaM2 - areaM2(row);
  const surf = surfaceParking(env, open, Math.min(need, Math.floor((0.47 * openM2 - areaM2(lane)) / env.s.parkingM2PerCar)));
  const perm = clean(difference(open, surf.area), 0.5);
  const site: SiteElement[] = [
    ...siteEls(env, 'rear-lane', lane),
    ...courts.flatMap((c) => siteEls(env, 'light-court', intersect(c, ctx.plot))),
    ...siteEls(env, 'surface-parking', surf.area),
    ...siteEls(env, 'permeable', perm),
  ];
  const d: Design = { buildings: [{ id: 'row', regime: 'ordinary', prisms, roofZ: H, topZ: H }], site, parking: { podium: 0, surface: surf.cars, basement: 0 } };
  const c = concept(env, 'shophouse-row', name, d, `${units} units × 4 m, ${storeys} storeys (shop + ${storeys - 1} living floor${storeys - 1 === 1 ? "" : "s"})`);
  if (c.schedule && c.schedule.parkingProvided < need && storeys > 2 && unitAreas.some((a) => a > 240)) {
    return shophouseRecipe(env, unitLimit, storeys - 1); // units ≤ 240 m² need 1 space each, not 1 per 120 m²
  }
  if (c.schedule && c.schedule.parkingProvided < need && surf.cars >= 1) {
    const perUnit = need / Math.max(1, units);
    const lim = Math.floor(surf.cars / perUnit);
    const next = Math.min(lim, units - 1);
    if (next >= 2) return shophouseRecipe(env, next, storeyCap); // fewer units so every unit has its spaces
  }
  if (c.schedule && c.schedule.parkingProvided < need) {
    return concept(env, 'shophouse-row', name, null, `Not enough open ground for 1 parking space per unit (Ord. 84(11)); ${surf.cars} of ${need} fit`);
  }
  if (c.schedule) {
    c.schedule.parkingRequired = need;
    c.schedule.accessibleBays = accessibleBays(Math.max(need, c.schedule.parkingProvided));
    if (c.schedule.parkingProvided < need) c.reason += ` · Parking short by ${need - c.schedule.parkingProvided}`;
  }
  return c;
}

/**
 * Low-rise block, falling back to a compact single-loaded plate (down to 5 m wide) when no
 * plate of the design minimum fits, so small real plots (150–400 m²) still get a building.
 * Plate width is a design assumption, not law; the checker reports it as info only.
 */
export function lowriseWithCompact(env: RecipeEnv): Concept {
  const c = lowriseBlockRecipe(env);
  if (c.status === 'ok') return c;
  const full = Math.min(env.ord.raw.length, lowriseFloors(env).length);
  // widest plate first; on a narrow road the 2:1 plane squeezes the top floors, so step storeys down too
  for (const w of [10, 8, 6, 5]) {
    if (w >= env.s.minPlateWidthM) continue;
    let k: Concept | null = null;
    for (let n = full; n >= 2 && !(k && k.status === 'ok'); n--) k = lowriseBlockRecipe({ ...env, s: { ...env.s, minPlateWidthM: w } }, n);
    if (k && k.status === 'ok') {
      const note = `Compact single-loaded block (< ${env.s.minPlateWidthM} m plate width)`;
      return { ...k, name: 'Compact Low-Rise Block', reason: [note, k.reason].filter(Boolean).join(' · ') };
    }
  }
  return c;
}

// ---------------------------------------------------------------------------
// 5. Low-rise retail block (zoning cap on business area)
// ---------------------------------------------------------------------------
export function retailBlockRecipe(env: RecipeEnv): Concept {
  let c = lowriseWithCompact(env);
  if (c.status !== 'ok' && env.s.minPlateWidthM > 12) {
    c = lowriseBlockRecipe({ ...env, s: { ...env.s, minPlateWidthM: 12 } });
    if (c.status === 'ok') c.reason = [c.reason, `Plates narrower than your ${env.s.minPlateWidthM} m retail minimum (12 m used)`].filter(Boolean).join(' · ');
  }
  return { ...c, id: 'retail-block', name: 'Low-Rise Retail Block' };
}

// ---------------------------------------------------------------------------
export function runRecipes(env: RecipeEnv): Concept[] {
  if (env.type === 'retail') return [shophouseRecipe(env), retailBlockRecipe(env), courtyardRetail(env)];
  return [towerRecipe(env), towerRecipe(env, true), lowriseWithCompact(env), clusterWithFallback(env), courtyardRecipe(env)];
}

/** Courtyard retail; on tight plots retries with 12 m arms (a design assumption, flagged — not law). */
function courtyardRetail(env: RecipeEnv): Concept {
  const c = courtyardRecipe(env, 'Courtyard Retail');
  if (c.status === 'ok' || env.s.minPlateWidthM <= 12) return c;
  const c12 = courtyardRecipe({ ...env, s: { ...env.s, minPlateWidthM: 12 } }, 'Courtyard Retail');
  if (c12.status !== 'ok') return c;
  c12.reason = [c12.reason, `Arms narrower than your ${env.s.minPlateWidthM} m retail minimum (12 m used)`].filter(Boolean).join(' · ');
  return c12;
}

/** Split cluster; on tight plots retries with 12 m plates (a design assumption, flagged — not law). */
function clusterWithFallback(env: RecipeEnv): Concept {
  const c = lowriseClusterRecipe(env);
  if (c.status === 'ok' || env.s.minPlateWidthM <= 12) return c;
  const c12 = lowriseClusterRecipe({ ...env, s: { ...env.s, minPlateWidthM: 12 } });
  if (c12.status !== 'ok') return c;
  c12.reason = [c12.reason, `Plates narrower than your ${env.s.minPlateWidthM} m minimum (12 m used)`].filter(Boolean).join(' · ');
  return c12;
}

export type { Polygon };
