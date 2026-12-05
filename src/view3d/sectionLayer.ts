/**
 * The live section cut A–A′, drawn on the site like a plan section mark: a thin
 * dash-dot line across road and plot, end bars with view arrows, a faint
 * vertical outline of the cut plane and the 2:1 sightline ray inside it.
 * Mirrors the 2D section in the panel (same cut, same ray).
 */
import * as THREE from 'three';
import type { Vec2 } from '../contracts/geometry';
import type { Focus } from './frame';
import { COLORS } from './materials';

export interface SectionCut3D {
  /** Ground endpoints of the cut line (WORLD metres): A on the road side, A′ beyond the plot. */
  a: Vec2;
  b: Vec2;
  /** Unit vector of the viewing direction (perpendicular to the cut). */
  view: Vec2;
  /** Plot extent along the cut (WORLD). */
  plotA: Vec2;
  plotB: Vec2;
  /** Top of the drawn plane outline, metres. */
  topZ: number;
  /** 2:1 ray: starts on the far ROW line at z = 0 and rises 2 m per metre towards plotB. */
  rayFrom: Vec2;
}

const Y = 0.14;

export class SectionLayer {
  readonly group = new THREE.Group();
  private readonly line = new THREE.LineDashedMaterial({ color: COLORS.fail, dashSize: 2.4, gapSize: 0.7 });
  private readonly bar = new THREE.LineBasicMaterial({ color: COLORS.ink });
  private readonly arrow = new THREE.MeshBasicMaterial({ color: COLORS.ink, side: THREE.DoubleSide });
  private readonly plane = new THREE.LineDashedMaterial({ color: COLORS.ink2, dashSize: 1.2, gapSize: 1.0, transparent: true, opacity: 0.55 });
  private readonly planeFill = new THREE.MeshBasicMaterial({ color: COLORS.ink, transparent: true, opacity: 0.035, depthWrite: false, side: THREE.DoubleSide });
  private readonly ray = new THREE.LineBasicMaterial({ color: COLORS.fail });
  /** Label anchors for the overlay (A at a, A′ at b). */
  anchors: { a: THREE.Vector3; b: THREE.Vector3 } | null = null;

  constructor() {
    this.group.name = 'section-cut';
    this.group.renderOrder = 0;
  }

  private clear(): void {
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
    });
    this.group.clear();
    this.anchors = null;
  }

  rebuild(cut: SectionCut3D | null, focus: Focus): void {
    this.clear();
    if (!cut) return;
    const P = (p: Vec2, z = Y) => new THREE.Vector3(p[0] - focus.x, z, -(p[1] - focus.y));
    // all orders < 6: the cut and the 2:1 ray draw before a focused carve's depth pre-pass, so it never hides them
    const add = (pts: THREE.Vector3[], mat: THREE.LineBasicMaterial | THREE.LineDashedMaterial, order = 5) => {
      const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), mat);
      if (mat instanceof THREE.LineDashedMaterial) l.computeLineDistances();
      l.renderOrder = order;
      this.group.add(l);
    };
    add([P(cut.a), P(cut.b)], this.line);
    // end bars (3 m) and view arrows
    const d: Vec2 = [cut.b[0] - cut.a[0], cut.b[1] - cut.a[1]];
    const L = Math.hypot(d[0], d[1]) || 1;
    const u: Vec2 = [d[0] / L, d[1] / L];
    for (const end of [cut.a, cut.b]) {
      add([P(end), P([end[0] + cut.view[0] * 3, end[1] + cut.view[1] * 3])], this.bar);
      const tip: Vec2 = [end[0] + cut.view[0] * 3, end[1] + cut.view[1] * 3];
      const back: Vec2 = [tip[0] - cut.view[0] * 1.6, tip[1] - cut.view[1] * 1.6];
      const s = end === cut.a ? 1 : -1;
      const side: Vec2 = [back[0] + u[0] * 1.1 * s, back[1] + u[1] * 1.1 * s];
      const g = new THREE.BufferGeometry().setFromPoints([P(tip), P(back), P(side)]);
      const m = new THREE.Mesh(g, this.arrow);
      m.renderOrder = 5;
      this.group.add(m);
    }
    // the cut plane over the plot, and the 2:1 ray inside it
    const z = Math.max(6, cut.topZ);
    const quad = [P(cut.plotA, 0), P(cut.plotB, 0), P(cut.plotB, z), P(cut.plotA, z)];
    add([...quad, quad[0]], this.plane, 4);
    const fill = new THREE.BufferGeometry().setFromPoints([quad[0], quad[1], quad[2], quad[0], quad[2], quad[3]]);
    const fm = new THREE.Mesh(fill, this.planeFill);
    fm.renderOrder = 4;
    this.group.add(fm);
    const runTo = Math.hypot(cut.plotB[0] - cut.rayFrom[0], cut.plotB[1] - cut.rayFrom[1]);
    const run = Math.min(runTo, z / 2);
    const ru: Vec2 = [(cut.plotB[0] - cut.rayFrom[0]) / (runTo || 1), (cut.plotB[1] - cut.rayFrom[1]) / (runTo || 1)];
    add([P(cut.rayFrom, Y), P([cut.rayFrom[0] + ru[0] * run, cut.rayFrom[1] + ru[1] * run], 2 * run)], this.ray, 5);
    this.anchors = { a: P([cut.a[0] - u[0] * 2, cut.a[1] - u[1] * 2], 0.5), b: P([cut.b[0] + u[0] * 2, cut.b[1] + u[1] * 2], 0.5) };
  }

  dispose(): void {
    this.clear();
    for (const m of [this.line, this.bar, this.arrow, this.plane, this.planeFill, this.ray]) m.dispose();
  }
}
