/**
 * Live massing tuner. Starts from a generated concept and re-stacks its upper
 * floors for a chosen floor count and shaft slimness:
 *
 * - floors step back under the envelope (setbacks, 6 m clearance, 2:1 plane)
 *   for as long as a usable plate remains; floors beyond that are stacked on the
 *   last legal plate unchanged, so they pierce the plane exactly as a real
 *   over-height scheme would;
 * - slimness scales the full envelope plate at the first upper floor (100%)
 *   about the concept's own shaft centre down to 35%.
 *
 * Nothing here decides legality: the worker runs the independent checker on the
 * tuned design. `violations` only marks the volume to paint red in 3D.
 */
import type { MultiPolygon, Vec2 } from '../contracts/geometry';
import { TUNE_FLOORS_OVER, TUNE_SLIM_MAX, TUNE_SLIM_MIN, type Concept, type Design, type DesignBuilding, type Prism, type TuneBase, type TuneOut, type TuneParams, type TuneViolation, type Use } from '../contracts/engine';

export type { TuneBase, TuneOut, TuneParams, TuneViolation };
import { HIGHRISE_HEIGHT_M, VERY_LARGE_GFA_M2 } from '../law/numbers';
import { areaM2, clean, difference, intersect, opening, union, newPaths, type P64 } from './kernel';
import { sliceAt } from './envelope';
import { axes, concept as conceptFrom, deckOn, prismsOf, type RecipeEnv } from './recipes';

export const SLIM_MIN = TUNE_SLIM_MIN;
export const SLIM_MAX = TUNE_SLIM_MAX;
export const FLOORS_OVER = TUNE_FLOORS_OVER;

/** The full-height envelope at a floor top, memoised per (cached) envelope context: slider ticks repeat levels. */
const sliceMemo = new WeakMap<object, Map<string, P64>>();
function envAt(env: RecipeEnv, regime: DesignBuilding['regime'], z: number): P64 {
  let m = sliceMemo.get(env.ctx);
  if (!m) {
    m = new Map();
    sliceMemo.set(env.ctx, m);
  }
  const key = `${regime}|${z.toFixed(3)}`;
  let p = m.get(key);
  if (!p) {
    p = sliceAt(env.ctx, z, { regime, buildingHeightM: 300, heightPlane: true, setbacks: true });
    m.set(key, p);
  }
  return p;
}

const PODIUM_USES: ReadonlySet<Use> = new Set<Use>(['lobby', 'parking', 'plant']);
const MIN_PLATE_M2 = 100;

interface Parsed {
  b: DesignBuilding;
  podium: Prism[];
  upper: Prism[];
  upperStart: number;
  floorH: number;
  floors: number;
  use: Use;
  /** Upper plate at the first upper level, as paths. */
  plate: P64;
}

function parse(env: RecipeEnv, b: DesignBuilding): Parsed | null {
  const upper = b.prisms.filter((p) => !PODIUM_USES.has(p.use) && p.countsGfa).sort((x, y) => x.z0 - y.z0);
  if (!upper.length) return null;
  const upperStart = upper[0].z0;
  const podium = b.prisms.filter((p) => !upper.includes(p));
  const first = upper.filter((p) => Math.abs(p.z0 - upperStart) < 0.01);
  const floorH = (upper[0].z1 - upper[0].z0) / Math.max(1, upper[0].floors);
  // floors are counted per level: pieces of one plate share a level
  const levels = new Map<string, number>();
  for (const p of upper) levels.set(p.z0.toFixed(2), Math.max(levels.get(p.z0.toFixed(2)) ?? 0, p.floors));
  let floors = 0;
  for (const n of levels.values()) floors += n;
  const plate = env.ctx.frame.paths(first.map((p) => p.footprint));
  return { b, podium, upper, upperStart, floorH, floors, use: upper[0].use, plate };
}

