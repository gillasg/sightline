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

  setStations(_pins: StationPin[], _centre: Vec2 | null, _focus: Focus): void {
    this.anchors = [];
  }

  dispose(): void {
    this.drop(this.water);
    this.waterMat.dispose();
  }
}
