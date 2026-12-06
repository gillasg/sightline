/**
 * Context model: matte card massing + thin ink crease lines, merged into 250 m
 * tiles (SPEC §9.4 and PERFORMANCE). Flat road ribbons are buffered from the
 * centrelines because the fixtures only provide centrelines.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { ContextBuilding } from '../contracts/site';
import type { Vec2 } from '../contracts/geometry';
import type { Focus } from './frame';
import { prismGeometry, roadRibbonGeometry } from './geometry';
import type { ViewMaterials } from './materials';
import { disposeObject } from './geometry';
import { constantAttribute } from './facade';
import { buildStreetLayer } from './streetLayer';

const TILE = 250;

export interface ContextRoad {
  centreline: Vec2[];
  width: number;
  /** English road name, painted on the surface near the plot. */
  name?: string;
}

export interface ContextLayerOptions {
  focus: Focus;
  /** Smaller shadow map + fewer ink edges on phones. */
  small: boolean;
  /** Buildings hidden because they sit on the plot (drawn as ghosts). */
  exclude?: Set<string>;
}

export interface ContextLayer {
  group: THREE.Group;
  buildingCount: number;
  triangles: number;
  dispose(): void;
}

interface TileBucket {
  solids: THREE.BufferGeometry[];
  edges: THREE.BufferGeometry[];
  count: number;
}

function tileKey(x: number, y: number): string {
  return `${Math.floor(x / TILE)}|${Math.floor(y / TILE)}`;
}

function buildingArea(ring: Vec2[]): number {
  let a = 0;
  for (let i = 0; i < ring.length; i++) {
    const p = ring[i];
    const q = ring[(i + 1) % ring.length];
    a += p[0] * q[1] - q[0] * p[1];
  }
  return Math.abs(a / 2);
}

export function buildContextLayer(
  buildings: ContextBuilding[],
  roads: ContextRoad[],
  materials: ViewMaterials,
  options: ContextLayerOptions,
): ContextLayer {
  const group = new THREE.Group();
  group.name = 'context';
  const { focus, small, exclude } = options;
  const tiles = new Map<string, TileBucket>();
  let buildingCount = 0;

  for (const b of buildings) {
    if (exclude?.has(b.id)) continue;
    if (b.footprint.length < 3) continue;
    buildingCount++;
    const height = Math.max(0.8, Math.min(320, b.height));
    const g = prismGeometry(b.footprint, focus, 0, height);
    if (!g) continue;
    constantAttribute(g, 'aTop', [height]);
    const [cx, cy] = b.footprint[0];
    const key = tileKey(cx, cy);
    let bucket = tiles.get(key);
    if (!bucket) {
      bucket = { solids: [], edges: [], count: 0 };
      tiles.set(key, bucket);
    }
    bucket.solids.push(g);
    bucket.count++;

    // Fewer lines on phones: only taller / larger footprints keep creases.
    const keepEdges = !small || (height >= 7 && buildingArea(b.footprint) >= 60);
    if (keepEdges) {
      const eg = prismGeometry(b.footprint, focus, 0, height);
      if (eg) bucket.edges.push(eg);
    }
  }

  let triangles = 0;
  for (const bucket of tiles.values()) {
    const merged = bucket.solids.length === 1 ? bucket.solids[0] : mergeList(bucket.solids);
    if (merged) {
      merged.computeBoundingSphere();
      const mesh = new THREE.Mesh(merged, materials.card);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.name = 'context-buildings';
      group.add(mesh);
      triangles += (merged.getAttribute('position')?.count ?? 0) / 3;

      if (bucket.edges.length > 0) {
        const edgeSource = bucket.edges.length === 1 ? bucket.edges[0] : mergeList(bucket.edges);
        if (edgeSource) {
          const edges = new THREE.EdgesGeometry(edgeSource, 30);
          edgeSource.dispose();
          const lines = new THREE.LineSegments(edges, materials.cardEdge);
          lines.name = 'context-edges';
          group.add(lines);
        }
      }
    }
  }

  if (roads.length > 0) {
    const ribbon = roadRibbonGeometry(
      roads.map((r) => ({ pts: r.centreline, width: Math.max(2.5, Math.min(60, r.width || 8)) })),
      focus,
      0.02,
    );
    if (ribbon) {
      ribbon.computeBoundingSphere();
      const mesh = new THREE.Mesh(ribbon, materials.road);
      mesh.receiveShadow = true;
      mesh.name = 'context-roads';
      group.add(mesh);
      triangles += (ribbon.getAttribute('position')?.count ?? 0) / 3;
    }
  }

  const streets = roads.length > 0 ? buildStreetLayer(roads, focus) : null;
  if (streets) group.add(streets.group);

  const buildingTotal = buildingCount;
  return {
    group,
    buildingCount: buildingTotal,
    triangles: Math.round(triangles),
    dispose() {
      streets?.dispose();
      disposeObject(group);
      group.removeFromParent();
    },
  };
}

function mergeList(geoms: THREE.BufferGeometry[]): THREE.BufferGeometry | null {
  const merged = mergeGeometries(geoms, false);
  for (const g of geoms) g.dispose();
  return merged;
}