function scaleMulti(mp: MultiPolygon, c: Vec2, k: number): MultiPolygon {
  const s = (q: Vec2): Vec2 => [c[0] + (q[0] - c[0]) * k, c[1] + (q[1] - c[1]) * k];
  return mp.map((poly) => ({ outer: poly.outer.map(s), holes: poly.holes.map((h) => h.map(s)) }));
}

function centroidOf(env: RecipeEnv, p: P64): Vec2 {
  let x = 0;
  let y = 0;
  let a = 0;
  for (const poly of env.ctx.frame.multi(p)) {
    const r = poly.outer;
    for (let i = 0; i < r.length; i++) {
      const [x0, y0] = r[i];
      const [x1, y1] = r[(i + 1) % r.length];
      const cr = x0 * y1 - x1 * y0;
      a += cr;
      x += (x0 + x1) * cr;
      y += (y0 + y1) * cr;
    }
  }
  return Math.abs(a) > 1e-9 ? [x / (3 * a), y / (3 * a)] : [0, 0];
}

/** Rear-centre of a plate: furthest from the main road, centred along it. */
function rearAnchor(env: RecipeEnv, p: P64): Vec2 {
  const ax = axes(env.ctx)[0];
  const c = centroidOf(env, p);
  if (!ax) return c;
  let vmax = -Infinity;
  for (const poly of env.ctx.frame.multi(p)) for (const q of poly.outer) vmax = Math.max(vmax, q[0] * ax.v[0] + q[1] * ax.v[1]);
  const vc = c[0] * ax.v[0] + c[1] * ax.v[1];
  return [c[0] + ax.v[0] * (vmax - vc), c[1] + ax.v[1] * (vmax - vc)];
}

/** The full envelope plate at the first upper floor (slimness 100%). */
function fullPlate(env: RecipeEnv, pb: Parsed): P64 {
  const z = pb.upperStart + pb.floorH;
  const slice = envAt(env, pb.b.regime, z);
  const podiumTop = pb.podium.length ? Math.max(...pb.podium.map((p) => p.z1)) : 0;
  const under = pb.podium.filter((p) => Math.abs(p.z1 - podiumTop) < 0.05);
  const host = under.length ? env.ctx.frame.paths(under.map((p) => p.footprint)) : slice;
  const full = clean(opening(intersect(slice, host), env.s.minPlateWidthM), 0.5);
  return areaM2(full) >= areaM2(pb.plate) ? full : clean(union(full, pb.plate), 0.5);
}

/** The plate scaled about the shaft centre to `pct` of the full plate (inside it). */
function slimPlate(env: RecipeEnv, full: P64, centre: Vec2, pct: number): P64 {
  const target = (areaM2(full) * pct) / 100;
  if (pct >= 99.5) return full;
  const mp = env.ctx.frame.multi(full);
  let lo = 0.05;
  let hi = 1;
  let best = full;
  for (let i = 0; i < 22; i++) {
    const k = (lo + hi) / 2;
    const cut = clean(intersect(env.ctx.frame.paths(scaleMulti(mp, centre, k)), full), 0.5);
    if (areaM2(cut) > target) {
      hi = k;
      best = cut;
    } else lo = k;
  }
  return clean(opening(best, env.s.minPlateWidthM), 0.5);
}

interface Stacked {
  plates: P64[];
  legalPlane: number;
}

