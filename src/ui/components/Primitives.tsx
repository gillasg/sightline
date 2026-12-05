import type { ReactNode } from 'react';
import { cn } from '../cn';

export function Field({
  label,
  children,
  className,
}: {
  label: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex min-w-0 flex-col gap-1', className)}>
      <span className="smallcaps text-[9px] leading-none text-ink-2">{label}</span>
      {children}
    </div>
  );
}

export interface SegmentOption<T extends string | boolean> {
  value: T;
  label: string;
  title?: string;
}

/** A printed two- or four-way switch with square corners and a 1 px rule. */
export function Segmented<T extends string | boolean>({
  value,
  options,
  onChange,
  ariaLabel,
  full,
  touch,
  tone = 'ink',
  className,
}: {
  value: T;
  options: SegmentOption<T>[];
  onChange: (value: T) => void;
  ariaLabel: string;
  full?: boolean;
  touch?: boolean;
  tone?: 'ink' | 'flag';
  className?: string;
}) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={cn(
        'inline-flex overflow-hidden rounded-[2px] border border-hairline bg-panel',
        full && 'w-full',
        className,
      )}
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={String(option.value)}
            type="button"
            title={option.title}
            aria-pressed={active}
            onClick={() => onChange(option.value)}
            className={cn(
              'sl-focus whitespace-nowrap border-l border-hairline first:border-l-0 transition-colors',
              touch ? 'min-h-[44px] px-3 text-[12px]' : 'min-h-[44px] px-2 text-[11px] lg:min-h-[28px]',
              full && 'flex-1',
              active
                ? tone === 'flag'
                  ? 'bg-flag text-panel'
                  : 'bg-ink text-panel'
                : 'text-ink-2 hover:bg-card/60 hover:text-ink',
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

export function Chip({
  children,
  title,
  tone = 'plain',
  className,
}: {
  children: ReactNode;
  title?: string;
  tone?: 'plain' | 'flag' | 'fail' | 'pass' | 'solid';
  className?: string;
}) {
  return (
    <span
      title={title}
      className={cn(
        'inline-flex items-center gap-1 rounded-[2px] border px-1.5 py-0.5 text-[9px] uppercase tracking-[0.08em]',
        tone === 'flag' && 'border-flag/70 text-flag',
        tone === 'fail' && 'border-fail/60 text-fail',
        tone === 'pass' && 'border-pass/70 text-pass',
        tone === 'solid' && 'border-ink bg-ink text-panel',
        tone === 'plain' && 'border-hairline text-ink-2',
        className,
      )}
    >
      {children}
    </span>
  );
}

export function SectionTitle({
  children,
  hint,
  action,
  className,
}: {
  children: ReactNode;
  hint?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('mb-2 flex items-baseline justify-between gap-3 border-b border-hairline pb-1.5', className)}>
      <h2 className="smallcaps text-[10px] leading-none tracking-[0.12em] text-ink-2">{children}</h2>
      {hint ? <span className="num text-[10px] text-ink-2">{hint}</span> : null}
      {action}
    </div>
  );
}

export function KeyValue({
  label,
  value,
  className,
  valueClassName,
}: {
  label: ReactNode;
  value: ReactNode;
  className?: string;
  valueClassName?: string;
}) {
  return (
    <div className={cn('flex items-baseline justify-between gap-3', className)}>
      <span className="text-[10px] text-ink-2">{label}</span>
      <span className={cn('num whitespace-nowrap text-right text-[11px] text-ink', valueClassName)}>{value}</span>
    </div>
  );
}

export function EmptyHint({ children }: { children: ReactNode }) {
  return <p className="py-3 text-[11px] leading-relaxed text-ink-2">{children}</p>;
}

/** Subdued disclosure for secondary detail ("More details"). */
export function MoreDetails({ children, label = 'More details', className }: { children: ReactNode; label?: string; className?: string }) {
  return (
    <details className={cn('group', className)}>
      <summary className="sl-focus flex min-h-[44px] cursor-pointer list-none items-center gap-1.5 text-[10px] text-ink-2 hover:text-ink lg:min-h-[24px] [&::-webkit-details-marker]:hidden">
        <span aria-hidden="true" className="inline-block w-2 text-[9px] transition-transform group-open:rotate-90">›</span>
        <span className="underline decoration-hairline underline-offset-2">{label}</span>
      </summary>
      <div className="mt-2 space-y-5">{children}</div>
    </details>
  );
}
