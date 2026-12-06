import { useState } from 'react';
import type { BuildingType } from '../../contracts/engine';
import { useApp } from '../../app/store';
import { cn } from '../cn';
import { plain } from '../format';
import { roadBtn, useRecovery } from './useRecovery';

export function Notices() {
  const notices = useApp((s) => s.result?.notices ?? []);
  const rulesOff = useApp((s) => s.settings.rulesOff);
  const toggleRuleOff = useApp((s) => s.toggleRuleOff);
  const flash = useApp((s) => s.flash);
  const mode = useApp((s) => s.mode);
  const view = useApp((s) => s.view);
  const hasEntered3D = useApp((s) => s.hasEntered3D);
  const plot = useApp((s) => s.plot);
  const presetId = useApp((s) => s.presetId);
  const buildingType = useApp((s) => s.buildingType);
  const setBuildingType = useApp((s) => s.setBuildingType);
  const setView = useApp((s) => s.setView);
  const connectRoad = useApp((s) => s.connectRoad);
  const expandBuildingLot = useApp((s) => s.expandBuildingLot);
  const rec = useRecovery();
  const connect = rec.connect;
  // Dismissed notice keys belong to one plot / preset / type; any change brings every warning back.
  const [dismissed, setDismissed] = useState<{ plot: unknown; presetId: string; type: BuildingType; keys: string[] }>({ plot: null, presetId: '', type: 'condo', keys: [] });
  const current = dismissed.plot === plot && dismissed.presetId === presetId && dismissed.type === buildingType ? dismissed.keys : [];
  const dismiss = (key: string) => setDismissed({ plot, presetId, type: buildingType, keys: [...current, key] });

  // Stay quiet on the fresh 2D map landing unless there is an explicit flash refusal.
  if (view === 'map' && !hasEntered3D && !flash) return null;

  const showWhatIf = rulesOff.length > 0 && mode === 'concepts';
  const all = [
    ...notices.map((n) => (n.code === 'road.none' && rec.roadNoneText ? { ...n, text: rec.roadNoneText } : n)),
    ...(rec.alley ? [{ severity: 'warn' as const, code: 'recover.alley', text: rec.alley.text }] : []),
    ...(rec.hug
      ? [{
          severity: 'warn' as const,
          code: 'recover.footprint',
          text: `You outlined a building footprint (~${Math.round(rec.hug.footprintM2).toLocaleString('en-US')} m²) — real parcels include yard & setbacks.`,
        }]
      : []),
  ];
  const visible = all.filter((n) => !current.includes(noticeKey(n)));
  if (!visible.length && !showWhatIf && !flash) return null;

  return (
    <div className="pointer-events-auto z-20 border-b border-hairline bg-panel/95 backdrop-blur-sm" aria-live="polite">
      {showWhatIf ? (
        <div className="flex items-center gap-3 border-b border-fail/20 bg-fail/[0.04] px-4 py-1.5 last:border-b-0">
          <span className="text-[11px] font-medium text-fail">
            What-if active: {rulesOff.length} {rulesOff.length === 1 ? 'rule' : 'rules'} ignored (not legal)
          </span>
          <button
            type="button"
            onClick={() => rulesOff.forEach((id) => toggleRuleOff(id))}
            className="sl-focus ml-auto inline-flex min-h-[36px] shrink-0 items-center rounded-[5px] border border-fail/35 bg-panel px-2.5 py-0.5 text-[10px] font-medium text-fail hover:bg-fail/5 lg:min-h-0"
          >
            Reset all
          </button>
        </div>
      ) : null}
      {visible.map((notice) => {
        const key = noticeKey(notice);
        const fix = noticeFix(notice.code, buildingType);
        return (
        <div
          key={key}
          className={cn(
            'flex items-start gap-2 border-b border-hairline/70 px-4 py-1.5 text-[11px] leading-snug last:border-b-0',
            notice.severity === 'error' && 'text-fail',
            notice.severity === 'warn' && 'text-flag',
            notice.severity === 'info' && 'text-ink-2',
          )}
        >
          <span aria-hidden="true" className="mt-px w-3 shrink-0 text-center text-[10px]">
            {notice.severity === 'error' ? '✗' : notice.severity === 'warn' ? '!' : 'i'}
          </span>
          <span className="min-w-0 flex-1">{plain(notice.text)}</span>
          {notice.code === 'road.none' && connect ? (
            <span className="-my-0.5 inline-flex shrink-0 items-center gap-2">
              <span className="hidden text-[10px] text-ink-2 xl:inline">or click a plot edge to assign road frontage</span>
              <button
                type="button"
                data-testid="connect-road"
                onClick={() => connectRoad(connect)}
                className={ACTION_BTN}
              >
                {roadBtn('Connect', connect)}
              </button>
            </span>
          ) : null}
          {notice.code === 'recover.alley' && rec.alley ? (
            <button type="button" data-testid="front-on-wide" onClick={() => connectRoad(rec.alley!.conn)} className={cn(ACTION_BTN, '-my-0.5 shrink-0')}>
              {roadBtn('Front on', rec.alley.conn)}
            </button>
          ) : null}
          {notice.code === 'recover.footprint' ? (
            <button type="button" data-testid="expand-parcel" onClick={() => expandBuildingLot(5)} className={cn(ACTION_BTN, '-my-0.5 shrink-0')}>
              Expand to parcel (+5 m)
            </button>
          ) : null}
          {notice.code === 'plot.outside-y10' ? (
            <button
              type="button"
              data-testid="open-2d-map"
              onClick={() => setView('map')}
              className="sl-focus -my-0.5 inline-flex h-[22px] shrink-0 items-center rounded-[4px] border border-current/40 bg-panel px-2 text-[10px] font-medium hover:bg-paper"
            >
              Open 2D Map
            </button>
          ) : null}
          {fix ? (
            <button
              type="button"
              onClick={() => setBuildingType(fix.type)}
              className="sl-focus -my-0.5 inline-flex h-[22px] shrink-0 items-center rounded-[4px] border border-current/40 bg-panel px-2 text-[10px] font-medium hover:bg-paper"
            >
              {fix.label}
            </button>
          ) : null}
          <button
            type="button"
            aria-label="Dismiss notice"
            title="Dismiss"
            onClick={() => dismiss(key)}
            className="sl-focus -my-1 -mr-2 inline-flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-[4px] text-[14px] leading-none text-ink-3 hover:bg-paper hover:text-ink"
          >
            ×
          </button>
        </div>
        );
      })}
      {flash ? (
        <div className="flex items-start gap-2 bg-fail/[0.05] px-4 py-1.5 text-[11px] text-fail">
          <span aria-hidden="true" className="mt-px w-3 shrink-0 text-center text-[10px]">✗</span>
          <span>{flash}</span>
        </div>
      ) : null}
    </div>
  );
}

