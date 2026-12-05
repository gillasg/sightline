/**
 * Geometry kernel: Clipper2 on integer millimetres in a plot-local frame.
 *
 * WORLD metres → subtract the frame origin (plot centroid) → × 1000 → round.
 * At Y.10 scale local coordinates stay within ~±1e6 mm, so Clipper's cross
 * products (~1e12) are exact in float64. Never feed raw UTM to Clipper.
 */
import {
  Clipper,
  Clipper64,
  ClipperOffset,
  ClipType,
  EndType,
  FillRule,
  JoinType,
  PolyTree64,
  type Path64,
  type Paths64,
  type PolyPath64,
} from '@countertype/clipper2-ts';

const newPaths = (): Paths64 => [] as unknown as Paths64;
import type { MultiPolygon, Polygon, Polyline, Ring, Vec2 } from '../contracts/geometry';

export const SCALE = 1000; // mm

export type P64 = Paths64;

export class Frame {
  constructor(public readonly ox: number, public readonly oy: number) {}

  static around(ring: Ring): Frame {
    let sx = 0;
    let sy = 0;
    for (const [x, y] of ring) {
      sx += x;
      sy += y;
    }
    const n = Math.max(1, ring.length);
    // Round the origin to whole metres so results are stable under tiny drags.
    return new Frame(Math.round(sx / n), Math.round(sy / n));
  }

  pt(v: Vec2): { x: number; y: number } {
    return { x: Math.round((v[0] - this.ox) * SCALE), y: Math.round((v[1] - this.oy) * SCALE) };
  }

  ring(r: Ring): Path64 {
    return r.map((v) => this.pt(v)) as Path64;
  }

  line(l: Polyline): Path64 {
    return l.map((v) => this.pt(v)) as Path64;
  }

  /** MultiPolygon → Paths64 (outer CCW, holes CW; NonZero semantics). */
  paths(mp: MultiPolygon): P64 {
    const out = newPaths();
    for (const p of mp) {
      out.push(orient(this.ring(p.outer), true));
      for (const h of p.holes) out.push(orient(this.ring(h), false));
    }
    return out;
  }

  polygonPaths(p: Polygon): P64 {
    return this.paths([p]);
  }

  ringPaths(r: Ring): P64 {
    const out = newPaths();
    out.push(orient(this.ring(r), true));
    return out;
  }

  v(p: { x: number; y: number }): Vec2 {
    return [p.x / SCALE + this.ox, p.y / SCALE + this.oy];
  }

  /** Paths64 → MultiPolygon with proper hole nesting (via PolyTree). */
  multi(paths: P64): MultiPolygon {
    if (paths.length === 0) return [];
    const c = new Clipper64();
    c.addSubject(paths);
    const tree = new PolyTree64();
    c.execute(ClipType.Union, FillRule.NonZero, tree);
    const out: MultiPolygon = [];
    const walk = (node: PolyPath64) => {
      for (let i = 0; i < node.count; i++) {
        const outer = node.child(i);
        if (!outer.polygon || outer.polygon.length < 3) continue;
        const outerRing = this.toRing(outer.polygon, true);
        if (outerRing.length < 3) continue;
        const poly: Polygon = { outer: outerRing, holes: [] };
        for (let j = 0; j < outer.count; j++) {
          const hole = outer.child(j);
          if (hole.polygon && hole.polygon.length >= 3) {
            const holeRing = this.toRing(hole.polygon, false);
            if (holeRing.length >= 3) poly.holes.push(holeRing);
          }
          walk(hole); // islands inside holes
        }
        out.push(poly);
      }
    };
    walk(tree);
    return out;
  }

