/**
 * Whisper-quiet first-visit hint on the canvas. It fades out for the rest of the session
 * the moment the visitor touches the canvas, hovers a rule, edits the plot or switches mode.
 */
import { useEffect, useState } from 'react';
import { useApp } from '../../app/store';
import { cn } from '../cn';

const KEY = 'sightline.hint.seen';

function seen(): boolean {
  try {
    return sessionStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

export function CanvasHint() {
  const [state, setState] = useState<'on' | 'fading' | 'off'>(() => (seen() ? 'off' : 'on'));

  useEffect(() => {
    if (state !== 'on') return;
    const dismiss = () => {
      try {
        sessionStorage.setItem(KEY, '1');
      } catch {
        /* private mode: the hint still goes, just not remembered */
      }
      setState('fading');
    };
    // start listening once the app has applied its link / preset, so only the visitor dismisses it
    let unsub: (() => void) | null = null;
    const slot = document.querySelector('[data-slot="viewport"]');
    const arm = window.setTimeout(() => {
      const start = useApp.getState();
      unsub = useApp.subscribe((s) => {
        // plot edits start with a pointer on the canvas (or the map, a view change), so a preset loading never dismisses it
        if (s.mode !== start.mode || s.hoverRule || s.buildingPick || s.view !== start.view) dismiss();
      });
    }, 1500);
    slot?.addEventListener('pointerdown', dismiss, { once: true });
    return () => {
      window.clearTimeout(arm);
      unsub?.();
      slot?.removeEventListener('pointerdown', dismiss);
    };
  }, [state]);

  useEffect(() => {
    if (state !== 'fading') return;
    const t = window.setTimeout(() => setState('off'), 420);
    return () => window.clearTimeout(t);
  }, [state]);

  if (state === 'off') return null;
  return (
    <div
      aria-hidden="true"
      data-testid="canvas-hint"
      className={cn(
        'pointer-events-none absolute left-1/2 z-20 -translate-x-1/2 whitespace-nowrap rounded-full border border-hairline/70 bg-panel/80 px-3 py-1 text-[10px] text-ink-2 shadow-[0_1px_2px_rgba(31,29,26,0.06)] backdrop-blur-[2px] transition-opacity duration-400',
        'bottom-[176px] lg:bottom-[22px] lg:left-[calc(50%-200px)]',
        state === 'fading' ? 'opacity-0' : 'opacity-100',
      )}
    >
      <span className="lg:hidden">Drag corners · Tap a building · Tap a rule</span>
      <span className="hidden lg:inline">Drag corners · Click any building to redevelop · Hover a rule</span>
    </div>
  );
}
