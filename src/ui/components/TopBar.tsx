import { useState } from 'react';
import type { BuildingType } from '../../contracts/engine';
import { BUILDING_TYPE_LABEL } from '../../contracts/defaults';
import { useApp, type PresetId } from '../../app/store';
import { RULES } from '../registry';
import { PRESETS, presetShows } from '../site';
import { printSheet } from '../PrintSheet';
import { cn } from '../cn';
import { Field, POPOVER_CLASS, Segmented, usePopover } from './Primitives';
import { plain } from '../format';

const TYPES: BuildingType[] = ['condo', 'hotel', 'office', 'retail'];
const TYPE_OPTIONS = TYPES.map((t) => ({ value: t, label: BUILDING_TYPE_LABEL[t] }));

function Brand({ compact }: { compact?: boolean }) {
  return (
    <div className={cn('flex min-w-0 shrink-0 items-baseline gap-2', compact ? '' : 'pr-1')}>
      <span className={cn('font-semibold leading-none tracking-tight text-ink', compact ? 'text-[15px]' : 'text-[18px]')}>
        Sightline
      </span>
      {compact ? null : (
        <span className="hidden whitespace-nowrap text-[10px] leading-none text-ink-2 min-[1560px]:inline">Bangkok Zone Y.10</span>
      )}
    </div>
  );
}

function PresetPicker({ touch, className }: { touch?: boolean; className?: string }) {
  const presetId = useApp((s) => s.presetId);
  const setPreset = useApp((s) => s.setPreset);
  const setView = useApp((s) => s.setView);

  return (
    <select
      aria-label="Plot preset"
      title={presetShows(presetId) ?? 'Draw a plot on the 2D map'}
      value={presetId}
      onChange={(event) => {
        const value = event.target.value as PresetId;
        if (value === 'custom') {
          setPreset('custom');
          setView('map');
          return;
        }
        setPreset(value);
      }}
      className={cn(
        'sl-focus max-w-full cursor-pointer appearance-none truncate rounded-[2px] border border-hairline bg-panel px-2 text-[11px] text-ink',
        touch ? 'min-h-[44px] text-[12px]' : 'h-[30px]',
        className,
      )}
    >
      {PRESETS.map((preset) => (
        <option key={preset.id} value={preset.id}>
          {preset.name}
        </option>
      ))}
      <option value="custom">Draw my own…</option>
    </select>
  );
}

function PrintButton({ touch, full }: { touch?: boolean; full?: boolean }) {
  return (
    <button
      type="button"
      onClick={printSheet}
      title="Print a one-page A4 feasibility sheet (choose “Save as PDF” in the dialog)"
      className={cn(
        'sl-focus inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-[2px] border border-hairline bg-panel px-2.5 text-[11px] text-ink transition-colors hover:bg-card/60',
        touch ? 'min-h-[44px] text-[12px]' : 'h-[30px]',
        full && 'w-full',
      )}
    >
      <span>{full || touch ? 'Print sheet' : 'Print'}</span>
    </button>
  );
}

function ReferenceButton({ touch, full }: { touch?: boolean; full?: boolean }) {
  const setReferenceOpen = useApp((s) => s.setReferenceOpen);
  return (
    <button
      type="button"
      onClick={() => setReferenceOpen(true)}
      title="Rules and primary sources (Thai statutory text)"
      aria-label={`Rules and sources, ${RULES.length} rules`}
      className={cn(
        'sl-focus inline-flex items-center justify-center gap-1 whitespace-nowrap rounded-[2px] border border-hairline bg-panel px-2.5 text-[11px] text-ink transition-colors hover:bg-card/60',
        touch ? 'min-h-[44px] text-[12px]' : 'h-[30px]',
        full && 'w-full',
      )}
    >
      <span aria-hidden="true" className="font-medium">§</span>
      <span>{full || touch ? 'Rules & sources' : 'Rules'}</span>
      <span className="num text-[9px] text-ink-2">{RULES.length}</span>
    </button>
  );
}

/** Units and lighting: rarely changed, so they live behind one quiet ⚙. */
function SettingsFields({ touch }: { touch?: boolean }) {
  const unit = useApp((s) => s.settings.areaUnit);
  const setAreaUnit = useApp((s) => s.setAreaUnit);
  const lighting = useApp((s) => s.sun.lighting);
  const setSun = useApp((s) => s.setSun);
  return (
    <>
      <Field label="Area units">
        <Segmented
          value={unit}
          options={[
            { value: 'm2', label: 'm²' },
            { value: 'sqwah', label: 'sq wah' },
            { value: 'sqft', label: 'sq ft' },
          ]}
          onChange={setAreaUnit}
          ariaLabel="Area unit"
          full
          touch={touch}
        />
      </Field>
      <Field label="Lighting">
        <Segmented
          value={lighting}
          options={[
            { value: 'day', label: 'Day' },
            { value: 'dusk', label: 'Dusk' },
          ]}
          onChange={(l) => setSun({ lighting: l })}
          ariaLabel="Day or dusk lighting"
          full
          touch={touch}
        />
      </Field>
    </>
  );
}

