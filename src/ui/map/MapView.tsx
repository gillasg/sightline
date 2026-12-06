import 'maplibre-gl/dist/maplibre-gl.css';
import { GeoJSONSource, LngLatBounds, Map as MapLibreMap, setWorkerUrl } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import type { Feature, FeatureCollection, GeoJSON } from 'geojson';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Ring, Vec2 } from '../../contracts/geometry';
import { lonLatToWorld, worldToLonLat } from '../../contracts/frame';
import { useApp } from '../../app/store';
import { cn } from '../cn';
import { MapSearch, type SearchHit } from './MapSearch';

const EMPTY_LINE: Feature = {
  type: 'Feature',
  properties: {},
  geometry: { type: 'LineString', coordinates: [] },
};

const EMPTY_POINTS: FeatureCollection = {
  type: 'FeatureCollection',
  features: [],
};

setWorkerUrl(workerUrl);

function centroid(ring: Ring): Vec2 {
  let x = 0;
  let y = 0;
  for (const [px, py] of ring) {
    x += px;
    y += py;
  }
  return [x / Math.max(ring.length, 1), y / Math.max(ring.length, 1)];
}

function lonLatRing(ring: Ring): [number, number][] {
  return ring.map(([x, y]) => worldToLonLat(x, y));
}

function plotFeatures(ring: Ring): { fill: Feature; line: Feature } {
  const coords = lonLatRing(ring);
  const closed = coords.length ? [...coords, coords[0]] : coords;
  return {
    fill: {
      type: 'Feature',
      properties: {},
      geometry: { type: 'Polygon', coordinates: coords.length >= 3 ? [closed] : [] },
    },
    line: {
      type: 'Feature',
      properties: {},
      geometry: { type: 'LineString', coordinates: closed },
    },
  };
}

function draftFeatures(vertices: Vec2[]): { line: Feature; points: FeatureCollection } {
  const coords = vertices.map(([x, y]) => worldToLonLat(x, y));
  return {
    line: {
      type: 'Feature',
      properties: {},
      geometry: { type: 'LineString', coordinates: coords },
    },
    points: {
      type: 'FeatureCollection',
      features: coords.map((point, index) => ({
        type: 'Feature',
        properties: { first: index === 0 },
        geometry: { type: 'Point', coordinates: point },
      })),
    },
  };
}

function setSource(map: MapLibreMap, id: string, data: GeoJSON): void {
  const source = map.getSource(id) as GeoJSONSource | undefined;
  void source?.setData(data);
}

function isPair(value: unknown): value is [number, number] {
  return (
    Array.isArray(value) &&
    value.length === 2 &&
    typeof value[0] === 'number' &&
    typeof value[1] === 'number'
  );
}

/** Best-effort reader for the optional data/zones.json (WORLD-frame rings). */
function ringsFrom(raw: unknown, depth = 0): Ring[] {
  if (depth > 8 || raw == null) return [];
  if (Array.isArray(raw)) {
    if (raw.length >= 3 && raw.every(isPair)) return [raw as Ring];
    return raw.flatMap((item) => ringsFrom(item, depth + 1));
  }
  if (typeof raw === 'object') {
    const record = raw as Record<string, unknown>;
    const keys = ['ring', 'outer', 'polygon', 'coordinates', 'geometry', 'zones', 'features', 'data'];
    return keys.flatMap((key) => (key in record ? ringsFrom(record[key], depth + 1) : []));
  }
  return [];
}

function zonesGeoJSON(raw: unknown): FeatureCollection {
  const rings = ringsFrom(raw);
  const features: Feature[] = [];
  for (const ring of rings) {
    if (ring.length < 3) continue;
    const coords = ring.map(([x, y]) => {
      if (Math.abs(x) <= 180 && Math.abs(y) <= 90) return [x, y] as [number, number];
      return worldToLonLat(x, y);
    });
    features.push({
      type: 'Feature',
      properties: {},
      geometry: { type: 'Polygon', coordinates: [[...coords, coords[0]]] },
    });
  }
  return { type: 'FeatureCollection', features };
}

function distance(a: Vec2, b: Vec2): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

function ToolButton({ children, onClick, disabled, strong }: { children: React.ReactNode; onClick: () => void; disabled?: boolean; strong?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        'sl-focus inline-flex min-h-[44px] items-center rounded-[2px] border px-2.5 text-[11px] disabled:opacity-40 lg:min-h-[28px]',
        strong ? 'border-ink bg-ink text-panel' : 'border-hairline bg-panel text-ink hover:bg-card/60',
      )}
    >
      {children}
    </button>
  );
}

