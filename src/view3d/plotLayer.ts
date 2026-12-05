/**
 * Plot outline + draggable ground handles. Hit targets are screen-space sized
 * (≥ 44 CSS px) and raycast against the ground plane in viewer.ts.
 */
import * as THREE from 'three';
import type { Ring, Vec2 } from '../contracts/geometry';
import type { Focus } from './frame';
import { outlineRibbonGeometry, lineSegmentsGeometry } from './geometry';
import { edgeMidpoints } from './plot';
import type { ViewMaterials } from './materials';
import { MIDPOINT_VISUAL_RADIUS_PX, VERTEX_VISUAL_RADIUS_PX } from './handles';

export interface HandleInfo {
  kind: 'vertex' | 'mid';
  index: number;
  edgeIndex: number;
  position: THREE.Vector3;
  visualPx: number;
  object: THREE.Object3D;
}

export interface HandleScreen {
  kind: 'vertex' | 'mid';
  index: number;
  edgeIndex: number;
  screen: Vec2;
}

export class PlotLayer {
  readonly group = new THREE.Group();
  private handleGroup = new THREE.Group();
  private outlineGroup = new THREE.Group();
  private handles: HandleInfo[] = [];
  private ring: Ring = [];
  private roadEdges: number[] = [];
  private editable = true;
  private focus: Focus = { x: 0, y: 0 };
  private discGeo: THREE.CircleGeometry;
  private loopGeo: THREE.BufferGeometry;
  private flashLines: THREE.LineSegments | null = null;

  constructor(private materials: ViewMaterials) {
    this.group.name = 'plot';
    this.group.add(this.outlineGroup, this.handleGroup);
    this.discGeo = new THREE.CircleGeometry(1, 24);
    this.discGeo.rotateX(-Math.PI / 2);
    this.loopGeo = circleLineGeometry(1, 24);
  }

  setRing(ring: Ring, roadEdgeIndices: number[], focus: Focus): void {
    this.ring = ring.map((p) => [p[0], p[1]]);
    this.roadEdges = roadEdgeIndices.slice();
    this.focus = focus;
    this.rebuildOutline();
    this.rebuildHandles();
  }

  setEditable(editable: boolean): void {
    this.editable = editable;
    this.handleGroup.visible = editable;
  }

  get isEditable(): boolean {
    return this.editable;
  }

  getRing(): Ring {
    return this.ring;
  }

