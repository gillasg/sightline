import { useMemo } from 'react';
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
import { CHIP_CLASS, POPOVER_CLASS, Segmented, usePopover } from './Primitives';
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

/** The sun popover: time, date, lighting and the live shadow readout. */
function SunPanel({ touch }: { touch?: boolean }) {
  const sun = useApp((s) => s.sun);
  const setSun = useApp((s) => s.setSun);
  const readout = useMemo(() => sunReadout(sun.date, sun.minutes), [sun.date, sun.minutes]);
  return (
    <div className="grid gap-2">
      <div className="flex items-baseline justify-between gap-2">
        <span className="num text-[15px] font-medium leading-none">{formatClock(sun.minutes)}</span>
        <span className="num text-[10px] leading-none text-ink-2">{readout}</span>
      </div>
      <div className="flex items-center gap-2">
        <span className="num text-[9px] text-ink-2">06:00</span>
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
        <span className="num text-[9px] text-ink-2">19:00</span>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <input
          type="date"
          value={sun.date}
          aria-label="Sun date"
          onChange={(event) => setSun({ date: event.target.value })}
          className="num sl-focus min-h-[44px] rounded-[2px] border border-hairline bg-panel px-1.5 text-[11px] text-ink lg:min-h-[28px]"
        />
        <QuickPicks compact={!touch} />
      </div>
      <div className="flex items-center justify-between gap-2">
        <Segmented
          value={sun.lighting}
          options={LIGHTING_OPTIONS}
          onChange={(lighting) => setSun({ lighting })}
          ariaLabel="Day or dusk lighting"
          touch={touch}
        />
        <span className="text-[9px] text-ink-2">Bangkok, UTC+7 · shadows live</span>
      </div>
    </div>
  );
}

/** Where the neighbour heights come from, and what flat GIS roofs can't show. */
function HeightsNote() {
  const heights = useApp((s) => s.contextHeights);
  const total = heights.recordedBma + heights.estimated;
  return (
    <p className="text-[11px] leading-snug text-ink">
      {total > 0 ? (
        <>
          <span className="num font-medium">{formatNumber(heights.recordedBma)}</span> of{' '}
          <span className="num">{formatNumber(total)}</span> nearby buildings carry a recorded BMA height
          {heights.estimated > 0 ? <>; the rest are estimated from storeys or OpenStreetMap</> : null}.{' '}
        </>
      ) : null}
      <span className="text-ink-2">
        GIS stores one flat roof height per footprint, so step-backs on existing neighbours aren&apos;t drawn. Many also predate today&apos;s
        2:1 rule or front wider roads.
      </span>
    </p>
  );
}

/**
 * Bottom-left canvas chip "☀ 15:00": opens the sun popover. An ⓘ beside it
 * explains the neighbour-height data. Replaces the old full-width sun bar.
 */
export function SunChip() {
  const sun = useApp((s) => s.sun);
  const short = useMemo(() => sunShort(sun.date, sun.minutes), [sun.date, sun.minutes]);
  const { open: popOpen, setOpen: setPopOpen, ref: popRef } = usePopover();
  const { open: infoOpen, setOpen: setInfoOpen, ref: infoRef } = usePopover();
  return (
    <div data-chrome="bottom" className="pointer-events-auto absolute bottom-[124px] left-3 z-20 flex items-center gap-1.5 lg:bottom-4 lg:left-4">
      <div ref={popRef} className="relative">
        <button type="button" aria-expanded={popOpen} aria-label="Sun and shadows" onClick={() => setPopOpen(!popOpen)} className={cn(CHIP_CLASS, popOpen && 'border-ink')}>
          <span aria-hidden="true" className="text-[13px] leading-none text-flag">☀</span>
          <span className="num font-medium">{formatClock(sun.minutes)}</span>
          <span className="num hidden text-ink-2 sm:inline">{short}</span>
          {sun.lighting === 'dusk' ? <span className="text-ink-2">· dusk</span> : null}
        </button>
        {popOpen ? (
          <div className={cn(POPOVER_CLASS, 'bottom-[calc(100%+8px)] left-0 w-[min(360px,calc(100vw-24px))]')}>
            <SunPanel touch={typeof window !== 'undefined' && window.innerWidth < 1024} />
          </div>
        ) : null}
      </div>
      <div ref={infoRef} className="relative">
        <button
          type="button"
          aria-expanded={infoOpen}
          aria-label="About neighbour heights"
          title="About neighbour heights"
          onClick={() => setInfoOpen(!infoOpen)}
          className={cn(CHIP_CLASS, 'w-[44px] justify-center px-0 text-ink-2 lg:w-[32px]')}
        >
          <span aria-hidden="true">ⓘ</span>
        </button>
        {infoOpen ? (
          <div className={cn(POPOVER_CLASS, 'bottom-[calc(100%+8px)] left-0 w-[min(300px,calc(100vw-24px))]')}>
            <HeightsNote />
          </div>
        ) : null}
      </div>
    </div>
  );
}

/**
 * Bottom-right canvas chip: 2D map toggle plus one "View" popover holding the
 * camera presets (Iso · Street · Top) and the projection.
 */
export function ViewChip() {
  const setView = useApp((s) => s.setView);
  const camera = useApp((s) => s.camera);
  const setCamera = useApp((s) => s.setCamera);
  const requestView = useApp((s) => s.requestView);
  const { open: popOpen, setOpen: setPopOpen, ref: popRef } = usePopover();
  const presets = [
    { id: 'iso' as const, label: 'Iso', hint: 'three-quarter' },
    { id: 'street' as const, label: 'Street', hint: 'eye level' },
    { id: 'top' as const, label: 'Top', hint: 'plan' },
  ];
  return (
    <div data-chrome="bottom" className="pointer-events-auto absolute bottom-[124px] right-3 z-20 flex items-center gap-1.5 lg:bottom-4 lg:right-[416px]">
      <button type="button" onClick={() => setView('map')} title="2D map: locate the plot or draw your own" className={CHIP_CLASS}>
        Map
      </button>
      <div ref={popRef} className="relative">
        <button type="button" aria-expanded={popOpen} aria-label="Camera view" onClick={() => setPopOpen(!popOpen)} className={cn(CHIP_CLASS, popOpen && 'border-ink')}>
          {camera === 'axonometric' ? 'Axo' : 'View'}
          <span aria-hidden="true" className="text-[9px] text-ink-2">▾</span>
        </button>
        {popOpen ? (
          <div className={cn(POPOVER_CLASS, 'bottom-[calc(100%+8px)] right-0 grid w-[236px] gap-3')}>
            <div>
              <div className="smallcaps mb-1 text-[9px] text-ink-2">Camera</div>
              <div className="grid grid-cols-3 gap-1">
                {presets.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      requestView(p.id);
                      setPopOpen(false);
                    }}
                    className="sl-focus flex min-h-[44px] flex-col items-center justify-center rounded-[2px] border border-hairline text-[11px] hover:border-ink lg:min-h-[40px]"
                  >
                    <span className="font-medium">{p.label}</span>
                    <span className="text-[9px] text-ink-2">{p.hint}</span>
                  </button>
                ))}
              </div>
            </div>
            <div>
              <div className="smallcaps mb-1 text-[9px] text-ink-2">Projection</div>
              <Segmented
                value={camera}
                options={[
                  { value: 'perspective', label: 'Perspective' },
                  { value: 'axonometric', label: 'Axonometric' },
                ]}
                onChange={setCamera}
                ariaLabel="Camera projection"
                full
              />
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
