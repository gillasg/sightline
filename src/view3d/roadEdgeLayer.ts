/**
 * The plot's road edges as the engine resolved them, drawn on the ground like a
 * site plan: crisp ink line on the plot-side ROW boundary, dashed brick line on
 * the far ROW edge (where the 2:1 height plane starts), and a dash-dot centreline
 * where the setback is measured from it (ROW < 10 m).
 */
import * as THREE from 'three';
import type { EngineResult } from '../contracts/engine';
import type { Vec2 } from '../contracts/geometry';
import type { Focus } from './frame';
import type { ViewMaterials } from './materials';

const Y = 0.09; // just above road ribbons and ground

function lineOf(pts: Vec2[], focus: Focus, mat: THREE.LineBasicMaterial | THREE.LineDashedMaterial): THREE.Line | null {
  if (pts.length < 2) return null;
  const g = new THREE.BufferGeometry().setFromPoints(pts.map((p) => new THREE.Vector3(p[0] - focus.x, Y, -(p[1] - focus.y))));
  const l = new THREE.Line(g, mat);
  if (mat instanceof THREE.LineDashedMaterial) l.computeLineDistances();
  l.renderOrder = 4;
  return l;
}

/** Keep only the part of a long road line near the plot (±radius around the focus). */
function clipNear(pts: Vec2[], focus: Focus, radius: number): Vec2[] {
  const out: Vec2[] = [];
  for (let i = 0; i < pts.length; i++) {
    const near = Math.hypot(pts[i][0] - focus.x, pts[i][1] - focus.y) < radius;
    const nb = (i > 0 && Math.hypot(pts[i - 1][0] - focus.x, pts[i - 1][1] - focus.y) < radius) || (i + 1 < pts.length && Math.hypot(pts[i + 1][0] - focus.x, pts[i + 1][1] - focus.y) < radius);
    if (near || nb) out.push(pts[i]);
  }
  return out;
}

export class RoadEdgeLayer {
  readonly group = new THREE.Group();

  constructor() {
    this.group.name = 'road-edges';
  }

  clear(): void {
    this.group.traverse((o) => {
      const l = o as THREE.Line;
      if (l.geometry) l.geometry.dispose();
    });
    this.group.clear();
  }

  rebuild(result: EngineResult | null, focus: Focus, materials: ViewMaterials): void {
    this.clear();
    if (!result) return;
    const seen = new Set<string>();
    for (const e of result.roadEdges) {
      if (seen.has(e.road.id)) continue;
      seen.add(e.road.id);
      const R = 160;
      const near = lineOf(clipNear(e.nearRow, focus, R), focus, materials.rowEdge);
      const far = lineOf(clipNear(e.farRow, focus, R), focus, materials.farRowEdge);
      // the abutting road's ROW band, a step darker than other roads
      const nr = clipNear(e.nearRow, focus, R);
      const fr = clipNear(e.farRow, focus, R);
      if (nr.length >= 2 && fr.length >= 2) {
        const ring = [...nr, ...[...fr].reverse()];
        const shape = new THREE.Shape(ring.map((p) => new THREE.Vector2(p[0] - focus.x, p[1] - focus.y)));
        const g = new THREE.ShapeGeometry(shape);
        g.rotateX(-Math.PI / 2); // shape y (north) → -z
        g.translate(0, 0.06, 0);
        const band = new THREE.Mesh(g, materials.roadAbut);
        band.receiveShadow = true;
        band.renderOrder = 1;
        this.group.add(band);
      }
      if (near) this.group.add(near);
      if (far) this.group.add(far);
      if (e.widthUsed < 10) {
        const c = lineOf(clipNear(e.road.centreline, focus, R), focus, materials.centreline);
        if (c) this.group.add(c);
      }
    }
  }

  dispose(): void {
    this.clear();
  }
}
