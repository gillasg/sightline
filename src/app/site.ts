/**
 * Site resolution facade used by the store. Delegates to src/data when the
 * baked data is available; until then it uses the preset roads with a small
 * edge→road matcher (with hysteresis so dragging never flickers).
 */
import type { Ring, Vec2 } from '../contracts/geometry';
import type { EdgeTag, Road, SiteContext } from '../contracts/site';

function distSeg(p: Vec2, a: Vec2, b: Vec2): { d: number; t: Vec2 } {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const L2 = dx * dx + dy * dy || 1;
  const s = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2));
  const L = Math.sqrt(L2);
  return { d: Math.hypot(p[0] - a[0] - s * dx, p[1] - a[1] - s * dy), t: [dx / L, dy / L] };
}

function nearest(p: Vec2, l: Vec2[]): { d: number; t: Vec2 } {
  let best = { d: Infinity, t: [1, 0] as Vec2 };
  for (let i = 0; i + 1 < l.length; i++) {
    const r = distSeg(p, l[i], l[i + 1]);
    if (r.d < best.d) best = r;
  }
  return best;
}

/** Score 0..1 for edge (a,b) fronting road r: near ROW line all along, roughly parallel. */
export function edgeRoadScore(a: Vec2, b: Vec2, r: Road): number {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (L < 0.5) return 0;
  const u: Vec2 = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
  let sum = 0;
  const N = 5;
  const half = r.rowWidth / 2;
  for (let i = 0; i <= N; i++) {
    const p: Vec2 = [a[0] + ((b[0] - a[0]) * i) / N, a[1] + ((b[1] - a[1]) * i) / N];
    const n = nearest(p, r.centreline);
    const off = Math.abs(n.d - half);
    const par = Math.abs(u[0] * n.t[0] + u[1] * n.t[1]);
    // inside the ROW also counts (plot overlapping the road gets clipped to the ROW line)
    const dScore = n.d < half ? 1 : Math.max(0, 1 - off / 3);
    const pScore = par > 0.9 ? 1 : Math.max(0, (par - 0.6) / 0.3);
    sum += dScore * pScore;
  }
  return sum / (N + 1);
}

const MATCH = 0.55;
const SWITCH_MARGIN = 0.25;

export function tagEdges(plot: Ring, roads: Road[], prev?: EdgeTag[]): EdgeTag[] {
  const out: EdgeTag[] = [];
  for (let i = 0; i < plot.length; i++) {
    const a = plot[i];
    const b = plot[(i + 1) % plot.length];
    const old = prev?.find((e) => e.edgeIndex === i);
    if (old?.manual) {
      out.push(old);
      continue;
    }
    let best: Road | null = null;
    let bs = 0;
    for (const r of roads) {
      const sc = edgeRoadScore(a, b, r);
      if (sc > bs) {
        bs = sc;
        best = r;
      }
    }
    // hysteresis: keep the previous road unless clearly beaten or gone
    if (old?.kind === 'road' && old.roadId) {
      const keep = roads.find((r) => r.id === old.roadId);
      const ks = keep ? edgeRoadScore(a, b, keep) : 0;
      if (keep && ks >= MATCH - 0.2 && !(best && best.id !== keep.id && bs > ks + SWITCH_MARGIN)) {
        out.push({ edgeIndex: i, kind: 'road', roadId: keep.id, score: ks, manual: false });
        continue;
      }
    }
    if (best && bs >= MATCH) out.push({ edgeIndex: i, kind: 'road', roadId: best.id, score: bs, manual: false });
    else out.push({ edgeIndex: i, kind: 'boundary', score: 1 - bs, manual: false });
  }
  return out;
}

/** Re-resolve a site after the plot changed, keeping roads/zone from the previous context. */
export function reresolve(plot: Ring, prev: SiteContext, allRoads: Road[]): SiteContext {
  const roads = allRoads.filter((r) => r.centreline.some((p) => plot.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 150)) || nearAny(plot, r));
  const merged = new Map<string, Road>();
  for (const r of [...prev.roads, ...roads]) merged.set(r.id, r);
  const rs = [...merged.values()];
  return { ...prev, plot, roads: rs, edges: tagEdges(plot, rs, prev.edges.length === plot.length ? prev.edges : undefined) };
}

function nearAny(plot: Ring, r: Road): boolean {
  for (const q of plot) if (nearest(q, r.centreline).d < 60) return true;
  return false;
}
