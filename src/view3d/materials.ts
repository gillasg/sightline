/**
 * Shared materials. SPEC §9.4 palette: flat paper, ink lines, muted brick-red
 * cutaways, sage permeable surfaces. Materials are created once per viewer and
 * reused across result rebuilds; only geometries are replaced.
 */
import * as THREE from 'three';
import { patchFacade, patchGroundAO, type FacadeKind } from './facade';
import type { BuildingType } from '../contracts/engine';

export const COLORS = {
  paper: 0xece9e2, // bright warm-neutral architectural studio paper
  panel: 0xfaf9f6,
  ink: 0x1c1917, // crisp graphite ink
  ink2: 0x66615b,
  hairline: 0xded9cf,
  fail: 0xb23a2b, // brick: statutory constraint geometry and loss only
  failTint: 0xf4e4e0,
  pass: 0x5c7854,
  passTint: 0xdce6d6,
  flag: 0x9e7832,
  card: 0xe7e3dc, // context walls: crisp alabaster-ivory (roofs #f4f2ee in shader)
  ground: 0xece9e2, // bright architectural paper ground
  road: 0xd8d5ce, // clean pale warm-slate roads
  roadAbut: 0xcfcbc2, // abutting frontage road ROW
  envelope: 0x9cb391, // airy studio sage: allowed volume (idle)
  vellum: 0xe5e0d6, // neutral alabaster while a carve is focused
  chalk: 0xf2f0eb, // pale concrete roof deck
  concept: 0xdfd4c3,
  parking: 0xc8c4bc, // cool pale stone-grey: podium / parking floors
  lobby: 0xd6cfc4, // pale warm stone: ground-floor lobby
  basswood: 0xdfd4c3, // warm architectural stone/basswood: upper floors
  turf: 0xc5d1bb, // calm studio sage turf plane (no chunky polygon trees)
} as const;

/**
 * The proposed building is the hero: each type gets its own palette against the calm
 * alabaster context (skin = upper floors, base = lobby / shopfront podium).
 */
const TYPE_COLORS: Record<BuildingType, { skin: number; base: number; parking: number; crown: number; parapet: number }> = {
  condo: { skin: 0xebe2d0, base: 0xcdbfa6, parking: 0xd2c8b6, crown: 0xd9cfbd, parapet: 0xe6dccb }, // travertine
  hotel: { skin: 0xe2d1b0, base: 0x3d3731, parking: 0xcfc2a8, crown: 0x8a7a66, parapet: 0xddcba8 }, // champagne limestone, bronze
  office: { skin: 0xa8b7c2, base: 0xc8d3da, parking: 0xbfc4c8, crown: 0x5f686f, parapet: 0xc9d0d5 }, // silver-blue glass, slate crown
  retail: { skin: 0xcf9b7a, base: 0x2f2a26, parking: 0xd0b29a, crown: 0xc9a58a, parapet: 0xd6a888 }, // terracotta / sandstone
};

function hatchMaterial(base: number, line: number, spacing: number, opacity: number): THREE.ShaderMaterial {
  const m = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(COLORS.fail) },
      uBase: { value: base },
      uLine: { value: line },
      uSpacing: { value: spacing },
      uStrength: { value: opacity },
    },
    vertexShader: /* glsl */ `
      varying vec3 vPos;
      varying vec3 vNrm;
      void main() {
        vPos = position;
        vNrm = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uBase;
      uniform float uLine;
      uniform float uSpacing;
      uniform float uStrength;
      varying vec3 vPos;
      varying vec3 vNrm;

      // antialiased 45° drafting hatch: line edges use screen-space derivatives, and where the
      // lines get denser than the pixels the mask fades to its average coverage (no moiré)
      float lineMask(vec2 p) {
        float u = (p.x + p.y) / uSpacing;
        float f = fract(u);
        float d = min(f, 1.0 - f);
        float aa = max(fwidth(u), 1e-4);
        const float hw = 0.07;
        float m = 1.0 - smoothstep(hw - aa, hw + aa, d);
        float dense = smoothstep(0.18, 0.45, aa);
        return mix(m, 2.0 * hw, dense);
      }

      void main() {
        float m;
        if (abs(vNrm.y) > 0.55) {
          m = lineMask(vec2(vPos.x, vPos.z));
        } else if (abs(vNrm.x) > abs(vNrm.z)) {
          m = lineMask(vec2(vPos.z, vPos.y));
        } else {
          m = lineMask(vec2(vPos.x, vPos.y));
        }
        float a = (uBase + uLine * m) * uStrength;
        gl_FragColor = vec4(uColor, a);
      }
    `,
    transparent: true,
    depthWrite: true,
    side: THREE.DoubleSide,
  });
  return m;
}

