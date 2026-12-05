/**
 * Existing buildings that sit on the plot, drawn as dashed transparent ghosts
 * ("to be demolished"). They are excluded from the solid context layer.
 */
import * as THREE from 'three';
import type { ContextBuilding } from '../contracts/site';
import type { Focus } from './frame';
import { prismGeometry } from './geometry';
import type { ViewMaterials } from './materials';

export class GhostLayer {
  readonly group = new THREE.Group();
  ids = new Set<string>();

  constructor() {
    this.group.name = 'ghosts';
  }

  clear(): void {
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
    });
    this.group.clear();
    this.ids = new Set();
  }

  rebuild(buildings: ContextBuilding[], focus: Focus, materials: ViewMaterials): void {
    this.clear();
    for (const b of buildings) {
      if (b.footprint.length < 3) continue;
      const height = Math.max(0.8, Math.min(320, b.height));
      const g = prismGeometry(b.footprint, focus, 0.02, height);
      if (!g) continue;
      this.ids.add(b.id);
      const mesh = new THREE.Mesh(g, materials.ghostBuilding);
      mesh.name = 'ghost-building';
      mesh.renderOrder = 1;
      this.group.add(mesh);

      const edges = new THREE.EdgesGeometry(g, 30);
      const lines = new THREE.LineSegments(edges, materials.ghostEdge);
      lines.computeLineDistances();
      lines.renderOrder = 2;
      this.group.add(lines);
    }
  }

  dispose(): void {
    this.clear();
    this.group.removeFromParent();
  }
}
