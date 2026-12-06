import { useEffect, useRef, useState, type ReactNode } from 'react';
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

/** Open/close state for a floating popover: closes on outside pointer-down and Escape. */
export function usePopover<T extends HTMLElement = HTMLDivElement>() {
  const [open, setOpen] = useState(false);
  const ref = useRef<T | null>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);
  return { open, setOpen, ref };
}

/** Floating paper chip on the canvas (sun, view): hairline, warm paper, tabular numbers. */
export const CHIP_CLASS =
  'sl-focus inline-flex min-h-[44px] items-center gap-1.5 whitespace-nowrap rounded-full border border-hairline bg-panel/95 px-3 text-[11px] text-ink shadow-[0_1px_2px_rgba(31,29,26,0.08)] hover:bg-panel lg:min-h-[32px]';

/** Popover card that floats above a canvas chip. */
export const POPOVER_CLASS =
  'absolute z-40 rounded-[3px] border border-hairline bg-panel p-3 text-ink shadow-[0_6px_24px_rgba(31,29,26,0.12)]';

/**
 * Mode header: the one block that says which mode you are in. Sage = the legal
 * envelope (what the law allows), basswood = the designs that fit inside it.
 */
export function ModeHeader({
  tone,
  kicker,
  right,
  children,
}: {
  tone: 'pass' | 'wood';
  kicker: string;
  right?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section
      className={cn(
        'rounded-[2px] border border-l-[3px] px-3 py-2.5',
        tone === 'pass' ? 'border-pass/30 border-l-pass bg-pass-tint/35' : 'border-wood/30 border-l-wood bg-wood-tint/60',
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className={cn('smallcaps text-[10px] font-medium tracking-[0.1em]', tone === 'pass' ? 'text-pass' : 'text-wood')}>{kicker}</span>
        {right ? <div className="min-w-0 truncate text-right text-[10px] text-ink-2">{right}</div> : null}
      </div>
      <div className="mt-1.5">{children}</div>
    </section>
  );
}
