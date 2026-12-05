import { useState } from 'react';
import { useApp } from '../../app/store';
import {
  SUN_MAX_MINUTES,
  SUN_MIN_MINUTES,
  formatClock,
  todayBangkok,
} from '../format';
import { cn } from '../cn';
import { Segmented } from './Primitives';

function QuickPicks({ compact }: { compact?: boolean }) {
  const date = useApp((s) => s.sun.date);
  const setSun = useApp((s) => s.setSun);
  const today = todayBangkok();
  const picks = [
    { label: '21 Jun', value: '2026-06-21' },
    { label: '21 Dec', value: '2026-12-21' },
    { label: 'Today', value: today },
  ];
  return (
    <Segmented
      value={date}
      options={picks.map((p) => ({ value: p.value, label: p.label }))}
      onChange={(value) => setSun({ date: value })}
      ariaLabel="Quick sun dates"
      touch={!compact}
    />
  );
}

function ExpandedSun({ mobileClose }: { mobileClose?: () => void }) {
  const sun = useApp((s) => s.sun);
  const setSun = useApp((s) => s.setSun);

  return (
    <div className="rounded-[2px] border border-hairline bg-panel px-3 py-2 shadow-[0_1px_8px_rgba(31,29,26,0.10)]">
      <div className="flex items-center gap-2">
        <span className="smallcaps text-[9px] leading-none text-ink-2">Sun · Bangkok</span>
        <span className="num text-[13px] font-medium leading-none text-ink">{formatClock(sun.minutes)}</span>
        {mobileClose ? (
          <button
            type="button"
            onClick={mobileClose}
            aria-label="Collapse sun bar"
            className="sl-focus ml-auto flex h-11 w-11 items-center justify-center text-[16px] leading-none text-ink-2"
          >
            ×
          </button>
        ) : null}
      </div>
      <div className="mt-1.5 flex items-center gap-2">
        <span className="num text-[8px] text-ink-2">06:00</span>
        <input
          type="range"
          min={SUN_MIN_MINUTES}
          max={SUN_MAX_MINUTES}
          step={15}
          value={sun.minutes}
          aria-label="Time of day, Bangkok"
          onChange={(event) => setSun({ minutes: Number(event.target.value) })}
          className="sl-range sl-focus h-6 flex-1"
        />
        <span className="num text-[8px] text-ink-2">19:00</span>
      </div>
      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
        <input
          type="date"
          value={sun.date}
          aria-label="Sun date"
          onChange={(event) => setSun({ date: event.target.value })}
          className="num sl-focus min-h-[44px] rounded-[2px] border border-hairline bg-panel px-1.5 text-[10px] text-ink lg:min-h-[26px]"
        />
        <QuickPicks compact={!mobileClose} />
        <span className="ml-auto hidden text-[8px] text-ink-2 lg:inline">UTC+7 · shadows live</span>
      </div>
    </div>
  );
}

export function SunBar() {
  const [open, setOpen] = useState(false);
  const minutes = useApp((s) => s.sun.minutes);

  return (
    <div data-chrome="bottom" className="sl-sunbar pointer-events-auto absolute z-20 left-3 right-3 lg:left-4 lg:right-[416px]">
      <div className="hidden lg:block">
        <ExpandedSun />
      </div>

      {open ? (
        <div className="lg:hidden">
          <ExpandedSun mobileClose={() => setOpen(false)} />
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className={cn(
            'sl-focus flex min-h-[44px] items-center gap-2 rounded-[2px] border border-hairline bg-panel px-3 py-2 shadow-[0_1px_8px_rgba(31,29,26,0.10)] lg:hidden',
          )}
        >
          <span aria-hidden="true" className="text-[14px] leading-none text-flag">☀</span>
          <span className="smallcaps text-[9px] text-ink-2">Sun</span>
          <span className="num text-[13px] font-medium text-ink">{formatClock(minutes)}</span>
          <span className="smallcaps ml-1 text-[8px] text-ink-2">Bangkok</span>
        </button>
      )}
    </div>
  );
}
