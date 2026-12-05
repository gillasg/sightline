/**
 * Baked BMA context beyond buildings: canals / water in muted slate-blue, rail
 * station pins with distance labels, and the 500 m transit radius around the plot.
 */
import * as THREE from 'three';
import type { Polygon, Vec2 } from '../contracts/geometry';
import type { Focus } from './frame';
import { planarGeometry } from './geometry';

export interface StationPin {
  pos: Vec2;
  label: string;
}

const WATER = 0xc9d6da;
const INK = 0x1f1d1a;

export class SiteExtrasLayer {
  readonly group = new THREE.Group();
  private readonly waterMat = new THREE.MeshStandardMaterial({ color: WATER, roughness: 1, metalness: 0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  private readonly pinMat = new THREE.LineBasicMaterial({ color: INK, transparent: true, opacity: 0.7 });
  private readonly headMat = new THREE.MeshBasicMaterial({ color: INK });
  private readonly ringMat = new THREE.LineDashedMaterial({ color: 0x5e5a53, dashSize: 6, gapSize: 5, transparent: true, opacity: 0.45 });
  private water: THREE.Object3D[] = [];
  private pins: THREE.Object3D[] = [];
  /** Label anchors for the overlay. */
  anchors: { text: string; position: THREE.Vector3; edge: boolean }[] = [];

  constructor() {
    this.group.name = 'site-extras';
  }

  private drop(list: THREE.Object3D[]): void {
    for (const o of list) {
      this.group.remove(o);
      o.traverse((c) => (c as THREE.Mesh).geometry?.dispose());
    }
    list.length = 0;
  }

  setWater(polys: Polygon[], focus: Focus): void {
    this.drop(this.water);
    if (!polys.length) return;
    const g = planarGeometry(polys, focus, 0.04);
    if (!g) return;
    const m = new THREE.Mesh(g, this.waterMat);
    m.receiveShadow = true;
    m.renderOrder = 1;
    this.group.add(m);
    this.water.push(m);
  }

  setStations(pins: StationPin[], centre: Vec2 | null, focus: Focus): void {
    this.drop(this.pins);
    this.anchors = [];
    const P = (p: Vec2, y: number) => new THREE.Vector3(p[0] - focus.x, y, -(p[1] - focus.y));
    for (const s of pins) {
      const H = 34;
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([P(s.pos, 0), P(s.pos, H)]), this.pinMat);
      const head = new THREE.Mesh(new THREE.SphereGeometry(1.4, 12, 8), this.headMat);
      head.position.copy(P(s.pos, H));
      const foot = new THREE.Mesh(new THREE.RingGeometry(3.2, 4.2, 32), this.headMat);
      foot.rotation.x = -Math.PI / 2;
      foot.position.copy(P(s.pos, 0.3));
      for (const o of [line, head, foot]) {
        this.group.add(o);
        this.pins.push(o);
      }
      this.anchors.push({ text: s.label, position: P(s.pos, H + 6), edge: true });
    }
    if (centre) {
      // 500 m transit radius (BTS/MRT distance tests for hotels, offices and large retail)
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 160; i++) {
        const a = (i / 160) * Math.PI * 2;
        pts.push(P([centre[0] + 500 * Math.cos(a), centre[1] + 500 * Math.sin(a)], 0.3));
      }
      const ring = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), this.ringMat);
      ring.computeLineDistances();
      this.group.add(ring);
      this.pins.push(ring);
      this.anchors.push({ text: '500 m from plot', position: P([centre[0], centre[1] - 500], 4), edge: false });
    }
  }

  dispose(): void {
    this.drop(this.water);
    this.drop(this.pins);
    for (const m of [this.waterMat, this.pinMat, this.headMat, this.ringMat]) m.dispose();
  }
}
