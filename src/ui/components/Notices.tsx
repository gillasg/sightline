import { useApp } from '../../app/store';
import { cn } from '../cn';

export function Notices() {
  const notices = useApp((s) => s.result?.notices ?? []);
  const rulesOff = useApp((s) => s.settings.rulesOff);
  const toggleRuleOff = useApp((s) => s.toggleRuleOff);
  const flash = useApp((s) => s.flash);

  if (!notices.length && !rulesOff.length && !flash) return null;

  return (
    <div className="pointer-events-auto z-20 bg-paper/95" aria-live="polite">
      {rulesOff.length ? (
        <div className="relative flex items-center gap-3 border-b border-fail/40 px-4 py-1.5">
          <span aria-hidden="true" className="hatch-fail absolute inset-y-0 left-0 w-1.5 opacity-80" />
          <span className="text-[11px] font-medium text-fail">Rule off: not a legal result</span>
          <span className="text-[10px] text-ink-2">
            {rulesOff.length} {rulesOff.length === 1 ? 'rule is' : 'rules are'} excluded from this comparison.
          </span>
          <button
            type="button"
            onClick={() => rulesOff.forEach((id) => toggleRuleOff(id))}
            className="sl-focus ml-auto inline-flex min-h-[44px] shrink-0 items-center rounded-[2px] border border-fail/50 px-2 py-0.5 text-[10px] text-fail hover:bg-fail/5 lg:min-h-0"
          >
            Restore all
          </button>
        </div>
      ) : null}
      {notices.map((notice, index) => (
        <div
          key={`${notice.code}-${index}`}
          className={cn(
            'flex items-start gap-2 border-b border-hairline px-4 py-1.5 text-[11px] leading-snug',
            notice.severity === 'error' && 'text-fail',
            notice.severity === 'warn' && 'text-flag',
            notice.severity === 'info' && 'text-ink-2',
          )}
        >
          <span aria-hidden="true" className="mt-px w-3 shrink-0 text-center text-[10px]">
            {notice.severity === 'error' ? '✗' : notice.severity === 'warn' ? '!' : 'i'}
          </span>
          <span>{notice.text}</span>
          <span className="num ml-auto hidden text-[9px] text-ink-2 sm:inline">{notice.code}</span>
        </div>
      ))}
      {flash ? (
        <div className="flex items-start gap-2 border-b border-fail/40 bg-fail/5 px-4 py-1.5 text-[11px] text-fail">
          <span aria-hidden="true" className="mt-px w-3 shrink-0 text-center text-[10px]">✗</span>
          <span>{flash}</span>
        </div>
      ) : null}
    </div>
  );
}