export class ViewMaterials {
  readonly envelope: THREE.MeshStandardMaterial;
  readonly envelopeEdge: THREE.LineBasicMaterial;
  /** Envelope while a rule's carve is focused: steps back so the carve reads. */
  readonly envelopeDim: THREE.MeshStandardMaterial;
  readonly envelopeEdgeDim: THREE.LineBasicMaterial;
  readonly cutawayStrong: THREE.ShaderMaterial;
  /** Depth pre-pass so the hatch draws only the carve's nearest faces (no stacking). */
  readonly cutawayDepth: THREE.MeshBasicMaterial;
  readonly cutawayFaint: THREE.ShaderMaterial;
  readonly cutawayEdge: THREE.LineBasicMaterial;
  readonly cutawayEdgeFaint: THREE.LineBasicMaterial;
  readonly card: THREE.MeshStandardMaterial;
  readonly cardEdge: THREE.LineBasicMaterial;
  readonly ground: THREE.MeshStandardMaterial;
  readonly road: THREE.MeshStandardMaterial;
  readonly plotInk: THREE.MeshBasicMaterial;
  readonly plotHairline: THREE.MeshBasicMaterial;
  readonly handleFill: THREE.MeshBasicMaterial;
  readonly handleMidFill: THREE.MeshBasicMaterial;
  readonly handleEdge: THREE.MeshBasicMaterial;
  /** Upper-floor skin, base (lobby / shopfront), parking screen and roof crown per building type. */
  readonly skin: Record<BuildingType, THREE.MeshStandardMaterial>;
  readonly base: Record<BuildingType, THREE.MeshStandardMaterial>;
  readonly parkingSkin: Record<BuildingType, THREE.MeshStandardMaterial>;
  readonly crown: Record<BuildingType, THREE.MeshStandardMaterial>;
  readonly parapet: Record<BuildingType, THREE.MeshStandardMaterial>;
  /** Podium terrace: pale deck, sage planter strips, slate-teal lap pool (hotel). */
  readonly terraceDeck: THREE.MeshStandardMaterial;
  readonly planter: THREE.MeshStandardMaterial;
  readonly pool: THREE.MeshStandardMaterial;
  readonly roofDeck: THREE.MeshBasicMaterial;
  /** Plot-side ROW boundary (site-plan ink line). */
  readonly rowEdge: THREE.LineBasicMaterial;
  /** Far ROW edge: where the 2:1 height plane starts (dashed brick). */
  readonly farRowEdge: THREE.LineDashedMaterial;
  readonly centreline: THREE.LineDashedMaterial;
  readonly roadAbut: THREE.MeshStandardMaterial;
  readonly conceptGhost: THREE.MeshStandardMaterial;
  readonly conceptEdge: THREE.LineBasicMaterial;
  readonly conceptFloor: THREE.LineBasicMaterial;
  readonly ghostBuilding: THREE.MeshStandardMaterial;
  readonly ghostEdge: THREE.LineDashedMaterial;
  readonly pin: THREE.MeshBasicMaterial;
  readonly flash: THREE.LineBasicMaterial;
  readonly site: Record<string, THREE.MeshBasicMaterial>;
  /** Tuned floors that break a rule: translucent brick. */
  readonly violation: THREE.MeshBasicMaterial;
  readonly violationEdge: THREE.LineBasicMaterial;
  /** Whisper-light dashed wireframe up to the legal height ceiling. */
  readonly capWire: THREE.LineDashedMaterial;
  readonly capWireStrong: THREE.LineDashedMaterial;
  /** Hover-a-rule spotlight (opacity animated by the spotlight layer). */
  readonly spotRed: THREE.MeshBasicMaterial;
  readonly spotRedEdge: THREE.LineBasicMaterial;
  readonly spotRedFaint: THREE.MeshBasicMaterial;
  readonly spotSage: THREE.MeshBasicMaterial;
  /** Roof refuge deck marking (frame + H), painted ink. */
  readonly roofMark: THREE.MeshBasicMaterial;
  readonly spotInk: THREE.MeshBasicMaterial;
  /** Hover highlight for neighboring building in explicit Pick mode. */
  readonly pickHover: THREE.MeshBasicMaterial;
  readonly pickHoverEdge: THREE.LineBasicMaterial;

