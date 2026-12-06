import { useState } from 'react';
import type { BuildingType } from '../../contracts/engine';
import { BUILDING_TYPE_LABEL } from '../../contracts/defaults';
import { useApp, type Mode, type PresetId } from '../../app/store';
import { PRESETS, PRESET_SHORT, isOutsideY10 } from '../site';
import { formatArea } from '../format';
import { cn } from '../cn';
import { Field, POPOVER_CLASS, Segmented, usePopover } from './Primitives';

const TYPES: BuildingType[] = ['condo', 'hotel', 'office', 'retail'];
const TYPE_OPTIONS = TYPES.map((t) => ({ value: t, label: BUILDING_TYPE_LABEL[t] }));

const MODES: { value: Mode; label: string; short: string }[] = [
  { value: 'concepts', label: 'Concept Designs', short: 'Concepts' },
  { value: 'allowed', label: 'Allowed Envelope', short: 'Envelope' },
];

function SitePicker({ touch }: { touch?: boolean }) {
  const { open, setOpen, ref } = usePopover();
  const presetId = useApp((s) => s.presetId);
  const view = useApp((s) => s.view);
  const hasEntered3D = useApp((s) => s.hasEntered3D);
  const setPreset = useApp((s) => s.setPreset);
  const setView = useApp((s) => s.setView);
  const enterMapDraw = useApp((s) => s.enterMapDraw);

  const plotArea = useApp((s) => s.result?.plotAreaM2 ?? null);
  const zoneOk = useApp((s) => s.result?.status !== 'invalid');
  const outside = useApp((s) => isOutsideY10(s.result));
  const unit = useApp((s) => s.settings.areaUnit);
  // One neutral label for every site (preset, drawn or picked building): zone + plot area.
  const label =
    view === 'map' && !hasEntered3D
      ? 'Zone Y.10 Map'
      : plotArea && zoneOk
        ? `${outside ? 'Outside Y.10' : 'Zone Y.10'} · ${formatArea(plotArea, unit)}`
        : 'Selected site';

  const pickPreset = (id: PresetId) => {
    setOpen(false);
    if (id === 'custom') {
      enterMapDraw();
      return;
    }
    setPreset(id);
    setView('3d');
  };

  return (
    <div ref={ref} className="relative min-w-0">
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={`Site: ${label}`}
        onClick={() => setOpen(!open)}
        className={cn(
          'sl-focus inline-flex max-w-[210px] items-center gap-1.5 rounded-[6px] px-2 text-left text-[12px] font-medium text-ink transition-colors hover:bg-paper/80',
          touch ? 'min-h-[40px]' : 'h-[30px]',
          open && 'bg-paper',
        )}
      >
        <span className="truncate">{label}</span>
        <span aria-hidden="true" className="shrink-0 text-[10px] text-ink-2">▾</span>
      </button>

      {open ? (
        <div
          role="menu"
          className={cn(POPOVER_CLASS, 'left-0 top-[calc(100%+6px)] w-[236px] p-1.5')}
        >
          <div className="px-2.5 pb-1 pt-0.5 text-[10px] font-medium text-ink-2">
            Examples
          </div>
          {PRESETS.map((preset) => {
            const active = hasEntered3D && presetId === preset.id && view === '3d';
            return (
              <button
                key={preset.id}
                type="button"
                role="menuitem"
                onClick={() => pickPreset(preset.id)}
                className={cn(
                  'sl-focus flex w-full items-center justify-between gap-2 rounded-[5px] px-2.5 py-1.5 text-left text-[11.5px] transition-colors',
                  active ? 'bg-paper font-medium text-ink' : 'text-ink-2 hover:bg-paper/70 hover:text-ink',
                )}
              >
                <span className="truncate" title={preset.name}>{PRESET_SHORT[preset.id]}</span>
                {active ? <span aria-hidden="true" className="text-[10px] text-ink">✓</span> : null}
              </button>
            );
          })}

          <div className="my-1 border-t border-hairline/80" />
          <button
            type="button"
            role="menuitem"
            data-testid="site-open-map"
            onClick={() => {
              setOpen(false);
              setView('map');
            }}
            className="sl-focus flex w-full items-center justify-between rounded-[5px] px-2.5 py-2 text-left text-[11.5px] font-medium text-ink hover:bg-paper"
          >
            <span>Open Map / Draw custom plot</span>
            <span aria-hidden="true" className="text-[10px] text-ink-2">↗</span>
          </button>
        </div>
      ) : null}
    </div>
  );
}

