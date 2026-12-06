import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../styles.css';
import { useApp } from '../app/store';
import { AppShell } from './index';

function PlaceholderViewport() {
  return (
    <div className="flex h-full w-full items-center justify-center bg-paper">
      <div className="pointer-events-none rounded-[8px] border border-dashed border-hairline px-8 py-6 text-center">
        <div className="smallcaps text-[10px] tracking-[0.12em] text-ink-2">3D viewport</div>
        <div className="mt-2 text-[12px] text-ink">Plot, envelope and concept massing render here.</div>
        <div className="num mt-1 text-[9px] text-ink-2">data-slot=&quot;viewport&quot;</div>
      </div>
    </div>
  );
}

/* Preview-only URL switches, e.g. ?mode=concepts&sheet=full&view=3d. */
const params = new URLSearchParams(window.location.search);
const demoMode = params.get('mode');
if (demoMode === 'concepts' || demoMode === 'allowed') useApp.setState({ mode: demoMode });
if (demoMode === 'laws') useApp.setState({ lawsOpen: true });
const demoSheet = params.get('sheet');
if (demoSheet === 'peek' || demoSheet === 'half' || demoSheet === 'full') useApp.setState({ sheet: demoSheet });
if (params.get('view') === '3d') useApp.setState({ view: '3d', hasEntered3D: true });

const root = document.getElementById('root');
if (root) {
  createRoot(root).render(
    <StrictMode>
      <AppShell viewport={<PlaceholderViewport />} />
    </StrictMode>,
  );
}
