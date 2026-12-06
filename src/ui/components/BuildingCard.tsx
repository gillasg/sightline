/**
 * Floating card for a clicked context building: what it is, how its height is known, and
 * a one-click "Use as study plot" that redevelops its footprint live. Esc or a click on
 * open ground dismisses it.
 */
import { useEffect, useMemo } from 'react';
import { useApp } from '../../app/store';
import { studyPlotFromFootprint } from '../../app/buildingPlot';
import { resolveSite } from '../../data/resolveSite';
import { formatArea } from '../format';
import { POPOVER_CLASS } from './Primitives';
import { cn } from '../cn';

const W = 272;

export function BuildingCard() {
  const pick = useApp((s) => s.buildingPick);
  const siteData = useApp((s) => s.siteData);
  const unit = useApp((s) => s.settings.areaUnit);
  const setPick = useApp((s) => s.setBuildingPick);
  const setPlot = useApp((s) => s.setPlot);

  useEffect(() => {
    if (!pick) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPick(null);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [pick, setPick]);

  const study = useMemo(() => (pick ? studyPlotFromFootprint(pick.footprint) : null), [pick]);
  const inY10 = useMemo(() => {
    if (!study?.ok || !siteData) return null; // unknown until the site pack loads
    try {
      return resolveSite(study.ring, siteData).zone.fractionInY10 >= 0.5;
    } catch {
      return null;
    }
  }, [study, siteData]);

  if (!pick || !study) return null;
  const host = document.querySelector('[data-slot="viewport"]')?.getBoundingClientRect();
  const hw = host?.width ?? window.innerWidth;
  const hh = host?.height ?? window.innerHeight;
  const left = Math.max(8, Math.min(pick.screen[0] + 14, hw - W - 8));
  const top = Math.max(64, Math.min(pick.screen[1] + 14, hh - 190));
  const storeys = pick.storeys && pick.storeys > 0 ? pick.storeys : null;
  const size = storeys ? `~${formatArea(study.areaM2 * storeys, unit)}` : `${formatArea(study.areaM2, unit)} footprint`;
  const recorded = pick.source === 'bma' && !pick.estimated;
  const outside = inY10 === false;
  const disabled = !study.ok || outside;

  return (
    <div
      role="dialog"
      aria-label="Existing building"
      data-testid="building-card"
      className={cn(POPOVER_CLASS, 'pointer-events-auto z-30')}
      style={{ left, top, width: W }}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="text-[12px] leading-snug text-ink">
          Existing building · {pick.heightM.toFixed(0)} m{storeys ? ` · ${storeys} fl` : ''} · <span className="tabular-nums">{size}</span>
        </div>
        <button
          type="button"
          aria-label="Close"
          onClick={() => setPick(null)}
          className="sl-focus -mr-1 -mt-1 flex h-7 w-7 shrink-0 items-center justify-center text-[14px] text-ink-2 hover:text-ink"
        >
          ×
        </button>
      </div>
      <p className="mt-1.5 text-[10.5px] leading-relaxed text-ink-2">
        {recorded ? 'Recorded BMA flat roof height' : 'Height estimated from OpenStreetMap levels'}. Older buildings may predate current Zone Y.10 rules.
      </p>
      {outside ? <p className="mt-1.5 text-[10.5px] font-medium text-fail">Outside Zone Y.10</p> : null}
      {!study.ok && study.reason ? <p className="mt-1.5 text-[10.5px] text-ink-2">{study.reason}</p> : null}
      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          setPlot(study.ring, { commit: true });
          setPick(null);
        }}
        className="sl-focus mt-2.5 inline-flex min-h-[40px] w-full items-center justify-center rounded-[2px] border border-ink/70 bg-panel px-3 text-[11px] text-ink hover:bg-paper disabled:cursor-not-allowed disabled:border-hairline disabled:text-ink-2/70 lg:min-h-[30px]"
      >
        Use as study plot
      </button>
    </div>
  );
}
