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

export interface Viewport3DProps {
  buildings?: ContextBuilding[];
  roads?: { centreline: Vec2[]; width: number }[];
  plot: Ring;
  roadEdgeIndices?: number[];
  result: EngineResult | null;
  checks?: CheckResult[];
  mode: 'allowed' | 'concepts';
  regime: Regime;
  selectedConcept: ConceptKind | null;
  focusRule: RuleId | null;
  editable?: boolean;
  sun: Date;
  lighting?: 'day' | 'dusk';
  camera?: 'perspective' | 'axonometric';
  areaUnit?: 'm2' | 'sqwah' | 'sqft';
  section?: SectionCut3D | null;
  /** Canal / water polygons from the context tiles. */
  water?: Polygon[];
  /** Nearby rail stations, already labelled ("BTS Phrom Phong · 310 m"). */
  stations?: StationPin[];
  /** Plot centre for the 500 m transit ring. */
  transitCentre?: Vec2 | null;
  onPlotChange(ring: Ring, o: { commit: boolean }): void;
  onRefuse(msg: string): void;
  onPinClick?(ruleId: RuleId): void;
  onCutawayClick?(ruleId: RuleId): void;
  className?: string;
  style?: CSSProperties;
}

const NO_BUILDINGS: ContextBuilding[] = [];
const NO_ROADS: { centreline: Vec2[]; width: number }[] = [];
const NO_CHECKS: CheckResult[] = [];
const NO_EDGES: number[] = [];
const NO_WATER: Polygon[] = [];
const NO_STATIONS: StationPin[] = [];
const PRESETS = [
  { id: 'iso', label: 'Iso', title: 'Three-quarter view' },
  { id: 'street', label: 'Street', title: 'Eye level from across the road' },
  { id: 'top', label: 'Top', title: 'Plan view' },
] as const;

export function Viewport3D(props: Viewport3DProps): JSX.Element {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const viewerRef = useRef<Viewer | null>(null);
  const pillRef = useRef<HTMLDivElement | null>(null);
  const optsRef = useRef<ViewerOptions>({
    onPlotChange: props.onPlotChange,
    onRefuse: props.onRefuse,
    onPinClick: props.onPinClick,
    onCutawayClick: props.onCutawayClick,
  });

  useEffect(() => {
    optsRef.current = {
      onPlotChange: props.onPlotChange,
      onRefuse: props.onRefuse,
      onPinClick: props.onPinClick,
      onCutawayClick: props.onCutawayClick,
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
      const pill = pillRef.current;
      if (pill) {
        pill.style.right = `${ins.right + 12}px`;
        pill.style.bottom = `${ins.bottom + 12}px`;
      }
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
      editable,
    });
  }, [props.mode, props.regime, props.selectedConcept, props.focusRule, editable]);

  useEffect(() => {
    viewerRef.current?.setSun(new Date(sunTime));
  }, [sunTime]);

  useEffect(() => {
    viewerRef.current?.setLighting(props.lighting ?? 'day');
  }, [props.lighting]);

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

  const areaUnit = props.areaUnit ?? 'm2';
  useEffect(() => {
    viewerRef.current?.setAreaUnit(areaUnit);
  }, [areaUnit]);

  return (
    <div
      ref={hostRef}
      className={props.className}
      style={{ position: 'relative', width: '100%', height: '100%', ...props.style }}
    >
      <div
        ref={pillRef}
        role="group"
        aria-label="Camera view"
        className="absolute z-[4] flex items-center rounded-full border border-hairline bg-panel/95 px-1 text-[11px] text-ink shadow-[0_1px_2px_rgba(31,29,26,0.06)]"
        style={{ right: 12, bottom: 12 }}
      >
        {PRESETS.map((p, i) => (
          <span key={p.id} className="flex items-center">
            {i > 0 ? <span aria-hidden className="text-ink/30">·</span> : null}
            <button
              type="button"
              title={p.title}
              onClick={() => viewerRef.current?.setViewPreset(p.id)}
              className="h-9 rounded-full px-2.5 font-medium tracking-[0.01em] hover:bg-paper focus-visible:outline focus-visible:outline-1 focus-visible:outline-ink lg:h-7"
            >
              {p.label}
            </button>
          </span>
        ))}
      </div>
    </div>
  );
}
