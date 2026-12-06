/**
 * Thin React wrapper around createViewer. The renderer is created once and
 * only diffed on prop changes — never recreated.
 */
import { useEffect, useRef, type CSSProperties, type JSX } from 'react';
import type { SectionCut3D } from './sectionLayer';
import type { CheckResult, ConceptKind, EngineResult, Regime } from '../contracts/engine';
import type { Polygon, Ring, Vec2 } from '../contracts/geometry';
import type { StationPin } from './siteExtrasLayer';
import type { RuleId } from '../contracts/rules';
import type { ContextBuilding } from '../contracts/site';
import { createViewer, type Viewer, type ViewerOptions } from './viewer';
import type { TunedView } from './conceptLayer';

export interface Viewport3DProps {
  buildings?: ContextBuilding[];
  roads?: { centreline: Vec2[]; width: number; name?: string }[];
  plot: Ring;
  roadEdgeIndices?: number[];
  result: EngineResult | null;
  checks?: CheckResult[];
  mode: 'allowed' | 'concepts';
  regime: Regime;
  selectedConcept: ConceptKind | null;
  focusRule: RuleId | null;
  editable?: boolean;
  /** Explicit interaction mode: 'orbit' (default, safe) or 'pick' (click neighbor buildings). */
  tool?: 'orbit' | 'pick';
  sun: Date;
  camera?: 'perspective' | 'axonometric';
  areaUnit?: 'm2' | 'sqwah' | 'sqft';
  section?: SectionCut3D | null;
  /** Canal / water polygons from the context tiles. */
  water?: Polygon[];
  /** Nearby rail stations (unused in quiet studio mode, kept for API stability). */
  stations?: StationPin[];
  /** Plot centre (unused in quiet studio mode, kept for API stability). */
  transitCentre?: Vec2 | null;
  /** Camera preset request; applied whenever seq changes. */
  viewRequest?: { kind: 'iso' | 'street' | 'top'; seq: number } | null;
  onPlotChange(ring: Ring, o: { commit: boolean }): void;
  onRefuse(msg: string): void;
  onPinClick?(ruleId: RuleId): void;
  onCutawayClick?(ruleId: RuleId): void;
  /** Live tuner output for the selected concept (red violating floors). */
  tuned?: TunedView | null;
  /** Rule row being hovered / focused: lit up in 3D. */
  hoverRule?: RuleId | null;
  /** Clean click on a context building in explicit Pick mode (null: empty ground). */
  onBuildingPick?: ViewerOptions['onBuildingPick'];
  className?: string;
  style?: CSSProperties;
}

const NO_BUILDINGS: ContextBuilding[] = [];
const NO_ROADS: { centreline: Vec2[]; width: number; name?: string }[] = [];
const NO_CHECKS: CheckResult[] = [];
const NO_EDGES: number[] = [];
const NO_WATER: Polygon[] = [];
const NO_STATIONS: StationPin[] = [];

