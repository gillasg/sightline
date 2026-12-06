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
    <div className={cn('flex min-w-0 flex-col gap-1.5', className)}>
      <span className="text-[10px] font-medium leading-none text-ink-2">{label}</span>
      {children}
    </div>
  );
}

export interface SegmentOption<T extends string | boolean> {
  value: T;
  label: string;
  title?: string;
}

/** Crisp studio segmented control with subtle neutral borders. */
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
        'inline-flex rounded-[6px] border border-hairline bg-paper/70 p-[2px]',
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
              'sl-focus whitespace-nowrap rounded-[4px] transition-colors',
              touch ? 'min-h-[40px] px-3 text-[12px]' : 'min-h-[38px] px-2.5 text-[11px] lg:min-h-[26px]',
              full && 'flex-1',
              active
                ? tone === 'flag'
                  ? 'bg-flag font-medium text-panel shadow-[0_1px_2px_rgba(28,25,23,0.08)]'
                  : 'bg-panel font-medium text-ink shadow-[0_1px_2px_rgba(28,25,23,0.08)]'
                : 'text-ink-2 hover:text-ink',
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
        'inline-flex items-center gap-1 rounded-[4px] border px-1.5 py-0.5 text-[9px] font-medium tracking-[0.04em]',
        tone === 'flag' && 'border-flag/40 bg-flag/5 text-flag',
        tone === 'fail' && 'border-fail/40 bg-fail/5 text-fail',
        tone === 'pass' && 'border-pass/40 bg-pass/5 text-pass',
        tone === 'solid' && 'border-ink bg-ink text-panel',
        tone === 'plain' && 'border-hairline bg-paper/60 text-ink-2',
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
    <div className={cn('mb-2.5 flex items-baseline justify-between gap-3', className)}>
      <h2 className="text-[11px] font-medium tracking-[0.02em] text-ink-2">{children}</h2>
      {hint ? <span className="num text-[10px] text-ink-2/80">{hint}</span> : null}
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
      <span className="text-[10.5px] text-ink-2">{label}</span>
      <span className={cn('num whitespace-nowrap text-right text-[11px] text-ink', valueClassName)}>{value}</span>
    </div>
  );
}

export function EmptyHint({ children }: { children: ReactNode }) {
  return <p className="py-3 text-[11px] leading-relaxed text-ink-2">{children}</p>;
}

/** Clean hairline accordion row (controlled or uncontrolled). */
export function Accordion({
  label,
  meta,
  open,
  onToggle,
  testId,
  defaultOpen = false,
  children,
}: {
  label: string;
  meta?: ReactNode;
  open?: boolean;
  /** Initial state when uncontrolled. */
  defaultOpen?: boolean;
  onToggle?: (open: boolean) => void;
  testId?: string;
  children: ReactNode;
}) {
  const [innerOpen, setInnerOpen] = useState(defaultOpen);
  const isOpen = open ?? innerOpen;
  const toggle = () => {
    const next = !isOpen;
    if (onToggle) onToggle(next);
    else setInnerOpen(next);
  };
  return (
    <div className="border-t border-hairline/80" data-testid={testId}>
      <button
        type="button"
        aria-expanded={isOpen}
        onClick={toggle}
        className="sl-focus flex min-h-[42px] w-full items-center justify-between gap-2 py-2 text-left text-[11.5px] font-medium text-ink transition-colors hover:text-ink lg:min-h-[36px]"
      >
        <span className="truncate">{label}</span>
        <span className="flex shrink-0 items-center gap-2 text-[10px] font-normal text-ink-2">
          {meta}
          <span aria-hidden="true" className={cn('inline-block text-[11px] transition-transform duration-150', isOpen && 'rotate-90')}>
            ›
          </span>
        </span>
      </button>
      {isOpen ? <div className="pb-3.5 pt-1">{children}</div> : null}
    </div>
  );
}

/** Subdued disclosure for secondary detail. */
export function MoreDetails({
  children,
  label = 'More details',
  className,
}: {
  children: ReactNode;
  label?: string;
  className?: string;
}) {
  return (
    <details className={cn('group', className)}>
      <summary className="sl-focus flex min-h-[40px] cursor-pointer list-none items-center gap-1.5 text-[10.5px] text-ink-2 hover:text-ink lg:min-h-[26px] [&::-webkit-details-marker]:hidden">
        <span aria-hidden="true" className="inline-block w-2 text-[10px] transition-transform group-open:rotate-90">›</span>
        <span>{label}</span>
      </summary>
      <div className="mt-2.5 space-y-4">{children}</div>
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

/** Floating paper popover card with subtle studio elevation. */
export const POPOVER_CLASS =
  'absolute z-40 rounded-[8px] border border-hairline bg-panel/98 p-3 text-ink shadow-[0_10px_30px_rgba(28,25,23,0.12)] backdrop-blur-md';
