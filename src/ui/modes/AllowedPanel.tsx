import { useApp, shownRegime } from '../../app/store';
import type { Regime, Settings } from '../../contracts/engine';
import { Y10 } from '../../law/zones';
import { HIGHRISE_HEIGHT_M, VERY_LARGE_GFA_M2, rainTankM3 } from '../../law/numbers';
import { RULE_BY_ID, buildRuleRows, switchQuestions, waterfallRows } from '../registry';
import { siteMetaFor } from '../site';
import { Section } from '../../app/Section';
import { cn } from '../cn';
import {
  formatArea,
  formatAreaDelta,
  formatAreaPair,
  formatFar,
  formatLength,
  formatNumber,
  formatRaiNganWah,
  formatRatioDelta,
  formatVolume,
  plain,
  shortRoad,
  zoneDisplay,
} from '../format';
import { InterpretationSwitch } from '../components/InterpretationSwitch';
import { RoadChips } from '../components/RoadChips';
import { Chip, EmptyHint, KeyValue, ModeHeader, MoreDetails, SectionTitle } from '../components/Primitives';
import { roadLabel } from '../../data/roadNames';
import { useState } from 'react';
import type { RuleId } from '../../contracts/rules';
import { spotlightable } from '../../view3d/spotlightLayer';

function RegimeColumn({
  regime,
  active,
  winner,
  onClick,
}: {
  regime: Regime;
  active: boolean;
  winner: boolean;
  onClick: () => void;
}) {
  const result = useApp((s) => s.result)!;
  const unit = useApp((s) => s.settings.areaUnit);
  const envelope = result.envelopes[regime];
  const label = regime === 'ordinary' ? 'Ordinary' : 'High-rise';
  const condition =
    regime === 'ordinary'
      ? `< ${formatNumber(HIGHRISE_HEIGHT_M)} m & < ${formatNumber(VERY_LARGE_GFA_M2)} m²`
      : `≥ ${formatNumber(HIGHRISE_HEIGHT_M)} m or ≥ ${formatNumber(VERY_LARGE_GFA_M2)} m²`;

  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        'sl-focus relative min-w-0 rounded-[2px] border px-2 py-2 text-left transition-colors',
        active ? 'border-ink bg-paper' : 'border-hairline bg-panel hover:bg-card/40',
        !envelope.allowed && 'opacity-60',
      )}
    >
      <div className="flex items-start justify-between gap-1">
        <div>
          <div className="text-[12px] font-medium leading-tight text-ink">{label}</div>
          <div className="num mt-0.5 text-[9px] leading-tight text-ink-2">{condition}</div>
        </div>
        {winner ? <Chip tone="solid">winner</Chip> : null}
      </div>

      {!envelope.allowed ? (
        <p className="mt-2 text-[10px] leading-snug text-fail">Not available{envelope.reason ? `: ${plain(envelope.reason)}` : ''}</p>
      ) : (
        <div className="mt-2">
          {/* headline: the buildable floor area, once */}
          <div className="num text-[17px] font-medium leading-none tracking-tight text-ink">{formatArea(envelope.maxGfaPractical, unit)}</div>
          <div className="mt-0.5 text-[9px] leading-tight text-ink-2">
            floor area you can build
            {envelope.maxGfaPractical < envelope.maxGfaLegal - 0.5 ? <> · of {formatArea(envelope.maxGfaLegal, unit)} legal</> : null}
          </div>
          <div
            className="num mt-1.5 text-[11px] leading-tight text-ink"
            title={envelope.fullAtM < envelope.heightCapM - 0.05 ? `FAR is used up at ${formatLength(envelope.fullAtM)}` : undefined}
          >
            {formatLength(envelope.fullAtM < envelope.heightCapM - 0.05 ? envelope.fullAtM : envelope.heightCapM)} · {formatNumber(envelope.floors)} floors
          </div>
          <div className="num mt-0.5 text-[9px] leading-tight text-ink-2/80">
            cap {formatLength(envelope.heightCapM)} · footprint ≤ {formatArea(envelope.footprintCapM2, unit)}
          </div>
        </div>
      )}
    </button>
  );
}