/**
 * One-time nudge after a new plot lands in 3D while Allowed Envelope is the mode: the envelope
 * shows what is allowed, Concept Designs shows buildings. Body switches mode; × just closes.
 */
function ConceptsCoachmark({ onGo, onClose }: { onGo: () => void; onClose: () => void }) {
  return (
    <div
      role="dialog"
      aria-label="Tip"
      data-testid="concepts-coachmark"
      className="absolute left-0 top-[calc(100%+9px)] z-40 w-[min(264px,calc(100vw-32px))] sm:left-1/2 sm:-translate-x-1/2"
    >
      <span
        aria-hidden="true"
        className="absolute -top-[5px] left-[28px] h-2.5 w-2.5 rotate-45 border-l border-t border-hairline bg-panel sm:left-1/2 sm:-ml-[5px]"
      />
      <div className="relative flex items-start gap-1 rounded-[9px] border border-hairline bg-panel py-1.5 pl-3 pr-1 shadow-[0_8px_24px_rgba(28,25,23,0.14)]">
        <button
          type="button"
          onClick={onGo}
          className="sl-focus flex-1 py-0.5 text-left text-[11.5px] leading-snug text-ink"
        >
          Switch to <span className="font-medium underline decoration-hairline underline-offset-2">Concept Designs</span> to see full 3D building options.
        </button>
        <button
          type="button"
          aria-label="Dismiss tip"
          onClick={onClose}
          className="sl-focus inline-flex h-[24px] w-[24px] shrink-0 items-center justify-center rounded-[4px] text-[14px] leading-none text-ink-3 hover:bg-paper hover:text-ink"
        >
          ×
        </button>
      </div>
    </div>
  );
}

function ModeSwitch({ full, touch }: { full?: boolean; touch?: boolean }) {
  const mode = useApp((s) => s.mode);
  const view = useApp((s) => s.view);
  const setMode = useApp((s) => s.setMode);
  const setView = useApp((s) => s.setView);
  const coach = useApp((s) => s.coachConcepts && s.view === '3d' && s.mode === 'allowed');
  const dismissCoach = useApp((s) => s.dismissCoach);

  const pickMode = (next: Mode) => {
    setMode(next);
    if (view === 'map') {
      setView('3d');
    }
  };

  return (
    <div
      role="tablist"
      aria-label="Study view"
      className={cn(
        'inline-flex items-center rounded-[7px] bg-paper/85 p-[2px]',
        full && 'w-full',
      )}
    >
      {MODES.map((m) => {
        const active = mode === m.value && view === '3d';
        const anchor = coach && m.value === 'concepts';
        return (
          <span key={m.value} className={cn('relative inline-flex', full && 'flex-1')}>
          <button
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => pickMode(m.value)}
            className={cn(
              'sl-focus whitespace-nowrap rounded-[5px] px-3 transition-colors',
              touch ? 'min-h-[38px] text-[11.5px]' : 'h-[28px] text-[11.5px]',
              full && 'w-full px-2',
              active
                ? 'bg-panel font-medium text-ink shadow-[0_1px_2px_rgba(28,25,23,0.08)]'
                : 'text-ink-2 hover:text-ink',
            )}
          >
            <span className="hidden sm:inline">{m.label}</span>
            <span className="sm:hidden">{m.short}</span>
          </button>
          {anchor ? <ConceptsCoachmark onGo={() => pickMode('concepts')} onClose={dismissCoach} /> : null}
          </span>
        );
      })}
    </div>
  );
}

