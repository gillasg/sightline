/**
 * Procedural architectural studio maquette articulation (zero external textures):
 *
 * - one skin per building type, aligned to the real floor lines (aFloor):
 *   condo travertine slabs over bronze glazing, hotel limestone fins over bronze ribbons,
 *   office silver-blue curtain wall, retail terracotta with a glazed storefront base;
 * - a matching base per type (stone podium, dark-framed lobby, glass lobby, shopfronts);
 * - glazing gets a lower roughness than stone, so the sun picks out the glass.
 * - ground AO (context city): bright alabaster roofs (#f4f2ee) and warm-ivory walls (#e7e3dc)
 *   with a subtle ground-to-roof AO gradient so every neighbour reads cleanly.
 *
 * Patterns fade smoothly by screen-space derivative so distant towers never moiré.
 */
import * as THREE from 'three';

/** Upper-floor skins per building type, their bases, and parking screens. */
export type FacadeKind =
  | 'condo' | 'hotel' | 'office' | 'retail'
  | 'condo-base' | 'hotel-base' | 'office-base' | 'retail-base'
  | 'louvre' | 'crown';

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
// 1 inside [a, b] of each period (antialiased), e.g. a glazing band inside a floor
float slBand(float x, float period, float a, float b) {
  float t = fract(x / period) * period;
  float px = max(fwidth(x), 1e-4);
  return smoothstep(a - px, a + px, t) * (1.0 - smoothstep(b - px, b + px, t));
}
float slFade(float x, float period) {
  // fade the pattern away once a period shrinks under ~6 px
  return 1.0 - smoothstep(period / 6.0, period / 3.0, fwidth(x));
}
float slHash(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
`;

const rgb = (hex: number) => {
  const c = new THREE.Color(hex);
  return `vec3(${c.r.toFixed(3)}, ${c.g.toFixed(3)}, ${c.b.toFixed(3)})`;
};

/**
 * Each skin writes `slCol` (vertical faces only) and `slGlass` (0..1), which later
 * lowers roughness so glazing catches the sun while stone and fins stay matte.
 */
function skin(kind: FacadeKind): string {
  switch (kind) {
    case 'condo':
      // ivory travertine slab edges + recessed bronze-charcoal glazing + balcony shadow under each slab
      return `
  float slab = slBand(slZ, slH, 0.0, 0.38);
  float shadow = slBand(slZ, slH, 0.38, 0.72) * 0.55;
  float bay = slLine(slAlong, 3.3, 0.16);
  float glz = (1.0 - slab) * (1.0 - bay) * slFadeZ;
  vec3 glassC = mix(${rgb(0x9fb0bd)}, ${rgb(0xc7d4df)}, smoothstep(0.2, 1.0, slFz)) * (0.97 + 0.05 * slHash(floor(slAlong / 3.3) + floor(slZ / slH) * 7.0));
  slCol = mix(diffuseColor.rgb, glassC, glz * 0.9);
  slCol *= 1.0 - shadow * (1.0 - slab) * slFadeZ * 0.25;
  slGlass = glz;`;
    case 'hotel':
      // champagne limestone vertical fins + dark bronze ribbon glazing between spandrels
      return `
  float fin = slLine(slAlong, 1.2, 0.17) * slFade(slAlong, 1.2);
  float span = slBand(slZ, slH, 0.0, 0.62);
  float glz = (1.0 - fin) * (1.0 - span) * slFadeZ;
  vec3 glassC = mix(${rgb(0xa7b7c4)}, ${rgb(0xcbd7e1)}, smoothstep(0.2, 1.0, slFz));
  slCol = mix(diffuseColor.rgb, glassC, glz * 0.92);
  slCol = mix(slCol, diffuseColor.rgb * 1.03, fin * slFadeZ);
  slCol *= 1.0 - slLine(slAlong + 0.17, 1.2, 0.05) * slFade(slAlong, 1.2) * 0.08;
  slGlass = glz;`;
    case 'office':
      // silver-blue curtain wall, slender anodised mullions, spandrel line at each slab
      return `
  float mull = slLine(slAlong, 1.5, 0.045) * slFade(slAlong, 1.5);
  float span = slBand(slZ, slH, 0.0, 0.85);
  float spLine = slLine(slZ, slH, 0.05);
  vec3 sky = mix(${rgb(0xaabdcc)}, ${rgb(0xd5e0e8)}, smoothstep(0.0, 1.0, slFz)) * (0.97 + 0.05 * slHash(floor(slAlong / 1.5) * 3.0 + floor(slZ / slH)));
  vec3 spanC = ${rgb(0xbcc7cf)};
  slCol = mix(sky, spanC, span * slFadeZ);
  slCol = mix(slCol, ${rgb(0xe8ecef)}, max(mull, spLine * slFadeZ) * 0.8);
  slCol = mix(diffuseColor.rgb, slCol, slFadeZ * 0.96 + 0.04);
  slGlass = (1.0 - span) * (1.0 - mull) * slFadeZ;`;
    case 'retail':
      // terracotta / sandstone upper facade with punched, dark-framed windows; storefront below ~8 m
      return `
  float pier = 1.0 - slBand(slAlong, 4.2, 1.0, 3.2);
  float sill = 1.0 - slBand(slZ, slH, 0.95, slH - 0.55);
  float win = (1.0 - pier) * (1.0 - sill) * slFadeZ;
  slCol = mix(diffuseColor.rgb, ${rgb(0xaebecb)}, win * 0.9);
  slCol *= 1.0 - slLine(slZ, 0.6, 0.02) * slFade(slZ, 0.6) * 0.08 * (1.0 - win);
  float store = 1.0 - smoothstep(7.6, 7.9, slY);
  float sBay = slBand(slAlong, 6.0, 0.35, 5.65);
  float fascia = slBand(slY, 1e4, 3.7, 4.6);
  vec3 storeC = mix(${rgb(0x98aab7)}, ${rgb(0xc7d4df)}, smoothstep(0.2, 3.6, slY));
  vec3 storeCol = mix(${rgb(0x8d979e)}, storeC, sBay * (1.0 - fascia));
  storeCol = mix(storeCol, ${rgb(0xf1ece4)}, fascia);
  slCol = mix(slCol, storeCol, store);
  slGlass = max(win, store * sBay * (1.0 - fascia));`;
    case 'condo-base':
      // deeper stone podium with coursing and recessed ground glazing
      return `
  float course = slLine(slY, 0.75, 0.025) * slFade(slY, 0.75);
  float bay = slBand(slAlong, 4.5, 0.6, 3.9) * (1.0 - smoothstep(2.9, 3.1, slY));
  slCol = diffuseColor.rgb * (1.0 - course * 0.07);
  slCol = mix(slCol, ${rgb(0xa3b3c0)}, bay * 0.9);
  slGlass = bay;`;
    case 'hotel-base':
      // grand dark-framed lobby: tall bronze-lit glass bays in a dark frame
      return `
  float bay = slBand(slAlong, 3.0, 0.22, 2.78) * slBand(slZ, 1e4, 0.25, max(slH - 0.6, 2.5));
  vec3 glassC = mix(${rgb(0xa3b4c1)}, ${rgb(0xcad6e0)}, smoothstep(0.0, 4.0, slZ));
  slCol = mix(diffuseColor.rgb, glassC, bay);
  slGlass = bay;`;
    case 'office-base':
      // bright double-height glass lobby, thin mullions every 3 m
      return `
  float mull = slLine(slAlong, 3.0, 0.05);
  float transom = slLine(slZ, max(slH, 3.0), 0.06);
  slCol = mix(${rgb(0xaebfca)}, ${rgb(0xe4ecf1)}, smoothstep(0.0, slH * 1.2, slZ));
  slCol = mix(slCol, ${rgb(0x9aa5ad)}, max(mull, transom));
  slGlass = 1.0 - max(mull, transom);`;
    case 'retail-base':
      return `
  float sBay = slBand(slAlong, 6.0, 0.35, 5.65);
  float fascia = slBand(slZ, 1e4, max(slH - 0.9, 2.4), slH);
  slCol = mix(${rgb(0x8d979e)}, mix(${rgb(0x98aab7)}, ${rgb(0xc7d4df)}, smoothstep(0.2, 3.6, slZ)), sBay * (1.0 - fascia));
  slCol = mix(slCol, ${rgb(0xf1ece4)}, fascia);
  slGlass = sBay * (1.0 - fascia);`;
    case 'louvre':
      return `
  float slat = slLine(slY, 0.34, 0.045) * slFade(slY, 0.34);
  slCol = diffuseColor.rgb * mix(1.0, 0.86, slat);`;
    case 'crown':
      return `
  float rib = slLine(slAlong, 0.6, 0.06) * slFade(slAlong, 0.6);
  slCol = diffuseColor.rgb * (1.0 - rib * 0.22);`;
  }
}

const GLASS_ROUGH: Record<FacadeKind, number> = {
  condo: 0.32, hotel: 0.3, office: 0.18, retail: 0.3,
  'condo-base': 0.3, 'hotel-base': 0.28, 'office-base': 0.16, 'retail-base': 0.24,
  louvre: 1, crown: 1,
};

function fragBody(kind: FacadeKind): string {
  return /* glsl */ `
  float slVert = 1.0 - smoothstep(0.35, 0.6, abs(vWNormal.y));
  float slH = max(vFloor.y, 2.6);
  float slZ = vWPos.y - vFloor.x;
  float slY = vWPos.y;
  float slFz = fract(slZ / slH);
  float slFadeZ = slFade(slZ, slH);
  float slAlong = abs(vWNormal.x) > abs(vWNormal.z) ? vWPos.z : vWPos.x;
  vec3 slCol = diffuseColor.rgb;
  float slGlass = 0.0;
  ${skin(kind)}
  // crisp floor-to-floor hairline reveal
  slCol *= 1.0 - slLine(slZ, slH, 0.03) * slFadeZ * 0.12;
  diffuseColor.rgb = mix(diffuseColor.rgb, slCol, slVert);
  // flat roofs read as pale membrane / pavers, whatever the wall material
  diffuseColor.rgb = mix(diffuseColor.rgb, ${kind === 'crown' ? 'diffuseColor.rgb' : rgb(0xefece6)}, smoothstep(0.6, 0.85, vWNormal.y));
  slGlass *= slVert;
  `;
}

export function patchFacade(mat: THREE.MeshStandardMaterial, kind: FacadeKind): void {
  const rough = GLASS_ROUGH[kind].toFixed(2);
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = VERT_HEAD + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERT_BODY}`);
    shader.fragmentShader =
      FRAG_HEAD +
      shader.fragmentShader
        .replace('#include <color_fragment>', `#include <color_fragment>\n${fragBody(kind)}`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, ${rough}, slGlass);`)
        .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, 0.12, slGlass);`);
  };
  mat.customProgramCacheKey = () => `sl-facade-v4-${kind}`;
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
  vec3 roofCol = vec3(0.835, 0.831, 0.816);
  diffuseColor.rgb = mix(wallCol, roofCol, slIsRoof);`,
      );
  };
  mat.customProgramCacheKey = () => 'sl-ground-ao-studio-v3';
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