function RegimeCompare() {
  const result = useApp((s) => s.result)!;
  const regimeView = useApp((s) => s.regimeView);
  const setRegimeView = useApp((s) => s.setRegimeView);
  const unit = useApp((s) => s.settings.areaUnit);
  const shown = shownRegime({ regimeView, result });
  const ordinary = result.envelopes.ordinary;
  const highrise = result.envelopes.highrise;
  const delta = highrise.maxGfaPractical - ordinary.maxGfaPractical;
  const pct = ordinary.maxGfaPractical > 0 ? (delta / ordinary.maxGfaPractical) * 100 : 0;

  return (
    <section>
      {regimeView !== 'winner' ? (
        <div className="mb-1.5 flex justify-end">
          <button
            type="button"
            onClick={() => setRegimeView('winner')}
            className="sl-focus inline-flex min-h-[44px] items-center text-[10px] text-ink-2 underline decoration-hairline underline-offset-2 hover:text-ink lg:min-h-0"
          >
            back to the larger regime
          </button>
        </div>
      ) : null}
      <div className="grid grid-cols-2 gap-2">
        <RegimeColumn
          regime="ordinary"
          active={shown === 'ordinary'}
          winner={result.winner === 'ordinary'}
          onClick={() => setRegimeView('ordinary')}
        />
        <RegimeColumn
          regime="highrise"
          active={shown === 'highrise'}
          winner={result.winner === 'highrise'}
          onClick={() => setRegimeView('highrise')}
        />
      </div>
      <div
        className={cn(
          'mt-2 rounded-[2px] border px-2 py-1.5 text-[11px] leading-snug',
          highrise.allowed ? 'border-pass/50 bg-pass/5 text-ink' : 'border-flag/60 bg-flag/5 text-flag',
        )}
      >
        {!highrise.allowed ? (
          <>{plain(highrise.reason ?? 'High-rise not allowed: the plot does not meet the access test.')}</>
        ) : (
          <>
            <span className={cn('num font-medium', delta >= 0 ? 'text-pass' : 'text-fail')}>
              {formatAreaDelta(delta, unit)}
            </span>
            <span className="num text-ink-2"> ({formatRatioDelta(pct)}) </span>
            more floor area by going high-rise.
          </>
        )}
      </div>
    </section>
  );
}

/** One plain-English line per rule, for the rules shaping the building (pro detail stays below). */
const PLAIN_RULE: Partial<Record<RuleId, (road: string | null) => string>> = {
  'height-plane': (road) => `Slopes 2:1 up from the far side of ${road ?? 'the road'}, so the street keeps its sky`,
  'road-setback': () => 'Keeps the building back from the road line',
  'side-rear': () => 'Walls with windows stay 2–3 m from the neighbours',
  'rear-walkway': () => 'A 2 m walkway stays open along the rear',
  'highrise-clearance': () => 'A high-rise stays 6 m clear of every boundary for fire access',
  'fire-road': () => 'A 6 m fire road must run around a high-rise',
  far: () => 'Total floor area is capped at 8 × the plot area',
  'far-bonus-rain': () => 'Extra floor area for storing rainwater on site',
  osr: () => 'Open ground of at least 4% of the total floor area',
  'open-space-bc': () => 'Part of the plot stays unbuilt (30% for housing, 10% otherwise)',
  permeable: () => 'Half the open space must let rain soak into the ground',
  regime: () => 'Above 23 m or 10,000 m² the stricter high-rise code applies',
  'highrise-access': () => 'A high-rise needs 12 m of frontage on a road at least 10 m wide',
  'planned-road': () => 'A planned widening moves the road line into the plot',
};