/** Step floors back under the envelope; once no usable plate is left, keep stacking the last one. */
function stack(env: RecipeEnv, pb: Parsed, start: P64, n: number): Stacked {
  const plates: P64[] = [];
  let below = start;
  let legalPlane = 0;
  let stepping = true;
  for (let j = 0; j < n; j++) {
    const z1 = pb.upperStart + (j + 1) * pb.floorH;
    if (stepping) {
      const slice = envAt(env, pb.b.regime, z1);
      const p = areaM2(difference(below, slice)) < 0.05 ? below : clean(opening(intersect(below, slice), env.s.minPlateWidthM), 0.5);
      if (areaM2(p) >= MIN_PLATE_M2) {
        below = p;
        legalPlane = j + 1;
      } else stepping = false;
    }
    plates.push(below);
  }
  // how far the envelope alone would let this shaft climb (when n stops short of it)
  if (stepping) {
    let probe = below;
    for (let j = n; j < n + 200; j++) {
      const z1 = pb.upperStart + (j + 1) * pb.floorH;
      const slice = envAt(env, pb.b.regime, z1);
      const p = areaM2(difference(probe, slice)) < 0.05 ? probe : clean(opening(intersect(probe, slice), env.s.minPlateWidthM), 0.5);
      if (areaM2(p) < MIN_PLATE_M2) break;
      probe = p;
      legalPlane = j + 1;
    }
  }
  return { plates, legalPlane };
}

function rebuild(env: RecipeEnv, pb: Parsed, plates: P64[]): DesignBuilding {
  const prisms: Prism[] = [...pb.podium];
  let j0 = 0;
  for (let j = 1; j <= plates.length; j++) {
    if (j === plates.length || plates[j] !== plates[j0]) {
      prisms.push(...prismsOf(env, plates[j0], pb.upperStart + j0 * pb.floorH, pb.upperStart + j * pb.floorH, j - j0, pb.use));
      j0 = j;
    }
  }
  const roofZ = pb.upperStart + plates.length * pb.floorH;
  const out: DesignBuilding = { ...pb.b, prisms, roofZ, topZ: roofZ + Math.max(0, pb.b.topZ - pb.b.roofZ) };
  if (pb.b.regime === 'highrise' || roofZ >= HIGHRISE_HEIGHT_M) {
    const ax = axes(env.ctx)[0] ?? { u: [1, 0] as Vec2, v: [0, 1] as Vec2 };
    out.roofDeck = (plates.length ? deckOn(env, plates[plates.length - 1], ax) : null) ?? undefined;
  }
  return out;
}