  private clearOutlineGroup(): void {
    this.outlineGroup.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
    });
    this.outlineGroup.clear();
  }

  private rebuildOutline(): void {
    this.clearOutlineGroup();
    const n = this.ring.length;
    if (n < 3) return;
    const all = this.ring.map((p, i) => ({
      a: p,
      b: this.ring[(i + 1) % n],
      width: this.roadEdges.includes(i) ? 0.55 : 0.18,
    }));
    const g = outlineRibbonGeometry(all, this.focus, 0.035);
    if (g) {
      const mesh = new THREE.Mesh(g, this.materials.plotInk);
      mesh.renderOrder = 8;
      this.outlineGroup.add(mesh);
    }
    // A second, slightly raised pass on road frontages reads as a heavier line.
    const front = all.filter((_, i) => this.roadEdges.includes(i));
    if (front.length > 0) {
      const gf = outlineRibbonGeometry(front, this.focus, 0.042);
      if (gf) {
        const mesh = new THREE.Mesh(gf, this.materials.plotInk);
        mesh.renderOrder = 9;
        this.outlineGroup.add(mesh);
      }
    }
  }

  private clearHandles(): void {
    for (const h of this.handles) h.object.removeFromParent();
    this.handles = [];
  }

  private rebuildHandles(): void {
    this.clearHandles();
    const n = this.ring.length;
    if (n < 3) return;
    for (let i = 0; i < n; i++) {
      this.handles.push(this.makeHandle('vertex', i, i, this.ring[i], VERTEX_VISUAL_RADIUS_PX));
    }
    const mids = edgeMidpoints(this.ring);
    for (let i = 0; i < n; i++) {
      // a mid handle on a short edge crowds the two corner handles: skip it
      const a = this.ring[i];
      const b = this.ring[(i + 1) % n];
      if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 8) continue;
      this.handles.push(this.makeHandle('mid', i, i, mids[i], MIDPOINT_VISUAL_RADIUS_PX));
    }
  }

  private makeHandle(kind: 'vertex' | 'mid', index: number, edgeIndex: number, at: Vec2, visualPx: number): HandleInfo {
    const object = new THREE.Group();
    object.position.set(at[0] - this.focus.x, 0.15, -(at[1] - this.focus.y));
    const fill = kind === 'vertex' ? this.materials.handleFill : this.materials.handleMidFill;
    const disc = new THREE.Mesh(this.discGeo, fill);
    disc.renderOrder = 20;
    object.add(disc);
    const loop = new THREE.LineLoop(this.loopGeo, this.materials.handleEdge);
    loop.position.y = 0.002;
    loop.renderOrder = 21;
    object.add(loop);
    this.handleGroup.add(object);
    return { kind, index, edgeIndex, position: object.position.clone(), visualPx, object };
  }

  /** Screen-space scale update; call after camera moves. */
  updateScale(camera: THREE.Camera, viewportHeightPx: number): void {
    if (!this.editable) return;
    const cam = camera as THREE.PerspectiveCamera & THREE.OrthographicCamera;
    for (const h of this.handles) {
      let wpp: number;
      if (cam.isOrthographicCamera) {
        const worldHeight = (cam.top - cam.bottom) / Math.max(0.0001, cam.zoom);
        wpp = worldHeight / Math.max(1, viewportHeightPx);
      } else {
        const dist = cam.position.distanceTo(h.position);
        wpp = (2 * Math.tan((cam.fov * Math.PI) / 360) * dist) / Math.max(1, viewportHeightPx);
      }
      const radius = Math.max(0.12, h.visualPx * wpp);
      h.object.scale.setScalar(radius);
    }
  }

  handleScreens(camera: THREE.Camera, width: number, height: number): HandleScreen[] {
    const v = new THREE.Vector3();
    const out: HandleScreen[] = [];
    for (const h of this.handles) {
      v.copy(h.position).project(camera);
      if (v.z < -1 || v.z > 1) continue;
      out.push({
        kind: h.kind,
        index: h.index,
        edgeIndex: h.edgeIndex,
        screen: [(v.x * 0.5 + 0.5) * width, (-v.y * 0.5 + 0.5) * height],
      });
    }
    return out;
  }

  setFlash(ring: Ring, pairs: Array<[number, number]>): void {
    this.clearFlash();
    if (pairs.length === 0) return;
    const lines: Array<[THREE.Vector3, THREE.Vector3]> = [];
    for (const [i, j] of pairs) {
      for (const e of [i, j]) {
        const a = ring[e];
        const b = ring[(e + 1) % ring.length];
        if (!a || !b) continue;
        lines.push([
          new THREE.Vector3(a[0] - this.focus.x, 0.09, -(a[1] - this.focus.y)),
          new THREE.Vector3(b[0] - this.focus.x, 0.09, -(b[1] - this.focus.y)),
        ]);
      }
    }
    const g = lineSegmentsGeometry(lines);
    if (!g) return;
    const seg = new THREE.LineSegments(g, this.materials.flash);
    seg.renderOrder = 30;
    this.flashLines = seg;
    this.group.add(seg);
  }

  clearFlash(): void {
    if (!this.flashLines) return;
    this.flashLines.geometry.dispose();
    this.flashLines.removeFromParent();
    this.flashLines = null;
  }

  dispose(): void {
    this.clearOutlineGroup();
    this.clearFlash();
    this.clearHandles();
    this.discGeo.dispose();
    this.loopGeo.dispose();
    this.group.removeFromParent();
  }
}

function circleLineGeometry(radius: number, segments: number): THREE.BufferGeometry {
  const pos = new Float32Array((segments + 1) * 3);
  for (let i = 0; i <= segments; i++) {
    const t = (i / segments) * Math.PI * 2;
    pos[i * 3] = Math.cos(t) * radius;
    pos[i * 3 + 1] = 0;
    pos[i * 3 + 2] = Math.sin(t) * radius;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  return g;
}