function RuleList() {
  const result = useApp((s) => s.result)!;
  const focusRule = useApp((s) => s.focusRule);
  const setFocusRule = useApp((s) => s.setFocusRule);
  const rulesOff = useApp((s) => s.settings.rulesOff);
  const toggleRuleOff = useApp((s) => s.toggleRuleOff);
  const setHoverRule = useApp((s) => s.setHoverRule);
  const unit = useApp((s) => s.settings.areaUnit);
  const rows = buildRuleRows(result.rules);
  // hover or keyboard focus lights the rule up in 3D; leaving fades it out
  const lit = (id: RuleId) => (spotlightable(id) ? () => setHoverRule(id) : undefined);
  const unlit = () => setHoverRule(null);
  const costOf = (id: string) => result.cutaways.find((c) => c.ruleId === id)?.costM2 ?? null;

  const offCount = rulesOff.length;
  const regimeView = useApp((s) => s.regimeView);

  // active rules first: what actually cuts or caps the building, biggest cost first
  const shownEnv = result.envelopes[shownRegime({ regimeView, result })];
  const farCaps = shownEnv.maxGfaLegal >= result.farCap.total - 1;
  const isActive = (r: (typeof rows)[number]) =>
    r.app.status !== 'na' && (r.app.status === 'binding' || (r.def.id === 'far' && farCaps) || (costOf(r.def.id) ?? 0) >= 0.5 || rulesOff.includes(r.def.id) || r.app.status === 'off' || focusRule === r.def.id);
  const ranked = rows
    .filter(isActive)
    .sort((a, b) => (costOf(b.def.id) ?? (b.app.status === 'binding' || b.def.id === 'far' ? 0.1 : 0)) - (costOf(a.def.id) ?? (a.app.status === 'binding' || a.def.id === 'far' ? 0.1 : 0)));
  const pinned = ranked.filter((r) => rulesOff.includes(r.def.id) || r.app.status === 'off' || focusRule === r.def.id);
  const top = [...ranked.filter((r) => !pinned.includes(r)).slice(0, Math.max(3, 5 - pinned.length)), ...pinned];
  const rest = rows.filter((r) => !top.includes(r));
  const roadName = result.roadEdges[0] ? shortRoad(roadLabel(result.roadEdges[0].road)) : null;

  const renderRow = ({ app, def }: (typeof rows)[number], explain = false) => {
      const isFocus = focusRule === def.id;
      const isOff = app.status === 'off' || rulesOff.includes(def.id);
      const binding = app.status === 'binding';
      const cost = costOf(def.id);
      return (
        <div
          key={def.id}
          data-rule={def.id}
          onMouseEnter={lit(def.id)}
          onMouseLeave={unlit}
          className={cn(
            'rounded-[2px] border border-l-2 transition-colors',
            isFocus ? 'border-fail/60 border-l-fail bg-fail-tint/25' : 'border-hairline border-l-transparent hover:bg-card/30',
            isOff && 'border-fail/40 border-l-fail bg-fail/5',
          )}
        >
          <div className="flex items-start gap-1">
            <button
              type="button"
              aria-pressed={isFocus}
              onClick={() => setFocusRule(isFocus ? null : def.id)}
              onFocus={lit(def.id)}
              onBlur={unlit}
              className="sl-focus min-w-0 flex-1 px-2 py-1.5 text-left"
            >
              <div className="flex items-center gap-1.5">
                <span className={cn('truncate text-[11px] font-medium leading-snug', isOff && 'text-fail line-through decoration-fail/50')}>{def.title}</span>
                {binding && !isOff ? <span className="smallcaps shrink-0 rounded-[2px] bg-ink px-1 text-[8px] leading-[13px] text-panel">binding</span> : null}
                {app.status === 'na' && !isOff ? <span className="shrink-0 text-[9px] text-ink-2/70">n/a</span> : null}
                {!def.isLaw ? <Chip tone="flag">not law</Chip> : null}
                {cost !== null && cost >= 0.5 ? (
                  <span className="num ml-auto shrink-0 text-[10px] text-fail" title="Floor area this rule carves out of the envelope">
                    −{formatArea(cost, unit)}
                  </span>
                ) : null}
              </div>
              <div className="mt-0.5 flex items-baseline gap-1.5 text-[10px] leading-snug text-ink-2">
                <span className="num min-w-0 truncate">{plain(app.value)}</span>
                <span className="ml-auto shrink-0 text-[9px] text-ink-2/80" title={def.clauses.map((c) => c.full).join(' · ')}>
                  {def.clauses.map((c) => c.short).join(' · ')}
                </span>
              </div>
              {explain && PLAIN_RULE[def.id] ? (
                <div className="mt-0.5 text-[10px] leading-snug text-ink">{PLAIN_RULE[def.id]!(roadName)}</div>
              ) : null}
              {app.reading && (!explain || isFocus) ? <div className="mt-1"><Chip tone="flag">reading: {app.reading}</Chip></div> : null}
              {isFocus && cost !== null ? (
                <div className="mt-1 flex items-start gap-1.5">
                  <span aria-hidden="true" className="hatch-fail mt-0.5 h-3 w-3 shrink-0 border border-fail/60" />
                  <span className="text-[10px] leading-snug text-fail">Carved out in 3D: −{formatArea(cost, unit)} of floor area.</span>
                </div>
              ) : null}
              {isFocus
                ? def.clauses.map((c) => (
                    <p key={c.short} className="mt-1 border-l border-hairline pl-1.5 text-[10px] leading-snug text-ink-2">
                      <span className="text-ink">{c.short}</span> · {plain(c.full)}
                    </p>
                  ))
                : null}
            </button>
            <button
              type="button"
              role="switch"
              aria-checked={!isOff}
              aria-label={`${def.title}: ${isOff ? 'ignored (what-if)' : 'applied'}`}
              title={isOff ? 'Apply this rule again' : 'Ignore this rule to see what it costs (what-if, not legal)'}
              onClick={() => toggleRuleOff(def.id)}
              className="sl-focus flex min-h-[44px] shrink-0 items-center gap-1.5 px-2 text-[9px] lg:min-h-[30px]"
            >
              <span className={isOff ? 'font-medium text-fail' : 'text-ink-2'}>{isOff ? 'Ignored' : 'Applied'}</span>
              <span
                aria-hidden="true"
                className={cn('relative inline-block h-[14px] w-[26px] rounded-full border transition-colors', isOff ? 'border-fail bg-fail/10' : 'border-ink bg-ink')}
              >
                <span className={cn('absolute top-[1px] h-[10px] w-[10px] rounded-full transition-all', isOff ? 'left-[1px] bg-fail' : 'left-[13px] bg-panel')} />
              </span>
            </button>
          </div>
        </div>
      );
  };
  return (
    <section>
      <SectionTitle hint="switch off = what-if">Rules shaping this building</SectionTitle>
      {offCount ? (
        <div className="relative mb-2 flex items-center gap-2 overflow-hidden rounded-[2px] border border-fail/50 bg-fail/5 py-1.5 pl-3 pr-1.5">
          <span aria-hidden="true" className="hatch-fail absolute inset-y-0 left-0 w-1.5 opacity-80" />
          <span className="text-[11px] font-medium leading-tight text-fail">
            What-if: {offCount} {offCount === 1 ? 'rule' : 'rules'} ignored · not legal
          </span>
          <button
            type="button"
            onClick={() => rulesOff.forEach((id) => toggleRuleOff(id))}
            className="sl-focus ml-auto inline-flex min-h-[44px] shrink-0 items-center rounded-[2px] border border-fail/60 bg-panel px-2.5 text-[10px] font-medium text-fail hover:bg-fail/5 lg:min-h-[24px]"
          >
            Reset
          </button>
        </div>
      ) : null}
      <div className="space-y-1">
        {top.map((r) => renderRow(r, true))}
      </div>
      {rest.length ? (
        <details className="group mt-1.5" data-testid="other-rules">
          <summary className="sl-focus flex min-h-[44px] cursor-pointer list-none items-center gap-1.5 text-[10px] text-ink-2 hover:text-ink lg:min-h-[26px] [&::-webkit-details-marker]:hidden">
            <span aria-hidden="true" className="inline-block w-2 text-[9px] transition-transform group-open:rotate-90">›</span>
            <span className="underline decoration-hairline underline-offset-2">
              {rest.length} other {rest.length === 1 ? 'rule' : 'rules'} checked (passing / n/a)
            </span>
          </summary>
          <div className="mt-1.5 space-y-1">{rest.map((r) => renderRow(r))}</div>
        </details>
      ) : null}
    </section>
  );
}

