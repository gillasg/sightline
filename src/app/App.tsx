/**
 * App root (lead-owned): wires the store to the 3D viewport and the UI shell.
 * The engine runs in a worker behind the store; nothing here computes law.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Polygon, Ring, Vec2 } from '../contracts/geometry';
import type { RuleId } from '../contracts/rules';
import type { ConceptKind } from '../contracts/engine';
import type { ContextBuilding } from '../contracts/site';
import { AppShell } from '../ui';
import { Viewport3D } from '../view3d';
import { loadSiteData, loadTiles } from '../data/loader';
import { shownRegime, useApp } from './store';
import { useSection } from './Section';
import { sectionPoint } from './section';
import type { SectionCut3D } from '../view3d/sectionLayer';
import type { StationPin } from '../view3d/siteExtrasLayer';
import { lineShort, stationNameEn } from './stationNames';
import { roadLabel } from '../data/roadNames';

function centroidOf(r: Ring): Vec2 {
  let x = 0;
  let y = 0;
  for (const p of r) {
    x += p[0];
    y += p[1];
  }
  return r.length ? [x / r.length, y / r.length] : [0, 0];
}

/** Bangkok local date + minutes after midnight → Date (UTC+7, no DST). */
/** `15`, `15.5` or `15:30` → minutes after midnight. */
function parseHour(v: string | null): number | null {
  if (!v) return null;
  const m = /^(\d{1,2})(?::(\d{2}))?$/.exec(v);
  if (m) return +m[1] * 60 + (m[2] ? +m[2] : 0);
  const h = Number(v);
  return Number.isFinite(h) ? Math.round(h * 60) : null;
}

function sunDate(date: string, minutes: number): Date {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d, 0, 0) + (minutes - 7 * 60) * 60_000);
}