const ACTION_BTN =
  'sl-focus inline-flex h-[22px] items-center rounded-[4px] border border-current/40 bg-panel px-2 text-[10px] font-medium hover:bg-paper';

const noticeKey = (n: { code: string; text: string }) => `${n.code}|${n.text}`;

/**
 * One-click way out of a use restriction so the user is never stuck at 0 m²: a special area
 * that bans non-residential use allows housing (condo); a residential-only ban allows office.
 */
function noticeFix(code: string, type: BuildingType): { label: string; type: BuildingType } | null {
  if (code === 'special.use-ban' && type !== 'condo') return { label: 'Switch to Condo', type: 'condo' };
  if (code === 'special.residential-ban' && type === 'condo') return { label: 'Switch to Office', type: 'office' };
  return null;
}

const MARGIN_BTN =
  'sl-focus mt-2 inline-flex h-[28px] items-center rounded-[5px] border border-ink/75 bg-panel px-2.5 text-[11px] font-medium text-ink transition-colors hover:bg-ink hover:text-panel';

/**
 * Shown at the top of the inspector when the study plot came from clicking an existing
 * building: BMA stores the wall outline, not the land parcel, so setbacks apply inside it.
 * Hidden while the "Nothing buildable" card (which carries the same action) is showing.
 */
export function BuildingFootprintNotice() {
  const plotFromBuilding = useApp((s) => s.plotFromBuilding);
  const expandBuildingLot = useApp((s) => s.expandBuildingLot);
  const empty = useApp((s) => s.result?.status === 'empty');
  const hug = useRecovery().hug;
  if (!plotFromBuilding || empty || hug) return null;

  return (
    <div data-testid="building-footprint-notice" className="mb-3.5 rounded-[8px] border border-hairline bg-paper/65 px-3 py-2.5">
      <p className="text-[11px] leading-[1.4] text-ink-2">
        Picked building wall outline (not full lot) — setbacks apply inside these walls, so legal massing looks smaller.
      </p>
      <button type="button" onClick={() => expandBuildingLot(5)} className={MARGIN_BTN}>
        Expand to parcel (+5 m)
      </button>
    </div>
  );
}

/** Empty-state card when setbacks and clearances leave no floor area, with a way out. */
export function NothingBuildableCard() {
  const empty = useApp((s) => s.result?.status === 'empty');
  const plotFromBuilding = useApp((s) => s.plotFromBuilding);
  const expandBuildingLot = useApp((s) => s.expandBuildingLot);
  if (!empty) return null;
  return (
    <div data-testid="nothing-buildable" className="mb-3.5 rounded-[8px] border border-fail/30 bg-fail/[0.035] px-3 py-2.5">
      <div className="text-[12px] font-semibold text-ink">Nothing buildable</div>
      {plotFromBuilding ? (
        <>
          <p className="mt-1 text-[11px] leading-[1.4] text-ink-2">
            You picked an existing building&apos;s wall outline (narrow buildings sit on wider lots or predate current setback rules). Expand to estimate the real lot, or slide edges outward in Edit plot.
          </p>
          <button type="button" onClick={() => expandBuildingLot(5)} className={MARGIN_BTN}>
            Expand to parcel (+5 m)
          </button>
        </>
      ) : (
        <p className="mt-1 text-[11px] leading-[1.4] text-ink-2">
          Setbacks and clearances leave no floor area on this plot. Enlarge it in Allowed Envelope: drag corners, or drag an edge midpoint to slide the whole edge outward.
        </p>
      )}
    </div>
  );
}

/** One-line reminder of the plot-editing gestures (Allowed Envelope is the editable mode). */
export function EditPlotHint() {
  return (
    <p data-testid="edit-plot-hint" className="mb-3 hidden text-[10px] leading-snug text-ink-3 lg:block">
      Edit plot: drag corners · drag a midpoint to slide the whole edge · click a midpoint to split
    </p>
  );
}
