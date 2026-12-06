import type { MouseEvent } from 'react';
import type { RuleId } from '../../contracts/rules';
import { useApp } from '../../app/store';
import { cn } from '../cn';

/**
 * Clickable statutory citation badge (e.g. "MR 33 §4 ↗").
 * Switches to Laws & Plan, scrolls to the exact rule, and briefly highlights it.
 */
export function StatuteLink({
  ruleId,
  label,
  title,
  className,
}: {
  ruleId: RuleId;
  label: string;
  title?: string;
  className?: string;
}) {
  const openLaw = useApp((s) => s.openLaw);
  const onClick = (e: MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    openLaw(ruleId);
  };
  return (
    <button
      type="button"
      onClick={onClick}
      title={title ?? `Read ${label} in Laws & Plan`}
      className={cn(
        'sl-focus inline-flex shrink-0 items-center gap-0.5 rounded-[3px] border border-hairline bg-paper/70 px-1.5 py-[1px] text-[9px] font-medium leading-[15px] text-ink-2 transition-colors hover:border-ink/40 hover:bg-paper hover:text-ink',
        className,
      )}
    >
      <span>{label}</span>
      <span aria-hidden="true" className="text-[8px] opacity-70">↗</span>
    </button>
  );
}