export function Viewport3D(props: Viewport3DProps): JSX.Element {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const viewerRef = useRef<Viewer | null>(null);
  const optsRef = useRef<ViewerOptions>({
    onPlotChange: props.onPlotChange,
    onRefuse: props.onRefuse,
    onPinClick: props.onPinClick,
    onCutawayClick: props.onCutawayClick,
    onBuildingPick: props.onBuildingPick,
  });

  useEffect(() => {
    optsRef.current = {
      onPlotChange: props.onPlotChange,
      onRefuse: props.onRefuse,
      onPinClick: props.onPinClick,
      onCutawayClick: props.onCutawayClick,
      onBuildingPick: props.onBuildingPick,
    };
  });

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const viewer = createViewer(host, {
      onPlotChange: (ring, o) => optsRef.current.onPlotChange(ring, o),
      onRefuse: (msg) => optsRef.current.onRefuse(msg),
      onPinClick: (ruleId) => optsRef.current.onPinClick?.(ruleId),
      onCutawayClick: (ruleId) => optsRef.current.onCutawayClick?.(ruleId),
      onBuildingPick: (pick) => optsRef.current.onBuildingPick?.(pick),
    });
    viewerRef.current = viewer;
    // UI chrome tagged data-chrome="top|right|bottom" covers parts of the canvas; keep labels clear of it
    let last = '';
    const measure = () => {
      const hr = host.getBoundingClientRect();
      const ins = { top: 0, right: 0, bottom: 0, left: 0 };
      document.querySelectorAll<HTMLElement>('[data-chrome]').forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) return;
        const side = el.dataset.chrome;
        if (side === 'top') ins.top = Math.max(ins.top, r.bottom - hr.top);
        else if (side === 'right') ins.right = Math.max(ins.right, hr.right - r.left);
        else if (side === 'bottom') ins.bottom = Math.max(ins.bottom, hr.bottom - r.top);
      });
      const key = `${ins.top | 0},${ins.right | 0},${ins.bottom | 0}`;
      if (key !== last) {
        last = key;
        viewer.setSafeInsets(ins);
      }
    };
    measure();
    const timer = window.setInterval(measure, 500);
    return () => {
      window.clearInterval(timer);
      viewerRef.current = null;
      viewer.dispose();
    };
  }, []);

  const buildings = props.buildings ?? NO_BUILDINGS;
  const roads = props.roads ?? NO_ROADS;
  const checks = props.checks ?? NO_CHECKS;
  const roadEdges = props.roadEdgeIndices ?? NO_EDGES;
  const editable = props.editable ?? true;
  const tool = props.tool ?? 'orbit';
  const camera = props.camera ?? 'perspective';
  const sunTime = props.sun instanceof Date ? props.sun.getTime() : new Date(props.sun).getTime();

  useEffect(() => {
    viewerRef.current?.setContext(buildings, roads);
  }, [buildings, roads]);

  useEffect(() => {
    viewerRef.current?.setPlot(props.plot, roadEdges);
  }, [props.plot, roadEdges]);

  useEffect(() => {
    viewerRef.current?.setResult(props.result, checks);
  }, [props.result, checks]);

  useEffect(() => {
    viewerRef.current?.setView({
      mode: props.mode,
      regime: props.regime,
      selectedConcept: props.selectedConcept,
      focusRule: props.focusRule,
      editable: editable && tool === 'orbit',
      tool,
    });
  }, [props.mode, props.regime, props.selectedConcept, props.focusRule, editable, tool]);

  useEffect(() => {
    viewerRef.current?.setSun(new Date(sunTime));
  }, [sunTime]);

  useEffect(() => {
    viewerRef.current?.setCamera(camera);
  }, [camera]);

  const section = props.section ?? null;
  useEffect(() => {
    viewerRef.current?.setSection(section);
  }, [section]);

  const water = props.water ?? NO_WATER;
  const stations = props.stations ?? NO_STATIONS;
  const transitCentre = props.transitCentre ?? null;
  useEffect(() => {
    viewerRef.current?.setSiteExtras(water, stations, transitCentre);
  }, [water, stations, transitCentre]);

  const viewSeq = props.viewRequest?.seq ?? 0;
  const viewKind = props.viewRequest?.kind ?? 'iso';
  useEffect(() => {
    if (viewSeq > 0) viewerRef.current?.setViewPreset(viewKind);
  }, [viewSeq, viewKind]);

  const tuned = props.tuned ?? null;
  useEffect(() => {
    viewerRef.current?.setTuned(tuned);
  }, [tuned]);

  const hoverRule = props.hoverRule ?? null;
  useEffect(() => {
    viewerRef.current?.setSpotlight(hoverRule);
  }, [hoverRule, props.mode, props.regime]);

  const areaUnit = props.areaUnit ?? 'm2';
  useEffect(() => {
    viewerRef.current?.setAreaUnit(areaUnit);
  }, [areaUnit]);

  return (
    <div
      ref={hostRef}
      className={props.className}
      style={{ position: 'relative', width: '100%', height: '100%', ...props.style }}
    />
  );
}