function Waterfall() {
  const result = useApp((s) => s.result)!;
  const regimeView = useApp((s) => s.regimeView);
  const unit = useApp((s) => s.settings.areaUnit);
  const shown = shownRegime({ regimeView, result });
  const envelope = result.envelopes[shown];
  const rows = waterfallRows(envelope.waterfall);
  const max = Math.max(rows[0]?.step.gfaAfter ?? 1, 1);

  return (
    <section>
      <SectionTitle hint={`${shown === 'highrise' ? 'high-rise' : 'ordinary'} envelope`}>Rule waterfall</SectionTitle>
      <div className="space-y-1.5">
        {rows.map(({ step, label, binding }) => {
          const width = Math.max(2, (step.gfaAfter / max) * 100);
          return (
            <div key={step.id} className={cn('rounded-[2px] px-1 py-0.5', binding && 'bg-card/50')}>
              <div className="flex items-baseline justify-between gap-2">
                <span className={cn('text-[10px] leading-tight', binding ? 'font-medium text-ink' : 'text-ink-2')}>
                  {plain(label)}
                  {binding ? <span className="ml-1 text-[8px] uppercase tracking-[0.08em] text-fail">binding</span> : null}
                </span>
                <span className="num shrink-0 text-[10px] text-ink">{formatArea(step.gfaAfter, unit)}</span>
              </div>
              <div className="mt-1 flex items-center gap-1.5">
                <div className="h-1.5 flex-1 overflow-hidden rounded-[1px] bg-card">
                  <div
                    className={cn('h-full', binding ? 'bg-ink' : 'bg-ink/35')}
                    style={{ width: `${width}%` }}
                  />
                </div>
                <span className={cn('num w-[76px] shrink-0 text-right text-[9px]', step.delta < 0 ? 'text-fail' : 'text-ink-2')}>
                  {step.delta === 0 ? '—' : formatAreaDelta(step.delta, unit)}
                </span>
              </div>
            </div>
          );
        })}
      </div>
      <div className="mt-2 flex items-baseline justify-between gap-2 border-t border-hairline pt-1.5">
        <span className="smallcaps text-[9px] text-ink-2">Practical GFA</span>
        <span className="num text-[11px] font-medium text-ink">
          {formatAreaPair(envelope.maxGfaPractical, envelope.maxGfaLegal, unit)}
        </span>
      </div>
    </section>
  );
}

