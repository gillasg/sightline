import { lazy, Suspense, type ReactNode } from 'react';
import { useApp } from '../app/store';
import './ui.css';
import { TopBar } from './components/TopBar';
import { Notices } from './components/Notices';
import { SunChip, ViewChip } from './components/SunBar';
import { BottomSheet } from './components/BottomSheet';
import { ReferenceDrawer } from './components/ReferenceDrawer';
import { PanelContent } from './modes/PanelContent';
import { PrintSheet } from './PrintSheet';
import { BuildingCard } from './components/BuildingCard';
import { CanvasHint } from './components/CanvasHint';

/** MapLibre is deliberately a lazy chunk; its CSS lives inside that chunk too. */
const MapView = lazy(() => import('./map/MapView'));

function MapLoading() {
  return (
    <div className="absolute inset-0 z-[2] flex items-center justify-center bg-paper">
      <div className="border border-dashed border-hairline px-4 py-3 text-center">
        <div className="smallcaps text-[9px] text-ink-2">2D locator</div>
        <div className="mt-1 text-[11px] text-ink">Loading the map…</div>
      </div>
    </div>
  );
}

export function AppShell(props: { viewport?: ReactNode }) {
  const { viewport } = props;
  const result = useApp((s) => s.result);
  const view = useApp((s) => s.view);

  return (
    <>
    <PrintSheet />
    <div className="sightline-app relative h-dvh w-full overflow-hidden bg-paper text-ink print:hidden">
      {/* The 3D worker owns this slot; nothing here paints over it. */}
      <div data-slot="viewport" className="absolute inset-0 z-0">
        {viewport}
      </div>

      {view === 'map' ? (
        <Suspense fallback={<MapLoading />}>
          <MapView />
        </Suspense>
      ) : null}

      <div className="pointer-events-none absolute inset-0 z-10 flex flex-col">
        <div data-chrome="top">
          <TopBar />
          <Notices />
        </div>
        <div className="relative flex min-h-0 flex-1">
          <div className="pointer-events-none flex-1" />
          <aside data-chrome="right" className="pointer-events-auto hidden w-[400px] shrink-0 flex-col border-l border-hairline bg-panel lg:flex">
            <div className="sl-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain">
              {result ? (
                <PanelContent />
              ) : (
                <div className="px-4 py-6 text-[11px] text-ink-2">Solving the envelope…</div>
              )}
            </div>
          </aside>
        </div>
      </div>

      {view === 'map' ? null : (
        <>
          <SunChip />
          <ViewChip />
          <BuildingCard />
          <CanvasHint />
        </>
      )}
      <BottomSheet />
      <ReferenceDrawer />
    </div>
    </>
  );
}
