import 'maplibre-gl/dist/maplibre-gl.css';
import { GeoJSONSource, LngLatBounds, Map as MapLibreMap, setWorkerUrl } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import type { Feature, FeatureCollection, GeoJSON } from 'geojson';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Ring, Vec2 } from '../../contracts/geometry';
import type { ContextBuilding, PresetPlot } from '../../contracts/site';
import { lonLatToWorld, worldToLonLat } from '../../contracts/frame';
import { useApp } from '../../app/store';
import { loadTiles } from '../../data/loader';
import { studyPlotFromFootprint } from '../../app/buildingPlot';
import { resolveSite } from '../../data/resolveSite';
import { PRESETS } from '../site';
import { cn } from '../cn';
import { MapSearch, type SearchHit } from './MapSearch';

const EMPTY_FC: FeatureCollection = {
  type: 'FeatureCollection',
  features: [],
};

const EMPTY_LINE: Feature = {
  type: 'Feature',
  properties: {},
  geometry: { type: 'LineString', coordinates: [] },
};

const EXAMPLE_CHIPS: { id: PresetPlot['id']; label: string }[] = [
  { id: 'soi22', label: 'Sukhumvit Soi 22' },
  { id: 'narrow-soi', label: 'Narrow Soi 41' },
  { id: 'corner-l', label: 'Corner L-Plot' },
  { id: 'soi26', label: 'Soi 26 Large' },
];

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

function buildingsGeoJSON(buildings: ContextBuilding[]): FeatureCollection {
  const features: Feature[] = [];
  for (const b of buildings) {
    if (b.footprint.length < 3) continue;
    const coords = b.footprint.map(([x, y]) => worldToLonLat(x, y));
    features.push({
      type: 'Feature',
      properties: { id: b.id, height: b.height },
      geometry: { type: 'Polygon', coordinates: [[...coords, coords[0]]] },
    });
  }
  return { type: 'FeatureCollection', features };
}

function buildingFeature(b: ContextBuilding): FeatureCollection {
  const coords = b.footprint.map(([x, y]) => worldToLonLat(x, y));
  return {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: { id: b.id },
        geometry: { type: 'Polygon', coordinates: [[...coords, coords[0]]] },
      },
    ],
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

function ActionButton({
  children,
  onClick,
  disabled,
  strong,
}: {
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  strong?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        'sl-focus inline-flex min-h-[36px] items-center justify-center rounded-[6px] border px-3 text-[11.5px] font-medium transition-colors disabled:opacity-40 lg:min-h-[30px]',
        strong
          ? 'border-ink bg-ink text-panel hover:bg-ink/90'
          : 'border-hairline bg-panel text-ink hover:bg-paper',
      )}
    >
      {children}
    </button>
  );
}

function polyArea(v: readonly (readonly number[])[]): number | null {
  if (v.length < 3) return null;
  let a = 0;
  for (let i = 0; i < v.length; i++) a += v[i][0] * v[(i + 1) % v.length][1] - v[(i + 1) % v.length][0] * v[i][1];
  return Math.abs(a) / 2;
}