function RainBonus() {
  const result = useApp((s) => s.result)!;
  const settings = useApp((s) => s.settings);
  const setSettings = useApp((s) => s.setSettings);
  const unit = useApp((s) => s.settings.areaUnit);
  const tank = rainTankM3(settings.rainBonusPct, result.plotAreaM2);
  const pending = result.farCap.bonusPct !== settings.rainBonusPct;

  return (
    <section>
      <SectionTitle hint={`base FAR ${formatFar(Y10.far)}`}>Rainwater FAR bonus</SectionTitle>
      <div className="rounded-[2px] border border-flag/40 px-2 py-2">
        <div className="flex items-baseline justify-between">
          <span className="smallcaps text-[9px] text-flag">Retention bonus</span>
          <span className="num text-[11px] text-ink">+{formatNumber(settings.rainBonusPct)}%</span>
        </div>
        <input
          type="range"
          min={0}
          max={20}
          step={1}
          value={settings.rainBonusPct}
          aria-label="Rainwater retention FAR bonus, percent"
          onChange={(event) => setSettings({ rainBonusPct: Number(event.target.value) })}
          className="sl-range sl-focus mt-2 h-6 w-full"
        />
        <div className="num flex justify-between text-[8px] text-ink-2">
          <span>0</span>
          <span>5</span>
          <span>10</span>
          <span>15</span>
          <span>20%</span>
        </div>
        <div className="mt-2 space-y-1">
          <KeyValue
            label="FAR cap with bonus"
            value={formatAreaPair(result.farCap.total, result.farCap.base, unit)}
          />
          <KeyValue label="Required tank" value={formatVolume(tank)} />
        </div>
        <p className="mt-1 text-[9px] leading-snug text-ink-2">
          {plain(RULE_BY_ID['far-bonus-rain'].summary)}
          {pending ? <span className="text-flag"> Engine re-solve pending.</span> : null}
        </p>
      </div>
    </section>
  );
}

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
      <span className="text-[10px] leading-tight text-ink-2">
        {label}
        <span className="smallcaps ml-1 text-[8px] text-flag">design assumption</span>
      </span>
      <span className="inline-flex items-center gap-1">
        <input
          type="number"
          min={min}
          step={step}
          value={valueM}
          onChange={(event) => {
            const parsed = Number.parseFloat(event.target.value);
            if (Number.isFinite(parsed)) onChange(parsed);
          }}
          className="num sl-focus h-[44px] w-16 rounded-[2px] border border-hairline bg-panel px-1.5 text-right text-[11px] text-ink lg:h-[26px]"
        />
        <span className="w-3 text-[10px] text-ink-2">m</span>
      </span>
    </label>
  );
}

