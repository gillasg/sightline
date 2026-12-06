/**
 * Envelope solver: floor slices for both regimes from road geometry.
 *
 * allowed(z) = plot
 *   − road setback   (buffer of the setback datum: centreline < 10 m, ROW line otherwise)
 *   − side/rear      (buffer of neighbour edges by Ord. 54–55 distance for that floor)   [ordinary]
 *   − 6 m clearance  (buffer of every boundary incl. the ROW line)                      [high-rise]
 *   − height plane   (buffer of the far ROW line by z/2; never for z ≤ 0)
 * Everything in plot-local integer mm (kernel.ts).
 */
import type { MultiPolygon, Ring, Polyline, Vec2 } from '../contracts/geometry';
import type {
  BuildingType, Cutaway, Envelope, EnvelopeSlice, Regime, ResolvedRoadEdge, Settings, WaterfallStep,
} from '../contracts/engine';
import type { Road } from '../contracts/site';
import {
  HIGHRISE_HEIGHT_M, VERY_LARGE_GFA_M2, MR33, roadSetback, sideRearInsetM, requiredOpenSpaceM2, bcOpenSpacePct,
  highriseAccessRowM,
} from '../law/numbers';
import { WATERFALL_STEPS } from '../law/rules';
import {
  Frame, newPaths, areaM2, bufferLines, clean, difference, intersect, offset, opening, union, type P64,
} from './kernel';

export interface RoadEdgeIn {
  edgeIndex: number;
  /** Same edge's index in the submitted (unguarded) plot. */
  inputEdgeIndex?: number;
  road: Road;
}

export interface EnvelopeContext {
  frame: Frame;
  plot: P64;
  plotRing: Ring;
  plotAreaM2: number;
  roadEdges: ResolvedRoadEdge[];
  boundaryEdges: Polyline[];
  farLines: Polyline[];
  /** Precomputed datum buffers keyed by purpose. */
  setbackCut: P64;
  clearanceCut: P64;
  /** Min distance from the plot to any far ROW line (height plane bites only when z/2 exceeds it). */
  farMin: number;
  /** Memo of setback-only bases per (regime, inset). */
  baseMemo: Map<string, P64>;
  farPaths: Path64Like[];
}

type Path64Like = ReturnType<Frame['line']>;

/** Clip a polyline to a box (keeps whole segments touching the box). */
function clipLine(l: Polyline, minX: number, minY: number, maxX: number, maxY: number): Polyline {
  const keep: Polyline = [];
  for (let i = 0; i + 1 < l.length; i++) {
    const a = l[i];
    const b = l[i + 1];
    const out = (a[0] < minX && b[0] < minX) || (a[0] > maxX && b[0] > maxX) || (a[1] < minY && b[1] < minY) || (a[1] > maxY && b[1] > maxY);
    if (out) {
      if (keep.length) break;
      continue;
    }
    if (!keep.length) keep.push(a);
    keep.push(b);
  }
  return keep.length >= 2 ? keep : l.slice(0, 2);
}

const ORDINARY_MAX_GFA = VERY_LARGE_GFA_M2 - 1; // "< 10,000"
/** Conservative margin on every distance rule (engine output is mm-rounded, arcs ~2 cm). */
export const SAFETY_M = 0.05;
const HIGHRISE_MAX_FLOORS = 90;

/** Offset a polyline sideways by d (positive = left of direction). Mitre-free, per-vertex average normal. */
export function offsetPolyline(line: Polyline, d: number): Polyline {
  const n = line.length;
  if (n < 2) return line.slice();
  const out: Polyline = [];
  for (let i = 0; i < n; i++) {
    const a = line[Math.max(0, i - 1)];
    const b = line[Math.min(n - 1, i + 1)];
    let dx = b[0] - a[0];
    let dy = b[1] - a[1];
    const L = Math.hypot(dx, dy) || 1;
    dx /= L;
    dy /= L;
    out.push([line[i][0] - dy * d, line[i][1] + dx * d]);
  }
  return out;
}