export function TopBar() {
  const [menuOpen, setMenuOpen] = useState(false);
  const buildingType = useApp((s) => s.buildingType);
  const setBuildingType = useApp((s) => s.setBuildingType);
  const setView = useApp((s) => s.setView);
  const lawsOpen = useApp((s) => s.lawsOpen);
  const setLawsOpen = useApp((s) => s.setLawsOpen);

  const goHome = () => {
    setLawsOpen(false);
    setView('map');
  };

  return (
    <header className="pointer-events-auto relative z-30 border-b border-hairline/90 bg-panel/95 backdrop-blur-md">
      {/* Desktop: slim calm 3-zone top bar */}
      <div className="hidden h-[48px] grid-cols-[1fr_auto_1fr] items-center gap-3 px-4 lg:grid">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={goHome}
            title="Return to 2D Bangkok Zone Y.10 Map"
            className="sl-focus shrink-0 rounded-[4px] px-1 py-0.5 text-[15px] font-semibold tracking-tight text-ink hover:opacity-80"
          >
            Sightline
          </button>
          <span aria-hidden="true" className="h-3.5 w-px shrink-0 bg-hairline" />
          <SitePicker />
        </div>

        <div className="flex justify-center">
          <ModeSwitch />
        </div>

        <div className="flex items-center justify-end gap-2">
          <Segmented
            value={buildingType}
            options={TYPE_OPTIONS}
            onChange={setBuildingType}
            ariaLabel="Building type"
          />
          <button
            type="button"
            aria-pressed={lawsOpen}
            onClick={() => setLawsOpen(!lawsOpen)}
            className={cn(
              'sl-focus inline-flex h-[30px] shrink-0 items-center whitespace-nowrap rounded-[6px] border px-2.5 text-[11px] font-medium transition-colors',
              lawsOpen
                ? 'border-ink bg-ink text-panel'
                : 'border-hairline bg-panel text-ink-2 hover:bg-paper hover:text-ink',
            )}
          >
            Laws &amp; Plan
          </button>
        </div>
      </div>

      {/* Mobile / narrow */}
      <div className="px-3 pb-2 pt-2 lg:hidden">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={goHome}
            className="sl-focus shrink-0 text-[14px] font-semibold tracking-tight text-ink"
          >
            Sightline
          </button>
          <span aria-hidden="true" className="h-3.5 w-px bg-hairline" />
          <div className="min-w-0 flex-1">
            <SitePicker touch />
          </div>
          <button
            type="button"
            aria-expanded={menuOpen}
            aria-label={menuOpen ? 'Close building type menu' : 'Choose building type'}
            onClick={() => setMenuOpen((o) => !o)}
            className="sl-focus inline-flex h-9 items-center gap-1 rounded-[6px] border border-hairline bg-paper/70 px-2.5 text-[11px] font-medium text-ink"
          >
            <span>{BUILDING_TYPE_LABEL[buildingType]}</span>
            <span aria-hidden="true" className="text-[9px] text-ink-2">▾</span>
          </button>
          <button
            type="button"
            aria-pressed={lawsOpen}
            onClick={() => setLawsOpen(!lawsOpen)}
            className={cn(
              'sl-focus inline-flex h-9 shrink-0 items-center whitespace-nowrap rounded-[6px] border px-2.5 text-[11px] font-medium',
              lawsOpen
                ? 'border-ink bg-ink text-panel'
                : 'border-hairline bg-panel text-ink-2 hover:text-ink',
            )}
          >
            Laws
          </button>
        </div>
        <div className="mt-2">
          <ModeSwitch full touch />
        </div>
      </div>

      {menuOpen ? (
        <div className="absolute inset-x-0 top-full z-40 border-b border-hairline bg-panel px-3 py-3 shadow-sm lg:hidden">
          <Field label="Building type">
            <Segmented
              value={buildingType}
              options={TYPE_OPTIONS}
              onChange={(t) => {
                setBuildingType(t);
                setMenuOpen(false);
              }}
              ariaLabel="Building type"
              full
              touch
            />
          </Field>
        </div>
      ) : null}
    </header>
  );
}
