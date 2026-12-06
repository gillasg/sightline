/**
 * Street names painted on the road surface near the plot, plus pale kerb lines along the
 * nearby carriageways, so a visitor can orient without reading the panel. Names are the
 * English labels only (a road without a romanised name is left unlabelled).
 */
import * as THREE from 'three';
import type { Vec2 } from '../contracts/geometry';
import type { Focus } from './frame';
import { lineSegmentsGeometry } from './geometry';

export interface NamedRoad {
  centreline: Vec2[];
  width: number;
  name?: string;
}

const LABEL_RADIUS_M = 420;
const KERB_RADIUS_M = 320;
const MAX_LABELS = 6;
const THAI = /[฀-๿]/;
/** Ground direction away from the default camera (it looks from the north-west). */
const READ_AWAY: Vec2 = [0.68, -0.73];

interface Anchor {
  name: string;
  at: Vec2;
  dir: Vec2;
  width: number;
  dist: number;
}

function nearestOn(line: Vec2[], p: Vec2): { at: Vec2; dir: Vec2; dist: number; seg: number; t: number } | null {
  let best: { at: Vec2; dir: Vec2; dist: number; seg: number; t: number } | null = null;
  for (let i = 0; i + 1 < line.length; i++) {
    const a = line[i];
    const b = line[i + 1];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const L2 = dx * dx + dy * dy;
    if (L2 < 1e-6) continue;
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2));
    const at: Vec2 = [a[0] + dx * t, a[1] + dy * t];
    const dist = Math.hypot(p[0] - at[0], p[1] - at[1]);
    if (!best || dist < best.dist) {
      const L = Math.sqrt(L2);
      best = { at, dir: [dx / L, dy / L], dist, seg: i, t };
    }
  }
  return best;
}

/** Walk `d` metres along the polyline from (seg, t); clamps at the ends. */
function walk(line: Vec2[], seg: number, t: number, d: number): { at: Vec2; dir: Vec2 } {
  let i = seg;
  const a0 = line[i];
  const b0 = line[i + 1];
  let at: Vec2 = [a0[0] + (b0[0] - a0[0]) * t, a0[1] + (b0[1] - a0[1]) * t];
  let left = d;
  while (i + 1 < line.length) {
    const b = line[i + 1];
    const L = Math.hypot(b[0] - at[0], b[1] - at[1]);
    if (L >= left || i + 2 >= line.length) {
      const k = L > 1e-6 ? Math.min(1, left / L) : 0;
      const a = line[i];
      const SL = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      return { at: [at[0] + (b[0] - at[0]) * k, at[1] + (b[1] - at[1]) * k], dir: [(b[0] - a[0]) / SL, (b[1] - a[1]) / SL] };
    }
    left -= L;
    at = [b[0], b[1]];
    i++;
  }
  return { at, dir: [1, 0] };
}

function labelTexture(text: string): { tex: THREE.CanvasTexture; aspect: number } | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  const font = '600 64px Inter, ui-sans-serif, system-ui, sans-serif';
  ctx.font = font;
  const spaced = text.toUpperCase().split('').join(' ');
  const w = Math.ceil(ctx.measureText(spaced).width) + 48;
  c.width = Math.min(2048, w);
  c.height = 96;
  ctx.font = font;
  ctx.fillStyle = '#5e5a53';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.fillText(spaced, c.width / 2, c.height / 2 + 2, c.width - 24);
  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  return { tex, aspect: c.width / c.height };
}

export function buildStreetLayer(roads: NamedRoad[], focus: Focus): { group: THREE.Group; dispose(): void } {
  const group = new THREE.Group();
  group.name = 'streets';
  const owned: { dispose(): void }[] = [];
  const centre: Vec2 = [focus.x, focus.y];
  const V = (p: Vec2, y: number) => new THREE.Vector3(p[0] - focus.x, y, -(p[1] - focus.y));

  // ---- kerbs: both carriageway edges of every road segment near the plot ----
  const kerbs: Array<[THREE.Vector3, THREE.Vector3]> = [];
  for (const r of roads) {
    const hw = Math.max(1.25, Math.min(30, (r.width || 8) / 2));
    for (let i = 0; i + 1 < r.centreline.length; i++) {
      const a = r.centreline[i];
      const b = r.centreline[i + 1];
      if (Math.hypot((a[0] + b[0]) / 2 - centre[0], (a[1] + b[1]) / 2 - centre[1]) > KERB_RADIUS_M) continue;
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (L < 0.5) continue;
      const nx = -(b[1] - a[1]) / L;
      const ny = (b[0] - a[0]) / L;
      for (const s of [1, -1]) {
        kerbs.push([V([a[0] + nx * hw * s, a[1] + ny * hw * s], 0.05), V([b[0] + nx * hw * s, b[1] + ny * hw * s], 0.05)]);
      }
    }
  }
  const kg = lineSegmentsGeometry(kerbs);
  if (kg) {
    const kerbMat = new THREE.LineBasicMaterial({ color: 0xf6f4ef, transparent: true, opacity: 0.72, depthWrite: false });
    owned.push(kerbMat);
    const lines = new THREE.LineSegments(kg, kerbMat);
    lines.renderOrder = 1;
    lines.name = 'kerbs';
    group.add(lines);
  }

  // ---- names: one per distinct English name, nearest the plot first ----
  const byName = new Map<string, Anchor & { line: Vec2[]; seg: number; t: number }>();
  for (const r of roads) {
    // painted names stay short: "Sukhumvit Soi 22 (Soi Sai Nam Thip)" → "Sukhumvit Soi 22"
    const name = r.name?.replace(/\s*\(.*?\)\s*/g, ' ').trim();
    if (!name || THAI.test(name) || r.centreline.length < 2) continue;
    const n = nearestOn(r.centreline, centre);
    if (!n || n.dist > LABEL_RADIUS_M) continue;
    const prev = byName.get(name);
    if (!prev || n.dist < prev.dist) byName.set(name, { name, at: n.at, dir: n.dir, width: r.width || 8, dist: n.dist, line: r.centreline, seg: n.seg, t: n.t });
  }
  const anchors = [...byName.values()].sort((a, b) => a.dist - b.dist).slice(0, MAX_LABELS);
  for (const a of anchors) {
    // slide along the road, clear of the plot frontage and its road chips
    const p = walk(a.line, a.seg, a.t, a.dist < 40 ? 34 : 0);
    const lt = labelTexture(a.name);
    if (!lt) continue;
    const h = Math.max(2.2, Math.min(5, a.width * 0.36));
    const w = h * lt.aspect * 0.78;
    const mat = new THREE.MeshBasicMaterial({
      map: lt.tex,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    owned.push(mat, lt.tex);
    const geo = new THREE.PlaneGeometry(w, h);
    const mesh = new THREE.Mesh(geo, mat);
    // lie flat, then turn along the road; the letters' "up" points away from the default
    // north-west camera, so names read upright in the opening view
    let dx = p.dir[0];
    let dy = p.dir[1];
    if (-dy * READ_AWAY[0] + dx * READ_AWAY[1] < 0) {
      dx = -dx;
      dy = -dy;
    }
    mesh.rotation.order = 'YXZ';
    mesh.rotation.y = Math.atan2(dy, dx);
    mesh.rotation.x = -Math.PI / 2;
    const pos = V(p.at, 0.06);
    mesh.position.copy(pos);
    mesh.renderOrder = 2;
    mesh.name = 'street-name';
    mesh.userData.text = a.name;
    group.add(mesh);
  }

  return {
    group,
    dispose() {
      for (const o of owned) o.dispose();
    },
  };
}