function distPointSeg(p: Vec2, a: Vec2, b: Vec2): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const L2 = dx * dx + dy * dy;
  const t = L2 > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2)) : 0;
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}
function segsCross(a: Vec2, b: Vec2, c: Vec2, d: Vec2): boolean {
  const o = (p: Vec2, q: Vec2, r: Vec2) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  const d1 = o(c, d, a);
  const d2 = o(c, d, b);
  const d3 = o(a, b, c);
  const d4 = o(a, b, d);
  return d1 * d2 < 0 && d3 * d4 < 0;
}
function polylineCrossesRing(l: Polyline, r: Ring): boolean {
  for (let i = 0; i + 1 < l.length; i++) for (let j = 0; j < r.length; j++) if (segsCross(l[i], l[i + 1], r[j], r[(j + 1) % r.length])) return true;
  return false;
}
export function distToPolyline(p: Vec2, l: Polyline): number {
  let d = Infinity;
  for (let i = 0; i + 1 < l.length; i++) d = Math.min(d, distPointSeg(p, l[i], l[i + 1]));
  return d;
}
function sideOf(p: Vec2, l: Polyline): number {
  // sign of cross product against the nearest segment
  let best = Infinity;
  let s = 0;
  for (let i = 0; i + 1 < l.length; i++) {
    const d = distPointSeg(p, l[i], l[i + 1]);
    if (d < best) {
      best = d;
      const a = l[i];
      const b = l[i + 1];
      s = Math.sign((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]));
    }
  }
  return s || 1;
}

export function ringCentroid(r: Ring): Vec2 {
  let x = 0;
  let y = 0;
  for (const v of r) {
    x += v[0];
    y += v[1];
  }
  return [x / r.length, y / r.length];
}

/** Build the shared context: clip plot to the current ROW, resolve datums. */
export function buildContext(plotRing: Ring, roadsIn: RoadEdgeIn[]): EnvelopeContext {
  const frame = Frame.around(plotRing);
  // Only road geometry near the plot matters (height plane reach ≤ ~200 m): clip for speed.
  const xs = plotRing.map((p) => p[0]);
  const ys = plotRing.map((p) => p[1]);
  const R = 250;
  const box = [Math.min(...xs) - R, Math.min(...ys) - R, Math.max(...xs) + R, Math.max(...ys) + R] as const;
  const roads: RoadEdgeIn[] = roadsIn.map((e) => ({ edgeIndex: e.edgeIndex, inputEdgeIndex: e.inputEdgeIndex, road: { ...e.road, centreline: clipLine(e.road.centreline, ...box) } }));
  let plot = frame.ringPaths(plotRing);
  const c = ringCentroid(plotRing);
  // Clip back to the current ROW line (never to narrower surface polygons).
  const seen = new Set<string>();
  for (const { road } of roads) {
    if (seen.has(road.id)) continue;
    seen.add(road.id);
    plot = difference(plot, bufferLines([frame.line(road.centreline)], road.rowWidth / 2));
  }
  plot = clean(plot, 0.5);
  const plotAreaM2 = areaM2(plot);
  const roadEdges: ResolvedRoadEdge[] = [];
  let setbackCut = newPaths();
  let clearanceCut = newPaths();
  const farLines: Polyline[] = [];
  const done = new Set<string>();
  for (const { edgeIndex, inputEdgeIndex, road } of roads) {
    const widthUsed = road.planned ? Math.max(road.planned.width, road.rowWidth) : road.rowWidth;
    const s = sideOf(c, road.centreline); // plot side
    const nearRow = offsetPolyline(road.centreline, (s * widthUsed) / 2);
    const farRow = offsetPolyline(road.centreline, (-s * widthUsed) / 2);
    const sb = roadSetback(widthUsed);
    const datum = sb.datum === 'centreline' ? road.centreline : nearRow;
    const radius = (sb.datum === 'centreline' ? sb.distanceM : widthUsed / 2 + sb.distanceM) + SAFETY_M;
    const clipped = road.planned ? areaM2(intersect(plot, bufferLines([frame.line(road.centreline)], widthUsed / 2))) : 0;
    roadEdges.push({ edgeIndex, inputEdgeIndex: inputEdgeIndex ?? edgeIndex, road, widthUsed, nearRow, farRow, setbackDatum: datum, setbackM: sb.distanceM, clippedM2: clipped });
    if (done.has(road.id)) continue;
    done.add(road.id);
    farLines.push(farRow);
    setbackCut = union(setbackCut, bufferLines([frame.line(road.centreline)], radius));
    clearanceCut = union(clearanceCut, bufferLines([frame.line(road.centreline)], widthUsed / 2 + MR33.clearanceM + SAFETY_M));
  }
  const roadIdx = new Set(roads.map((r) => r.edgeIndex));
  const boundaryEdges: Polyline[] = [];
  for (let i = 0; i < plotRing.length; i++) {
    if (!roadIdx.has(i)) boundaryEdges.push([plotRing[i], plotRing[(i + 1) % plotRing.length]]);
  }
  let farMin = Infinity;
  for (const l of farLines) for (const p of plotRing) farMin = Math.min(farMin, distToPolyline(p, l));
  for (const l of farLines) for (const q of l) farMin = Math.min(farMin, distToRing(q, plotRing));
  // a far line that crosses the plot (concave plots, roads cutting through) touches it: distance 0
  for (const l of farLines) if (polylineCrossesRing(l, plotRing)) farMin = 0;
  return {
    frame, plot, plotRing, plotAreaM2, roadEdges, boundaryEdges, farLines, setbackCut, clearanceCut,
    farMin: Number.isFinite(farMin) ? farMin : 1e9, baseMemo: new Map(), farPaths: farLines.map((l) => frame.line(l)),
  };
}

