/**
 * Standalone preview for the lead (NOT wired into the app). Mounts the real
 * Viewport3D with FIXTURES.soi22 + the 3,900-building BMA context and lets you
 * switch fixtures, modes, camera and sun time.
 */
import { useEffect, useMemo, useState, type CSSProperties, type JSX } from 'react';
import { FIXTURES, loadContextBuildings, loadContextRoads, type FixtureId } from '../../fixtures';
import type { CheckResult, ConceptKind, EngineResult, Regime } from '../contracts/engine';
import type { Ring, Vec2 } from '../contracts/geometry';
import type { RuleId } from '../contracts/rules';
import type { ContextBuilding } from '../contracts/site';
import { Viewport3D } from './Viewport3D';

const FIXTURE_IDS = Object.keys(FIXTURES) as FixtureId[];

const panelStyle: CSSProperties = {
  position: 'absolute',
  left: 12,
  top: 12,
  zIndex: 10,
  background: 'rgba(251,248,242,0.94)',
  border: '1px solid #D9D2C5',
  borderRadius: 4,
  padding: '8px 10px',
  font: '12px/1.4 Inter, ui-sans-serif, system-ui, sans-serif',
  color: '#1F1D1A',
  display: 'grid',
  gap: 6,
  maxWidth: 380,
};

const rowStyle: CSSProperties = { display: 'flex', gap: 4, flexWrap: 'wrap', alignItems: 'center' };

const btnStyle = (active: boolean): CSSProperties => ({
  font: 'inherit',
  padding: '2px 7px',
  border: `1px solid ${active ? '#1F1D1A' : '#D9D2C5'}`,
  background: active ? '#1F1D1A' : '#FBF8F2',
  color: active ? '#F4EFE6' : '#1F1D1A',
  borderRadius: 2,
  cursor: 'pointer',
});

function firstOk(result: EngineResult | null): ConceptKind | null {
  return result?.concepts?.find((c) => c.status === 'ok')?.id ?? null;
}

function roadEdgeIndicesOf(fixture: (typeof FIXTURES)[FixtureId]): number[] {
  return fixture.input.site.edges.filter((e) => e.kind === 'road').map((e) => e.edgeIndex);
}

