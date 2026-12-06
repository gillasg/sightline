import { useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { useApp, type SheetSnap } from '../../app/store';
import { formatArea } from '../format';
import { cn } from '../cn';
import { PanelContent } from '../modes/PanelContent';

const ORDER: SheetSnap[] = ['peek', 'half', 'full'];
const HEIGHT: Record<SheetSnap, string> = {
  peek: '112px',
  half: '56vh',
  full: 'calc(100% - 118px)',
};

export function BottomSheet() {
  const sheet = useApp((s) => s.sheet);
  const setSheet = useApp((s) => s.setSheet);
  const mode = useApp((s) => s.mode);
  const result = useApp((s) => s.result);
  const unit = useApp((s) => s.settings.areaUnit);
  const [dragY, setDragY] = useState(0);
  const [dragging, setDragging] = useState(false);
  const drag = useRef<{ startY: number; moved: boolean } | null>(null);

  const index = ORDER.indexOf(sheet);
  const move = (direction: 1 | -1) => {
    const next = Math.min(ORDER.length - 1, Math.max(0, index + direction));
    setSheet(ORDER[next]);
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { startY: event.clientY, moved: false };
    setDragging(true);
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    const delta = event.clientY - drag.current.startY;
    if (Math.abs(delta) > 6) drag.current.moved = true;
    setDragY(Math.min(160, Math.max(-100, delta)));
  };

  const finishDrag = (event: ReactPointerEvent<HTMLDivElement>, cancelled = false) => {
    if (!drag.current) return;
    const delta = event.clientY - drag.current.startY;
    if (!cancelled) {
      if (delta < -60) move(1);
      else if (delta > 60) move(-1);
      else if (!drag.current.moved) move(1);
    }
    drag.current = null;
    setDragging(false);
    setDragY(0);
  };

  const okConcepts = result?.concepts?.filter((c) => c.status === 'ok').length ?? 0;
  const allConcepts = result?.concepts?.length ?? 0;
  const env = result ? result.envelopes[result.winner] : null;
  void allConcepts;
  const summary =
    mode === 'allowed'
      ? env
        ? `${formatArea(env.maxGfaPractical, unit)} allowed · ${result!.winner === 'highrise' ? 'high-rise' : 'low-rise'}`
        : '—'
      : `${okConcepts} ${okConcepts === 1 ? 'building fits' : 'buildings fit'} · tap one`;

  return (
    <section
      data-chrome="bottom"
      aria-label="Study panel"
      style={{ height: HEIGHT[sheet], transform: `translateY(${dragY}px)` }}
      className={cn(
        'fixed inset-x-0 bottom-0 z-30 flex flex-col border-t border-hairline bg-panel lg:hidden',
        !dragging && 'sl-sheet',
      )}
    >
      <div
        role="button"
        tabIndex={0}
        aria-label={`Panel ${sheet}. Drag or press to change height.`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={(event) => finishDrag(event)}
        onPointerCancel={(event) => finishDrag(event, true)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            move(1);
          }
          if (event.key === 'ArrowUp') move(1);
          if (event.key === 'ArrowDown') move(-1);
        }}
        className="sl-focus flex h-11 shrink-0 touch-none items-center justify-center"
      >
        <span aria-hidden="true" className="h-1 w-10 rounded-full bg-ink/25" />
      </div>

      <div className="flex shrink-0 items-center gap-2 border-b border-hairline px-4 pb-2">
        <div className="min-w-0">
          <div className="smallcaps text-[9px] leading-none text-ink-2">
            {mode === 'allowed' ? "What's allowed" : 'Concepts'}
          </div>
          <div className="num mt-1 truncate text-[10px] text-ink">{summary}</div>
        </div>
        <button
          type="button"
          onClick={() => move(sheet === 'full' ? -1 : 1)}
          aria-label={sheet === 'full' ? 'Lower panel' : 'Raise panel'}
          className="sl-focus ml-auto flex h-11 w-11 items-center justify-center rounded-[2px] border border-hairline text-[13px] leading-none text-ink-2"
        >
          {sheet === 'full' ? '⌄' : '⌃'}
        </button>
      </div>

      <div
        className={cn(
          'sl-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain pb-[env(safe-area-inset-bottom)]',
          sheet === 'peek' && !dragging && 'invisible',
        )}
      >
        <PanelContent />
      </div>
    </section>
  );
}