function SettingsMenu() {
  const { open, setOpen, ref } = usePopover();
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-label="Settings: units and lighting"
        title="Units and lighting"
        onClick={() => setOpen(!open)}
        className={cn(
          'sl-focus inline-flex h-[30px] w-[30px] items-center justify-center rounded-[2px] border text-[14px] leading-none transition-colors',
          open ? 'border-ink bg-ink text-panel' : 'border-hairline bg-panel text-ink-2 hover:text-ink',
        )}
      >
        <span aria-hidden="true">⚙</span>
      </button>
      {open ? (
        <div className={cn(POPOVER_CLASS, 'right-0 top-[calc(100%+6px)] grid w-[230px] gap-3')}>
          <SettingsFields />
        </div>
      ) : null}
    </div>
  );
}

/** Mode switch: the active mode carries its colour (sage envelope, basswood designs). */
function ModeSwitch({ full, touch }: { full?: boolean; touch?: boolean }) {
  const mode = useApp((s) => s.mode);
  const setMode = useApp((s) => s.setMode);
  const opts = [
    { value: 'allowed' as const, label: "What's allowed", tone: 'border-b-pass' },
    { value: 'concepts' as const, label: 'Concepts', tone: 'border-b-wood' },
  ];
  return (
    <div role="group" aria-label="Mode" className={cn('inline-flex overflow-hidden rounded-[2px] border border-ink', full && 'w-full')}>
      {opts.map((o) => {
        const active = mode === o.value;
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={active}
            onClick={() => setMode(o.value)}
            className={cn(
              'sl-focus whitespace-nowrap border-b-[3px] px-3.5 font-medium transition-colors first:border-r first:border-r-ink',
              touch ? 'min-h-[44px] text-[12px]' : 'h-[30px] text-[12px]',
              full && 'flex-1',
              active ? cn('bg-ink text-panel', o.tone) : 'border-b-transparent bg-panel text-ink-2 hover:text-ink',
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export function TopBar() {
  const [menuOpen, setMenuOpen] = useState(false);
  const buildingType = useApp((s) => s.buildingType);
  const setBuildingType = useApp((s) => s.setBuildingType);
  const presetId = useApp((s) => s.presetId);
  const shows = presetShows(presetId);

  return (
    <header className="pointer-events-auto relative z-30 border-b border-hairline bg-panel">
      {/* Wide: four quiet anchors. Everything else lives on the canvas or behind ⚙. */}
      <div className="hidden h-[52px] flex-nowrap items-center gap-x-3 px-4 lg:flex min-[1360px]:gap-x-4">
        <Brand />
        <PresetPicker className="w-[190px] shrink min-[1360px]:w-[230px]" />
        <Segmented value={buildingType} options={TYPE_OPTIONS} onChange={setBuildingType} ariaLabel="Building type" />
        <div className="ml-auto flex items-center gap-3">
          <ModeSwitch />
          <span aria-hidden="true" className="h-5 w-px bg-hairline" />
          <div className="flex items-center gap-1.5">
            <PrintButton />
            <ReferenceButton />
            <SettingsMenu />
          </div>
        </div>
      </div>

      {/* Phone: plot + menu, modes as a two-way segment. */}
      <div className="px-3 pb-2 pt-2.5 lg:hidden">
        <div className="flex items-center gap-2">
          <Brand compact />
          <PresetPicker touch className="min-w-0 flex-1" />
          <button
            type="button"
            aria-expanded={menuOpen}
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            onClick={() => setMenuOpen((open) => !open)}
            className="sl-focus flex h-11 w-11 shrink-0 items-center justify-center rounded-[2px] border border-hairline bg-panel text-ink"
          >
            <span aria-hidden="true" className="text-[17px] leading-none">{menuOpen ? '×' : '≡'}</span>
          </button>
        </div>
        <div className="mt-2">
          <ModeSwitch full touch />
        </div>
      </div>

      {menuOpen ? (
        <div className="absolute inset-x-0 top-full z-40 border-b border-hairline bg-panel px-3 pb-3 pt-3 lg:hidden">
          <div className="grid grid-cols-1 gap-3">
            <Field label="Building">
              <Segmented value={buildingType} options={TYPE_OPTIONS} onChange={setBuildingType} ariaLabel="Building type" full touch />
            </Field>
            <SettingsFields touch />
            {shows ? <p className="text-[10px] leading-snug text-ink-2">{plain(shows)}</p> : null}
            <ReferenceButton touch full />
            <PrintButton touch full />
          </div>
        </div>
      ) : null}
    </header>
  );
}
