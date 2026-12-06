/**
 * Procedural maquette articulation, no textures or assets: a few lines of shader patched
 * into the existing Standard materials (onBeforeCompile).
 *
 * - glass: pale slab bands at every floor over warm recessed glazed bays with faint
 *   mullions; at Dusk a scatter of bays glows warm amber.
 * - louvre: parking podium screens as fine horizontal slats over a darker recessed
 *   ground-floor band.
 * - lobby: deeper recessed glazing that also glows at Dusk.
 * - ground AO (context city): each building darkens towards its base and lifts slightly
 *   towards its roof, for contact grounding across the whole model.
 *
 * Floors come from a per-vertex `aFloor` = (z0, floor-to-floor) set by the concept layer;
 * the context AO reads `aTop` = building height. Missing attributes read as zero and are
 * clamped, so a mesh without them simply renders plain.
 * Patterns fade out by screen-space derivative, so distant towers never moiré.
 */
import * as THREE from 'three';

export type FacadeKind = 'glass' | 'louvre' | 'lobby';

/** 0 = Day, 1 = Dusk; shared by every patched material. */
export const duskUniform = { value: 0 };

const VERT_HEAD = /* glsl */ `
attribute vec2 aFloor;
varying vec2 vFloor;
varying vec3 vWPos;
varying vec3 vWNormal;
`;
const VERT_BODY = /* glsl */ `
vFloor = aFloor;
vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
vWNormal = normalize(mat3(modelMatrix) * objectNormal);
`;

const FRAG_HEAD = /* glsl */ `
uniform float uDusk;
varying vec2 vFloor;
varying vec3 vWPos;
varying vec3 vWNormal;
float slHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
// 1 on a band of half-width w around integer multiples of the period, antialiased
float slLine(float x, float period, float w) {
  float d = abs(fract(x / period + 0.5) - 0.5) * period;
  float px = max(fwidth(d), 1e-4);
  return 1.0 - smoothstep(w - px, w + px, d);
}
float slFade(float x, float period) {
  // fade the pattern away once a period shrinks under ~6 px
  return 1.0 - smoothstep(period / 6.0, period / 3.0, fwidth(x));
}
`;

function fragBody(kind: FacadeKind): string {
  const common = /* glsl */ `
  float slVert = 1.0 - smoothstep(0.35, 0.6, abs(vWNormal.y));
  float slH = max(vFloor.y, 2.6);
  float slZ = vWPos.y - vFloor.x;
  float slAlong = abs(vWNormal.x) > abs(vWNormal.z) ? vWPos.z : vWPos.x;
  float slFloor = floor(slZ / slH + 0.001);
  float slGlow = 0.0;
  `;
  if (kind === 'louvre') {
    return common + /* glsl */ `
  float slat = slLine(vWPos.y, 0.32, 0.05) * slFade(vWPos.y, 0.32);
  float base = (vFloor.x < 0.5 && vWPos.y < 3.1) ? 1.0 : 0.0;
  vec3 slCol = diffuseColor.rgb;
  slCol *= mix(1.0, 0.86, slat);
  slCol = mix(slCol, diffuseColor.rgb * vec3(0.62, 0.61, 0.60), base);
  diffuseColor.rgb = mix(diffuseColor.rgb, slCol, slVert);
  slGlow = base * slVert * 0.6;
  `;
  }
  const tint = kind === 'lobby' ? 'vec3(0.6, 0.58, 0.55)' : 'vec3(0.76, 0.745, 0.72)';
  return common + /* glsl */ `
  float fade = slFade(slZ, slH);
  float slab = slLine(slZ, slH, 0.21);
  float mull = slLine(slAlong, 1.6, 0.035) * slFade(slAlong, 1.6);
  float glass = (1.0 - slab) * fade;
  vec3 slCol = diffuseColor.rgb;
  slCol = mix(slCol, diffuseColor.rgb * ${tint}, glass);
  slCol = mix(slCol, diffuseColor.rgb * 1.07, slab * fade);
  slCol = mix(slCol, diffuseColor.rgb * 0.97, mull * glass * 0.6);
  diffuseColor.rgb = mix(diffuseColor.rgb, slCol, slVert);
  // warm bands along every glazed floor, gently uneven from bay to bay (never on/off blocks)
  float lit = ${kind === 'lobby' ? '1.0' : '0.45 + 0.55 * slHash(vec2(slFloor, floor(slAlong / 3.2)))'};
  slGlow = glass * (1.0 - mull) * slVert * lit;
  `;
}

const EMISSIVE = /* glsl */ `
#include <emissivemap_fragment>
totalEmissiveRadiance += vec3(1.0, 0.68, 0.36) * 0.24 * uDusk * slGlow;
`;

export function patchFacade(mat: THREE.MeshStandardMaterial, kind: FacadeKind): void {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uDusk = duskUniform;
    shader.vertexShader = VERT_HEAD + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERT_BODY}`);
    shader.fragmentShader =
      FRAG_HEAD +
      shader.fragmentShader
        .replace('#include <color_fragment>', `#include <color_fragment>\n${fragBody(kind)}`)
        .replace('#include <emissivemap_fragment>', EMISSIVE);
  };
  mat.customProgramCacheKey = () => `sl-facade-${kind}`;
  mat.needsUpdate = true;
}

/** Contact AO for the context city: darker at the base, a touch warmer at the roof. */
export function patchGroundAO(mat: THREE.MeshStandardMaterial): void {
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'attribute float aTop;\nvarying float vY;\nvarying float vTop;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvY = (modelMatrix * vec4(transformed, 1.0)).y;\nvTop = aTop;');
    shader.fragmentShader =
      'varying float vY;\nvarying float vTop;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
  float slT = clamp(vY / max(vTop, 1.0), 0.0, 1.0);
  float slAO = mix(0.72, 1.0, smoothstep(0.0, 7.0, vY)) * mix(0.97, 1.04, slT);
  diffuseColor.rgb *= slAO * mix(vec3(1.0), vec3(1.02, 1.0, 0.97), slT);`,
      );
  };
  mat.customProgramCacheKey = () => 'sl-ground-ao';
  mat.needsUpdate = true;
}

/** Per-vertex attribute filled with one constant (z0 & floor height, or building top). */
export function constantAttribute(g: THREE.BufferGeometry, name: string, value: number[]): void {
  const n = g.getAttribute('position').count;
  const k = value.length;
  const arr = new Float32Array(n * k);
  for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) arr[i * k + j] = value[j];
  g.setAttribute(name, new THREE.BufferAttribute(arr, k));
}
