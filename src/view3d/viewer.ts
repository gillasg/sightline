/**
 * Imperative three.js viewer ("a printed architectural study", SPEC §9.4).
 *
 * PUBLIC entry point is createViewer() in ./index.ts. Everything here works in
 * the focus-relative THREE frame (see ./frame.ts): nine metres of context are
 * ~1e-5 of a float32 buffer, so nothing jitters.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { ContextBuilding } from '../contracts/site';
import type { CheckResult, ConceptKind, EngineResult, Regime } from '../contracts/engine';
import type { Polygon, Ring, Vec2 } from '../contracts/geometry';
import type { RuleId } from '../contracts/rules';
import type { Focus } from './frame';
import { ringCentroid } from './frame';
import { computeSun, sunDirectionThree } from './sun';
import {
  findSelfIntersections,
  findPlotOverlaps,
  insertVertex,
  moveVertex,
  ringBBox,
  ringIsSimple,
} from './plot';
import { COLORS, ViewMaterials } from './materials';
import { buildContextLayer, type ContextLayer, type ContextRoad } from './contextLayer';
import { EnvelopeLayer } from './envelopeLayer';
import { ConceptLayer } from './conceptLayer';
import { GhostLayer } from './ghostLayer';
import { PlotLayer } from './plotLayer';
import { LabelLayer, type SafeInsets } from './labels';
import { RoadEdgeLayer } from './roadEdgeLayer';
import { SectionLayer, type SectionCut3D } from './sectionLayer';
import { SiteExtrasLayer, type StationPin } from './siteExtrasLayer';
import { nearestHandle, HANDLE_HIT_RADIUS_PX } from './handles';
import { SpotlightLayer } from './spotlightLayer';
import { duskUniform } from './facade';
import { pickBuilding } from './pick';
import type { TunedView } from './conceptLayer';

export interface ViewerOptions {
  onPlotChange(ring: Ring, o: { commit: boolean }): void;
  onRefuse(msg: string): void;
  onPinClick?(ruleId: RuleId): void;
  onCutawayClick?(ruleId: RuleId): void;
  /** A clean click on a context building (null: a click on empty ground). */
  onBuildingPick?(pick: { building: ContextBuilding; screen: [number, number] } | null): void;
}

export interface ViewerView {
  mode: 'allowed' | 'concepts';
  regime: Regime;
  selectedConcept: ConceptKind | null;
  focusRule: RuleId | null;
  editable: boolean;
}

export interface ViewerStats {
  fps: number;
  drawCalls: number;
  triangles: number;
}

export interface Viewer {
  setContext(buildings: ContextBuilding[], roads: { centreline: Vec2[]; width: number; name?: string }[]): void;
  setPlot(ring: Ring, roadEdgeIndices: number[]): void;
  setResult(result: EngineResult | null, checks: CheckResult[]): void;
  setView(v: ViewerView): void;
  setSun(date: Date): void;
  setLighting(kind: 'day' | 'dusk'): void;
  setCamera(kind: 'perspective' | 'axonometric'): void;
  frame(): void;
  setSafeInsets(i: SafeInsets): void;
  setAreaUnit(u: 'm2' | 'sqwah' | 'sqft'): void;
  setSection(cut: SectionCut3D | null): void;
  /** Canals / water polygons and nearby rail stations (with the plot centre for the 500 m ring). */
  setSiteExtras(water: Polygon[], stations: StationPin[], centre: Vec2 | null): void;
  /** One-shot camera preset: iso (axonometric-style three-quarter), street (eye level from the frontage), top (plan). */
  setViewPreset(kind: 'iso' | 'street' | 'top'): void;
  /** Live tuner result for the selected concept (red violating floors), or null. */
  setTuned(t: TunedView | null): void;
  /** Light up one rule's constraint in 3D (null fades it out). */
  setSpotlight(rule: RuleId | null): void;
  stats(): ViewerStats;
  dispose(): void;
}

interface DragState {
  pointerId: number;
  index: number;
  startRing: Ring;
  lastValid: Ring;
  moved: boolean;
  refused: boolean;
  startedAt: number;
}

const DEG = Math.PI / 180;
// A three-quarter aerial from the north-west: the low-rise side of the
// Sukhumvit blocks, so the default camera does not start inside a tower.
const DEFAULT_DIR = new THREE.Vector3(-0.58, 0.95, -0.62).normalize();

// "Day" is the paper-study baseline; "dusk" is a restrained evening read:
// a lower, warmer key light and a cooler, dimmer hemisphere, with a slightly
// darker ground tint. No bloom, no gradients, no sky — just light colours.
// warm cream key sun, cool sky / warm ground bounce: lit faces glow cream, shaded faces read cool stone
const DAY_LIGHT = {
  sun: 0xfff3dc,
  sunIntensity: 2.3,
  hemiSky: 0xdce6f2,
  hemiGround: 0xc8bfa9,
  hemiIntensity: 1.15,
} as const;

const DUSK_LIGHT = {
  sun: 0xffc98d,
  sunIntensity: 1.25,
  hemiSky: 0xd7dce6,
  hemiGround: 0xa99f92,
  hemiIntensity: 0.5,
  belowIntensity: 0.28,
  ground: 0xe6dfd1,
} as const;

/** Twilight paper: a cool, slightly darker sheet so the warm glazing reads at Dusk. */
const DUSK_SKY = 0xd9dbe0;

export function createViewer(container: HTMLElement, opts: ViewerOptions): Viewer {
  return new ViewerImpl(container, opts);
}

class ViewerImpl implements Viewer {
  private container: HTMLElement;
  private opts: ViewerOptions;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private perspective: THREE.PerspectiveCamera;
  private ortho: THREE.OrthographicCamera;
  private controls: OrbitControls;
  private raycaster = new THREE.Raycaster();
  private materials = new ViewMaterials();
  private labels: LabelLayer;
  private safeInsets: SafeInsets = { top: 0, right: 0, bottom: 0, left: 0 };

