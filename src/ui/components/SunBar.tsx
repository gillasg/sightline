import { useMemo, useState } from 'react';
import { useApp } from '../../app/store';
import {
  formatNumber,
  SUN_MAX_MINUTES,
  SUN_MIN_MINUTES,
  bangkokDate,
  formatClock,
  todayBangkok,
} from '../format';
import { cn } from '../cn';
import { Segmented } from './Primitives';
import { compass16, computeSun, shadowLength } from '../../view3d/sun';

/** Study convention: a 100 m reference mass, so the shadow figure is a fixed basis. */
const SHADOW_REF_M = 100;

const LIGHTING_OPTIONS = [
  { value: 'day' as const, label: 'Day' },
  { value: 'dusk' as const, label: 'Dusk' },
];

/** "Sun 43° · WSW · 100 m casts 107 m shadow", or "Sun below horizon". */
function sunReadout(date: string, minutes: number): string {
  const sun = computeSun(bangkokDate(date, minutes));
  if (!sun.aboveHorizon) return 'Sun below horizon';
  const head = `Sun ${Math.round(sun.altitudeDeg)}° · ${compass16(sun.azimuthDeg)}`;
  const shadow = shadowLength(SHADOW_REF_M, sun.altitudeDeg);
  return shadow === null ? head : `${head} · ${SHADOW_REF_M} m casts ${formatNumber(Math.round(shadow))} m shadow`;
}

/** Compact "43° WSW" for the phone bar. */
function sunShort(date: string, minutes: number): string {
  const sun = computeSun(bangkokDate(date, minutes));
  if (!sun.aboveHorizon) return '—';
  return `${Math.round(sun.altitudeDeg)}° ${compass16(sun.azimuthDeg)}`;
}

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
  const heights = useApp((s) => s.contextHeights);
  const readout = useMemo(() => sunReadout(sun.date, sun.minutes), [sun.date, sun.minutes]);
  const short = useMemo(() => sunShort(sun.date, sun.minutes), [sun.date, sun.minutes]);
  const total = heights.recordedBma + heights.estimated;

  return (
    <div className="rounded-[2px] border border-hairline bg-panel px-3 py-2">
      <div className="flex items-center gap-2">
        <span className="smallcaps text-[9px] leading-none text-ink-2">Sun · Bangkok</span>
        <span className="num text-[13px] font-medium leading-none text-ink">{formatClock(sun.minutes)}</span>
        <span className="num text-[11px] leading-none text-ink-2 lg:hidden">{short}</span>
        <span className="num ml-auto hidden whitespace-nowrap text-[10px] leading-none text-ink-2 lg:inline">{readout}</span>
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
        <Segmented
          value={sun.lighting}
          options={LIGHTING_OPTIONS}
          onChange={(lighting) => setSun({ lighting })}
          ariaLabel="Day or dusk lighting"
          touch={Boolean(mobileClose)}
        />
        <span className="ml-auto hidden text-[8px] text-ink-2 lg:inline">UTC+7 · shadows live</span>
      </div>
      {total > 0 ? (
        <div className="mt-1.5 hidden lg:block">
          <span className={cn('num text-[9px] leading-none', heights.estimated > 0 ? 'text-flag' : 'text-ink-2')}>
            {formatNumber(heights.recordedBma)} of {formatNumber(total)} nearby buildings carry recorded BMA heights; remainder estimated
          </span>
        </div>
      ) : null}
    </div>
  );
}

export function SunBar() {
  const [open, setOpen] = useState(false);
  const sun = useApp((s) => s.sun);
  const short = useMemo(() => sunShort(sun.date, sun.minutes), [sun.date, sun.minutes]);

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
            'sl-focus flex min-h-[44px] items-center gap-2 rounded-[2px] border border-hairline bg-panel px-3 py-2 lg:hidden',
          )}
        >
          <span aria-hidden="true" className="text-[14px] leading-none text-flag">☀</span>
          <span className="smallcaps text-[9px] text-ink-2">Sun</span>
          <span className="num text-[13px] font-medium text-ink">{formatClock(sun.minutes)}</span>
          <span className="num text-[11px] text-ink-2">{short}</span>
          <span className="smallcaps ml-1 text-[8px] text-ink-2">Bangkok</span>
        </button>
      )}
    </div>
  );
}