  private toRing(p: Path64, ccw: boolean): Ring {
    const o = orient(p, ccw);
    const ring: Ring = [];
    // Boolean/offset ops can leave sub-millimetre duplicate vertices (Clipper
    // works at 1 mm). A 0.1–1 mm edge has no meaning at building scale, but the
    // checker's 3 m fire-road offset samples one perpendicular per edge, so such
    // an artefact can produce a sample inside the footprint. Merge anything
    // closer than 1 cm; a real building corner is never that tight.
    const eps = 0.01;
    for (const q of o) {
      const v = this.v(q);
      const last = ring[ring.length - 1];
      if (last && Math.hypot(v[0] - last[0], v[1] - last[1]) < eps) continue;
      ring.push(v);
    }
    while (ring.length > 1 && Math.hypot(ring[0][0] - ring[ring.length - 1][0], ring[0][1] - ring[ring.length - 1][1]) < eps) {
      ring.pop();
    }
    return ring;
  }
}

export function orient(p: Path64, ccw: boolean): Path64 {
  const pos = Clipper.area(p) > 0;
  return pos === ccw ? p : (Clipper.reversePath(p) as Path64);
}

function exec(ct: ClipType, a: P64, b: P64): P64 {
  const c = new Clipper64();
  c.addSubject(a);
  if (b.length) c.addClip(b);
  const out = newPaths();
  c.execute(ct, FillRule.NonZero, out);
  return out;
}

export const union = (a: P64, b: P64 = newPaths()): P64 => exec(ClipType.Union, a, b);
export const intersect = (a: P64, b: P64): P64 => (a.length && b.length ? exec(ClipType.Intersection, a, b) : newPaths());
export const difference = (a: P64, b: P64): P64 => (!a.length ? newPaths() : !b.length ? a : exec(ClipType.Difference, a, b));

/** Offset closed polygons by delta metres (negative = inset). Miter joins keep corners square. */
export function offset(paths: P64, deltaM: number, join: JoinType = JoinType.Miter): P64 {
  if (!paths.length) return newPaths();
  if (deltaM === 0) return paths;
  const co = new ClipperOffset(4, 20);
  co.addPaths(paths, join, EndType.Polygon);
  const out = newPaths();
  co.execute(deltaM * SCALE, out);
  return out;
}

/** Buffer open polylines by radius metres (round caps/joins: exact distance field). */
export function bufferLines(lines: Path64[], radiusM: number, cap: EndType = EndType.Round): P64 {
  if (!lines.length || radiusM <= 0) return newPaths();
  const co = new ClipperOffset(4, 0.02 * SCALE);
  const ps = newPaths();
  for (const l of lines) if (l.length >= 2) ps.push(l);
  co.addPaths(ps, JoinType.Round, cap);
  const out = newPaths();
  co.execute(radiusM * SCALE, out);
  return out;
}

/** Area in m². */
export function areaM2(paths: P64): number {
  return Clipper.areaPaths(paths) / (SCALE * SCALE);
}

/** Morphological opening: shrink by w/2 then grow by w/2 (parts narrower than w vanish). */
export function opening(paths: P64, widthM: number): P64 {
  if (widthM <= 0) return paths;
  // mitred joins keep plate corners square (round joins fillet every corner);
  // clip back to the input so acute mitres can't grow past it
  return intersect(offset(offset(paths, -widthM / 2, JoinType.Miter), widthM / 2, JoinType.Miter), paths);
}

/** Morphological closing: grow by w/2 then shrink back (fills concave slots < w). */
export function closing(paths: P64, widthM: number): P64 {
  if (widthM <= 0 || !paths.length) return paths;
  // Round joins model a physical turning circle: they reliably bridge a narrow
  // notch, where a mitred dilation can double back along the slot walls.
  return offset(offset(paths, widthM / 2, JoinType.Round), -widthM / 2, JoinType.Round);
}

/** Remove specks below minAreaM2 (numerical slivers). */
export function clean(paths: P64, minAreaM2 = 0.05): P64 {
  const out = newPaths();
  const t = minAreaM2 * SCALE * SCALE;
  for (const p of paths) if (Math.abs(Clipper.area(p)) >= t) out.push(p);
  return out;
}

export { JoinType, EndType };
export type { Paths64 };
export { newPaths };