  constructor() {
    this.violation = new THREE.MeshBasicMaterial({ color: 0xc44536, transparent: true, opacity: 0.48, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    this.violationEdge = new THREE.LineBasicMaterial({ color: 0xc44536, transparent: true, opacity: 0.92 });
    this.capWire = new THREE.LineDashedMaterial({ color: COLORS.ink2, dashSize: 1.2, gapSize: 1.1, transparent: true, opacity: 0.28, depthWrite: false });
    this.capWireStrong = new THREE.LineDashedMaterial({ color: COLORS.ink, dashSize: 1.4, gapSize: 0.9, transparent: true, opacity: 0.8, depthWrite: false });
    this.spotRed = new THREE.MeshBasicMaterial({ color: COLORS.fail, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
    this.spotRedEdge = new THREE.LineBasicMaterial({ color: COLORS.fail, transparent: true, opacity: 0, depthWrite: false });
    this.spotRedFaint = new THREE.MeshBasicMaterial({ color: COLORS.fail, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
    this.spotSage = new THREE.MeshBasicMaterial({ color: COLORS.pass, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    this.spotInk = new THREE.MeshBasicMaterial({ color: COLORS.ink, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
    this.roofMark = new THREE.MeshBasicMaterial({ color: COLORS.ink2, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    this.pickHover = new THREE.MeshBasicMaterial({
      color: 0x9e7832,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    this.pickHoverEdge = new THREE.LineBasicMaterial({ color: COLORS.ink, transparent: true, opacity: 0.75 });

    this.envelope = new THREE.MeshStandardMaterial({
      color: COLORS.envelope,
      roughness: 0.95,
      metalness: 0,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.envelopeEdge = new THREE.LineBasicMaterial({
      color: COLORS.pass,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });
    this.envelopeDim = this.envelope.clone();
    this.envelopeDim.color = new THREE.Color(COLORS.vellum);
    this.envelopeDim.opacity = 0.32;
    this.envelopeEdgeDim = new THREE.LineBasicMaterial({ color: COLORS.ink2, transparent: true, opacity: 0.28, depthWrite: false });
    this.cutawayStrong = hatchMaterial(0.07, 0.5, 1.3, 1);
    this.cutawayStrong.depthFunc = THREE.LessEqualDepth;
    this.cutawayDepth = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: true, side: THREE.DoubleSide });
    this.cutawayFaint = hatchMaterial(0.002, 0.022, 1.0, 0.4);
    this.cutawayFaint.depthWrite = false;
    this.cutawayEdge = new THREE.LineBasicMaterial({
      color: COLORS.fail,
      transparent: true,
      opacity: 0.85,
    });
    this.cutawayEdgeFaint = new THREE.LineBasicMaterial({
      color: COLORS.fail,
      transparent: true,
      opacity: 0.3,
    });
    this.card = new THREE.MeshStandardMaterial({ color: COLORS.card, roughness: 0.96, metalness: 0 });
    patchGroundAO(this.card);
    // Subtle low-opacity graphite edge lines (~14%) on context buildings like a studio maquette
    this.cardEdge = new THREE.LineBasicMaterial({
      color: COLORS.ink,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
    });
    this.ground = new THREE.MeshStandardMaterial({ color: COLORS.ground, roughness: 1, metalness: 0 });
    this.road = new THREE.MeshStandardMaterial({ color: COLORS.road, roughness: 0.98, metalness: 0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    this.plotInk = new THREE.MeshBasicMaterial({ color: COLORS.ink });
    this.plotHairline = new THREE.MeshBasicMaterial({ color: COLORS.ink, transparent: true, opacity: 0.38 });
    this.handleFill = new THREE.MeshBasicMaterial({ color: COLORS.panel });
    this.handleMidFill = new THREE.MeshBasicMaterial({ color: COLORS.paper });
    this.handleEdge = new THREE.MeshBasicMaterial({ color: COLORS.ink });
    const std = (color: number, roughness: number, kind: FacadeKind | null, extra: THREE.MeshStandardMaterialParameters = {}) => {
      const m = new THREE.MeshStandardMaterial({ color, roughness, metalness: 0, ...extra });
      if (kind) patchFacade(m, kind);
      return m;
    };
    const perType = (f: (t: BuildingType) => THREE.MeshStandardMaterial) =>
      ({ condo: f('condo'), hotel: f('hotel'), office: f('office'), retail: f('retail') }) as Record<BuildingType, THREE.MeshStandardMaterial>;
    const T = TYPE_COLORS;
    this.skin = perType((t) => std(T[t].skin, t === 'office' ? 0.5 : 0.86, t));
    this.base = perType((t) => std(T[t].base, 0.8, `${t}-base` as FacadeKind));
    this.parkingSkin = perType((t) => std(T[t].parking, 0.94, 'louvre'));
    this.crown = perType((t) => std(T[t].crown, 0.82, 'crown'));
    this.parapet = perType((t) => std(T[t].parapet, 0.86, null, { side: THREE.DoubleSide }));
    this.terraceDeck = std(0xe4dccd, 0.95, null, { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    this.planter = std(0xa9b996, 1, null, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    this.pool = std(0x5f8a8c, 0.18, null, { metalness: 0.05, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    this.roofDeck = new THREE.MeshBasicMaterial({ color: COLORS.chalk, side: THREE.DoubleSide });
    this.roadAbut = new THREE.MeshStandardMaterial({ color: COLORS.roadAbut, roughness: 0.98, metalness: 0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    this.rowEdge = new THREE.LineBasicMaterial({ color: COLORS.ink, transparent: true, opacity: 0.55 });
    this.farRowEdge = new THREE.LineDashedMaterial({ color: COLORS.fail, dashSize: 2.2, gapSize: 1.2, transparent: true, opacity: 0.7 });
    this.centreline = new THREE.LineDashedMaterial({ color: COLORS.ink2, dashSize: 3.0, gapSize: 1.2, transparent: true, opacity: 0.45 });
    this.conceptGhost = new THREE.MeshStandardMaterial({
      color: COLORS.concept,
      roughness: 1,
      metalness: 0,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
    });
    // Crisp low-opacity graphite edge lines (~16%) on study massing
    this.conceptEdge = new THREE.LineBasicMaterial({
      color: COLORS.ink,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
    });
    this.conceptFloor = new THREE.LineBasicMaterial({
      color: COLORS.ink,
      transparent: true,
      opacity: 0.12,
      depthWrite: false,
    });
    this.ghostBuilding = new THREE.MeshStandardMaterial({
      color: COLORS.card,
      roughness: 1,
      metalness: 0,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });
    this.ghostEdge = new THREE.LineDashedMaterial({
      color: COLORS.ink2,
      dashSize: 1.4,
      gapSize: 1.1,
      transparent: true,
      opacity: 0.45,
    });
    this.pin = new THREE.MeshBasicMaterial({
      color: COLORS.fail,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    this.flash = new THREE.LineBasicMaterial({ color: COLORS.fail, depthTest: false });

    const site = (color: number, opacity = 1) =>
      new THREE.MeshBasicMaterial({
        color,
        transparent: opacity < 1,
        opacity,
        depthWrite: opacity >= 1,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
        side: THREE.DoubleSide,
      });
    this.site = {
      'fire-road': site(0xd6d2c9),
      'fire-truck-pad': site(COLORS.turf, 0.72),
      'ambulance-pad': site(COLORS.turf, 0.72),
      'surface-parking': site(0xd9d5cd),
      permeable: site(COLORS.turf, 0.86),
      pavers: site(0xe2ded6),
      paved: site(0xdcd8d0),
      driveway: site(0xd9d5cd),
      'rear-lane': site(0xd6d2c9),
      'light-court': site(0xece9e2),
      courtyard: site(COLORS.turf, 0.84),
    };
  }

  dispose(): void {
    for (const value of Object.values(this)) {
      if (value instanceof THREE.Material) value.dispose();
    }
    for (const m of Object.values(this.site)) m.dispose();
    for (const rec of [this.skin, this.base, this.parkingSkin, this.crown, this.parapet]) for (const m of Object.values(rec)) m.dispose();
  }
}
