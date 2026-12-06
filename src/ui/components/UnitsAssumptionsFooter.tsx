import { useState } from 'react';
import type { Settings } from '../../contracts/engine';
import { useApp } from '../../app/store';
import { Y10 } from '../../law/zones';
import { rainTankM3 } from '../../law/numbers';
import { RULE_BY_ID, switchQuestions } from '../registry';
import { formatAreaPair, formatFar, formatNumber, formatVolume, plain } from '../format';
import { InterpretationSwitch } from './InterpretationSwitch';
import { KeyValue, Segmented } from './Primitives';
import { StatuteLink } from './StatuteLink';

function NumberSetting({
  label,
  valueM,
  step,
  min,
  onChange,
}: {
  label: string;
  valueM: number;
  step: number;
  min: number;
  onChange: (value: number) => void;
}) {
  return (
    <label className="flex items-center justify-between gap-2">
      <span className="text-[11px] text-ink-2">{label}</span>
      <span className="inline-flex items-center gap-1">
        <input
          type="number"
          min={min}
          step={step}
          value={valueM}
          onChange={(e) => {
            const parsed = Number.parseFloat(e.target.value);
            if (Number.isFinite(parsed)) onChange(parsed);
          }}
          className="num sl-focus h-[34px] w-16 rounded-[5px] border border-hairline bg-panel px-2 text-right text-[11px] text-ink lg:h-[26px]"
        />
        <span className="w-3 text-[10px] text-ink-2">m</span>
      </span>
    </label>
  );
}

/**
 * Quiet footer disclosure inside the right inspector for area units, floor-height
 * assumptions, rainwater FAR bonus, and live legal interpretation switches.
 */
export function UnitsAssumptionsFooter() {
  const [open, setOpen] = useState(false);
  const settings = useApp((s) => s.settings);
  const setSettings = useApp((s) => s.setSettings);
  const setAreaUnit = useApp((s) => s.setAreaUnit);
  const result = useApp((s) => s.result);
  const switches = switchQuestions();
  const update = (patch: Partial<Settings>) => setSettings(patch);
  const tank = result ? rainTankM3(settings.rainBonusPct, result.plotAreaM2) : 0;

  return (
    <div className="mt-4 border-t border-hairline/80 pt-2.5">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="sl-focus flex w-full items-center justify-between py-1 text-[10.5px] text-ink-2 transition-colors hover:text-ink"
      >
        <span>Units &amp; assumptions</span>
        <span className="num text-[10px] text-ink-2/80">
          {settings.areaUnit === 'm2' ? 'm²' : settings.areaUnit === 'sqwah' ? 'sq wah' : 'sq ft'}
          {settings.rainBonusPct > 0 ? ` · +${settings.rainBonusPct}% FAR` : ''}
          {' '}
          {open ? '▴' : '▾'}
        </span>
      </button>

      {open ? (
        <div className="mt-3 space-y-4 pb-2">
          <div>
            <div className="mb-1.5 text-[10px] font-medium text-ink-2">Area unit</div>
            <Segmented
              value={settings.areaUnit}
              options={[
                { value: 'm2', label: 'm²' },
                { value: 'sqwah', label: 'sq wah' },
                { value: 'sqft', label: 'sq ft' },
              ]}
              onChange={setAreaUnit}
              ariaLabel="Area unit"
              full
            />
          </div>

          <div className="space-y-2 border-t border-hairline/70 pt-3">
            <div className="flex items-baseline justify-between">
              <span className="text-[10px] font-medium text-ink-2">Floor &amp; plate assumptions</span>
              <span className="text-[9px] text-ink-2/75">editable</span>
            </div>
            <NumberSetting
              label="Ground floor"
              valueM={settings.groundFloorM}
              step={0.1}
              min={2.6}
              onChange={(groundFloorM) => update({ groundFloorM })}
            />
            <NumberSetting
              label="Upper floor"
              valueM={settings.upperFloorM}
              step={0.1}
              min={2.4}
              onChange={(upperFloorM) => update({ upperFloorM })}
            />
            <NumberSetting
              label="Min plate width"
              valueM={settings.minPlateWidthM}
              step={1}
              min={4}
              onChange={(minPlateWidthM) => update({ minPlateWidthM })}
            />
          </div>

          {result ? (
            <div className="space-y-2 border-t border-hairline/70 pt-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-medium text-ink-2">
                  Rainwater FAR bonus (base {formatFar(Y10.far)})
                </span>
                <StatuteLink ruleId="far-bonus-rain" label="Plan §55" />
              </div>
              <div className="flex items-baseline justify-between">
                <span className="text-[10.5px] text-ink-2">Retention bonus</span>
                <span className="num text-[11px] font-medium text-ink">+{formatNumber(settings.rainBonusPct)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={20}
                step={1}
                value={settings.rainBonusPct}
                aria-label="Rainwater retention FAR bonus, percent"
                onChange={(e) => setSettings({ rainBonusPct: Number(e.target.value) })}
                className="sl-range sl-focus h-5 w-full"
              />
              <KeyValue
                label="FAR cap"
                value={formatAreaPair(result.farCap.total, result.farCap.base, settings.areaUnit)}
              />
              <KeyValue label="Required tank" value={formatVolume(tank)} />
              <p className="text-[9.5px] leading-snug text-ink-2">
                {plain(RULE_BY_ID['far-bonus-rain'].summary)}
              </p>
            </div>
          ) : null}

          <div className="space-y-2 border-t border-hairline/70 pt-3">
            <div className="text-[10px] font-medium text-ink-2">Legal interpretations</div>
            <div className="space-y-2">
              {switches.map((q) => (
                <InterpretationSwitch key={q.id} question={q} />
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
