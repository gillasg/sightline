import { useApp } from '../../app/store';
import { cn } from '../cn';
import { plain } from '../format';

export function Notices() {
  const notices = useApp((s) => s.result?.notices ?? []);
  const rulesOff = useApp((s) => s.settings.rulesOff);
  const toggleRuleOff = useApp((s) => s.toggleRuleOff);
  const flash = useApp((s) => s.flash);
  const mode = useApp((s) => s.mode);
  const view = useApp((s) => s.view);
  const hasEntered3D = useApp((s) => s.hasEntered3D);

  // Stay quiet on the fresh 2D map landing unless there is an explicit flash refusal.
  if (view === 'map' && !hasEntered3D && !flash) return null;

  const showWhatIf = rulesOff.length > 0 && mode === 'concepts';
  if (!notices.length && !showWhatIf && !flash) return null;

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
      {notices.map((notice, index) => (
        <div
          key={`${notice.code}-${index}`}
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
          <span>{plain(notice.text)}</span>
        </div>
      ))}
      {flash ? (
        <div className="flex items-start gap-2 bg-fail/[0.05] px-4 py-1.5 text-[11px] text-fail">
          <span aria-hidden="true" className="mt-px w-3 shrink-0 text-center text-[10px]">✗</span>
          <span>{flash}</span>
        </div>
      ) : null}
    </div>
  );
}

/**
 * Shown at the top of the inspector (and in the "no strategy fits" state) when the
 * study plot came from clicking an existing building's wall footprint rather than its full lot.
 */
export function BuildingFootprintNotice() {
  const plotFromBuilding = useApp((s) => s.plotFromBuilding);
  const expandBuildingLot = useApp((s) => s.expandBuildingLot);
  if (!plotFromBuilding) return null;

  return (
    <div
      data-testid="building-footprint-notice"
      className="mb-3.5 rounded-[8px] border border-hairline bg-paper/65 px-3 py-2.5"
    >
      <p className="text-[11px] leading-[1.4] text-ink-2">
        Showing the building&apos;s wall footprint, not its full land lot. Drag corners outward to include the yard — older towers may also predate current Zone Y.10 rules.
      </p>
      <button
        type="button"
        onClick={() => expandBuildingLot(6)}
        className="sl-focus mt-2 inline-flex h-[28px] items-center rounded-[5px] border border-ink/75 bg-panel px-2.5 text-[11px] font-medium text-ink transition-colors hover:bg-ink hover:text-panel"
      >
        +6 m lot margin
      </button>
    </div>
  );
}