export default function MapView() {
  const plot = useApp((s) => s.plot);
  const setPlot = useApp((s) => s.setPlot);
  const setView = useApp((s) => s.setView);
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const plotRef = useRef(plot);
  const initialPlotRef = useRef(plot);
  const verticesRef = useRef<Vec2[]>([]);
  const drawingRef = useRef(false);
  const finishRef = useRef<() => void>(() => {});
  const [ready, setReady] = useState(false);
  const [drawing, setDrawing] = useState(false);
  const [vertexCount, setVertexCount] = useState(0);
  const [hint, setHint] = useState<string | null>(null);
  const [drawVersion, setDrawVersion] = useState(0);
  const [mapError, setMapError] = useState<string | null>(null);

  useEffect(() => {
    plotRef.current = plot;
  }, [plot]);

  useEffect(() => {
    drawingRef.current = drawing;
  }, [drawing]);

  const finish = useCallback(() => {
    const vertices = verticesRef.current;
    if (vertices.length < 3) {
      setHint('Place at least three vertices before closing the plot.');
      return;
    }
    setPlot(vertices.map(([x, y]) => [x, y] as Vec2), { commit: true });
    setDrawing(false);
    setHint(null);
    verticesRef.current = [];
    setVertexCount(0);
    setDrawVersion((v) => v + 1);
    setView('3d');
  }, [setPlot, setView]);

  useEffect(() => {
    finishRef.current = finish;
  }, [finish]);

  const undo = useCallback(() => {
    verticesRef.current = verticesRef.current.slice(0, -1);
    setVertexCount(verticesRef.current.length);
    setDrawVersion((v) => v + 1);
  }, []);
  const clear = useCallback(() => {
    verticesRef.current = [];
    setVertexCount(0);
    setHint(null);
    setDrawVersion((v) => v + 1);
  }, []);
  const start = useCallback(() => {
    verticesRef.current = [];
    setVertexCount(0);
    setHint(null);
    setDrawing(true);
    setDrawVersion((v) => v + 1);
  }, []);
  // keep the tools below the top bar and any notice banner
  const [topInset, setTopInset] = useState(76);
  useEffect(() => {
    const measure = () => {
      const el = document.querySelector('[data-chrome="top"]');
      if (el) setTopInset(Math.round(el.getBoundingClientRect().bottom));
    };
    measure();
    const id = window.setInterval(measure, 500);
    return () => window.clearInterval(id);
  }, []);

  const goTo = useCallback((h: SearchHit) => {
    const map = mapRef.current;
    if (!map) return;
    if (h.kind === 'station') {
      map.flyTo({ center: worldToLonLat(h.min[0], h.min[1]), zoom: 17, duration: 700 });
      return;
    }
    const b = new LngLatBounds(worldToLonLat(h.min[0], h.min[1]), worldToLonLat(h.min[0], h.min[1]));
    b.extend(worldToLonLat(h.max[0], h.max[1]));
    map.fitBounds(b, { padding: 72, maxZoom: 17.5, duration: 700 });
  }, []);

  const cancel = useCallback(() => {
    setDrawing(false);
    setHint(null);
    verticesRef.current = [];
    setVertexCount(0);
    setDrawVersion((v) => v + 1);
  }, []);

  useEffect(() => {
    if (!containerRef.current) return;
    const start = centroid(initialPlotRef.current);
    const center: [number, number] = worldToLonLat(start[0], start[1]);
    const map = new MapLibreMap({
      container: containerRef.current,
      style: 'https://tiles.openfreemap.org/styles/positron',
      center,
      zoom: 16,
      attributionControl: false,
      doubleClickZoom: true,
    });
    mapRef.current = map;

    map.on('load', () => {
      const initialPlot = plotRef.current;
      const features = plotFeatures(initialPlot);
      map.addSource('plot', { type: 'geojson', data: features.fill });
      map.addLayer({
        id: 'plot-fill',
        type: 'fill',
        source: 'plot',
        paint: { 'fill-color': '#1F1D1A', 'fill-opacity': 0.04 },
      });
      map.addSource('plot-line', { type: 'geojson', data: features.line });
      map.addLayer({
        id: 'plot-line',
        type: 'line',
        source: 'plot-line',
        paint: { 'line-color': '#1F1D1A', 'line-width': 1.5 },
      });

      map.addSource('draft-line', { type: 'geojson', data: EMPTY_LINE });
      map.addLayer({
        id: 'draft-line',
        type: 'line',
        source: 'draft-line',
        paint: { 'line-color': '#1F1D1A', 'line-width': 1.25, 'line-dasharray': [2, 1.5] },
      });
      map.addSource('draft-points', { type: 'geojson', data: EMPTY_POINTS });
      map.addLayer({
        id: 'draft-points',
        type: 'circle',
        source: 'draft-points',
        paint: {
          'circle-radius': ['case', ['get', 'first'], 4.5, 3],
          'circle-color': '#FBF8F2',
          'circle-stroke-color': '#1F1D1A',
          'circle-stroke-width': 1.25,
        },
      });

      map.addSource('zones', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      map.addLayer({
        id: 'zones-fill',
        type: 'fill',
        source: 'zones',
        paint: { 'fill-color': '#B08A3E', 'fill-opacity': 0.09 },
      });
      map.addLayer({
        id: 'zones-line',
        type: 'line',
        source: 'zones',
        paint: { 'line-color': '#8A6D3B', 'line-width': 1.25, 'line-opacity': 0.75, 'line-dasharray': [3, 1.5] },
      });

      void fetch(`${import.meta.env.BASE_URL}data/zones.json`)
        .then((response) => (response.ok ? response.json() : null))
        .then((raw) => {
          if (raw) setSource(map, 'zones', zonesGeoJSON(raw));
        })
        .catch(() => undefined);

      const bounds = new LngLatBounds();
      for (const [x, y] of initialPlot) bounds.extend(worldToLonLat(x, y));
      if (bounds.isEmpty() === false) map.fitBounds(bounds, { padding: 64, maxZoom: 18, duration: 0 });
      setReady(true);
      setMapError(null);
      // "Draw my own…" lands straight in drawing mode
      if (useApp.getState().presetId === 'custom') setDrawing(true);
    });

    // expose the view centre for automated checks (no visual effect)
    map.on('moveend', () => {
      const c = map.getCenter();
      containerRef.current?.setAttribute('data-center', `${c.lng.toFixed(5)},${c.lat.toFixed(5)}`);
    });
    map.on('error', (event) => {
      if (map.loaded()) return;
      const message = event.error instanceof Error ? event.error.message : 'Map style or tiles failed to load.';
      setMapError(message);
    });

    map.on('click', (event) => {
      if (!drawingRef.current) return;
      if (event.originalEvent.detail > 1) return;
      const world: Vec2 = lonLatToWorld(event.lngLat.lng, event.lngLat.lat);
      const vertices = verticesRef.current;
      if (vertices.length >= 3 && distance(world, vertices[0]) < 8) {
        finishRef.current();
        return;
      }
      verticesRef.current = [...vertices, world];
      setVertexCount(verticesRef.current.length);
      setDrawVersion((v) => v + 1);
    });

    map.on('dblclick', (event) => {
      if (!drawingRef.current) return;
      event.preventDefault();
      finishRef.current();
    });

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!ready) return;
    const map = mapRef.current;
    if (!map) return;
    const features = plotFeatures(plot);
    setSource(map, 'plot', features.fill);
    setSource(map, 'plot-line', features.line);
  }, [ready, plot]);

  useEffect(() => {
    if (!ready) return;
    const map = mapRef.current;
    if (!map) return;
    const draft = draftFeatures(verticesRef.current);
    setSource(map, 'draft-line', draft.line);
    setSource(map, 'draft-points', draft.points);
  }, [ready, drawVersion]);

  useEffect(() => {
    if (!ready) return;
    const map = mapRef.current;
    if (!map) return;
    if (drawing) map.doubleClickZoom.disable();
    else map.doubleClickZoom.enable();
    map.getCanvas().style.cursor = drawing ? 'crosshair' : '';
  }, [ready, drawing]);

  useEffect(() => {
    if (!drawing) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') cancel();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawing, cancel]);

  return (
    <div className="absolute inset-0 z-[2]">
      <div ref={containerRef} className="h-full w-full" aria-label="2D locator map" />

      <div
        className="pointer-events-auto absolute left-3 z-[3] flex max-w-[calc(100%-24px)] flex-col gap-1.5 lg:max-w-[calc(100%-424px)]"
        style={{ top: topInset + 10 }}
      >
        {drawing ? (
          <>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="rounded-[2px] border border-ink bg-panel px-2.5 py-1.5 text-[11px] leading-snug text-ink">
                Click corners inside <span className="text-flag">Y.10</span> · double-click to close
                <span className="num ml-1.5 text-ink-2">{vertexCount} placed</span>
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <ToolButton onClick={undo} disabled={vertexCount === 0}>Undo</ToolButton>
              <ToolButton onClick={clear} disabled={vertexCount === 0}>Clear</ToolButton>
              <ToolButton onClick={finish} disabled={vertexCount < 3} strong>
                Done{vertexCount >= 3 ? ` · ${vertexCount} corners` : ''}
              </ToolButton>
              <ToolButton onClick={() => { cancel(); setView('3d'); }}>Cancel</ToolButton>
            </div>
            {hint ? <span className="w-fit rounded-[2px] border border-flag/60 bg-panel px-2 py-1 text-[10px] text-flag">{hint}</span> : null}
          </>
        ) : (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="smallcaps rounded-[2px] border border-hairline bg-panel px-2 py-1.5 text-[9px] text-ink-2">
              2D locator · <span className="text-flag">Y.10 shaded</span>
            </span>
            <ToolButton onClick={start} strong>Draw a plot</ToolButton>
            <ToolButton onClick={() => setView('3d')}>Back to 3D</ToolButton>
          </div>
        )}
        <MapSearch onPick={goTo} />
      </div>
      <span className="pointer-events-none absolute bottom-2 left-3 z-[3] rounded-[2px] bg-panel/90 px-1.5 py-0.5 text-[8px] text-ink-2 max-lg:bottom-[120px]">
        © OpenFreeMap · OpenStreetMap (ODbL) · zones: BMA CPUD 2556
      </span>

      {mapError ? (
        <div className="absolute bottom-4 left-3 z-[3] max-w-[360px] rounded-[2px] border border-fail/50 bg-panel px-2 py-1.5 text-[10px] leading-snug text-fail">
          <span aria-hidden="true" className="mr-1">✗</span>
          Map could not load: {mapError}
        </div>
      ) : null}

    </div>
  );
}