function distToRing(p: Vec2, r: Ring): number {
  let d = Infinity;
  for (let i = 0; i < r.length; i++) d = Math.min(d, distPointSeg(p, r[i], r[(i + 1) % r.length]));
  return d;
}

/** Floor tops (z of each floor's ceiling). */
export function floorTops(s: Settings, maxH: number, maxFloors: number): number[] {
  const out: number[] = [];
  let z = 0;
  for (let i = 0; i < maxFloors; i++) {
    z += i === 0 ? s.groundFloorM : s.upperFloorM;
    if (z > maxH + 1e-9) break;
    out.push(Math.round(z * 1000) / 1000);
  }
  return out;
}

export interface SliceOpts {
  regime: Regime;
  buildingHeightM: number;
  heightPlane: boolean;
  setbacks: boolean;
  /** Fine-grained toggles for What-If mode (default: follow `setbacks`). */
  roadSetback?: boolean;
  sideRear?: boolean;
  clearance?: boolean;
}

/** Allowed area for the floor band whose top is zTop. */
export function sliceAt(ctx: EnvelopeContext, zTop: number, o: SliceOpts): P64 {
  const f = ctx.frame;
  let a = ctx.plot;
  const doRoad = o.roadSetback ?? o.setbacks;
  const doSide = o.sideRear ?? o.setbacks;
  const doClear = o.clearance ?? o.setbacks;
  if (doRoad || (o.regime === 'ordinary' ? doSide : doClear)) {
    const inset = o.regime === 'ordinary' ? (doSide ? sideRearInsetM(zTop, o.buildingHeightM) : 0) : -1;
    const key = `${o.regime}|${inset}|${doRoad ? 1 : 0}|${doSide ? 1 : 0}|${doClear ? 1 : 0}`;
    let base = ctx.baseMemo.get(key);
    if (!base) {
      base = doRoad ? difference(a, ctx.setbackCut) : a;
      if (o.regime === 'ordinary') {
        if (doSide) base = difference(base, bufferLines(ctx.boundaryEdges.map((e) => f.line(e)), inset + SAFETY_M));
      } else if (doClear) {
        base = difference(base, offsetInsetAll(ctx));
      }
      base = clean(base);
      ctx.baseMemo.set(key, base);
    }
    a = base;
  }
  if (o.heightPlane && zTop > 0 && ctx.farLines.length && zTop / 2 + SAFETY_M > ctx.farMin) {
    // ceiling = 2 × distance to far ROW line → keep points with distance ≥ z/2
    a = clean(difference(a, bufferLines(ctx.farPaths, zTop / 2 + SAFETY_M)));
  }
  return a;
}

const insetCache = new WeakMap<EnvelopeContext, P64>();
function offsetInsetAll(ctx: EnvelopeContext): P64 {
  let v = insetCache.get(ctx);
  if (!v) {
    // 6 m from every boundary (ROW line included) and from the planned ROW line.
    const band = difference(ctx.plot, offset(ctx.plot, -(MR33.clearanceM + SAFETY_M)));
    v = union(band, ctx.clearanceCut);
    insetCache.set(ctx, v);
  }
  return v;
}