export function tuneConcept(env: RecipeEnv, base: Concept, params: TuneParams | null): TuneOut {
  const d = base.design;
  const parsed = d ? d.buildings.map((b) => parse(env, b)) : [];
  const main = parsed.reduce<Parsed | null>((m, p) => (p && (!m || p.b.topZ > m.b.topZ) ? p : m), null);
  if (!d || !main) {
    const b0: TuneBase = { floors: 0, slimPct: 100, slimmable: false };
    return { concept: base, base: b0, params: { floors: 0, slimPct: 100 }, legalFloors: 0, changed: false, violations: [] };
  }
  const slimmable = parsed.filter(Boolean).length === 1;
  const full = fullPlate(env, main);
  const baseSlim = slimmable ? Math.max(SLIM_MIN, Math.min(SLIM_MAX, Math.round((100 * areaM2(main.plate)) / Math.max(1, areaM2(full))))) : 100;
  const tb: TuneBase = { floors: main.floors, slimPct: baseSlim, slimmable };
  const want: TuneParams = {
    floors: Math.max(1, Math.round(params?.floors ?? main.floors)),
    slimPct: slimmable ? Math.max(SLIM_MIN, Math.min(SLIM_MAX, Math.round(params?.slimPct ?? baseSlim))) : 100,
  };
  const slimChanged = slimmable && want.slimPct !== baseSlim;
  const changed = want.floors !== main.floors || slimChanged;

  // FAR (and the high-rise cap on narrow roads) bounds the total over every building
  const isHigh = d.buildings.some((b) => b.regime === 'highrise');
  const gfaCap = Math.min(env.farTotal, isHigh ? env.hrGfaCap : Infinity);
  const podiumGfa = parsed.reduce((s, p) => s + (p ? p.podium.reduce((t, q) => t + (q.countsGfa ? areaM2(env.ctx.frame.paths([q.footprint])) * q.floors : 0), 0) : 0), 0);

  // slim shafts shrink towards the rear of the plate: the 2:1 plane is highest away from the road
  const centre = rearAnchor(env, full);
  const startMain = slimChanged ? slimPlate(env, full, centre, want.slimPct) : main.plate;
  const delta = want.floors - main.floors;

  const stacks = new Map<Parsed, Stacked>();
  for (const pb of parsed) {
    if (!pb) continue;
    const n = Math.max(1, pb === main ? want.floors : pb.floors + delta);
    stacks.set(pb, stack(env, pb, pb === main ? startMain : pb.plate, n));
  }

  // legal floor count for the main building: plane, FAR and (ordinary) regime limits
  const ms = stacks.get(main)!;
  let farFloors = 0;
  {
    let acc = podiumGfa;
    for (const pb of parsed) if (pb && pb !== main) acc += stacks.get(pb)!.plates.reduce((s, p) => s + areaM2(p), 0);
    const plateM2 = (j: number) => areaM2(ms.plates[Math.min(j, ms.plates.length - 1)]);
    for (let j = 0; j < ms.legalPlane + 1; j++) {
      acc += plateM2(j);
      if (acc > gfaCap + 0.5) break;
      farFloors = j + 1;
    }
  }
  let regimeFloors = Infinity;
  if (main.b.regime === 'ordinary') {
    regimeFloors = Math.max(0, Math.floor((HIGHRISE_HEIGHT_M - 0.001 - main.upperStart) / main.floorH));
  }
  let legalFloors = Math.max(0, Math.min(ms.legalPlane, farFloors, regimeFloors));
  // the generated scheme passed the independent checker: at its own slimness it is the floor of the estimate
  if (!slimChanged) legalFloors = Math.max(legalFloors, main.floors);

  if (!changed) return { concept: base, base: tb, params: want, legalFloors, changed: false, violations: [] };

  const buildings = d.buildings.map((b) => {
    const pb = parsed.find((p) => p?.b === b);
    return pb ? rebuild(env, pb, stacks.get(pb)!.plates) : b;
  });
  const design: Design = { ...d, buildings };
  const tuned = conceptFrom(env, base.id, base.name, design, base.reason);

  // red volume: per floor, what lies outside the envelope at that floor, or the whole
  // floor once the scheme is past the FAR / ordinary-building limits
  const violations: TuneViolation[] = [];
  let acc = podiumGfa;
  for (const pb of parsed) if (pb && pb !== main) acc += stacks.get(pb)!.plates.reduce((s, p) => s + areaM2(p), 0);
  let ordinaryGfa = podiumGfa;
  for (const pb of parsed) {
    if (!pb) continue;
    const st = stacks.get(pb)!;
    for (let j = 0; j < st.plates.length; j++) {
      const z0 = pb.upperStart + j * pb.floorH;
      const z1 = z0 + pb.floorH;
      const plate = st.plates[j];
      const a = areaM2(plate);
      let whole: TuneViolation['ruleId'] | null = null;
      if (pb === main) {
        acc += a;
        if (acc > gfaCap + 0.5) whole = 'far';
      }
      if (pb.b.regime === 'ordinary') {
        ordinaryGfa += a;
        if (z1 >= HIGHRISE_HEIGHT_M || ordinaryGfa >= VERY_LARGE_GFA_M2) whole = whole ?? 'regime';
      }
      let piece: P64 = newPaths();
      let rule: TuneViolation['ruleId'] = 'height-plane';
      if (whole) {
        piece = plate;
        rule = whole;
      } else {
        const slice = envAt(env, pb.b.regime, z1);
        const out = clean(difference(plate, slice), 0.2);
        if (areaM2(out) > 0.5) piece = out;
      }
      for (const footprint of env.ctx.frame.multi(piece)) violations.push({ footprint, z0, z1, ruleId: rule });
    }
  }
  return { concept: tuned, base: tb, params: want, legalFloors, changed: true, violations };
}
