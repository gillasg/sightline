import { lazy, Suspense, type ReactNode } from 'react';
import { useApp } from '../app/store';
import './ui.css';
import { TopBar } from './components/TopBar';
import { Notices } from './components/Notices';
import { CanvasToolbar } from './components/CanvasToolbar';
import { BottomSheet } from './components/BottomSheet';
import { BuildingCard } from './components/BuildingCard';
import { PanelContent } from './modes/PanelContent';
import { CompareOverlay } from './modes/ConceptsPanel';
import { LawsView } from './modes/LawsView';

/** MapLibre is deliberately a lazy chunk; its CSS lives inside that chunk too. */
const MapView = lazy(() => import('./map/MapView'));

function MapLoading() {
  return (
    <div className="absolute inset-0 z-[5] flex items-center justify-center bg-paper">
      <div className="rounded-[10px] border border-hairline bg-panel px-5 py-3.5 text-center shadow-sm">
        <div className="text-[11px] font-medium text-ink-2">Bangkok Zone Y.10</div>
        <div className="mt-1 text-[12px] text-ink">Loading 2D map…</div>
      </div>
    </div>
  );
}

export function AppShell(props: { viewport?: ReactNode }) {
  const { viewport } = props;
  const result = useApp((s) => s.result);
  const view = useApp((s) => s.view);
  const lawsOpen = useApp((s) => s.lawsOpen);

  const in3D = view === '3d';

  return (
    <div className="sightline-app relative h-dvh w-full overflow-hidden bg-paper text-ink">
      {/* The 3D viewport owns the full background canvas once entered. */}
      <div data-slot="viewport" className="absolute inset-0 z-0">
        {viewport}
      </div>

      {/* 2D Map-First Landing / Plot Selector */}
      {view === 'map' ? (
        <Suspense fallback={<MapLoading />}>
          <MapView />
        </Suspense>
      ) : null}

      {/* Top Chrome + Floating Right Inspector (hidden when docked Laws drawer occupies the right column) */}
      <div className="pointer-events-none absolute inset-0 z-30 flex flex-col">
        <div data-chrome="top">
          <TopBar />
          <Notices />
        </div>

        {in3D && !lawsOpen ? (
          <div className="relative flex min-h-0 flex-1 justify-end p-3">
            <aside
              data-chrome="right"
              className="pointer-events-auto hidden w-[316px] shrink-0 flex-col overflow-hidden rounded-[12px] border border-hairline bg-panel/96 shadow-[0_10px_32px_rgba(28,25,23,0.10)] backdrop-blur-md lg:flex"
            >
              <div className="sl-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain">
                {result ? (
                  <PanelContent />
                ) : (
                  <div className="px-4 py-6 text-[11.5px] text-ink-2">Solving legal envelope…</div>
                )}
              </div>
            </aside>
          </div>
        ) : null}
      </div>

      {/* Docked Right-Edge Laws & Plan Drawer (flush to bottom of TopBar) */}
      {lawsOpen ? <LawsView /> : null}

      {/* Floating Bottom-Center 3D Toolbar, Explicit Pick Card, Compare Overlay, Mobile Sheet */}
      {in3D ? (
        <>
          <CanvasToolbar />
          <BuildingCard />
          <CompareOverlay />
          {!lawsOpen ? <BottomSheet /> : null}
        </>
      ) : null}
    </div>
  );
}