export interface EnvelopeOut {
  envelope: Envelope;
  /** Raw (pre footprint-cap) slices as P64, for cutaways and recipes. */
  raw: P64[];
  tops: number[];
  footprintCapM2: number;
}

/**
 * Exact maximum footprint cap c* satisfying open-space rules (OSR + building-control) for a stack
 * of floor areas capped at `maxGfa`. Because allowedCap(c) is continuous and non-increasing in c,
 * bisection finds the unique fixed point and guarantees GFA is monotonically non-decreasing in
 * `maxGfa`, `plotM2`, and every floor area (never collapses to 0 when FAR is lifted).
 */
function solveFootprintCap(
  t: BuildingType,
  plotM2: number,
  areas: number[],
  maxGfa: number,
  useOsr: boolean,
  useBc: boolean,
): number {
  if (!useOsr && !useBc) return plotM2;
  const upper = useBc ? Math.max(0, plotM2 * (1 - bcOpenSpacePct(t) / 100)) : plotM2;
  if (!useOsr || !areas.length) return upper;
  const largest = areas[0];
  const allowedAt = (c: number) => {
    let g = 0;
    for (let i = 0; i < areas.length; i++) g += Math.min(areas[i], c);
    g = Math.min(g, maxGfa);
    const req = requiredOpenSpaceM2(t, plotM2, g, Math.min(largest, c), 4);
    const need = Math.max(req.osr, useBc ? Math.max(req.bcLand, req.bcFloor) : 0);
    return Math.max(0, plotM2 - need);
  };
  if (upper <= allowedAt(upper)) return upper;
  let lo = 0;
  let hi = upper;
  for (let it = 0; it < 30; it++) {
    const mid = (lo + hi) / 2;
    if (mid <= allowedAt(mid)) lo = mid;
    else hi = mid;
  }
  return lo;
}

/** Largest t ≥ 0 inset of `fp` so that permeable ≥ 50% of open space with a 6 m fire ring (#36 provided). */
export function fireRoadBalance(ctx: EnvelopeContext, fp: P64): { fp: P64; t: number } {
  const ok = (cand: P64) => {
    const A = areaM2(cand);
    if (A <= 0) return true;
    const ring = areaM2(difference(intersect(offset(cand, MR33.fireRoadM), ctx.plot), cand));
    const open = ctx.plotAreaM2 - A;
    return open - ring >= 0.505 * open;
  };
  if (ok(fp)) return { fp, t: 0 };
  let lo = 0;
  let hi = 30;
  for (let i = 0; i < 22; i++) {
    const mid = (lo + hi) / 2;
    if (ok(offset(fp, -mid))) hi = mid;
    else lo = mid;
  }
  return { fp: clean(offset(fp, -hi)), t: hi };
}