  private context: ContextLayer | null = null;
  private ghostLayer = new GhostLayer();
  private roadEdgeLayer = new RoadEdgeLayer();
  private sectionLayer = new SectionLayer();
  private sectionCut: SectionCut3D | null = null;
  private markLabels: LabelLayer;
  private extraLabels: LabelLayer;
  private measureLabels: LabelLayer;
  private extras = new SiteExtrasLayer();
  private extrasData: { water: Polygon[]; stations: StationPin[]; centre: Vec2 | null } = { water: [], stations: [], centre: null };
  private envelopeLayer = new EnvelopeLayer();
  private conceptLayer = new ConceptLayer();
  private spotlight = new SpotlightLayer(this.materials);
  private tuned: TunedView | null = null;
  private plotLayer: PlotLayer;

  private sunLight: THREE.DirectionalLight;
  private hemi: THREE.HemisphereLight;
  private lighting: 'day' | 'dusk' = 'day';
  private sunAbove = false;

  private buildings: ContextBuilding[] = [];
  private roads: ContextRoad[] = [];
  private plotRing: Ring | null = null;
  private roadEdgeIndices: number[] = [];
  private result: EngineResult | null = null;
  private checks: CheckResult[] = [];
  private focus: Focus = { x: 0, y: 0 };
  private focusSet = false;
  private ghostIds = new Set<string>();
  private ghostSig = '';
  private view: ViewerView = {
    mode: 'allowed',
    regime: 'ordinary',
    selectedConcept: null,
    focusRule: null,
    editable: true,
  };
  private cameraKind: 'perspective' | 'axonometric' = 'perspective';
  private framed = false;
  /** Until the user orbits/zooms, re-frame on resize (first layout, rotation). */
  private userMoved = false;
  private orthoHalfHeight = 90;

  private width = 1;
  private height = 1;
  private small: boolean;
  private dirty = true;
  /** Shadow map is world-fixed: redraw it only when the scene or sun changes, never for camera-only frames. */
  private shadowDirty = true;
  /** View-projection of the last drawn frame: camera creep below a fraction of a pixel is not redrawn. */
  private lastVP: THREE.Matrix4 | null = null;
  private raf = 0;
  private disposed = false;
  private resizeObserver: ResizeObserver | null = null;

  private renderTimes: number[] = [];
  private lastRenderAt = 0;
  private drawCalls = 0;
  private triangles = 0;
  private lastFps = 0;

  private pointerIds = new Set<number>();
  private touchIds = new Set<number>();
  private drag: DragState | null = null;
  private pendingPlot: Ring | null = null;
  private pointerDown: { id: number; x: number; y: number; time: number } | null = null;
  private flashTimer: number | null = null;

  // camera-only: redraw the frame, keep the shadow map
  private onControlsChange = (): void => {
    this.dirty = true;
  };
  private onPointerDown = (e: PointerEvent): void => this.handlePointerDown(e);
  private onPointerMove = (e: PointerEvent): void => this.handlePointerMove(e);
  private onPointerUp = (e: PointerEvent): void => this.handlePointerUp(e);
  private onPointerCancel = (e: PointerEvent): void => this.handlePointerUp(e, true);

  constructor(container: HTMLElement, opts: ViewerOptions) {
    this.container = container;
    this.opts = opts;

    if (getComputedStyle(container).position === 'static') container.style.position = 'relative';
    container.style.overflow = 'hidden';

    const width = Math.max(1, container.clientWidth || 800);
    const height = Math.max(1, container.clientHeight || 600);
    this.width = width;
    this.height = height;
    this.small = width < 760 || window.innerWidth < 760;

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    const dprCap = this.small ? 1.5 : 2;
    this.renderer.setPixelRatio(Math.min(dprCap, window.devicePixelRatio || 1));
    this.renderer.setSize(width, height);
    this.renderer.setClearColor(new THREE.Color(COLORS.paper), 1);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    // the sun and the city do not move with the camera: the shadow map is redrawn on demand only
    this.renderer.shadowMap.autoUpdate = false;
    // filmic tone mapping (zero-cost, no post-processing passes)
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    const canvas = this.renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.touchAction = 'none';
    container.appendChild(canvas);

    this.scene.background = new THREE.Color(COLORS.paper);
    // the city dissolves into the paper towards the far tile edge
    this.scene.fog = new THREE.Fog(COLORS.paper, 380, 720);

    const aspect = width / height;
    this.perspective = new THREE.PerspectiveCamera(30, aspect, 0.5, 9000);
    this.perspective.position.set(80, 95, 110);
    this.ortho = new THREE.OrthographicCamera(-100, 100, 100, -100, 0.5, 12000);
    this.ortho.position.copy(this.perspective.position);
    this.updateOrthoFrustum();

    this.controls = new OrbitControls(this.perspective, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.085;
    this.controls.screenSpacePanning = false;
    this.controls.minPolarAngle = 0.05;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.02;
    this.controls.minDistance = 8;
    this.controls.maxDistance = 2600;
    this.controls.rotateSpeed = 0.75;
    this.controls.panSpeed = 0.85;
    this.controls.zoomSpeed = 0.9;
    this.controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
    this.controls.target.set(0, 1.5, 0);
    this.controls.addEventListener('change', this.onControlsChange);
    this.controls.addEventListener('start', () => {
      this.userMoved = true;
    });

    // ---- ground ---------------------------------------------------------
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000), this.materials.ground);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    ground.name = 'ground';
    this.scene.add(ground);

    // ---- light ----------------------------------------------------------
    this.hemi = new THREE.HemisphereLight(0xfffdf6, 0xd9d1c3, 0.85);
    this.scene.add(this.hemi);
    this.sunLight = new THREE.DirectionalLight(0xfff2dd, 1.9);
    this.sunLight.castShadow = true;
    this.sunLight.target.position.set(0, 0, 0);
    this.scene.add(this.sunLight, this.sunLight.target);
    const mapSize = this.small || (window.devicePixelRatio || 1) <= 1 ? 1024 : 2048;
    this.sunLight.shadow.mapSize.set(mapSize, mapSize);
    this.sunLight.shadow.bias = -0.0006;
    this.sunLight.shadow.normalBias = 0.35;
    this.updateShadowBounds();

