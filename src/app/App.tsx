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
  const setPlot = useApp((s) => s.setPlot);
  const setFlash = useApp((s) => s.setFlash);
  const setFocusRule = useApp((s) => s.setFocusRule);

  const [buildings, setBuildings] = useState<ContextBuilding[]>([]);
  useEffect(() => {
    let live = true;
    loadContextBuildings().then((b) => live && setBuildings(b)).catch(() => {});
    // first real solve (the store starts from the preset fixture frame)
    useApp.getState().solve();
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
          editable
          sun={sunAt}
          camera={camera}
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