export function solveRegime(
  ctx: EnvelopeContext,
  regime: Regime,
  t: BuildingType,
  s: Settings,
  farTotal: number,
  access: { allowed: boolean; reason?: string },
  off: Set<string>,
  /** Extra regime GFA ceiling (high-rise on a 10–18 m road: 30,000 m², MR 33 §2). */
  gfaCap = Infinity,
): EnvelopeOut {
  const limit = Math.min(farTotal, gfaCap);
  const maxGfa = regime === 'ordinary' ? Math.min(limit, ORDINARY_MAX_GFA) : limit;
  const f = ctx.frame;
  const hp = !off.has('height-plane');
  const doRoad = !off.has('road-setback');
  const doSide = !off.has('side-rear');
  const doClear = !off.has('highrise-clearance');
  const tops =
    regime === 'ordinary'
      ? floorTops(s, HIGHRISE_HEIGHT_M - 0.001, 40)
      : floorTops(s, 400, HIGHRISE_MAX_FLOORS);
  const H = tops.length ? tops[tops.length - 1] : 0;
  const raw: P64[] = [];
  for (const z of tops) {
    const a = sliceAt(ctx, z, { regime, buildingHeightM: H, heightPlane: hp, setbacks: true, roadSetback: doRoad, sideRear: doSide, clearance: doClear });
    if (areaM2(a) < 1) break;
    raw.push(a);
  }
  // High-rise: the fire-road ring must leave 50% permeable → shrink ground footprint.
  let groundFp = raw[0] ?? newPaths();
  let fireT = 0;
  if (regime === 'highrise' && raw.length && !off.has('fire-road') && !off.has('permeable')) {
    const r = fireRoadBalance(ctx, groundFp);
    groundFp = r.fp;
    fireT = r.t;
  }
  const floorSlices: P64[] = [];
  const floorAreas: number[] = [];
  for (let i = 0; i < raw.length; i++) {
    const area = regime === 'highrise' ? clean(intersect(raw[i], groundFp)) : raw[i];
    const aM = areaM2(area);
    if (aM < 1) break;
    floorSlices.push(area);
    floorAreas.push(aM);
  }
  const useOsr = !off.has('osr');
  const useBc = !off.has('open-space-bc');
  const cap = solveFootprintCap(t, ctx.plotAreaM2, floorAreas, maxGfa, useOsr, useBc);
  const slices: EnvelopeSlice[] = [];
  const pracAreas: number[] = [];
  let legal = 0;
  let practical = 0;
  const minW = off.has('plate-width') ? 0 : s.minPlateWidthM;
  for (let i = 0; i < floorSlices.length; i++) {
    const area = floorSlices[i];
    const aM = floorAreas[i];
    const remLegal = maxGfa - legal;
    const remPrac = maxGfa - practical;
    if (remLegal <= 0.5 && remPrac <= 0.5) break;
    const prac = minW > 0 ? clean(opening(area, minW)) : area;
    const pM = Math.min(areaM2(prac), aM);
    pracAreas.push(pM);
    if (remLegal > 0.5) {
      legal += Math.min(Math.min(aM, cap), remLegal);
      slices.push({
        z0: i === 0 ? 0 : tops[i - 1],
        z1: tops[i],
        area: f.multi(area),
        areaM2: aM,
        practical: f.multi(prac),
        practicalM2: pM,
        plateWidthM: plateWidth(area),
      });
    }
    if (remPrac > 0.5) {
      practical += Math.min(Math.min(pM, cap), remPrac);
    }
  }
  // If OSR bound the legal cap below the BC cap and practical GFA hasn't hit maxGfa, solve the
  // practical-only OSR fixed point so unbuildable sliver floors never penalise practical yield.
  const upperCap = useBc ? Math.max(0, ctx.plotAreaM2 * (1 - bcOpenSpacePct(t) / 100)) : ctx.plotAreaM2;
  if (useOsr && cap < upperCap - 1e-6 && maxGfa - practical > 0.5) {
    const capPrac = solveFootprintCap(t, ctx.plotAreaM2, pracAreas, maxGfa, useOsr, useBc);
    if (capPrac > cap + 1e-6) {
      let pTotal = 0;
      for (let i = 0; i < pracAreas.length; i++) {
        const rem = maxGfa - pTotal;
        if (rem <= 0.5) break;
        pTotal += Math.min(Math.min(pracAreas[i], capPrac), rem);
      }
      practical = Math.max(practical, pTotal);
    }
  }
  practical = Math.min(practical, legal);
  if (!access.allowed) {
    legal = 0;
    practical = 0;
  }
  // legal height ceiling: top of the highest floor the shape rules still allow (independent of the FAR cap)
  const ceiling = floorAreas.length ? tops[floorAreas.length - 1] : 0;
  // the taller volume the shape rules still allow once FAR has stopped the full-plate stack:
  // a few outlines up to the ceiling, drawn as a whisper-light wireframe
  const capOutlines: { z: number; area: MultiPolygon }[] = [];
  if (access.allowed && slices.length && regime === 'highrise') {
    const from = slices.length;
    let to = from;
    for (let i = from; i < raw.length; i++) {
      if (areaM2(intersect(raw[i], groundFp)) >= 1) to = i + 1;
      else break;
    }
    const n = to - from;
    if (n > 0) {
      const step = Math.max(1, Math.ceil(n / 10));
      for (let i = from; i < to; i += step) capOutlines.push({ z: tops[i], area: f.multi(clean(intersect(raw[i], groundFp), 0.5)) });
      const last = to - 1;
      if ((last - from) % step !== 0) capOutlines.push({ z: tops[last], area: f.multi(clean(intersect(raw[last], groundFp), 0.5)) });
    }
  }
  const waterfall = buildWaterfall(ctx, regime, t, s, farTotal, cap, raw, tops, groundFp, legal, practical, access.allowed, fireT);
  return {
    envelope: {
      regime,
      allowed: access.allowed,
      reason: access.reason,
      footprint: f.multi(regime === 'highrise' ? groundFp : raw[0] ?? newPaths()),
      footprintCapM2: cap,
      slices,
      heightCapM: access.allowed ? ceiling : 0,
      fullAtM: slices.length ? slices[slices.length - 1].z1 : 0,
      maxGfaLegal: legal,
      maxGfaPractical: practical,
      floors: slices.length,
      waterfall,
      capOutlines,
    },
    raw,
    tops,
    footprintCapM2: cap,
  };
}