    this.plotLayer = new PlotLayer(this.materials);
    this.scene.add(
      this.extras.group,
      this.roadEdgeLayer.group,
      this.sectionLayer.group,
      this.ghostLayer.group,
      this.envelopeLayer.group,
      this.conceptLayer.group,
      this.plotLayer.group,
      this.spotlight.group,
    );
    this.conceptLayer.group.visible = false;

    this.labels = new LabelLayer(container);
    this.markLabels = new LabelLayer(container);
    this.extraLabels = new LabelLayer(container);
    this.measureLabels = new LabelLayer(container);
    this.setSun(new Date());
    this.setCamera('perspective');

    // ---- resize + input -------------------------------------------------
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.resize());
      this.resizeObserver.observe(container);
    } else {
      window.addEventListener('resize', this.resizeBound);
    }
    canvas.addEventListener('pointerdown', this.onPointerDown, { capture: true });
    canvas.addEventListener('pointermove', this.onPointerMove, { capture: true });
    canvas.addEventListener('pointerup', this.onPointerUp, { capture: true });
    canvas.addEventListener('pointercancel', this.onPointerCancel, { capture: true });

    this.raf = requestAnimationFrame(this.loop);
  }

  private resizeBound = (): void => this.resize();

  private activeCamera(): THREE.PerspectiveCamera | THREE.OrthographicCamera {
    return this.cameraKind === 'axonometric' ? this.ortho : this.perspective;
  }

  private updateOrthoFrustum(): void {
    const aspect = Math.max(0.01, this.width / this.height);
    const h = Math.max(2, this.orthoHalfHeight);
    this.ortho.left = -h * aspect;
    this.ortho.right = h * aspect;
    this.ortho.top = h;
    this.ortho.bottom = -h;
    this.ortho.updateProjectionMatrix();
  }

  private resize(): void {
    if (this.disposed) return;
    const w = Math.max(1, this.container.clientWidth || this.width);
    const h = Math.max(1, this.container.clientHeight || this.height);
    if (w === this.width && h === this.height) return;
    this.width = w;
    this.height = h;
    this.renderer.setSize(w, h);
    this.perspective.aspect = w / h;
    this.perspective.updateProjectionMatrix();
    this.updateOrthoFrustum();
    this.applyViewOffset();
    if (this.framed && !this.userMoved) this.frame();
    this.invalidate();
  }

  private invalidate(): void {
    this.dirty = true;
    this.shadowDirty = true;
  }

  /**
   * Keep the depth range tight around what is visible. A fixed 0.5–9000 m range leaves ~1 cm depth steps
   * at 300 m, so road ribbons 2 cm above the ground z-fight (and their shadows flicker) as the camera moves.
   * Beyond focus + 720 m everything is already fogged into the paper, so nothing visible is clipped.
   */
  private fitDepthRange(): void {
    const cam = this.perspective;
    if (this.cameraKind !== 'perspective') return;
    const d = cam.position.distanceTo(this.controls.target);
    const near = Math.min(10, Math.max(0.5, Math.min(d * 0.02, cam.position.y * 0.8)));
    const far = d + 900;
    if (Math.abs(cam.near - near) > near * 0.02 || Math.abs(cam.far - far) > far * 0.02) {
      cam.near = near;
      cam.far = far;
      cam.updateProjectionMatrix();
    }
  }

  /** Largest on-screen shift (px) of a few points around the focus since the last drawn frame. */
  private screenShiftPx(vp: THREE.Matrix4): number {
    if (!this.lastVP) return Infinity;
    const r = this.fit().radius;
    const t = this.controls.target;
    let worst = 0;
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    for (const [x, y, z] of [[0, 0, 0], [r, 0, 0], [-r, 0, 0], [0, r, 0], [0, 0, r], [0, 0, -r]] as const) {
      a.set(t.x + x, t.y + y, t.z + z).applyMatrix4(this.lastVP);
      b.set(t.x + x, t.y + y, t.z + z).applyMatrix4(vp);
      worst = Math.max(worst, Math.abs(a.x - b.x) * this.width * 0.5, Math.abs(a.y - b.y) * this.height * 0.5);
    }
    return worst;
  }

  // ---------------------------------------------------------------------
  // Data setters
  // ---------------------------------------------------------------------

  setContext(buildings: ContextBuilding[], roads: { centreline: Vec2[]; width: number; name?: string }[]): void {
    if (this.disposed) return;
    this.buildings = buildings ?? [];
    this.roads = (roads ?? []).map((r) => ({ centreline: r.centreline, width: r.width, name: r.name }));
    this.rebuildContext();
    this.refreshGhosts();
    this.invalidate();
  }

  setPlot(ring: Ring, roadEdgeIndices: number[]): void {
    if (this.disposed || !ring || ring.length < 3) return;
    const previousFocus = this.focus;
    const first = !this.focusSet;
    const centroid = ringCentroid(ring);
    const moved = Math.hypot(centroid[0] - previousFocus.x, centroid[1] - previousFocus.y);
    const refocus = first || moved > 40;
    if (refocus) {
      this.focus = { x: centroid[0], y: centroid[1] };
      this.focusSet = true;
    }
    this.plotRing = ring.map((p) => [p[0], p[1]]);
    this.roadEdgeIndices = roadEdgeIndices.slice();
    this.plotLayer.setRing(this.plotRing, this.roadEdgeIndices, this.focus);
    if (refocus) {
      if (this.buildings.length > 0) this.rebuildContext();
      this.ghostSig = '';
      this.ghostIds = new Set();
      this.rebuildEnvelope();
      this.rebuildConcepts();
      this.rebuildExtras();
    }
    this.refreshGhosts();
    if (first || refocus) {
      this.updateShadowBounds();
      this.frame();
    }
    this.invalidate();
  }

  setResult(result: EngineResult | null, checks: CheckResult[]): void {
    if (this.disposed) return;
    this.result = result;
    this.checks = checks ?? [];
    if (result && !this.plotRing) {
      this.setPlot(result.plot, []);
    }
    this.rebuildEnvelope();
    this.rebuildConcepts();
    this.spotlight.refresh(result, this.view.regime, this.focus);
    this.refreshLabels();
    if (this.framed && !this.userMoved && this.view.mode === 'concepts') this.frame();
    this.invalidate();
  }

  setView(v: ViewerView): void {
    if (this.disposed) return;
    const prev = this.view;
    this.view = {
      mode: v.mode,
      regime: v.regime,
      selectedConcept: v.selectedConcept,
      focusRule: v.focusRule,
      editable: v.editable,
    };
    this.plotLayer.setEditable(v.editable);
    if (!v.editable) this.cancelDrag(true);

    const relayout = prev.regime !== v.regime || prev.focusRule !== v.focusRule;
    const remass =
      prev.selectedConcept !== v.selectedConcept || prev.mode !== v.mode || prev.regime !== v.regime;
    if (relayout) this.rebuildEnvelope();
    if (v.mode !== 'allowed') this.spotlight.set(null, this.result, v.regime, this.focus);
    else if (prev.regime !== v.regime) this.spotlight.refresh(this.result, v.regime, this.focus);
    if (remass) this.rebuildConcepts();
    this.envelopeLayer.setVisible(v.mode === 'allowed');
    this.conceptLayer.setVisible(v.mode === 'concepts');
    // existing buildings on the plot ("to be demolished") only clutter a design view
    this.ghostLayer.group.visible = v.mode === 'allowed';
    if (prev.mode !== v.mode || prev.selectedConcept !== v.selectedConcept) {
      if (!this.userMoved) this.frame();
    }
    this.refreshLabels();
    this.invalidate();
  }

  setTuned(t: TunedView | null): void {
    if (this.disposed || t === this.tuned) return;
    this.tuned = t;
    this.rebuildConcepts();
    this.refreshLabels();
    this.invalidate();
  }

  setSpotlight(rule: RuleId | null): void {
    if (this.disposed) return;
    // only the What's-allowed view carries the envelope the rules are drawn against
    const r = this.view.mode === 'allowed' ? rule : null;
    if (this.spotlight.set(r, this.result, this.view.regime, this.focus)) this.dirty = true;
  }

  setSun(date: Date): void {
    if (this.disposed) return;
    const sun = computeSun(date);
    const valid = Number.isFinite(sun.altitudeDeg) && sun.direction.every((v) => Number.isFinite(v));
    this.sunAbove = valid && sun.aboveHorizon;
    if (this.sunAbove) {
      const [sx, sy, sz] = sunDirectionThree(sun);
      const dist = 650;
      this.sunLight.position.set(sx * dist, sy * dist, sz * dist);
    }
    this.applyLighting();
    this.updateShadowBounds();
    this.invalidate();
  }

  setLighting(kind: 'day' | 'dusk'): void {
    if (this.disposed || kind === this.lighting) return;
    this.lighting = kind;
    this.applyLighting();
    this.invalidate();
  }

  /**
   * Light colours/intensities for the current lighting + sun state. Only
   * colours and intensities change here — the sun position and shadow direction
   * always follow the chosen time.
   */
  private applyLighting(): void {
    const dusk = this.lighting === 'dusk';
    // dusk: a cool twilight paper behind the model, and warm light in the glazed bays
    duskUniform.value = dusk ? 1 : 0;
    const sky = dusk ? DUSK_SKY : COLORS.paper;
    if (this.scene.background instanceof THREE.Color) this.scene.background.setHex(sky);
    (this.scene.fog as THREE.Fog | null)?.color.setHex(sky);
    if (!this.sunAbove) {
      this.sunLight.intensity = 0;
      this.sunLight.castShadow = false;
      this.hemi.intensity = dusk ? DUSK_LIGHT.belowIntensity : 0.42;
      this.materials.ground.color.setHex(dusk ? DUSK_LIGHT.ground : COLORS.ground);
      return;
    }
    if (dusk) {
      this.sunLight.color.setHex(DUSK_LIGHT.sun);
      this.sunLight.intensity = DUSK_LIGHT.sunIntensity;
      this.sunLight.castShadow = true;
      this.hemi.color.setHex(DUSK_LIGHT.hemiSky);
      this.hemi.groundColor.setHex(DUSK_LIGHT.hemiGround);
      this.hemi.intensity = DUSK_LIGHT.hemiIntensity;
      this.materials.ground.color.setHex(DUSK_LIGHT.ground);
    } else {
      this.sunLight.color.setHex(DAY_LIGHT.sun);
      this.sunLight.intensity = DAY_LIGHT.sunIntensity;
      this.sunLight.castShadow = true;
      this.hemi.color.setHex(DAY_LIGHT.hemiSky);
      this.hemi.groundColor.setHex(DAY_LIGHT.hemiGround);
      this.hemi.intensity = DAY_LIGHT.hemiIntensity;
      this.materials.ground.color.setHex(COLORS.ground);
    }
  }

  setCamera(kind: 'perspective' | 'axonometric'): void {
    if (this.disposed) return;
    if (kind === this.cameraKind) {
      this.invalidate();
      return;
    }
    const target = this.controls.target.clone();
    if (kind === 'axonometric') {
      const distance = Math.max(60, this.perspective.position.distanceTo(target));
      const dir = this.perspective.position.clone().sub(target);
      if (dir.lengthSq() < 1e-4) dir.copy(DEFAULT_DIR);
      dir.normalize();
      this.ortho.position.copy(target).addScaledVector(dir, distance);
      this.ortho.up.set(0, 1, 0);
      this.ortho.lookAt(target);
      const { radius } = this.fit();
      this.orthoHalfHeight = Math.max(12, radius * 1.55);
      this.updateOrthoFrustum();
      this.cameraKind = 'axonometric';
      this.controls.object = this.ortho;
      this.controls.minZoom = 0.08;
      this.controls.maxZoom = 40;
    } else {
      const distance = Math.max(40, this.ortho.position.distanceTo(target));
      const dir = this.ortho.position.clone().sub(target).normalize();
      this.perspective.position.copy(target).addScaledVector(dir, distance);
      this.perspective.up.set(0, 1, 0);
      this.perspective.lookAt(target);
      this.cameraKind = 'perspective';
      this.controls.object = this.perspective;
      this.controls.minZoom = 0;
      this.controls.maxZoom = Infinity;
    }
    this.controls.update();
    this.invalidate();
  }

  setAreaUnit(u: 'm2' | 'sqwah' | 'sqft'): void {
    if (this.disposed || this.envelopeLayer.areaUnit === u) return;
    this.envelopeLayer.areaUnit = u;
    this.rebuildEnvelope();
    this.refreshLabels();
    this.invalidate();
  }

  setSiteExtras(water: Polygon[], stations: StationPin[], centre: Vec2 | null): void {
    if (this.disposed) return;
    this.extrasData = { water, stations, centre };
    this.rebuildExtras();
    this.invalidate();
  }

  private rebuildExtras(): void {
    const { water, stations, centre } = this.extrasData;
    this.extras.setWater(water, this.focus);
    this.extras.setStations(stations, centre, this.focus);
    this.extraLabels.clear();
    for (const a of this.extras.anchors) this.extraLabels.add({ text: a.text, position: a.position, variant: 'station', edge: a.edge });
  }

  setViewPreset(kind: 'iso' | 'street' | 'top'): void {
    if (this.disposed) return;
    const { cx, cz, radius, height } = this.fit();
    const camera = this.activeCamera();
    this.userMoved = true;
    if (kind === 'street') {
      // eye level (1.6 m) across the road from the frontage, looking back at the plot
      let dx = DEFAULT_DIR.x;
      let dz = DEFAULT_DIR.z;
      const ring = this.plotRing;
      const e = this.roadEdgeIndices[0];
      if (ring && e !== undefined && ring.length > 2) {
        const a = ring[e];
        const b = ring[(e + 1) % ring.length];
        const mx = (a[0] + b[0]) / 2 - this.focus.x;
        const mz = -((a[1] + b[1]) / 2 - this.focus.y);
        const L = Math.hypot(mx - cx, mz - cz);
        if (L > 1) {
          dx = (mx - cx) / L;
          dz = (mz - cz) / L;
        }
      }
      const L0 = Math.hypot(dx, dz) || 1;
      // far enough back that the full height fits a 30° field of view, with sky above
      const topH = Math.min(height, 160);
      const dist = Math.max(70, radius * 2.6, topH * 3.2);
      const target = new THREE.Vector3(cx, Math.max(topH * 0.4, 6), cz);
      camera.position.set(cx + (dx / L0) * dist, 1.6, cz + (dz / L0) * dist);
      camera.up.set(0, 1, 0);
      camera.lookAt(target);
      this.controls.target.copy(target);
      if (this.cameraKind === 'axonometric') {
        this.orthoHalfHeight = Math.max(20, height * 0.75);
        this.updateOrthoFrustum();
      }
      this.controls.update();
      this.invalidate();
      return;
    }
    // top: a steep plan-oblique (about 73° down); a near-vertical camera rendered the city blank
    const dir = kind === 'top' ? new THREE.Vector3(0.0, 1, -0.3).normalize() : DEFAULT_DIR.clone();
    camera.position.copy(this.controls.target).addScaledVector(dir, Math.max(60, camera.position.distanceTo(this.controls.target)));
    this.frame();
  }

  /** Live lengths of the two edges meeting the dragged vertex. */
  private showDragLengths(ring: Ring, index: number): void {
    this.measureLabels.clear();
    const n = ring.length;
    for (const [i, j] of [[(index - 1 + n) % n, index], [index, (index + 1) % n]]) {
      const a = ring[i];
      const b = ring[j];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len < 0.5) continue;
      const pos = new THREE.Vector3((a[0] + b[0]) / 2 - this.focus.x, 0.6, -((a[1] + b[1]) / 2 - this.focus.y));
      this.measureLabels.add({ text: `${len.toFixed(1)} m`, position: pos, variant: 'measure' });
    }
  }

  /** Screen areas covered by UI chrome; labels stay clear of them. */
  setSection(cut: SectionCut3D | null): void {
    this.sectionCut = cut;
    this.rebuildSection();
    this.invalidate();
  }

  private rebuildSection(): void {
    this.sectionLayer.rebuild(this.sectionCut, this.focus);
    this.markLabels.clear();
    const an = this.sectionLayer.anchors;
    if (an) {
      this.markLabels.add({ text: 'A', position: an.a, variant: 'mark' });
      this.markLabels.add({ text: 'A′', position: an.b, variant: 'mark' });
    }
  }

  setSafeInsets(i: SafeInsets): void {
    this.safeInsets = i;
    this.applyViewOffset();
    if (this.framed && !this.userMoved) this.frame();
    this.invalidate();
  }

  /** Visible canvas region (minus UI chrome), px. */
  private visibleSize(): { w: number; h: number } {
    const { top, right, bottom } = this.safeInsets;
    const w = this.width - right;
    const h = this.height - top - bottom;
    return w > 120 && h > 120 ? { w, h } : { w: this.width, h: this.height };
  }

  /** Centre the camera's principal point in the visible region. */
  private applyViewOffset(): void {
    const { top, right, bottom } = this.safeInsets;
    const vis = this.visibleSize();
    for (const cam of [this.perspective, this.ortho]) {
      if (vis.w === this.width && vis.h === this.height) cam.clearViewOffset();
      else cam.setViewOffset(this.width, this.height, right / 2, (bottom - top) / 2, this.width, this.height);
      cam.updateProjectionMatrix();
    }
  }

  frame(): void {
    if (this.disposed) return;
    const { cx, cz, radius } = this.fit();
    const hTop = Math.min(this.fit().height, 160);
    const target = new THREE.Vector3(cx, Math.min(hTop * 0.35, 40), cz);
    const camera = this.activeCamera();
    const dir = this.framed ? camera.position.clone().sub(this.controls.target) : DEFAULT_DIR.clone();
    if (dir.lengthSq() < 1e-4) dir.copy(DEFAULT_DIR);
    dir.y = Math.max(dir.y, 0.35);
    dir.normalize();
    // fit by the narrower of the two fields of view (portrait phones are width-bound)
    const vis = this.visibleSize();
    const halfV = (30 * DEG) / 2;
    const tanV = Math.tan(halfV);
    const halfFov = Math.min(Math.atan((tanV * vis.h) / this.height), Math.atan((tanV * vis.w) / this.height));
    const distance = Math.max(35, (radius * 1.15) / Math.tan(halfFov));
    camera.position.copy(target).addScaledVector(dir, distance);
    camera.up.set(0, 1, 0);
    camera.lookAt(target);
    this.controls.target.copy(target);
    this.framed = true;
    if (this.cameraKind === 'axonometric') {
      this.orthoHalfHeight = radius * 1.3 * Math.max(this.height / vis.h, this.height / vis.w);
      this.updateOrthoFrustum();
    }
    this.controls.update();
    this.invalidate();
  }

  private fit(): { cx: number; cz: number; radius: number; height: number } {
    if (!this.plotRing || this.plotRing.length === 0) return { cx: 0, cz: 0, radius: 55, height: 24 };
    const b = ringBBox(this.plotRing);
    const cx = (b.minX + b.maxX) / 2 - this.focus.x;
    const cz = -((b.minY + b.maxY) / 2 - this.focus.y);
    const half = Math.hypot(b.maxX - b.minX, b.maxY - b.minY) / 2;
    const env = this.result?.envelopes[this.view.regime];
    let height = env?.fullAtM || env?.heightCapM || 24;
    if (this.view.mode === 'concepts') {
      const c = this.result?.concepts?.find((k) => k.id === this.view.selectedConcept);
      const top = c?.design?.buildings.reduce((m, bd) => Math.max(m, bd.topZ), 0);
      if (top) height = top;
    }
    return { cx, cz, radius: Math.max(12, half + 6, Math.min(height, 160) * 0.68), height };
  }

  stats(): ViewerStats {
    const now = performance.now();
    while (this.renderTimes.length > 0 && now - this.renderTimes[0] > 1000) this.renderTimes.shift();
    if (this.renderTimes.length > 1) {
      const span = (this.renderTimes[this.renderTimes.length - 1] - this.renderTimes[0]) / 1000;
      this.lastFps = span > 0 ? Math.round((this.renderTimes.length - 1) / span) : 0;
    }
    if (now - this.lastRenderAt > 1400) this.lastFps = 0;
    return { fps: this.lastFps, drawCalls: this.drawCalls, triangles: this.triangles };
  }

  // ---------------------------------------------------------------------
  // Layers
  // ---------------------------------------------------------------------

  private rebuildContext(): void {
    this.context?.dispose();
    this.context = null;
    if (this.buildings.length === 0 && this.roads.length === 0) return;
    this.context = buildContextLayer(this.buildings, this.roads, this.materials, {
      focus: this.focus,
      small: this.small,
      exclude: this.ghostIds,
    });
    this.scene.add(this.context.group);
  }

  private refreshGhosts(): void {
    if (!this.plotRing) return;
    const overlaps = this.buildings.length > 0 ? findPlotOverlaps(this.buildings, this.plotRing) : [];
    const sig = overlaps
      .map((b) => b.id)
      .sort()
      .join('|');
    if (sig === this.ghostSig) return;
    this.ghostSig = sig;
    this.ghostIds = new Set(overlaps.map((b) => b.id));
    // the parcel is cleared for redevelopment: overlapping buildings are dropped, not ghosted
    this.ghostLayer.rebuild([], this.focus, this.materials);
    this.rebuildContext();
  }

  private rebuildEnvelope(): void {
    this.roadEdgeLayer.rebuild(this.result, this.focus, this.materials);
    this.rebuildSection();
    this.envelopeLayer.rebuild(
      this.result,
      this.view.regime,
      this.view.focusRule,
      this.focus,
      this.materials,
    );
    this.envelopeLayer.setVisible(this.view.mode === 'allowed');
  }

  private rebuildConcepts(): void {
    this.conceptLayer.rebuild(
      this.result,
      this.checks,
      this.view.selectedConcept,
      this.focus,
      this.materials,
      this.tuned,
    );
    this.conceptLayer.setVisible(this.view.mode === 'concepts');
  }

  private refreshLabels(): void {
    this.labels.clear();
    if (this.view.mode === 'allowed') {
      for (const c of this.envelopeLayer.cutawayLabels) {
        this.labels.add({
          text: c.text,
          position: c.position,
          variant: 'cutaway',
          leader: true,
          onClick: () => this.opts.onCutawayClick?.(c.ruleId),
        });
      }
    } else {
      for (const p of this.conceptLayer.pinLabels) {
        this.labels.add({
          text: p.text,
          position: p.position,
          variant: 'pin',
          leader: true,
          onClick: () => this.opts.onPinClick?.(p.ruleId),
        });
      }
    }
    this.invalidate();
  }

  private updateShadowBounds(): void {
    const { radius } = this.fit();
    const b = Math.max(55, radius + 150);
    const cam = this.sunLight.shadow.camera;
    cam.left = -b;
    cam.right = b;
    cam.top = b;
    cam.bottom = -b;
    cam.near = 1;
    cam.far = 1800;
    cam.updateProjectionMatrix();
  }

  // ---------------------------------------------------------------------
  // Render loop
  // ---------------------------------------------------------------------

  private loop = (): void => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);

    if (this.pendingPlot) {
      const ring = this.pendingPlot;
      this.pendingPlot = null;
      this.opts.onPlotChange(cloneRing(ring), { commit: false });
    }

    if (this.flashTimer !== null && performance.now() >= this.flashTimer) {
      this.flashTimer = null;
      this.plotLayer.clearFlash();
      this.invalidate();
    }

    // the rule spotlight fades on its own clock; it never casts shadows, so only a redraw
    if (this.spotlight.step(performance.now())) this.dirty = true;

    const moved = this.controls.update();
    if (!this.dirty && !moved) return;

    const camera = this.activeCamera();
    camera.updateMatrixWorld();
    this.fitDepthRange();
    const vp = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    // OrbitControls damping creeps for ~2 s after release; frames that move less than a third of a
    // pixel are invisible but re-sample every shadow edge (visible shimmer), so they are skipped.
    if (!this.dirty && this.screenShiftPx(vp) < 0.33) return;
    this.dirty = false;
    this.lastVP = vp;
    if (this.shadowDirty) {
      this.renderer.shadowMap.needsUpdate = true;
      this.shadowDirty = false;
    }
    // fog is measured from the camera: keep it ~380–720 m beyond the focus at any zoom or projection
    const fog = this.scene.fog as THREE.Fog | null;
    if (fog) {
      const d = camera.position.distanceTo(this.controls.target);
      fog.near = d + 380;
      fog.far = d + 720;
    }
    this.plotLayer.updateScale(camera, this.height);
    this.renderer.render(this.scene, camera);
    this.labels.layout(camera, this.width, this.height, this.safeInsets);
    this.markLabels.layout(camera, this.width, this.height, this.safeInsets);
    this.extraLabels.layout(camera, this.width, this.height, this.safeInsets);
    this.measureLabels.layout(camera, this.width, this.height, this.safeInsets);

    const t = performance.now();
    this.renderTimes.push(t);
    while (this.renderTimes.length > 0 && t - this.renderTimes[0] > 1000) this.renderTimes.shift();
    this.lastRenderAt = t;
    this.drawCalls = this.renderer.info.render.calls;
    this.triangles = this.renderer.info.render.triangles;
  };

  // ---------------------------------------------------------------------
  // Plot editing
  // ---------------------------------------------------------------------

  private cssPoint(e: PointerEvent): Vec2 {
    const rect = this.renderer.domElement.getBoundingClientRect();
    return [e.clientX - rect.left, e.clientY - rect.top];
  }

  private ndc(e: PointerEvent): THREE.Vector2 {
    const rect = this.renderer.domElement.getBoundingClientRect();
    return new THREE.Vector2(
      ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1,
      -((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1,
    );
  }

  private groundPoint(e: PointerEvent): Vec2 | null {
    const camera = this.activeCamera();
    camera.updateMatrixWorld();
    this.raycaster.setFromCamera(this.ndc(e), camera);
    const ray = this.raycaster.ray;
    if (Math.abs(ray.direction.y) < 1e-6) return null;
    const t = -ray.origin.y / ray.direction.y;
    if (t <= 0) return null;
    const p = ray.origin.clone().addScaledVector(ray.direction, t);
    return [p.x + this.focus.x, -p.z + this.focus.y];
  }

  private pickHandle(e: PointerEvent): { kind: 'vertex' | 'mid'; index: number; edgeIndex: number } | null {
    if (!this.plotRing || !this.view.editable) return null;
    const camera = this.activeCamera();
    camera.updateMatrixWorld();
    const screens = this.plotLayer.handleScreens(camera, this.width, this.height);
    const hit = nearestHandle(screens, this.cssPoint(e), HANDLE_HIT_RADIUS_PX);
    return hit ? { kind: hit.kind, index: hit.index, edgeIndex: hit.edgeIndex } : null;
  }

  private handlePointerDown(e: PointerEvent): void {
    if (this.disposed) return;
    this.pointerIds.add(e.pointerId);
    if (e.pointerType === 'touch') {
      this.touchIds.add(e.pointerId);
      if (this.touchIds.size > 1 && this.drag) {
        // Two fingers: hand back to OrbitControls for pan/zoom.
        this.cancelDrag(false);
        this.controls.enabled = true;
        return;
      }
    }
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    this.pointerDown = { id: e.pointerId, x: e.clientX, y: e.clientY, time: performance.now() };
    if (!this.plotRing || !this.view.editable) return;
    if (e.pointerType === 'touch' && this.touchIds.size > 1) return;

    const hit = this.pickHandle(e);
    if (!hit) return;
    e.preventDefault();

    const startRing = this.plotLayer.getRing().map((p) => [p[0], p[1]] as Vec2);
    let ring = startRing;
    let index = hit.index;
    if (hit.kind === 'mid') {
      const inserted = insertVertex(startRing, hit.edgeIndex);
      ring = inserted.ring;
      index = inserted.index;
    }
    this.drag = {
      pointerId: e.pointerId,
      index,
      startRing,
      lastValid: ring,
      moved: hit.kind === 'mid',
      refused: false,
      startedAt: performance.now(),
    };
    this.plotLayer.setRing(ring, this.roadEdgeIndices, this.focus);
    this.showDragLengths(ring, index);
    if (hit.kind === 'mid') this.pendingPlot = ring;
    this.controls.enabled = false;
    try {
      this.renderer.domElement.setPointerCapture(e.pointerId);
    } catch {
      /* pointer capture is best-effort */
    }
    this.renderer.domElement.style.cursor = 'grabbing';
    this.invalidate();
  }

  private handlePointerMove(e: PointerEvent): void {
    if (this.disposed) return;
    if (!this.drag) {
      if (this.pointerIds.size === 0 && this.plotLayer.isEditable) {
        this.renderer.domElement.style.cursor = this.pickHandle(e) ? 'grab' : '';
      }
      return;
    }
    if (e.pointerId !== this.drag.pointerId) return;
    const p = this.groundPoint(e);
    if (!p) return;

    const next = moveVertex(this.drag.lastValid, this.drag.index, p);
    if (!ringIsSimple(next)) {
      const crossings = findSelfIntersections(next);
      this.plotLayer.setFlash(next, crossings);
      this.flashTimer = performance.now() + 700;
      if (!this.drag.refused) {
        this.drag.refused = true;
        this.opts.onRefuse('That would make the plot cross itself.');
      }
      this.invalidate();
      return;
    }
    this.drag.lastValid = next;
    this.drag.moved = true;
    this.plotLayer.setRing(next, this.roadEdgeIndices, this.focus);
    this.showDragLengths(next, this.drag.index);
    this.pendingPlot = next;
    this.invalidate();
  }

  private handlePointerUp(e: PointerEvent, cancelled = false): void {
    this.pointerIds.delete(e.pointerId);
    this.touchIds.delete(e.pointerId);
    const down = this.pointerDown;
    this.pointerDown = null;

    if (this.drag && e.pointerId === this.drag.pointerId) {
      const drag = this.drag;
      this.drag = null;
      this.measureLabels.clear();
      this.controls.enabled = true;
      this.renderer.domElement.style.cursor = '';
      this.pendingPlot = null;
      try {
        this.renderer.domElement.releasePointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
      if (cancelled) {
        this.plotLayer.setRing(drag.startRing, this.roadEdgeIndices, this.focus);
        this.plotLayer.clearFlash();
        this.invalidate();
        return;
      }
      if (drag.moved) {
        const finalRing = drag.lastValid;
        this.opts.onPlotChange(cloneRing(finalRing), { commit: true });
      }
      this.invalidate();
      return;
    }

    // A click (not a drag) picks a cutaway or a failure pin.
    if (down && down.id === e.pointerId && !cancelled && performance.now() - down.time < 650) {
      const dist = Math.hypot(e.clientX - down.x, e.clientY - down.y);
      if (dist <= 5) this.pickAt(e);
    }
  }

  private pickAt(e: PointerEvent): void {
    const camera = this.activeCamera();
    camera.updateMatrixWorld();
    this.raycaster.setFromCamera(this.ndc(e), camera);
    const targets =
      this.view.mode === 'concepts' ? this.conceptLayer.pinMeshes : this.envelopeLayer.cutawayMeshes();
    const hits = targets.length ? this.raycaster.intersectObjects(targets, false) : [];
    const ruleId = hits[0]?.object.userData.ruleId as RuleId | undefined;
    if (ruleId) {
      if (this.view.mode === 'concepts') this.opts.onPinClick?.(ruleId);
      else this.opts.onCutawayClick?.(ruleId);
      return;
    }
    this.pickBuildingAt(e);
  }

  /**
   * A clean click on an existing context building opens its card; the study massing and
   * envelope occlude what is behind them, and a click on open ground dismisses the card.
   */
  private pickBuildingAt(e: PointerEvent): void {
    if (!this.opts.onBuildingPick) return;
    const occluders: THREE.Object3D[] = [];
    if (this.context) occluders.push(this.context.group);
    if (this.conceptLayer.group.visible) occluders.push(this.conceptLayer.group);
    if (this.envelopeLayer.group.visible) occluders.push(this.envelopeLayer.group);
    const hits = this.raycaster
      .intersectObjects(occluders, true)
      .filter((h) => (h.object as THREE.Mesh).isMesh && h.object.visible);
    const first = hits[0];
    if (!first || first.object.name !== 'context-buildings') {
      this.opts.onBuildingPick(null);
      return;
    }
    const p = first.point;
    const world: Vec2 = [p.x + this.focus.x, -p.z + this.focus.y];
    const building = pickBuilding(this.buildings, world, p.y, this.ghostIds);
    this.opts.onBuildingPick(building ? { building, screen: this.cssPoint(e) } : null);
  }

  private cancelDrag(revert: boolean): void {
    if (!this.drag) return;
    const drag = this.drag;
    this.drag = null;
    this.measureLabels.clear();
    this.pendingPlot = null;
    this.controls.enabled = true;
    this.renderer.domElement.style.cursor = '';
    if (revert) this.plotLayer.setRing(drag.startRing, this.roadEdgeIndices, this.focus);
    this.invalidate();
  }

  // ---------------------------------------------------------------------
  // Lifecycle
  // ---------------------------------------------------------------------

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    if (this.flashTimer !== null) window.clearTimeout(this.flashTimer);
    if (this.resizeObserver) this.resizeObserver.disconnect();
    else window.removeEventListener('resize', this.resizeBound);
    const canvas = this.renderer.domElement;
    canvas.removeEventListener('pointerdown', this.onPointerDown, { capture: true });
    canvas.removeEventListener('pointermove', this.onPointerMove, { capture: true });
    canvas.removeEventListener('pointerup', this.onPointerUp, { capture: true });
    canvas.removeEventListener('pointercancel', this.onPointerCancel, { capture: true });
    this.controls.removeEventListener('change', this.onControlsChange);
    this.controls.dispose();
    this.labels.dispose();
    this.extraLabels.dispose();
    this.measureLabels.dispose();
    this.extras.dispose();
    this.markLabels.dispose();
    this.sectionLayer.dispose();
    this.context?.dispose();
    this.ghostLayer.dispose();
    this.envelopeLayer.dispose();
    this.conceptLayer.dispose();
    this.spotlight.dispose();
    this.plotLayer.dispose();
    this.scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
    });
    this.materials.dispose();
    this.renderer.dispose();
    canvas.remove();
  }
}

function cloneRing(ring: Ring): Ring {
  return ring.map((p) => [p[0], p[1]] as Vec2);
}