function DesignAssumptions() {
  const settings = useApp((s) => s.settings);
  const setSettings = useApp((s) => s.setSettings);
  const update = (patch: Partial<Settings>) => setSettings(patch);

  return (
    <section>
      <SectionTitle hint={<Chip tone="flag" title="Design assumptions, not law">assumed · editable</Chip>}>Floors and plates</SectionTitle>
      <div className="space-y-1.5">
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
    </section>
  );
}

/** Sage header: the one big number the law allows, the regime that wins, a fold to compare. */
const TYPE_NOUN: Record<string, string> = { condo: 'condos', hotel: 'hotel rooms', office: 'offices', retail: 'shops' };
const SHAPER: Partial<Record<RuleId, (road: string | null) => string>> = {
  'height-plane': (road) => (road ? `${road}'s 2:1 sky slope` : 'the 2:1 sky slope from the road'),
  'road-setback': () => 'the road setback',
  'side-rear': () => 'the side and rear distances',
  'highrise-clearance': () => 'the 6 m fire clearance',
  'rear-walkway': () => 'the rear walkway',
  'planned-road': () => 'the planned road widening',
};

/** The rules carving the most floor area: the biggest, plus a runner-up worth naming. */
function mainShapers(cutaways: { ruleId: RuleId; costM2: number }[]): RuleId[] {
  const sorted = cutaways.filter((c) => SHAPER[c.ruleId] && c.costM2 >= 1).sort((a, b) => b.costM2 - a.costM2);
  if (!sorted.length) return [];
  const out = [sorted[0].ruleId];
  if (sorted[1] && sorted[1].costM2 >= sorted[0].costM2 * 0.25) out.push(sorted[1].ruleId);
  return out;
}

/** The one plain-English sentence under the hero figure. */
export function envelopeTakeaway(o: {
  floors: number;
  allowed: boolean;
  regime: 'ordinary' | 'highrise';
  buildingType: string;
  farBound: boolean;
  far: number;
  shapers: RuleId[];
  road: string | null;
}): string {
  if (!o.allowed || o.floors < 1) return 'Nothing can be built here under these rules.';
  const noun = TYPE_NOUN[o.buildingType] ?? 'floor space';
  const named = o.shapers.filter((id) => SHAPER[id]).map((id) => SHAPER[id]!(o.road));
  const shape = named.length ? named.join(' and ') : null;
  const head = `Room for ~${o.floors} ${o.floors === 1 ? 'floor' : 'floors'} of ${noun}`;
  const cap = o.regime === 'ordinary' ? 'held under 23 m' : o.farBound ? `capped by floor area (FAR ${Math.round(o.far * 10) / 10})` : null;
  if (cap && shape) return `${head}, ${cap} and shaped mainly by ${shape}.`;
  if (cap) return `${head}, ${cap}.`;
  if (shape) return `${head}, shaped mainly by ${shape}.`;
  return `${head}.`;
}