/** 2 × max inscribed radius, by bisection on inward offsets. */
export function plateWidth(p: P64): number {
  if (!p.length) return 0;
  let lo = 0;
  let hi = 60;
  for (let i = 0; i < 14; i++) {
    const mid = (lo + hi) / 2;
    if (areaM2(offset(p, -mid)) > 0.01) lo = mid;
    else hi = mid;
  }
  return 2 * lo;
}

function buildWaterfall(
  ctx: EnvelopeContext, regime: Regime, _t: BuildingType, _s: Settings, farTotal: number, cap: number,
  raw: P64[], tops: number[], groundFp: P64, legal: number, practical: number, allowed: boolean, fireT: number,
): WaterfallStep[] {
  const n = Math.max(raw.length, 1);
  const nPossible = regime === 'ordinary' ? tops.length : Math.max(n, 1);
  const open = Math.min(farTotal, cap * nPossible);
  const permCap = regime === 'highrise' && fireT > 0 ? Math.min(cap, areaM2(groundFp)) : cap;
  const perm = Math.min(open, permCap * nPossible);
  // setbacks only (no height plane)
  let sbOnly = 0;
  for (let i = 0; i < nPossible; i++) {
    const z = tops[i] ?? tops[tops.length - 1] ?? 0;
    let a = sliceAt(ctx, z, { regime, buildingHeightM: tops[tops.length - 1] ?? 0, heightPlane: false, setbacks: true });
    if (regime === 'highrise') a = intersect(a, groundFp.length ? groundFp : a);
    sbOnly += Math.min(areaM2(a), permCap);
  }
  const setb = Math.min(perm, sbOnly);
  let hpv = 0;
  for (let i = 0; i < raw.length; i++) hpv += Math.min(areaM2(regime === 'highrise' ? intersect(raw[i], groundFp) : raw[i]), permCap);
  const hpStep = Math.min(setb, hpv);
  const regimeStep = allowed ? Math.min(hpStep, legal || hpStep) : 0;
  const plate = allowed ? Math.min(regimeStep, practical) : 0;
  const vals = [farTotal, open, perm, setb, hpStep, regimeStep, plate];
  const rules: Record<string, WaterfallStep['rules']> = {
    'far-cap': ['far', 'far-bonus-rain'],
    'open-space': ['osr', 'open-space-bc'],
    'permeable-fireroad': ['permeable', 'fire-road'],
    setbacks: ['road-setback', 'side-rear', 'highrise-clearance', 'planned-road'],
    'height-plane': ['height-plane'],
    'highrise-rules': ['regime', 'highrise-access'],
    'plate-width': ['plate-width', 'roof-deck'],
  };
  let maxDrop = -1;
  let bindIdx = 0;
  const steps = WATERFALL_STEPS.map((st, i) => {
    const after = Math.max(0, i === 0 ? vals[0] : Math.min(vals[i], vals[i - 1]));
    const prev = i === 0 ? after : Math.max(0, Math.min(vals[i - 1], i > 1 ? vals[i - 2] : vals[0]));
    const delta = i === 0 ? 0 : after - prev;
    if (i > 0 && i < 6 && -delta > maxDrop) {
      maxDrop = -delta;
      bindIdx = i;
    }
    return { id: st.id, label: st.label, gfaAfter: after, delta, binding: false, rules: rules[st.id] };
  });
  // monotone clean-up
  for (let i = 1; i < steps.length; i++) {
    steps[i].gfaAfter = Math.min(steps[i].gfaAfter, steps[i - 1].gfaAfter);
    steps[i].delta = steps[i].gfaAfter - steps[i - 1].gfaAfter;
  }
  if (maxDrop > 0.5) steps[bindIdx].binding = true;
  return steps;
}

