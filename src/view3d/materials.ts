/**
 * Shared materials. SPEC §9.4 palette: flat paper, ink lines, muted brick-red
 * cutaways, sage permeable surfaces. Materials are created once per viewer and
 * reused across result rebuilds; only geometries are replaced.
 */
import * as THREE from 'three';
import { patchFacade, patchGroundAO } from './facade';

export const COLORS = {
  paper: 0xf4efe6,
  panel: 0xfbf8f2,
  ink: 0x1f1d1a,
  ink2: 0x5e5a53,
  hairline: 0xd9d2c5,
  fail: 0xb23a2b, // brick: statutory constraint geometry and loss only
  failTint: 0xe9cfc8,
  pass: 0x5e7a55,
  passTint: 0xd5dfcc,
  flag: 0xb08a3e,
  card: 0xe2dccf, // context: neutral card, a step greyer than the basswood concept
  ground: 0xf2ede4, // light architectural paper: the model pops off it
  road: 0xcdc3b1, // ROW strip: distinct from paper ground
  roadAbut: 0xbfb39d, // the plot's own road ROW
  envelope: 0xb7c6a9, // sage tint: the allowed volume (idle)
  vellum: 0xe6dfd2, // warm stone: what remains while a carve is shown (no red over green)
  chalk: 0xeeebe5, // pale concrete: the open roof deck
  concept: 0xfdfbf6,
  parking: 0xb2b6b5, // cool flat stone grey: parking floors read as drag
  lobby: 0xddd5c6, // warm stone: ground-floor lobby
  basswood: 0xf1e9db, // warm cream: saleable floors
} as const;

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
  readonly concept: THREE.MeshStandardMaterial;
  readonly conceptParking: THREE.MeshStandardMaterial;
  readonly conceptLobby: THREE.MeshStandardMaterial;
  readonly parapet: THREE.MeshStandardMaterial;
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
  /** Studio-model trees: faceted sage foam crowns on thin basswood trunks. */
  readonly treeCrown: THREE.MeshStandardMaterial;
  readonly treeTrunk: THREE.MeshStandardMaterial;
  /** Roof refuge deck marking (frame + H), painted ink. */
  readonly roofMark: THREE.MeshBasicMaterial;
  readonly spotInk: THREE.MeshBasicMaterial;

  constructor() {
    this.violation = new THREE.MeshBasicMaterial({ color: 0xc44536, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    this.violationEdge = new THREE.LineBasicMaterial({ color: 0xc44536, transparent: true, opacity: 0.95 });
    this.capWire = new THREE.LineDashedMaterial({ color: COLORS.ink2, dashSize: 1.2, gapSize: 1.1, transparent: true, opacity: 0.32, depthWrite: false });
    this.capWireStrong = new THREE.LineDashedMaterial({ color: COLORS.ink, dashSize: 1.4, gapSize: 0.9, transparent: true, opacity: 0.85, depthWrite: false });
    this.spotRed = new THREE.MeshBasicMaterial({ color: COLORS.fail, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
    this.spotRedEdge = new THREE.LineBasicMaterial({ color: COLORS.fail, transparent: true, opacity: 0, depthWrite: false });
    this.spotRedFaint = new THREE.MeshBasicMaterial({ color: COLORS.fail, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
    this.spotSage = new THREE.MeshBasicMaterial({ color: COLORS.pass, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    this.spotInk = new THREE.MeshBasicMaterial({ color: COLORS.ink, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
    this.treeCrown = new THREE.MeshStandardMaterial({ color: 0xa7b496, roughness: 1, metalness: 0, flatShading: true });
    this.treeTrunk = new THREE.MeshStandardMaterial({ color: 0x9a8c74, roughness: 1, metalness: 0 });
    this.roofMark = new THREE.MeshBasicMaterial({ color: COLORS.ink2, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    this.envelope = new THREE.MeshStandardMaterial({
      color: COLORS.envelope,
      roughness: 1,
      metalness: 0,
      transparent: true,
      opacity: 0.26,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.envelopeEdge = new THREE.LineBasicMaterial({
      color: COLORS.pass,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
    });
    // while a carve is focused the remaining volume goes neutral vellum, not sage:
    // brick hatch over green reads as brown mud
    this.envelopeDim = this.envelope.clone();
    this.envelopeDim.color = new THREE.Color(COLORS.vellum);
    this.envelopeDim.opacity = 0.34;
    this.envelopeEdgeDim = new THREE.LineBasicMaterial({ color: COLORS.ink2, transparent: true, opacity: 0.32, depthWrite: false });
    // airy drafting overlay: light fill, thin lines, nearest surface only (see cutawayDepth)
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
    this.card = new THREE.MeshStandardMaterial({ color: COLORS.card, roughness: 1, metalness: 0 });
    patchGroundAO(this.card);
    this.cardEdge = new THREE.LineBasicMaterial({
      color: COLORS.ink,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    this.ground = new THREE.MeshStandardMaterial({ color: COLORS.ground, roughness: 1, metalness: 0 });
    // pulled towards the camera so the ROW strip never z-fights the ground plane it lies on
    this.road = new THREE.MeshStandardMaterial({ color: COLORS.road, roughness: 1, metalness: 0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    this.plotInk = new THREE.MeshBasicMaterial({ color: COLORS.ink });
    this.plotHairline = new THREE.MeshBasicMaterial({ color: COLORS.ink, transparent: true, opacity: 0.55 });
    // handles are ground objects: opaque and depth-tested, so the translucent envelope and
    // nearby buildings sit in front of them (no polka dots shining through the volume)
    this.handleFill = new THREE.MeshBasicMaterial({ color: COLORS.panel });
    this.handleMidFill = new THREE.MeshBasicMaterial({ color: COLORS.paper });
    this.handleEdge = new THREE.MeshBasicMaterial({ color: COLORS.ink });
    this.concept = new THREE.MeshStandardMaterial({
      color: COLORS.basswood,
      roughness: 0.9,
      metalness: 0,
    });
    this.conceptParking = new THREE.MeshStandardMaterial({
      color: COLORS.parking,
      roughness: 1,
      metalness: 0,
    });
    this.conceptLobby = new THREE.MeshStandardMaterial({ color: COLORS.lobby, roughness: 1, metalness: 0 });
    patchFacade(this.concept, 'glass');
    patchFacade(this.conceptParking, 'louvre');
    patchFacade(this.conceptLobby, 'lobby');
    this.parapet = new THREE.MeshStandardMaterial({ color: COLORS.basswood, roughness: 0.9, metalness: 0, side: THREE.DoubleSide });
    this.roofDeck = new THREE.MeshBasicMaterial({ color: COLORS.chalk, side: THREE.DoubleSide });
    this.roadAbut = new THREE.MeshStandardMaterial({ color: COLORS.roadAbut, roughness: 1, metalness: 0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    this.rowEdge = new THREE.LineBasicMaterial({ color: COLORS.ink, transparent: true, opacity: 0.85 });
    this.farRowEdge = new THREE.LineDashedMaterial({ color: COLORS.fail, dashSize: 2.2, gapSize: 1.2 });
    this.centreline = new THREE.LineDashedMaterial({ color: COLORS.ink2, dashSize: 3.0, gapSize: 1.2, transparent: true, opacity: 0.6 });
    this.conceptGhost = new THREE.MeshStandardMaterial({
      color: COLORS.concept,
      roughness: 1,
      metalness: 0,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
    });
    this.conceptEdge = new THREE.LineBasicMaterial({
      color: COLORS.ink,
      transparent: true,
      opacity: 0.8,
    });
    this.conceptFloor = new THREE.LineBasicMaterial({
      color: COLORS.ink,
      transparent: true,
      opacity: 0.26,
      depthWrite: false,
    });
    this.ghostBuilding = new THREE.MeshStandardMaterial({
      color: COLORS.card,
      roughness: 1,
      metalness: 0,
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
    });
    this.ghostEdge = new THREE.LineDashedMaterial({
      color: COLORS.ink2,
      dashSize: 1.4,
      gapSize: 1.1,
      transparent: true,
      opacity: 0.55,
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
      'fire-road': site(0xd2cabb),
      'fire-truck-pad': site(COLORS.pass, 0.24),
      'ambulance-pad': site(COLORS.pass, 0.24),
      'surface-parking': site(0xd7d0c3),
      permeable: site(COLORS.pass, 0.32),
      pavers: site(0xe3ddd1),
      paved: site(0xdcd5c8),
      driveway: site(0xd7d0c3),
      'rear-lane': site(0xd2cabb),
      'light-court': site(0xefe9de),
      courtyard: site(0xefe9de),
    };
  }

  dispose(): void {
    for (const value of Object.values(this)) {
      if (value instanceof THREE.Material) value.dispose();
    }
    for (const m of Object.values(this.site)) m.dispose();
  }
}
