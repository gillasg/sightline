/**
 * "Use as study plot": an existing building footprint becomes the plot. BMA footprints
 * carry survey noise (near-duplicate vertices, collinear runs, either winding), so the
 * same guard the engine applies cleans it first; the result is what the engine will see.
 */
import type { Ring } from '../contracts/geometry';
import { guardPlot } from '../engine/guard';
import { Frame, JoinType, offset } from '../engine/kernel';

/** Below this the envelope after setbacks is empty for any building type. */
export const MIN_STUDY_PLOT_M2 = 80;

export interface StudyPlot {
  ok: boolean;
  ring: Ring;
  areaM2: number;
  reason?: string;
}

function areaOf(r: Ring): number {
  let a = 0;
  for (let i = 0; i < r.length; i++) {
    const p = r[i];
    const q = r[(i + 1) % r.length];
    a += p[0] * q[1] - q[0] * p[1];
  }
  return a / 2;
}

export function studyPlotFromFootprint(footprint: Ring): StudyPlot {
  const g = guardPlot(footprint);
  const areaM2 = Math.abs(areaOf(g.ring));
  if (!g.ok) return { ok: false, ring: g.ring, areaM2, reason: 'This footprint has too few distinct corners to study.' };
  if (areaM2 < MIN_STUDY_PLOT_M2) return { ok: false, ring: g.ring, areaM2, reason: `Too small to study (${Math.round(areaM2)} m²).` };
  return { ok: true, ring: g.ring, areaM2 };
}

/**
 * Expand a picked building wall footprint outward by `marginM` metres (default +5 m, a typical yard)
 * so users can test a realistic parcel around an existing building's walls.
 */
export function expandStudyPlot(ring: Ring, marginM = 5): StudyPlot {
  const f = Frame.around(ring);
  const expanded = f.multi(offset(f.ringPaths(ring), marginM, JoinType.Miter));
  if (!expanded.length) return studyPlotFromFootprint(ring);
  const largest = expanded.reduce((a, b) => (Math.abs(areaOf(b.outer)) > Math.abs(areaOf(a.outer)) ? b : a));
  return studyPlotFromFootprint(largest.outer);
}