export function accessCheck(ctx: EnvelopeContext, farTotal: number): { allowed: boolean; reason?: string } {
  const need = highriseAccessRowM(farTotal);
  if (!ctx.roadEdges.length) return { allowed: false, reason: 'No public road frontage: high-rise not allowed (MR 33 §2)' };
  // Frontage per road = total length of plot edges on that road (curved frontages are many short edges).
  const byRoad = new Map<string, { road: Road; len: number }>();
  for (const e of ctx.roadEdges) {
    const cur = byRoad.get(e.road.id) ?? { road: e.road, len: 0 };
    cur.len += edgeFrontage(ctx, e.edgeIndex);
    byRoad.set(e.road.id, cur);
  }
  let why = '';
  for (const { road, len } of byRoad.values()) {
    if (road.rowWidth < need) why ||= `${road.name} ROW ${road.rowWidth.toFixed(1)} m < ${need} m`;
    else if (len < MR33.accessFrontageM) why ||= `frontage on ${road.name} ${len.toFixed(1)} m < 12 m`;
    else if (!road.publicAccess) why ||= `${road.name} is not confirmed open to the public`;
    else if (road.continuity10m === 'no') why ||= `${road.name} does not stay ≥ 10 m to the next road`;
    else return { allowed: true };
  }
  return { allowed: false, reason: `High-rise not allowed: ${why} (MR 33 §2)` };
}

/** Frontage length per road id (sum of tagged edges). */
export function frontageByRoad(ctx: EnvelopeContext): Map<string, number> {
  const m = new Map<string, number>();
  for (const e of ctx.roadEdges) m.set(e.road.id, (m.get(e.road.id) ?? 0) + edgeFrontage(ctx, e.edgeIndex));
  return m;
}

export function edgeFrontage(ctx: EnvelopeContext, i: number): number {
  const r = ctx.plotRing;
  const a = r[i];
  const b = r[(i + 1) % r.length];
  return Math.hypot(b[0] - a[0], b[1] - a[1]);
}

/** Red cutaways for the main rules, for a given regime's tops. */
export function cutaways(ctx: EnvelopeContext, regime: Regime, tops: number[], H: number): Cutaway[] {
  const f = ctx.frame;
  const out: Cutaway[] = [];
  const zTop = tops.length ? tops[tops.length - 1] : 0;
  const band = (area: P64, z0: number, z1: number) => ({ z0, z1, area: f.multi(area) });
  const sb = clean(intersect(ctx.plot, ctx.setbackCut));
  if (areaM2(sb) > 0.5) {
    const e = ctx.roadEdges[0];
    out.push({ ruleId: 'road-setback', label: `Road setback ${e ? e.setbackM.toFixed(1) : ''} m · Ord. 50`, bands: [band(sb, 0, zTop)], costM2: areaM2(sb) * tops.length });
  }
  if (regime === 'ordinary') {
    const bands = [];
    let cost = 0;
    let z0 = 0;
    for (const z of tops) {
      const d = sideRearInsetM(z, H);
      const cut = clean(intersect(ctx.plot, bufferLines(ctx.boundaryEdges.map((e) => f.line(e)), d)));
      bands.push(band(cut, z0, z));
      cost += areaM2(cut);
      z0 = z;
    }
    out.push({ ruleId: 'side-rear', label: 'Side / rear 2–3 m · Ord. 54–55', bands, costM2: cost });
  } else {
    const cut = clean(intersect(ctx.plot, offsetInsetAll(ctx)));
    out.push({ ruleId: 'highrise-clearance', label: '6 m fire clearance · MR 33 §4', bands: [band(cut, -6, zTop)], costM2: areaM2(cut) * tops.length });
  }
  const hpBands = [];
  let hpCost = 0;
  let z0 = 0;
  for (const z of tops) {
    const cut = clean(intersect(ctx.plot, bufferLines(ctx.farLines.map((l) => f.line(l)), z / 2)));
    if (areaM2(cut) > 0.5) {
      hpBands.push(band(cut, z0, z));
      hpCost += areaM2(cut);
    }
    z0 = z;
  }
  if (hpBands.length) out.push({ ruleId: 'height-plane', label: 'Height plane 2:1 · Ord. 49', bands: hpBands, costM2: hpCost });
  return out;
}

export type { MultiPolygon };