export function DemoViewer(): JSX.Element {
  const [fixtureId, setFixtureId] = useState<FixtureId>('soi22');
  const [buildings, setBuildings] = useState<ContextBuilding[]>([]);
  const [rawRoads, setRawRoads] = useState<{ id: string; pts: Vec2[]; row: number | null; surface: number | null }[]>([]);
  const [plot, setPlot] = useState<Ring>(FIXTURES.soi22.input.plot);
  const [result, setResult] = useState<EngineResult | null>(FIXTURES.soi22.result);
  const [checks, setChecks] = useState<CheckResult[]>(FIXTURES.soi22.checks);
  const [roadEdges, setRoadEdges] = useState<number[]>(roadEdgeIndicesOf(FIXTURES.soi22));
  const [mode, setMode] = useState<'allowed' | 'concepts'>('allowed');
  const [regime, setRegime] = useState<Regime>('ordinary');
  const [camera, setCamera] = useState<'perspective' | 'axonometric'>('perspective');
  const [selected, setSelected] = useState<ConceptKind | null>(firstOk(FIXTURES.soi22.result));
  const [focusRule, setFocusRule] = useState<RuleId | null>(null);
  const [editable, setEditable] = useState(true);
  const [date, setDate] = useState('2026-06-21');
  const [minutes, setMinutes] = useState(12 * 60);
  const [flash, setFlash] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    Promise.all([loadContextBuildings(), loadContextRoads()]).then(([b, r]) => {
      if (!alive) return;
      setBuildings(b);
      setRawRoads(r.map((road) => ({ id: road.id, pts: road.pts, row: road.row, surface: road.surface })));
    });
    return () => {
      alive = false;
    };
  }, []);

  const roads = useMemo(
    () => rawRoads.map((r) => ({ centreline: r.pts, width: r.row ?? r.surface ?? 8 })),
    [rawRoads],
  );

  const sun = useMemo(() => {
    const hh = String(Math.floor(minutes / 60)).padStart(2, '0');
    const mm = String(minutes % 60).padStart(2, '0');
    return new Date(`${date}T${hh}:${mm}:00+07:00`);
  }, [date, minutes]);

  const pickFixture = (id: FixtureId) => {
    const fx = FIXTURES[id];
    setFixtureId(id);
    setPlot(fx.input.plot);
    setResult(fx.result);
    setChecks(fx.checks);
    setRoadEdges(roadEdgeIndicesOf(fx));
    setSelected(firstOk(fx.result));
    setFocusRule(null);
    setFlash(null);
  };

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%', background: '#F4EFE6' }}>
      <Viewport3D
        buildings={buildings}
        roads={roads}
        plot={plot}
        roadEdgeIndices={roadEdges}
        result={result}
        checks={checks}
        mode={mode}
        regime={regime}
        selectedConcept={selected}
        focusRule={focusRule}
        editable={editable}
        sun={sun}
        camera={camera}
        onPlotChange={(ring, o) => {
          setPlot(ring);
          if (o.commit) setFlash(null);
        }}
        onRefuse={(msg) => setFlash(msg)}
        onPinClick={(ruleId) => setFocusRule(ruleId)}
        onCutawayClick={(ruleId) => setFocusRule((r) => (r === ruleId ? null : ruleId))}
      />

      <div style={panelStyle}>
        <div style={rowStyle}>
          <strong style={{ fontSize: 12, letterSpacing: '0.04em', textTransform: 'uppercase' }}>Sightline 3D demo</strong>
          <span style={{ color: '#5E5A53' }}>{fixtureId}</span>
        </div>
        <div style={rowStyle}>
          {FIXTURE_IDS.map((id) => (
            <button key={id} style={btnStyle(id === fixtureId)} onClick={() => pickFixture(id)}>
              {id}
            </button>
          ))}
        </div>
        <div style={rowStyle}>
          {(['allowed', 'concepts'] as const).map((m) => (
            <button key={m} style={btnStyle(mode === m)} onClick={() => setMode(m)}>
              {m}
            </button>
          ))}
          <span style={{ width: 8 }} />
          {(['ordinary', 'highrise'] as const).map((r) => (
            <button key={r} style={btnStyle(regime === r)} onClick={() => setRegime(r)}>
              {r}
            </button>
          ))}
          <span style={{ width: 8 }} />
          {(['perspective', 'axonometric'] as const).map((c) => (
            <button key={c} style={btnStyle(camera === c)} onClick={() => setCamera(c)}>
              {c === 'perspective' ? 'persp' : 'axo'}
            </button>
          ))}
          <button style={btnStyle(editable)} onClick={() => setEditable((v) => !v)}>
            {editable ? 'editing' : 'locked'}
          </button>
        </div>
        {mode === 'concepts' && (
          <div style={rowStyle}>
            {(result?.concepts ?? []).map((c) => (
              <button key={c.id} style={btnStyle(selected === c.id)} onClick={() => setSelected(c.id)}>
                {c.name}
              </button>
            ))}
          </div>
        )}
        {mode === 'allowed' && (
          <div style={rowStyle}>
            <span style={{ color: '#5E5A53' }}>cutaways:</span>
            {(result?.cutaways ?? []).map((c) => (
              <button
                key={c.ruleId}
                style={btnStyle(focusRule === c.ruleId)}
                onClick={() => setFocusRule((r) => (r === c.ruleId ? null : c.ruleId))}
              >
                {c.ruleId}
              </button>
            ))}
          </div>
        )}
        <div style={rowStyle}>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} style={{ font: 'inherit' }} />
          <input
            type="range"
            min={0}
            max={23 * 60 + 59}
            step={5}
            value={minutes}
            onChange={(e) => setMinutes(Number(e.target.value))}
            style={{ width: 140 }}
          />
          <span className="num" style={{ fontVariantNumeric: 'tabular-nums' }}>
            {String(Math.floor(minutes / 60)).padStart(2, '0')}:{String(minutes % 60).padStart(2, '0')} +07
          </span>
        </div>
        <div style={{ color: '#5E5A53' }}>
          Drag corners · Drag midpoint to slide whole edge · Click midpoint to split. {flash ? <strong style={{ color: '#B03A2E' }}>{flash}</strong> : null}
        </div>
      </div>
    </div>
  );
}
