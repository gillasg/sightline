/**
 * Floating confirmation card for a context building clicked in explicit Pick mode:
 * shows footprint & height metadata and offers a clean "Use as study plot" action
 * that switches the site and returns safely to Orbit mode.
 */
import { useEffect, useMemo } from 'react';
import { useApp } from '../../app/store';
import { studyPlotFromFootprint } from '../../app/buildingPlot';
import { resolveSite } from '../../data/resolveSite';
import { formatArea } from '../format';
import { POPOVER_CLASS } from './Primitives';
import { cn } from '../cn';

const W = 276;

export function BuildingCard() {
  const pick = useApp((s) => s.buildingPick);
  const siteData = useApp((s) => s.siteData);
  const unit = useApp((s) => s.settings.areaUnit);
  const setPick = useApp((s) => s.setBuildingPick);
  const setPlot = useApp((s) => s.setPlot);
  const setTool = useApp((s) => s.setTool);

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
    if (!study?.ok || !siteData) return null;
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
  const left = Math.max(12, Math.min(pick.screen[0] + 14, hw - W - 12));
  const top = Math.max(64, Math.min(pick.screen[1] + 14, hh - 200));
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
        <div className="text-[12px] font-medium leading-snug text-ink">
          Existing building · {pick.heightM.toFixed(0)} m{storeys ? ` · ${storeys} fl` : ''}
        </div>
        <button
          type="button"
          aria-label="Close"
          onClick={() => setPick(null)}
          className="sl-focus -mr-1 -mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-[4px] text-[15px] text-ink-2 hover:bg-paper hover:text-ink"
        >
          ×
        </button>
      </div>
      <div className="num mt-0.5 text-[11px] text-ink-2">{size}</div>
      <p className="mt-1.5 text-[10.5px] leading-relaxed text-ink-2">
        {recorded ? 'Recorded BMA roof height' : 'Height estimated from OpenStreetMap levels'}. Older buildings may predate current Zone Y.10 rules.
      </p>
      {outside ? <p className="mt-1.5 text-[10.5px] font-medium text-fail">Outside Zone Y.10</p> : null}
      {!study.ok && study.reason ? <p className="mt-1.5 text-[10.5px] text-ink-2">{study.reason}</p> : null}
      <div className="mt-3 flex items-center gap-2">
        <button
          type="button"
          disabled={disabled}
          onClick={() => {
            // close the card first and let it paint; the site re-solve follows a frame later
            const ring = study.ring;
            setPick(null);
            setTool('orbit');
            requestAnimationFrame(() => setTimeout(() => setPlot(ring, { commit: true, fromBuilding: true }), 0));
          }}
          className="sl-focus inline-flex min-h-[38px] flex-1 items-center justify-center rounded-[6px] bg-ink px-3 text-[11px] font-medium text-panel transition-colors hover:bg-ink/90 disabled:cursor-not-allowed disabled:bg-hairline disabled:text-ink-2 lg:min-h-[30px]"
        >
          Pick building
        </button>
        <button
          type="button"
          onClick={() => setPick(null)}
          className="sl-focus inline-flex min-h-[38px] items-center justify-center rounded-[6px] border border-hairline bg-panel px-2.5 text-[11px] text-ink-2 hover:text-ink lg:min-h-[30px]"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
