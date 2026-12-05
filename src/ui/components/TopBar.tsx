import { useState } from 'react';
import type { BuildingType } from '../../contracts/engine';
import { BUILDING_TYPE_LABEL } from '../../contracts/defaults';
import { useApp, type PresetId } from '../../app/store';
import { RULES } from '../registry';
import { PRESETS, presetShows } from '../site';
import { printSheet } from '../PrintSheet';
import { cn } from '../cn';
import { Field, Segmented } from './Primitives';

const TYPES: BuildingType[] = ['condo', 'hotel', 'office', 'retail'];
const TYPE_OPTIONS = TYPES.map((t) => ({ value: t, label: BUILDING_TYPE_LABEL[t] }));

function Brand({ compact }: { compact?: boolean }) {
  return (
    <div className={cn('flex min-w-0 flex-col justify-end', compact ? 'shrink-0' : 'pr-1')}>
      <span className={cn('font-semibold leading-none tracking-tight text-ink', compact ? 'text-[15px]' : 'text-[19px]')}>
        Sightline
      </span>
      {compact ? null : (
        <span className="smallcaps mt-1 whitespace-nowrap text-[9px] leading-none tracking-[0.08em] text-ink-2">
          what a Bangkok plot can hold · zone Y.10
        </span>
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
        touch ? 'min-h-[44px] text-[12px]' : 'h-[28px]',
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
        touch ? 'min-h-[44px] text-[12px]' : 'h-[28px]',
        full && 'w-full',
      )}
    >
      <span className={full || touch ? '' : 'hidden min-[1600px]:inline'}>Print sheet</span>
      <span className={full || touch ? 'hidden' : 'min-[1600px]:hidden'}>Print</span>
    </button>
  );
}

function ReferenceButton({ touch, full }: { touch?: boolean; full?: boolean }) {
  const setReferenceOpen = useApp((s) => s.setReferenceOpen);
  return (
    <button
      type="button"
      onClick={() => setReferenceOpen(true)}
      className={cn(
        'sl-focus inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-[2px] border border-hairline bg-panel px-2.5 text-[11px] text-ink transition-colors hover:bg-card/60',
        touch ? 'min-h-[44px] text-[12px]' : 'h-[28px]',
        full && 'w-full',
      )}
    >
      <span aria-hidden="true" className="text-ink-2">§</span>
      <span className={full || touch ? '' : 'hidden min-[1500px]:inline'}>Rules &amp; sources</span>
      <span className={full || touch ? 'hidden' : 'min-[1500px]:hidden'}>Rules</span>
      <span className="num text-[9px] text-ink-2">{RULES.length}</span>
    </button>
  );
}

function ViewControls({ touch }: { touch?: boolean }) {
  const view = useApp((s) => s.view);
  const setView = useApp((s) => s.setView);
  const camera = useApp((s) => s.camera);
  const setCamera = useApp((s) => s.setCamera);
  const unit = useApp((s) => s.settings.areaUnit);
  const setAreaUnit = useApp((s) => s.setAreaUnit);

  return (
    <>
      <Field label="View">
        <Segmented
          value={view}
          options={[
            { value: '3d', label: '3D' },
            { value: 'map', label: '2D' },
          ]}
          onChange={setView}
          ariaLabel="3D or 2D map"
          touch={touch}
        />
      </Field>
      <Field label="Camera">
        <Segmented
          value={camera}
          options={[
            { value: 'perspective', label: 'Perspective' },
            { value: 'axonometric', label: 'Axonometric' },
          ]}
          onChange={setCamera}
          ariaLabel="Camera projection"
          touch={touch}
        />
      </Field>
      <Field label="Units">
        <Segmented
          value={unit}
          options={[
            { value: 'm2', label: 'm²' },
            { value: 'sqwah', label: 'sq wah' },
            { value: 'sqft', label: 'sq ft' },
          ]}
          onChange={setAreaUnit}
          ariaLabel="Area unit"
          touch={touch}
        />
      </Field>
    </>
  );
}

export function TopBar() {
  const [menuOpen, setMenuOpen] = useState(false);
  const buildingType = useApp((s) => s.buildingType);
  const setBuildingType = useApp((s) => s.setBuildingType);
  const mode = useApp((s) => s.mode);
  const setMode = useApp((s) => s.setMode);
  const presetId = useApp((s) => s.presetId);
  const shows = presetShows(presetId);

  return (
    <header className="pointer-events-auto relative z-30 border-b border-hairline bg-panel">
      {/* Wide: the whole study control strip. */}
      <div className="hidden flex-nowrap items-end gap-x-3 px-4 py-2.5 lg:flex min-[1360px]:gap-x-4">
        <Brand />
        <Field label="Plot" className="w-[168px] shrink min-[1360px]:w-[196px]">
          <PresetPicker />
        </Field>
        <Field label="Building">
          <Segmented
            value={buildingType}
            options={TYPE_OPTIONS}
            onChange={setBuildingType}
            ariaLabel="Building type"
          />
        </Field>
        <Field label="Mode">
          <Segmented
            value={mode}
            options={[
              { value: 'allowed', label: "What's allowed" },
              { value: 'concepts', label: 'Concepts' },
            ]}
            onChange={setMode}
            ariaLabel="Mode"
          />
        </Field>
        <ViewControls />
        <div className="ml-auto flex items-center gap-1.5">
          <PrintButton />
          <ReferenceButton />
        </div>
      </div>

      {/* Phone: plot chip + menu, modes as a two-way segment. */}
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
          <Segmented
            value={mode}
            options={[
              { value: 'allowed', label: "What's allowed" },
              { value: 'concepts', label: 'Concepts' },
            ]}
            onChange={setMode}
            ariaLabel="Mode"
            full
            touch
          />
        </div>
      </div>

      {menuOpen ? (
        <div className="absolute inset-x-0 top-full z-40 border-b border-hairline bg-panel px-3 pb-3 pt-3 lg:hidden">
          <div className="grid grid-cols-1 gap-3">
            <Field label="Building">
              <Segmented
                value={buildingType}
                options={TYPE_OPTIONS}
                onChange={setBuildingType}
                ariaLabel="Building type"
                full
                touch
              />
            </Field>
            <div className="grid grid-cols-1 gap-3">
              <ViewControls touch />
            </div>
            {shows ? <p className="text-[10px] leading-snug text-ink-2">{shows}</p> : null}
            <ReferenceButton touch full />
            <PrintButton touch full />
          </div>
        </div>
      ) : null}
    </header>
  );
}