export default function MapView() {
  const plot = useApp((s) => s.plot);
  const hasEntered3D = useApp((s) => s.hasEntered3D);
  const mapStartDraw = useApp((s) => s.mapStartDraw);
  const clearMapStartDraw = useApp((s) => s.clearMapStartDraw);
  const setPlot = useApp((s) => s.setPlot);
  const setPreset = useApp((s) => s.setPreset);
  const setView = useApp((s) => s.setView);
  const setLawsOpen = useApp((s) => s.setLawsOpen);

  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const plotRef = useRef(plot);
  const initialPlotRef = useRef(plot);
  const hasEnteredRef = useRef(hasEntered3D);
  const verticesRef = useRef<Vec2[]>([]);
  const drawingRef = useRef(false);
  const finishRef = useRef<() => void>(() => {});
  const buildingsByIdRef = useRef<Map<string, ContextBuilding>>(new Map());
  const hoveredIdRef = useRef<string | null>(null);

  const [ready, setReady] = useState(false);
  const [drawing, setDrawing] = useState(() => useApp.getState().mapStartDraw);
  const [vertexCount, setVertexCount] = useState(0);
  const [hint, setHint] = useState<string | null>(null);
  const [drawVersion, setDrawVersion] = useState(0);
  // live area of the corners placed so far (closed polygon), m²; null under 3 corners
  const [draftArea, setDraftArea] = useState<number | null>(null);
  const bumpDraw = () => {
    setDraftArea(polyArea(verticesRef.current));
    setDrawVersion((v) => v + 1);
  };
  const [mapError, setMapError] = useState<string | null>(null);

  useEffect(() => {
    plotRef.current = plot;
  }, [plot]);

  useEffect(() => {
    hasEnteredRef.current = hasEntered3D;
  }, [hasEntered3D]);

  useEffect(() => {
    drawingRef.current = drawing;
  }, [drawing]);

  useEffect(() => {
    if (mapStartDraw) clearMapStartDraw();
    return useApp.subscribe((state, prev) => {
      if (state.mapStartDraw && !prev.mapStartDraw) {
        verticesRef.current = [];
        setVertexCount(0);
        setHint(null);
        setDrawing(true);
        bumpDraw();
        state.clearMapStartDraw();
      }
    });
  }, [mapStartDraw, clearMapStartDraw]);

  const enter3DWithPlot = useCallback(
    (ring: Ring, fromBuilding = false) => {
      setPlot(ring, { commit: true, fromBuilding });
      setDrawing(false);
      setHint(null);
      verticesRef.current = [];
      setVertexCount(0);
      bumpDraw();
      setLawsOpen(false);
      setView('3d');
    },
    [setLawsOpen, setPlot, setView],
  );

  const finish = useCallback(() => {
    const vertices = verticesRef.current;
    if (vertices.length < 3) {
      setHint('Place at least three corners to close your plot.');
      return;
    }
    enter3DWithPlot(vertices.map(([x, y]) => [x, y] as Vec2));
  }, [enter3DWithPlot]);

  useEffect(() => {
    finishRef.current = finish;
  }, [finish]);

  const undo = useCallback(() => {
    verticesRef.current = verticesRef.current.slice(0, -1);
    setVertexCount(verticesRef.current.length);
    bumpDraw();
  }, []);

  const clear = useCallback(() => {
    verticesRef.current = [];
    setVertexCount(0);
    setHint(null);
    bumpDraw();
  }, []);

  const startDraw = useCallback(() => {
    verticesRef.current = [];
    setVertexCount(0);
    setHint(null);
    setDrawing(true);
    bumpDraw();
  }, []);

  const cancelDraw = useCallback(() => {
    setDrawing(false);
    setHint(null);
    verticesRef.current = [];
    setVertexCount(0);
    bumpDraw();
  }, []);

  const pickPreset = useCallback(
    (id: PresetPlot['id']) => {
      setPreset(id);
      setLawsOpen(false);
      setView('3d');
    },
    [setLawsOpen, setPreset, setView],
  );

  const goTo = useCallback((h: SearchHit) => {
    const map = mapRef.current;
    if (!map) return;
    if (h.kind === 'station') {
      map.flyTo({ center: worldToLonLat(h.min[0], h.min[1]), zoom: 16.8, duration: 650 });
      return;
    }
    const b = new LngLatBounds(worldToLonLat(h.min[0], h.min[1]), worldToLonLat(h.min[0], h.min[1]));
    b.extend(worldToLonLat(h.max[0], h.max[1]));
    map.fitBounds(b, { padding: 80, maxZoom: 17.2, duration: 650 });
  }, []);

  useEffect(() => {
    if (!containerRef.current) return;
    const startCenter = centroid(initialPlotRef.current);
    const center: [number, number] = worldToLonLat(startCenter[0], startCenter[1]);
    const map = new MapLibreMap({
      container: containerRef.current,
      style: 'https://tiles.openfreemap.org/styles/positron',
      center,
      zoom: 16.0,
      attributionControl: false,
      doubleClickZoom: true,
    });
    mapRef.current = map;

    const dataBase = import.meta.env.BASE_URL;
    let tilesTimer = 0;
    let alive = true;
    let layersAdded = false;
    const rafResize = window.requestAnimationFrame(() => {
      if (alive) map.resize();
    });

    const refreshVisibleBuildings = () => {
      if (!alive || !map.getSource('bma-buildings')) return;
      if (map.getZoom() < 14.5) {
        buildingsByIdRef.current = new Map();
        setSource(map, 'bma-buildings', EMPTY_FC);
        setSource(map, 'bma-building-hover', EMPTY_FC);
        return;
      }
      const b = map.getBounds();
      const sw = lonLatToWorld(b.getWest(), b.getSouth());
      const ne = lonLatToWorld(b.getEast(), b.getNorth());
      // Clamp request bbox so zoomed-out pans never fetch the entire city at once
      const cx = (sw[0] + ne[0]) / 2;
      const cy = (sw[1] + ne[1]) / 2;
      const halfX = Math.min(650, Math.abs(ne[0] - sw[0]) / 2 + 100);
      const halfY = Math.min(650, Math.abs(ne[1] - sw[1]) / 2 + 100);
      void loadTiles(
        { minX: cx - halfX, minY: cy - halfY, maxX: cx + halfX, maxY: cy + halfY },
        dataBase,
      )
        .then((tiles) => {
          if (!alive) return;
          const byId = new Map<string, ContextBuilding>();
          for (const t of tiles) {
            for (const bld of t.buildings) {
              if (!byId.has(bld.id)) byId.set(bld.id, bld);
            }
          }
          buildingsByIdRef.current = byId;
          setSource(map, 'bma-buildings', buildingsGeoJSON([...byId.values()]));
        })
        .catch(() => undefined);
    };

    const scheduleTiles = () => {
      window.clearTimeout(tilesTimer);
      tilesTimer = window.setTimeout(refreshVisibleBuildings, 160);
    };

    const setupLayers = () => {
      if (!alive || layersAdded || map.getSource('zones')) return;
      layersAdded = true;

      // 1. Zone Y.10 boundary patches
      map.addSource('zones', { type: 'geojson', data: EMPTY_FC });
      map.addLayer({
        id: 'zones-fill',
        type: 'fill',
        source: 'zones',
        paint: { 'fill-color': '#B89342', 'fill-opacity': 0.11 },
      });
      map.addLayer({
        id: 'zones-line',
        type: 'line',
        source: 'zones',
        paint: { 'line-color': '#9E7832', 'line-width': 1.25, 'line-opacity': 0.65, 'line-dasharray': [3, 2] },
      });

      // 2. Clickable baked building footprints
      map.addSource('bma-buildings', { type: 'geojson', data: EMPTY_FC });
      map.addLayer({
        id: 'bma-buildings-fill',
        type: 'fill',
        source: 'bma-buildings',
        paint: { 'fill-color': '#DFD8CC', 'fill-opacity': 0.72 },
      });
      map.addLayer({
        id: 'bma-buildings-line',
        type: 'line',
        source: 'bma-buildings',
        paint: { 'line-color': '#7A736A', 'line-width': 0.8, 'line-opacity': 0.55 },
      });

      // 3. Hovered building highlight
      map.addSource('bma-building-hover', { type: 'geojson', data: EMPTY_FC });
      map.addLayer({
        id: 'bma-building-hover-fill',
        type: 'fill',
        source: 'bma-building-hover',
        paint: { 'fill-color': '#9E7832', 'fill-opacity': 0.3 },
      });
      map.addLayer({
        id: 'bma-building-hover-line',
        type: 'line',
        source: 'bma-building-hover',
        paint: { 'line-color': '#1C1917', 'line-width': 1.8 },
      });

      // 4. Current study plot (shown once user has selected a site)
      const initialFeatures = hasEnteredRef.current
        ? plotFeatures(plotRef.current)
        : { fill: EMPTY_FC, line: EMPTY_LINE };
      map.addSource('plot', { type: 'geojson', data: initialFeatures.fill });
      map.addLayer({
        id: 'plot-fill',
        type: 'fill',
        source: 'plot',
        paint: { 'fill-color': '#5C7854', 'fill-opacity': 0.16 },
      });
      map.addSource('plot-line', { type: 'geojson', data: initialFeatures.line });
      map.addLayer({
        id: 'plot-line',
        type: 'line',
        source: 'plot-line',
        paint: { 'line-color': '#1C1917', 'line-width': 2 },
      });

      // 5. Polygon draw draft
      map.addSource('draft-line', { type: 'geojson', data: EMPTY_LINE });
      map.addLayer({
        id: 'draft-line',
        type: 'line',
        source: 'draft-line',
        paint: { 'line-color': '#1C1917', 'line-width': 1.5, 'line-dasharray': [2, 1.5] },
      });
      map.addSource('draft-points', { type: 'geojson', data: EMPTY_FC });
      map.addLayer({
        id: 'draft-points',
        type: 'circle',
        source: 'draft-points',
        paint: {
          'circle-radius': ['case', ['get', 'first'], 5.5, 3.5],
          'circle-color': '#FAF9F6',
          'circle-stroke-color': '#1C1917',
          'circle-stroke-width': 1.5,
        },
      });

      void fetch(`${dataBase}data/zones.json`)
        .then((response) => (response.ok ? response.json() : null))
        .then((raw) => {
          if (alive && raw) setSource(map, 'zones', zonesGeoJSON(raw));
        })
        .catch(() => undefined);

      map.resize();
      refreshVisibleBuildings();
      setReady(true);
      setMapError(null);
    };

    map.on('style.load', setupLayers);
    map.on('load', setupLayers);
    if (map.isStyleLoaded()) setupLayers();

    map.on('moveend', () => {
      const c = map.getCenter();
      containerRef.current?.setAttribute('data-center', `${c.lng.toFixed(5)},${c.lat.toFixed(5)}`);
      scheduleTiles();
    });

    map.on('mousemove', 'bma-buildings-fill', (event) => {
      if (drawingRef.current) return;
      const id = event.features?.[0]?.properties?.id as string | undefined;
      if (!id) return;
      map.getCanvas().style.cursor = 'pointer';
      if (id !== hoveredIdRef.current) {
        hoveredIdRef.current = id;
        const bld = buildingsByIdRef.current.get(id);
        if (bld) setSource(map, 'bma-building-hover', buildingFeature(bld));
      }
    });

    map.on('mouseleave', 'bma-buildings-fill', () => {
      if (drawingRef.current) return;
      map.getCanvas().style.cursor = '';
      if (hoveredIdRef.current !== null) {
        hoveredIdRef.current = null;
        setSource(map, 'bma-building-hover', EMPTY_FC);
      }
    });

    map.on('error', (event) => {
      if (map.loaded()) return;
      const message = event.error instanceof Error ? event.error.message : 'Map style or tiles failed to load.';
      setMapError(message);
    });

    map.on('click', (event) => {
      if (drawingRef.current) {
        if (event.originalEvent.detail > 1) return;
        const world: Vec2 = lonLatToWorld(event.lngLat.lng, event.lngLat.lat);
        const vertices = verticesRef.current;
        if (vertices.length >= 3 && distance(world, vertices[0]) < 8) {
          finishRef.current();
          return;
        }
        verticesRef.current = [...vertices, world];
        setVertexCount(verticesRef.current.length);
        bumpDraw();
        return;
      }

      // Click any real building footprint on the 2D map to jump straight into 3D
      const hits = map.queryRenderedFeatures(event.point, { layers: ['bma-buildings-fill'] });
      const id = hits[0]?.properties?.id as string | undefined;
      if (!id) return;
      const bld = buildingsByIdRef.current.get(id);
      if (!bld) return;
      const study = studyPlotFromFootprint(bld.footprint);
      if (!study.ok) {
        setHint(study.reason ?? 'That footprint is too small to study — try a larger building or draw a custom plot.');
        return;
      }
      // instant feedback, then the (synchronous) site resolve and 3D entry a frame later
      setHint('Opening this building in 3D…');
      requestAnimationFrame(() =>
        setTimeout(() => {
          const sd = useApp.getState().siteData;
          if (sd) {
            try {
              const resolved = resolveSite(study.ring, sd);
              if (resolved.zone.fractionInY10 < 0.5) {
                setHint('That building lies outside Bangkok Zone Y.10. Click inside the warm gold shaded zone.');
                return;
              }
            } catch {
              /* allow if site resolution fails */
            }
          }
          enter3DWithPlot(study.ring, true);
        }, 0),
      );
    });

    map.on('dblclick', (event) => {
      if (!drawingRef.current) return;
      event.preventDefault();
      finishRef.current();
    });

    return () => {
      alive = false;
      window.cancelAnimationFrame(rafResize);
      window.clearTimeout(tilesTimer);
      map.remove();
      mapRef.current = null;
    };
  }, [enter3DWithPlot]);

  useEffect(() => {
    if (!ready) return;
    const map = mapRef.current;
    if (!map) return;
    if (!hasEntered3D) {
      setSource(map, 'plot', EMPTY_FC);
      setSource(map, 'plot-line', EMPTY_LINE);
      return;
    }
    const features = plotFeatures(plot);
    setSource(map, 'plot', features.fill);
    setSource(map, 'plot-line', features.line);
  }, [ready, plot, hasEntered3D]);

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
    if (drawing) {
      map.doubleClickZoom.disable();
      hoveredIdRef.current = null;
      setSource(map, 'bma-building-hover', EMPTY_FC);
    } else {
      map.doubleClickZoom.enable();
    }
    map.getCanvas().style.cursor = drawing ? 'crosshair' : '';
  }, [ready, drawing]);

  useEffect(() => {
    if (!drawing) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') cancelDraw();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawing, cancelDraw]);

  // Keep preset list referenced for tooltips
  const presetDesc = (id: PresetPlot['id']) => PRESETS.find((p) => p.id === id)?.shows;

  return (
    <div className="absolute inset-0 z-[5] bg-paper">
      <div ref={containerRef} className="h-full w-full" aria-label="2D Bangkok Zone Y.10 Map" />

      {/* Minimal, calm floating entry / draw card (top-left, never a blocking modal) */}
      <div
        data-testid="map-entry-card"
        className="pointer-events-auto absolute left-3 top-[116px] z-[6] w-[min(336px,calc(100vw-24px))] rounded-[12px] border border-hairline bg-panel/96 p-3 shadow-[0_12px_36px_rgba(28,25,23,0.12)] backdrop-blur-md lg:left-4 lg:top-[64px] lg:p-4"
      >
        {drawing ? (
          <div>
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-[13px] font-semibold text-ink">Draw custom plot</span>
              <span data-testid="draw-readout" className="num text-[11px] text-ink-2">
                {vertexCount} corners{draftArea !== null ? ` · ${Math.round(draftArea).toLocaleString('en-US')} m²` : ''}
              </span>
            </div>
            {draftArea !== null && draftArea < 80 ? (
              <p data-testid="draw-small-warning" className="mt-1 text-[11px] font-medium leading-snug text-flag">
                Very small plot — setbacks may leave no buildable area
              </p>
            ) : null}
            <p className="mt-1 text-[11.5px] leading-snug text-ink-2">
              Click corners inside the shaded <span className="font-medium text-flag">Zone Y.10</span> area. Double-click or click the first point to finish.
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              <ActionButton onClick={undo} disabled={vertexCount === 0}>Undo</ActionButton>
              <ActionButton onClick={clear} disabled={vertexCount === 0}>Clear</ActionButton>
              <ActionButton onClick={finish} disabled={vertexCount < 3} strong>
                Study in 3D
              </ActionButton>
              <button
                type="button"
                onClick={cancelDraw}
                className="sl-focus ml-auto px-2 py-1 text-[11px] text-ink-2 hover:text-ink"
              >
                Cancel
              </button>
            </div>
            {hint ? <p className="mt-2.5 text-[11px] leading-snug text-flag">{hint}</p> : null}
          </div>
        ) : (
          <div>
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-[11px] font-medium text-flag">Bangkok Zone Y.10</span>
              {hasEntered3D ? (
                <button
                  type="button"
                  onClick={() => setView('3d')}
                  className="sl-focus text-[11px] font-medium text-ink-2 hover:text-ink"
                >
                  Back to 3D →
                </button>
              ) : null}
            </div>
            <p className="mt-1 text-[13px] font-medium leading-[1.4] text-ink">
              Pick a plot in Bangkok Zone Y.10 to see what you can build in 3D.
            </p>

            <div className="mt-3 flex items-center gap-2">
              <ActionButton onClick={startDraw} strong>
                Draw custom plot
              </ActionButton>
              <span className="text-[11px] leading-tight text-ink-2">
                or click any building on the map
              </span>
            </div>

            <div className="mt-3">
              <MapSearch onPick={goTo} />
            </div>

            {hint ? (
              <p className="mt-2.5 rounded-[6px] border border-flag/35 bg-flag/[0.05] px-2.5 py-1.5 text-[11px] leading-snug text-flag">
                {hint}
              </p>
            ) : null}

            <div className="mt-3.5 border-t border-hairline/80 pt-3">
              <div className="mb-2 text-[10px] font-medium text-ink-2">Verified examples</div>
              <div className="flex flex-wrap gap-1.5">
                {EXAMPLE_CHIPS.map((chip) => (
                  <button
                    key={chip.id}
                    type="button"
                    title={presetDesc(chip.id)}
                    onClick={() => pickPreset(chip.id)}
                    className="sl-focus rounded-full border border-hairline bg-paper/65 px-2.5 py-1 text-[11px] text-ink transition-colors hover:border-ink/40 hover:bg-panel"
                  >
                    {chip.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      <span className="pointer-events-none absolute bottom-3 left-3 z-[6] rounded-[4px] bg-panel/85 px-2 py-0.5 text-[9px] text-ink-2 backdrop-blur-sm">
        © OpenFreeMap · OpenStreetMap (ODbL) · Zones: BMA CPUD 2556
      </span>

      {mapError ? (
        <div className="absolute bottom-10 left-3 z-[6] max-w-[340px] rounded-[8px] border border-fail/40 bg-panel px-3 py-2 text-[11px] leading-snug text-fail shadow-sm">
          Map tiles could not load: {mapError}
        </div>
      ) : null}
    </div>
  );
}