function EnvelopeHeader() {
  const result = useApp((s) => s.result)!;
  const regimeView = useApp((s) => s.regimeView);
  const presetId = useApp((s) => s.presetId);
  const site = useApp((s) => s.site);
  const unit = useApp((s) => s.settings.areaUnit);
  const [compare, setCompare] = useState(false);
  const buildingType = useApp((s) => s.buildingType);
  const shown = shownRegime({ regimeView, result });
  const env = result.envelopes[shown];
  const other = result.envelopes[shown === 'highrise' ? 'ordinary' : 'highrise'];
  const meta = siteMetaFor(site, presetId);
  const road = result.roadEdges[0];
  const roadText = road ? `${shortRoad(roadLabel(road.road))} (${formatNumber(road.widthUsed, road.widthUsed % 1 === 0 ? 0 : 1)} m)` : 'no road frontage';
  // FAR-bound: the floor area runs out at full footprint below the legal ceiling, so a slimmer plan can rise higher
  const farBound = env.fullAtM < env.heightCapM - 0.05;
  const hasCap = Number.isFinite(env.heightCapM) && env.heightCapM < 1000;
  const capText = hasCap ? formatLength(env.heightCapM) : 'none';
  const delta = env.maxGfaPractical - other.maxGfaPractical;
  const otherName = shown === 'highrise' ? 'low-rise' : 'high-rise';

  return (
    <ModeHeader tone="pass" kicker="Legal envelope" right={`${zoneDisplay(meta.zoneId)} · ${roadText}`}>
      <div className="flex items-baseline gap-2">
        <span className="num text-[26px] font-medium leading-none tracking-tight text-ink">{formatArea(env.maxGfaPractical, unit)}</span>
        <span className="text-[12px] text-ink-2">allowed</span>
      </div>
      <div className="num mt-1 text-[11px] text-ink">
        {shown === 'highrise' ? 'High-rise' : 'Low-rise'} · {formatNumber(env.floors)} fl
        {farBound ? (
          <>
            {' '}
            <span title="Height at which the allowed floor area is used up when every floor fills the whole buildable footprint">
              ({formatLength(env.fullAtM)} full-plate
            </span>
            {' · '}
            <span title="Legal height ceiling from the shape rules (height plane, regime limit). Independent of floor area." className="font-medium">
              cap {capText})
            </span>
          </>
        ) : (
          <> · {hasCap ? `${capText} height cap` : 'no height cap'}</>
        )}
      </div>
      <p data-testid="takeaway" className="mt-1.5 text-[12px] leading-snug text-ink">
        {envelopeTakeaway({
          floors: env.floors,
          allowed: env.allowed && env.maxGfaPractical > 0,
          regime: shown,
          buildingType,
          farBound,
          far: result.farCap.total / Math.max(result.plotAreaM2, 1),
          shapers: mainShapers(result.cutaways),
          road: road ? shortRoad(roadLabel(road.road)) : null,
        })}
      </p>
      {farBound && hasCap ? (
        <div className="mt-0.5 text-[10px] leading-snug text-ink-2">
          Floor area runs out before the height cap: a slimmer plan can rise to {capText}.
        </div>
      ) : null}
      <button
        type="button"
        aria-expanded={compare}
        onClick={() => setCompare((v) => !v)}
        className="sl-focus mt-2 flex min-h-[44px] w-full items-center gap-2 border-t border-pass/25 pt-1.5 text-left text-[10px] lg:min-h-[26px]"
      >
        {other.allowed ? (
          <span className="num text-ink">
            <span className={delta >= 0 ? 'font-medium text-pass' : 'font-medium text-fail'}>{formatAreaDelta(delta, unit)}</span>
            <span className="text-ink-2"> vs {otherName}</span>
          </span>
        ) : (
          <span className="truncate text-ink-2">{otherName === 'high-rise' ? 'High-rise not allowed here' : 'Low-rise not allowed here'}</span>
        )}
        <span className="ml-auto shrink-0 text-ink-2">Compare {compare ? '▴' : '▾'}</span>
      </button>
      {compare ? <div className="mt-2"><RegimeCompare /></div> : null}
    </ModeHeader>
  );
}

export function AllowedPanel() {
  const result = useApp((s) => s.result)!;
  const presetId = useApp((s) => s.presetId);
  const unit = useApp((s) => s.settings.areaUnit);
  const switches = switchQuestions();

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <EnvelopeHeader />
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] text-ink-2">
          <span className="num text-ink">Plot {formatArea(result.plotAreaM2, unit)}</span>
          <span className="num">{formatRaiNganWah(result.plotAreaM2)}</span>
          <span>· FAR {Y10.far} · open space {Y10.osrPct}%</span>
          <Chip tone="flag" title={presetId === 'custom' ? 'Drawn by you; not a surveyed title deed' : 'A study plot drawn on real roads; not a real land title'} className="ml-auto">
            {presetId === 'custom' ? 'drawn' : 'study plot'}
          </Chip>
        </div>
        <RoadChips />
      </div>

      <RuleList />

      <section>
        <SectionTitle hint="2 : 1 from the far road edge">Section cut A–A′</SectionTitle>
        <Section />
      </section>

      <section>
        <SectionTitle hint="our readings, live">Interpretations</SectionTitle>
        <div className="space-y-1.5">
          {switches.map((question) => (
            <InterpretationSwitch key={question.id} question={question} />
          ))}
        </div>
        <p className="mt-1.5 text-[9px] leading-snug text-ink-2">
          Ochre controls are legitimate readings of unclear law. Changing one re-solves both regimes and every concept.
        </p>
      </section>

      <MoreDetails label="More details · rule waterfall, rain bonus, floor heights">
        <Waterfall />
        <RainBonus />
        <DesignAssumptions />
      </MoreDetails>

      {!result.concepts ? (
        <EmptyHint>Concepts are still solving. The envelope and rules above are already usable.</EmptyHint>
      ) : null}
    </div>
  );
}
