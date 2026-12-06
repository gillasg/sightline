/**
 * Procedural architectural studio maquette articulation (zero external textures):
 *
 * - glass: crisp slab bands over clean recessed architectural glazing bays with fine mullions.
 * - louvre: parking podium screens as subtle horizontal slats over a clean ground-floor band.
 * - lobby: deeper recessed ground glazing.
 * - ground AO (context city): bright alabaster roofs (#f4f2ee) and warm-ivory walls (#e7e3dc)
 *   with a subtle ground-to-roof AO gradient so every neighbour reads cleanly.
 *
 * Patterns fade smoothly by screen-space derivative so distant towers never moiré.
 */
import * as THREE from 'three';

export type FacadeKind = 'glass' | 'louvre' | 'lobby';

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
varying vec2 vFloor;
varying vec3 vWPos;
varying vec3 vWNormal;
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
  `;
  if (kind === 'louvre') {
    return common + /* glsl */ `
  float slat = slLine(vWPos.y, 0.34, 0.045) * slFade(vWPos.y, 0.34);
  float base = (vFloor.x < 0.5 && vWPos.y < 3.1) ? 1.0 : 0.0;
  vec3 slCol = diffuseColor.rgb;
  slCol *= mix(1.0, 0.9, slat);
  slCol = mix(slCol, diffuseColor.rgb * vec3(0.72, 0.72, 0.71), base);
  diffuseColor.rgb = mix(diffuseColor.rgb, slCol, slVert);
  `;
  }
  const tint = kind === 'lobby' ? 'vec3(0.66, 0.67, 0.68)' : 'vec3(0.78, 0.80, 0.81)';
  return common + /* glsl */ `
  float fade = slFade(slZ, slH);
  float slab = slLine(slZ, slH, 0.22);
  float mull = slLine(slAlong, 1.65, 0.032) * slFade(slAlong, 1.65);
  float glass = (1.0 - slab) * fade;
  vec3 slCol = diffuseColor.rgb;
  slCol = mix(slCol, diffuseColor.rgb * ${tint}, glass * 0.88);
  slCol = mix(slCol, diffuseColor.rgb * 1.05, slab * fade);
  slCol = mix(slCol, diffuseColor.rgb * 0.96, mull * glass * 0.55);
  diffuseColor.rgb = mix(diffuseColor.rgb, slCol, slVert);
  `;
}

export function patchFacade(mat: THREE.MeshStandardMaterial, kind: FacadeKind): void {
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = VERT_HEAD + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERT_BODY}`);
    shader.fragmentShader =
      FRAG_HEAD +
      shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>\n${fragBody(kind)}`);
  };
  mat.customProgramCacheKey = () => `sl-facade-studio-${kind}`;
  mat.needsUpdate = true;
}

/**
 * Bright alabaster-ivory studio context buildings:
 * roofs read #f4f2ee, walls read #e7e3dc with a subtle ground-to-roof AO gradient.
 */
export function patchGroundAO(mat: THREE.MeshStandardMaterial): void {
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'attribute float aTop;\nvarying float vY;\nvarying float vTop;\nvarying vec3 vCtxNrm;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvY = (modelMatrix * vec4(transformed, 1.0)).y;\nvTop = aTop;\nvCtxNrm = normalize(mat3(modelMatrix) * objectNormal);',
      );
    shader.fragmentShader =
      'varying float vY;\nvarying float vTop;\nvarying vec3 vCtxNrm;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
  float slIsRoof = smoothstep(0.55, 0.85, vCtxNrm.y);
  float slT = clamp(vY / max(vTop, 1.0), 0.0, 1.0);
  float slAO = mix(0.84, 1.0, smoothstep(0.0, 8.0, vY)) * mix(0.985, 1.02, slT);
  vec3 wallCol = diffuseColor.rgb * slAO;
  vec3 roofCol = vec3(0.957, 0.949, 0.933);
  diffuseColor.rgb = mix(wallCol, roofCol, slIsRoof);`,
      );
  };
  mat.customProgramCacheKey = () => 'sl-ground-ao-studio-v2';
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
