/**
 * "Connect nearest road": for a plot with no detected public road frontage, pick the closest
 * public road (a ≥ 10 m road if one is within reach, since that is what MR 33 §2 asks for a
 * high-rise) and the plot edge nearest to it. The user confirms the frontage with one click;
 * it is a manual edge tag, exactly like tapping the edge.
 */
import type { Ring, Vec2 } from '../contracts/geometry';
import type { Road } from '../contracts/site';

/** A ≥ 10 m road wins when it is within this distance of the plot. */
const WIDE_REACH_M = 100;
const MAX_REACH_M = 250;

export function distToPolyline(p: Vec2, line: Vec2[]): number {
  let best = Infinity;
  for (let i = 0; i + 1 < line.length; i++) {
    const a = line[i];
    const b = line[i + 1];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const L = dx * dx + dy * dy;
    const t = L > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L)) : 0;
    best = Math.min(best, Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy));
  }
  return best;
}

export interface RoadConnection {
  road: Road;
  edgeIndex: number;
  /** Distance from that edge's midpoint to the road's near curb, m. */
  gapM: number;
}

/** Every public road within reach, with the plot edge nearest to it; nearest first. */
export function roadCandidates(plot: Ring, roads: readonly Road[], reachM = MAX_REACH_M): RoadConnection[] {
  if (plot.length < 3) return [];
  const mids: Vec2[] = plot.map((a, i) => {
    const b = plot[(i + 1) % plot.length];
    return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  });
  const lens = plot.map((a, i) => {
    const b = plot[(i + 1) % plot.length];
    return Math.hypot(b[0] - a[0], b[1] - a[1]);
  });
  const cands: RoadConnection[] = [];
  const seen = new Set<string>();
  for (const road of roads) {
    if (seen.has(road.id) || !road.publicAccess || road.centreline.length < 2) continue;
    seen.add(road.id);
    let bestEdge = -1;
    let bestGap = Infinity;
    for (let i = 0; i < mids.length; i++) {
      if (lens[i] < 2) continue;
      const gap = Math.max(0, distToPolyline(mids[i], road.centreline) - road.rowWidth / 2);
      if (gap < bestGap) {
        bestGap = gap;
        bestEdge = i;
      }
    }
    if (bestEdge >= 0 && bestGap <= reachM) cands.push({ road, edgeIndex: bestEdge, gapM: bestGap });
  }
  return cands.sort((x, y) => x.gapM - y.gapM);
}

export function nearestRoadConnection(plot: Ring, roads: readonly Road[]): RoadConnection | null {
  const cands = roadCandidates(plot, roads);
  if (!cands.length) return null;
  const wide = cands.find((c) => c.road.rowWidth >= 10 && c.gapM <= WIDE_REACH_M);
  return wide ?? cands[0];
}
