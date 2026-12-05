/**
 * App root (lead-owned): wires the store to the 3D viewport and the UI shell.
 * The engine runs in a worker behind the store; nothing here computes law.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Ring, Vec2 } from '../contracts/geometry';
import type { RuleId } from '../contracts/rules';
import type { ContextBuilding } from '../contracts/site';
import { AppShell } from '../ui';
import { Viewport3D } from '../view3d';
import { loadContextBuildings } from '../../fixtures';
import { shownRegime, useApp } from './store';

/** Bangkok local date + minutes after midnight → Date (UTC+7, no DST). */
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
  const sun = useApp((s) => s.sun);
  const areaUnit = useApp((s) => s.settings.areaUnit);
  const setPlot = useApp((s) => s.setPlot);
  const setFlash = useApp((s) => s.setFlash);
  const setFocusRule = useApp((s) => s.setFocusRule);

  const [buildings, setBuildings] = useState<ContextBuilding[]>([]);
  useEffect(() => {
    let live = true;
    loadContextBuildings().then((b) => live && setBuildings(b)).catch(() => {});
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
    const focus = q.get('focus');
    if (focus) st.setFocusRule(focus as RuleId);
    // first real solve (the store starts from the preset fixture frame)
    if (!preset && !type) st.solve();
    return () => {
      live = false;
    };
  }, []);

  const viewRoads = useMemo(() => roads.map((r) => ({ centreline: r.centreline as Vec2[], width: r.rowWidth })), [roads]);
  const roadEdgeIndices = useMemo(() => site.edges.filter((e) => e.kind === 'road').map((e) => e.edgeIndex), [site.edges]);
  const sunAt = useMemo(() => sunDate(sun.date, sun.minutes), [sun.date, sun.minutes]);
  const onPlotChange = useCallback((ring: Ring, o: { commit: boolean }) => setPlot(ring, o), [setPlot]);
  const onRefuse = useCallback((msg: string) => setFlash(msg), [setFlash]);
  const onRule = useCallback((r: RuleId) => setFocusRule(r), [setFocusRule]);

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
          camera={camera}
          areaUnit={areaUnit}
          onPlotChange={onPlotChange}
          onRefuse={onRefuse}
          onPinClick={onRule}
          onCutawayClick={onRule}
          className="h-full w-full"
        />
      }
    />
  );
}