export function App() {
  const plot = useApp((s) => s.plot);
  const site = useApp((s) => s.site);
  const roads = useApp((s) => s.roads);
  const result = useApp((s) => s.result);
  const checks = useApp((s) => s.checks);
  const mode = useApp((s) => s.mode);
  const regimeView = useApp((s) => s.regimeView);
  const selectedConcept = useApp((s) => s.selectedConcept);
  const focusRule = useApp((s) => s.focusRule);
  const camera = useApp((s) => s.camera);
  const viewRequest = useApp((s) => s.viewRequest);
  const sun = useApp((s) => s.sun);
  const areaUnit = useApp((s) => s.settings.areaUnit);
  const setPlot = useApp((s) => s.setPlot);
  const setFlash = useApp((s) => s.setFlash);
  const setFocusRule = useApp((s) => s.setFocusRule);
  const tunedState = useApp((s) => s.tuned);
  const hoverRule = useApp((s) => s.hoverRule);
  const setBuildingPick = useApp((s) => s.setBuildingPick);
  // the live tuner replaces the selected massing only once it differs from the generated one
  const tuned = useMemo(
    () => (tunedState && tunedState.out.changed ? { concept: tunedState.out.concept, check: tunedState.check, violations: tunedState.out.violations } : null),
    [tunedState],
  );

  const [buildings, setBuildings] = useState<ContextBuilding[]>([]);
  const [water, setWater] = useState<Polygon[]>([]);
  const stationList = useApp((s) => s.siteData?.stations);
  const dataBase = import.meta.env.BASE_URL;

  // context tiles around the plot (250 m baked tiles): centre snapped to a 200 m grid,
  // so small drags never refetch
  const c0 = centroidOf(plot);
  const gx = Math.round(c0[0] / 200) * 200;
  const gy = Math.round(c0[1] / 200) * 200;
  const tileCentre = useMemo<Vec2>(() => [gx, gy], [gx, gy]);
  useEffect(() => {
    let live = true;
    const R = 450;
    loadTiles({ minX: tileCentre[0] - R, minY: tileCentre[1] - R, maxX: tileCentre[0] + R, maxY: tileCentre[1] + R }, dataBase)
      .then((tiles) => {
        if (!live) return;
        const seen = new Set<string>();
        const out: ContextBuilding[] = [];
        for (const t of tiles) for (const b of t.buildings) if (!seen.has(b.id)) { seen.add(b.id); out.push(b); }
        setBuildings(out);
        setWater(tiles.flatMap((t) => t.water));
        const recordedBma = out.reduce((n, b) => n + (b.source === 'bma' && !b.estimated ? 1 : 0), 0);
        useApp.getState().setContextHeights({ recordedBma, estimated: out.length - recordedBma });
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [tileCentre, dataBase]);

  useEffect(() => {
    let live = true;
    // the site pack (zones, roads, special areas) is only needed for edits: load it after first paint
    const t = window.setTimeout(() => {
      loadSiteData(dataBase).then((d) => live && useApp.getState().setSiteData(d)).catch(() => {});
    }, 600);
    // shareable state: ?preset=soi26&type=hotel&mode=concepts&camera=axonometric
    const q = new URLSearchParams(window.location.search);
    const st = useApp.getState();
    const preset = q.get('preset');
    const type = q.get('type');
    const mode = q.get('mode');
    const cam = q.get('camera');
    if (type === 'condo' || type === 'hotel' || type === 'office' || type === 'retail') st.setBuildingType(type);
    if (preset === 'soi22' || preset === 'narrow-soi' || preset === 'corner-l' || preset === 'soi26') st.setPreset(preset);
    if (mode === 'allowed' || mode === 'concepts') st.setMode(mode);
    if (cam === 'perspective' || cam === 'axonometric') st.setCamera(cam);
    const mins = parseHour(q.get('hour') ?? q.get('time'));
    if (mins !== null) st.setSun({ minutes: Math.min(19 * 60, Math.max(6 * 60, mins)) });
    const focus = q.get('focus');
    if (focus) st.setFocusRule(focus as RuleId);
    const cut = Number(q.get('cut'));
    if (q.get('cut') !== null && Number.isFinite(cut)) st.setSectionCut(cut > 1 ? cut / 100 : cut);
    if (q.get('view') === 'compare') st.setConceptView('compare');
    if (q.get('light') === 'dusk') st.setSun({ lighting: 'dusk' });
    // a concept named in the link is applied once a result offers it fitted
    const want = q.get('concept') as ConceptKind | null;
    const pick = () => {
      const r = useApp.getState().result;
      if (!want || !r?.concepts?.some((c) => c.id === want && c.status === 'ok')) return false;
      useApp.getState().selectConcept(want);
      return true;
    };
    const unsubPick = want && !pick() ? useApp.subscribe(() => pick() && unsubPick?.()) : null;
    // first real solve (the store starts from the preset fixture frame)
    if (!preset && !type) st.solve();
    // keep the address bar a live deep link to the current study
    let urlTimer = 0;
    const unsubUrl = useApp.subscribe((a) => {
      window.clearTimeout(urlTimer);
      urlTimer = window.setTimeout(() => {
        const p = new URLSearchParams();
        if (a.presetId !== 'custom') p.set('preset', a.presetId);
        p.set('type', a.buildingType);
        p.set('mode', a.mode);
        if (a.mode === 'concepts' && a.selectedConcept) p.set('concept', a.selectedConcept);
        if (a.mode === 'concepts' && a.conceptView === 'compare') p.set('view', 'compare');
        if (Math.abs(a.sectionCut - 0.5) > 0.004) p.set('cut', String(Math.round(a.sectionCut * 100)));
        p.set('hour', `${Math.floor(a.sun.minutes / 60)}:${String(a.sun.minutes % 60).padStart(2, '0')}`);
        if (a.camera !== 'perspective') p.set('camera', a.camera);
        if (a.sun.lighting === 'dusk') p.set('light', 'dusk');
        if (a.focusRule) p.set('focus', a.focusRule);
        const next = `${window.location.pathname}?${p.toString()}`;
        if (next !== `${window.location.pathname}${window.location.search}`) window.history.replaceState(null, '', next);
      }, 250);
    });
    return () => {
      live = false;
      window.clearTimeout(t);
      window.clearTimeout(urlTimer);
      unsubUrl();
      unsubPick?.();
    };
  }, [dataBase]);

  const viewRoads = useMemo(() => {
    const near = (r: (typeof roads)[number]) => r.centreline.some((p) => Math.abs(p[0] - tileCentre[0]) < 520 && Math.abs(p[1] - tileCentre[1]) < 520);
    return roads.filter(near).map((r) => ({ centreline: r.centreline as Vec2[], width: r.rowWidth, name: roadLabel(r) }));
  }, [roads, tileCentre]);
  // nearest rail stations within 1 km of the plot centre (BTS/MRT distance tests read off these)
  const cx = Math.round(c0[0]);
  const cy = Math.round(c0[1]);
  const transitCentre = useMemo<Vec2>(() => [cx, cy], [cx, cy]);
  const stations = useMemo<StationPin[]>(() => {
    if (!stationList) return [];
    return stationList
      .map((s) => ({ s, d: Math.hypot(s.pos[0] - cx, s.pos[1] - cy) }))
      .filter((x) => x.d <= 1000)
      .sort((a, b) => a.d - b.d)
      .slice(0, 3)
      .map(({ s, d }) => ({ pos: s.pos, label: `${lineShort(s.line)} ${stationNameEn(s.name)} · ${Math.round(d / 10) * 10} m` }));
  }, [stationList, cx, cy]);
  const roadEdgeIndices = useMemo(() => site.edges.filter((e) => e.kind === 'road').map((e) => e.edgeIndex), [site.edges]);
  const sunAt = useMemo(() => sunDate(sun.date, sun.minutes), [sun.date, sun.minutes]);
  const { sec } = useSection();
  const section3d = useMemo<SectionCut3D | null>(() => {
    if (!sec) return null;
    const massTop = Math.max(0, ...sec.masses.map((b) => b.z1));
    const top = massTop > 0 ? massTop + 6 : Math.max(sec.heightCapM < 200 ? sec.heightCapM : 0, ...sec.envelope.map((b) => b.z1));
    return {
      a: sectionPoint(sec, Math.min(sec.farS, 0) - 3),
      b: sectionPoint(sec, sec.plotS1 + 3),
      view: [-sec.dir[1], sec.dir[0]],
      plotA: sectionPoint(sec, sec.plotS0),
      plotB: sectionPoint(sec, sec.plotS1),
      topZ: top,
      rayFrom: sectionPoint(sec, sec.farS),
    };
  }, [sec]);
  const onPlotChange = useCallback((ring: Ring, o: { commit: boolean }) => setPlot(ring, o), [setPlot]);
  const onRefuse = useCallback((msg: string) => setFlash(msg), [setFlash]);
  const onRule = useCallback((r: RuleId) => setFocusRule(r), [setFocusRule]);
  const onBuildingPick = useCallback(
    (p: { building: ContextBuilding; screen: [number, number] } | null) =>
      setBuildingPick(
        p
          ? {
              id: p.building.id,
              footprint: p.building.footprint,
              heightM: p.building.height,
              storeys: p.building.storeys,
              source: p.building.source,
              estimated: p.building.estimated,
              screen: p.screen,
            }
          : null,
      ),
    [setBuildingPick],
  );

  return (
    <AppShell
      viewport={
        <Viewport3D
          buildings={buildings}
          roads={viewRoads}
          plot={plot}
          roadEdgeIndices={roadEdgeIndices}
          result={result}
          checks={checks}
          mode={mode}
          regime={shownRegime({ regimeView, result })}
          selectedConcept={selectedConcept}
          focusRule={focusRule}
          editable={mode === 'allowed'}
          sun={sunAt}
          lighting={sun.lighting}
          camera={camera}
          viewRequest={viewRequest}
          areaUnit={areaUnit}
          section={section3d}
          water={water}
          stations={stations}
          transitCentre={stations.length ? transitCentre : null}
          onPlotChange={onPlotChange}
          onRefuse={onRefuse}
          onPinClick={onRule}
          onCutawayClick={onRule}
          tuned={mode === 'concepts' ? tuned : null}
          hoverRule={mode === 'allowed' ? hoverRule : null}
          onBuildingPick={onBuildingPick}
          className="h-full w-full"
        />
      }
    />
  );
}
