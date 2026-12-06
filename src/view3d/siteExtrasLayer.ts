/**
 * Baked BMA context beyond buildings: canals / water in muted pale slate-blue.
 * No floating station pills or tall pin markers — the 3D viewport stays museum-quiet.
 */
import * as THREE from 'three';
import type { Polygon, Vec2 } from '../contracts/geometry';
import type { Focus } from './frame';
import { planarGeometry } from './geometry';

export interface StationPin {
  pos: Vec2;
  label: string;
}

const WATER = 0xd2dce0;

export class SiteExtrasLayer {
  readonly group = new THREE.Group();
  private readonly waterMat = new THREE.MeshStandardMaterial({
    color: WATER,
    roughness: 0.96,
    metalness: 0,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  private water: THREE.Object3D[] = [];
  /** Zone Y.10 perimeter: a 1.4 m warm-brown ground band, so Y.10's edge reads in 3D. */
  private readonly zoneMat = new THREE.MeshBasicMaterial({
    color: 0x9a6a45,
    transparent: true,
    opacity: 0.7,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
    side: THREE.DoubleSide,
  });
  private zone: THREE.Object3D[] = [];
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

  /** Outline every Y.10 polygon ring edge within `radius` m of the focus as a flat ground band. */
  setZoneOutline(polys: Polygon[], focus: Focus, radius = 1800): void {
    this.drop(this.zone);
    const pos: number[] = [];
    const half = 0.7;
    const near = (p: Vec2) => Math.abs(p[0] - focus.x) < radius && Math.abs(p[1] - focus.y) < radius;
    for (const poly of polys) {
      for (const ring of [poly.outer, ...poly.holes]) {
        for (let i = 0; i < ring.length; i++) {
          const a = ring[i];
          const b = ring[(i + 1) % ring.length];
          if (!near(a) && !near(b)) continue;
          const dx = b[0] - a[0];
          const dy = b[1] - a[1];
          const L = Math.hypot(dx, dy);
          if (L < 0.01) continue;
          const nx = (-dy / L) * half;
          const ny = (dx / L) * half;
          // THREE frame: x = east, z = -north
          const P = (x: number, y: number) => [x - focus.x, 0.07, -(y - focus.y)];
          const q = [P(a[0] + nx, a[1] + ny), P(b[0] + nx, b[1] + ny), P(b[0] - nx, b[1] - ny), P(a[0] - nx, a[1] - ny)];
          pos.push(...q[0], ...q[1], ...q[2], ...q[0], ...q[2], ...q[3]);
        }
      }
    }
    if (!pos.length) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, this.zoneMat);
    m.name = 'zone-y10-outline';
    m.renderOrder = 2;
    this.group.add(m);
    this.zone.push(m);
  }

  setStations(_pins: StationPin[], _centre: Vec2 | null, _focus: Focus): void {
    this.anchors = [];
  }

  dispose(): void {
    this.drop(this.water);
    this.drop(this.zone);
    this.waterMat.dispose();
    this.zoneMat.dispose();
  }
}
