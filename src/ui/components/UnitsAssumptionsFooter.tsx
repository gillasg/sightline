import { useState } from 'react';
import type { EngineResult, Settings } from '../../contracts/engine';
import { useApp } from '../../app/store';
import { Y10 } from '../../law/zones';
import { rainTankM3 } from '../../law/numbers';
import { RULE_BY_ID, switchQuestions } from '../registry';
import { formatAreaPair, formatFar, formatNumber, formatVolume, plain } from '../format';
import { InterpretationSwitch } from './InterpretationSwitch';
import { useSwitchEffects } from './useSwitchEffects';
import { KeyValue, Segmented } from './Primitives';
import { StatuteLink } from './StatuteLink';
import { cn } from '../cn';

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
 * What caps the winning envelope when FAR is not the tightest limit (so a FAR bonus cannot
 * add floors), in plain words; null when FAR binds.
 */
export function growthLimit(result: EngineResult): string | null {
  const env = result.envelopes[result.winner];
  if (!env.allowed || env.maxGfaLegal >= result.farCap.total - 1) return null;
  if (result.winner === 'ordinary' && env.maxGfaLegal >= 9990) return 'the ordinary-building 10,000 m² cap';
  if (result.winner === 'highrise' && result.notices.some((n) => n.code === 'highrise.capped') && env.maxGfaLegal >= 29990)
    return 'the 30,000 m² high-rise cap (road under 18 m)';
  if (result.winner === 'ordinary') return 'the 23 m ordinary height limit, setbacks and the 2:1 sky plane';
  return 'the 2:1 sky plane, setbacks and clearances';
}

/**
 * Quiet footer disclosure inside the right inspector for area units, floor-height
 * assumptions, rainwater FAR bonus, and live legal interpretation switches.
 */
export type FooterPart = 'units' | 'rain' | 'interp';

export function UnitsAssumptionsFooter({
  defaultOpen = false,
  label = 'Units & assumptions',
  parts = ['units', 'rain', 'interp'],
  testId,
}: { defaultOpen?: boolean; label?: string; parts?: FooterPart[]; testId?: string } = {}) {
  const [open, setOpen] = useState(defaultOpen);
  const settings = useApp((s) => s.settings);
  const setSettings = useApp((s) => s.setSettings);
  const setAreaUnit = useApp((s) => s.setAreaUnit);
  const result = useApp((s) => s.result);
  const switches = switchQuestions();
  const update = (patch: Partial<Settings>) => setSettings(patch);
  const tank = result ? rainTankM3(settings.rainBonusPct, result.plotAreaM2) : 0;
  const why = result ? growthLimit(result) : null;
  const effects = useSwitchEffects(open && parts.includes('interp') && !!result && result.status !== 'invalid');

  return (
    <div data-testid={testId} className="mt-4 border-t border-hairline/80 pt-2.5">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="sl-focus flex w-full items-center justify-between py-1 text-[10.5px] text-ink-2 transition-colors hover:text-ink"
      >
        <span>{label}</span>
        <span className="num text-[10px] text-ink-2/80">
          {settings.areaUnit === 'm2' ? 'm²' : settings.areaUnit === 'sqwah' ? 'sq wah' : 'sq ft'}
          {settings.rainBonusPct > 0 ? ` · +${settings.rainBonusPct}% FAR` : ''}
          {' '}
          {open ? '▴' : '▾'}
        </span>
      </button>

      {open ? (
        <div className="mt-3 space-y-4 pb-2">
          {parts.includes('units') ? (<>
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

          </>) : null}

          {result && parts.includes('rain') ? (
            <div className={cn('space-y-2', parts[0] !== 'rain' && 'border-t border-hairline/70 pt-3')}>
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
              {why ? (
                <p data-testid="far-not-binding" className="rounded-[4px] bg-flag/[0.07] px-2 py-1.5 text-[10px] leading-snug text-flag">
                  Currently limited by {why} rather than FAR, so {settings.rainBonusPct > 0 ? 'the bonus adds no floors here' : 'a FAR bonus would add no floors here'}.
                  {' '}Try a larger plot on a wider road to see extra FAR add floors.
                </p>
              ) : null}
              <p className="text-[9.5px] leading-snug text-ink-2">
                {plain(RULE_BY_ID['far-bonus-rain'].summary)}
              </p>
            </div>
          ) : null}

          {parts.includes('interp') ? (
          <div className={cn('space-y-2', parts[0] !== 'interp' && 'border-t border-hairline/70 pt-3')}>
            <div className="text-[10px] font-medium text-ink-2">Legal interpretations</div>
            <div className="space-y-2">
              {switches.map((q) => (
                <InterpretationSwitch key={q.id} question={q} effect={effects ? effects.find((x) => x.key === q.switch) ?? null : null} />
              ))}
            </div>
          </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
