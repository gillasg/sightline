import { useState } from 'react';
import { useApp, shownRegime } from '../../app/store';
import type { Regime } from '../../contracts/engine';
import type { RuleId } from '../../contracts/rules';
import { Y10 } from '../../law/zones';
import { HIGHRISE_HEIGHT_M, VERY_LARGE_GFA_M2 } from '../../law/numbers';
import { buildRuleRows, waterfallRows } from '../registry';
import { siteMetaFor } from '../site';
import { Section } from '../../app/Section';
import { cn } from '../cn';
import {
  formatArea,
  formatAreaDelta,
  formatAreaPair,
  formatLength,
  formatNumber,
  formatRaiNganWah,
  plain,
  shortRoad,
  zoneDisplay,
} from '../format';
import { RoadChips } from '../components/RoadChips';
import { BuildingFootprintNotice, EditPlotHint, NothingBuildableCard } from '../components/Notices';
import { Accordion, Chip, EmptyHint, SectionTitle } from '../components/Primitives';
import { StatuteLink } from '../components/StatuteLink';
import { UnitsAssumptionsFooter } from '../components/UnitsAssumptionsFooter';
import { roadLabel } from '../../data/roadNames';
import { spotlightable } from '../../view3d/spotlightLayer';

/** One plain-English line per active shaping rule. */
const PLAIN_RULE: Partial<Record<RuleId, (road: string | null) => string>> = {
  'height-plane': (road) => `Slopes 2:1 up from the far side of ${road ?? 'the road'}`,
  'road-setback': () => 'Sets the building back from the road boundary',
  'side-rear': () => 'Keeps walls with windows 2–3 m from neighbors',
  'rear-walkway': () => 'Leaves a 2 m open walkway along the rear',
  'highrise-clearance': () => '6 m clear around every side for high-rise fire access',
  'fire-road': () => '6 m paved fire road loop around a high-rise',
  far: () => 'Caps total floor area at 8 × the plot area',
  'far-bonus-rain': () => 'Bonus floor area for on-site rainwater retention',
  osr: () => 'Uncovered open ground ≥ 4% of total floor area',
  'open-space-bc': () => 'Unbuilt plot share (30% housing, 10% other uses)',
  permeable: () => 'Half of open space must be permeable soil',
  regime: () => 'High-rise code applies at ≥ 23 m or ≥ 10,000 m²',
  'highrise-access': () => 'High-rise requires ≥ 12 m frontage on a ≥ 10 m road',
  'planned-road': () => 'Planned road widening shifts the setback line inward',
};

const TYPE_NOUN: Record<string, string> = { condo: 'condos', hotel: 'hotel rooms', office: 'offices', retail: 'shops' };
const SHAPER: Partial<Record<RuleId, (road: string | null) => string>> = {
  'height-plane': (road) => (road ? `${road}'s 2:1 sky slope` : 'the 2:1 sky slope from the road'),
  'road-setback': () => 'the road setback',
  'side-rear': () => 'the side and rear distances',
  'highrise-clearance': () => 'the 6 m fire clearance',
  'rear-walkway': () => 'the rear walkway',
  'planned-road': () => 'the planned road widening',
};

function mainShapers(cutaways: { ruleId: RuleId; costM2: number }[]): RuleId[] {
  const sorted = cutaways.filter((c) => SHAPER[c.ruleId] && c.costM2 >= 1).sort((a, b) => b.costM2 - a.costM2);
  if (!sorted.length) return [];
  const out = [sorted[0].ruleId];
  if (sorted[1] && sorted[1].costM2 >= sorted[0].costM2 * 0.25) out.push(sorted[1].ruleId);
  return out;
}

/** The one plain-English sentence under the hero figure (exported & tested by tests/takeaway.test.ts). */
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

function RegimeSwitchRow() {
  const result = useApp((s) => s.result)!;
  const regimeView = useApp((s) => s.regimeView);
  const setRegimeView = useApp((s) => s.setRegimeView);
  const unit = useApp((s) => s.settings.areaUnit);
  const shown = shownRegime({ regimeView, result });
  const regimes: Regime[] = ['highrise', 'ordinary'];

  return (
    <div className="mt-3 grid grid-cols-2 gap-1.5">
      {regimes.map((r) => {
        const env = result.envelopes[r];
        const active = shown === r;
        const label = r === 'highrise' ? 'High-rise' : 'Low-rise';
        const limitHint =
          r === 'highrise'
            ? `≥ ${formatNumber(HIGHRISE_HEIGHT_M)} m or ${formatNumber(VERY_LARGE_GFA_M2)} m²`
            : `< ${formatNumber(HIGHRISE_HEIGHT_M)} m & ${formatNumber(VERY_LARGE_GFA_M2)} m²`;
        return (
          <button
            key={r}
            type="button"
            aria-pressed={active}
            onClick={() => setRegimeView(r)}
            className={cn(
              'sl-focus rounded-[6px] border px-2.5 py-2 text-left transition-colors',
              active ? 'border-ink/75 bg-paper/80' : 'border-hairline bg-panel hover:bg-paper/50',
              !env.allowed && 'opacity-60',
            )}
          >
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] font-medium text-ink">{label}</span>
              {result.winner === r ? <span className="text-[9px] font-medium text-pass">Larger</span> : null}
            </div>
            {env.allowed ? (
              <div className="num mt-1 text-[12px] font-medium text-ink">{formatArea(env.maxGfaPractical, unit)}</div>
            ) : (
              <div className="mt-1 text-[10px] text-fail">Not permitted</div>
            )}
            <div className="num mt-0.5 truncate text-[9px] text-ink-2">{limitHint}</div>
          </button>
        );
      })}
    </div>
  );
}

function HeroSummary() {
  const result = useApp((s) => s.result)!;
  const regimeView = useApp((s) => s.regimeView);
  const unit = useApp((s) => s.settings.areaUnit);
  const buildingType = useApp((s) => s.buildingType);
  const [showCompare, setShowCompare] = useState(false);

  const shown = shownRegime({ regimeView, result });
  const env = result.envelopes[shown];
  const other = result.envelopes[shown === 'highrise' ? 'ordinary' : 'highrise'];
  const road = result.roadEdges[0];
  const farBound = env.fullAtM < env.heightCapM - 0.05;
  const hasCap = Number.isFinite(env.heightCapM) && env.heightCapM < 1000;
  const capText = hasCap ? formatLength(env.heightCapM) : 'no height cap';
  const delta = env.maxGfaPractical - other.maxGfaPractical;
  const otherName = shown === 'highrise' ? 'low-rise' : 'high-rise';

  return (
    <section className="pb-4">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-[10.5px] font-medium text-ink-2">Allowed Envelope</span>
        <span className="num text-[10.5px] text-ink-2">
          {formatNumber(env.floors)} fl · {shown === 'highrise' ? 'High-rise' : 'Low-rise'}
        </span>
      </div>

      <div className="mt-1.5 flex items-baseline gap-2">
        <span className="num text-[28px] font-semibold leading-none tracking-[-0.025em] text-ink">
          {formatArea(env.maxGfaPractical, unit)}
        </span>
      </div>

      <div className="num mt-1.5 text-[11px] text-ink-2">
        {farBound
          ? `${formatLength(env.fullAtM)} full-plate · ${capText} legal cap`
          : hasCap
            ? `${capText} height ceiling`
            : 'No height ceiling'}
      </div>

      {farBound ? (
        <p className="mt-1 text-[10.5px] leading-snug text-ink-2">
          Full-plate envelope — a slimmer tower or split blocks in Concept Designs can rise taller.
        </p>
      ) : null}

      <p data-testid="takeaway" className="mt-2.5 text-[12px] leading-[1.45] text-ink">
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

      <button
        type="button"
        aria-expanded={showCompare}
        onClick={() => setShowCompare((v) => !v)}
        className="sl-focus mt-3 flex w-full items-center justify-between border-t border-hairline/70 pt-2.5 text-[10.5px] text-ink-2 transition-colors hover:text-ink"
      >
        {other.allowed ? (
          <span className="num">
            <span className={cn('font-medium', delta >= 0 ? 'text-pass' : 'text-fail')}>
              {formatAreaDelta(delta, unit)}
            </span>{' '}
            vs {otherName}
          </span>
        ) : (
          <span>{otherName === 'high-rise' ? 'High-rise not permitted on this road' : 'Low-rise comparison'}</span>
        )}
        <span>{showCompare ? 'Hide ▴' : 'Compare ▾'}</span>
      </button>

      {showCompare ? <RegimeSwitchRow /> : null}
    </section>
  );
}

function RuleRowItem({
  row,
  cost,
  roadName,
  explain,
}: {
  row: ReturnType<typeof buildRuleRows>[number];
  cost: number | null;
  roadName: string | null;
  explain: boolean;
}) {
  const { app, def } = row;
  const focusRule = useApp((s) => s.focusRule);
  const setFocusRule = useApp((s) => s.setFocusRule);
  const rulesOff = useApp((s) => s.settings.rulesOff);
  const toggleRuleOff = useApp((s) => s.toggleRuleOff);
  const setHoverRule = useApp((s) => s.setHoverRule);
  const unit = useApp((s) => s.settings.areaUnit);

  const isFocus = focusRule === def.id;
  const isOff = app.status === 'off' || rulesOff.includes(def.id);
  const canSpot = spotlightable(def.id);
  const firstClause = def.clauses[0];

  const oneLineExplanation =
    explain && PLAIN_RULE[def.id] ? PLAIN_RULE[def.id]!(roadName) : plain(app.value);

  return (
    <div
      data-rule={def.id}
      onMouseEnter={canSpot ? () => setHoverRule(def.id) : undefined}
      onMouseLeave={() => setHoverRule(null)}
      className={cn(
        'py-2.5 transition-colors first:pt-1',
        isFocus && 'rounded-[6px] bg-paper/90 px-2 -mx-2',
        isOff && 'opacity-80',
      )}
    >
      {/* Line 1: Rule name + inline statute link + right-aligned cuts impact + toggle */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          aria-pressed={isFocus}
          onClick={() => setFocusRule(isFocus ? null : def.id)}
          onFocus={canSpot ? () => setHoverRule(def.id) : undefined}
          onBlur={() => setHoverRule(null)}
          className="sl-focus min-w-0 truncate text-left"
        >
          <span
            className={cn(
              'text-[12px] font-medium leading-snug',
              isOff ? 'text-fail line-through decoration-fail/50' : 'text-ink',
            )}
          >
            {def.title}
          </span>
        </button>

        {firstClause ? (
          <StatuteLink
            ruleId={def.id}
            label={firstClause.short}
            title={`${firstClause.full} — open in Laws & Plan`}
          />
        ) : !def.isLaw ? (
          <Chip tone="plain">Design</Chip>
        ) : null}

        <div className="ml-auto flex shrink-0 items-center gap-2">
          {cost !== null && cost >= 0.5 ? (
            <span
              title="Floor area removed by this rule"
              className="num text-[10.5px] font-medium text-fail"
            >
              cuts {formatArea(cost, unit)}
            </span>
          ) : isOff ? (
            <span className="text-[10px] font-medium text-fail">Ignored</span>
          ) : app.status === 'binding' ? (
            <span className="text-[10px] font-medium text-ink-2">Binding</span>
          ) : null}

          <button
            type="button"
            role="switch"
            aria-checked={!isOff}
            aria-label={`${def.title}: ${isOff ? 'ignored (what-if)' : 'applied'}`}
            title={isOff ? 'Re-enable this rule' : 'Switch off to preview what-if impact'}
            onClick={() => toggleRuleOff(def.id)}
            className="sl-focus flex h-6 shrink-0 items-center"
          >
            <span
              aria-hidden="true"
              className={cn(
                'relative inline-block h-[16px] w-[28px] rounded-full border transition-colors',
                isOff ? 'border-fail/60 bg-fail/15' : 'border-ink/80 bg-ink',
              )}
            >
              <span
                className={cn(
                  'absolute top-[2px] h-[10px] w-[10px] rounded-full transition-all',
                  isOff ? 'left-[2px] bg-fail' : 'left-[14px] bg-panel',
                )}
              />
            </span>
          </button>
        </div>
      </div>

      {/* Line 2: Single merged plain-English sentence */}
      <button
        type="button"
        onClick={() => setFocusRule(isFocus ? null : def.id)}
        className="sl-focus mt-0.5 block w-full text-left text-[11px] leading-snug text-ink-2"
      >
        {oneLineExplanation}
      </button>
    </div>
  );
}

function ShapingRules() {
  const result = useApp((s) => s.result)!;
  const focusRule = useApp((s) => s.focusRule);
  const rulesOff = useApp((s) => s.settings.rulesOff);
  const toggleRuleOff = useApp((s) => s.toggleRuleOff);
  const regimeView = useApp((s) => s.regimeView);
  const rows = buildRuleRows(result.rules);

  const costOf = (id: string) => result.cutaways.find((c) => c.ruleId === id)?.costM2 ?? null;
  const shownEnv = result.envelopes[shownRegime({ regimeView, result })];
  const farCaps = shownEnv.maxGfaLegal >= result.farCap.total - 1;

  const isActive = (r: (typeof rows)[number]) =>
    r.app.status !== 'na' &&
    (r.app.status === 'binding' ||
      (r.def.id === 'far' && farCaps) ||
      (costOf(r.def.id) ?? 0) >= 0.5 ||
      rulesOff.includes(r.def.id) ||
      r.app.status === 'off' ||
      focusRule === r.def.id);

  const ranked = rows
    .filter(isActive)
    .sort(
      (a, b) =>
        (costOf(b.def.id) ?? (b.app.status === 'binding' || b.def.id === 'far' ? 0.1 : 0)) -
        (costOf(a.def.id) ?? (a.app.status === 'binding' || a.def.id === 'far' ? 0.1 : 0)),
    );

  const pinned = ranked.filter((r) => rulesOff.includes(r.def.id) || r.app.status === 'off' || focusRule === r.def.id);
  const top = [...ranked.filter((r) => !pinned.includes(r)).slice(0, Math.max(3, 4 - pinned.length)), ...pinned];
  const rest = rows.filter((r) => !top.includes(r));
  const roadName = result.roadEdges[0] ? shortRoad(roadLabel(result.roadEdges[0].road)) : null;

  return { top, rest, costOf, roadName, rulesOff, toggleRuleOff };
}

function WaterfallMini() {
  const result = useApp((s) => s.result)!;
  const regimeView = useApp((s) => s.regimeView);
  const unit = useApp((s) => s.settings.areaUnit);
  const shown = shownRegime({ regimeView, result });
  const envelope = result.envelopes[shown];
  const rows = waterfallRows(envelope.waterfall);
  const max = Math.max(rows[0]?.step.gfaAfter ?? 1, 1);

  return (
    <div className="mt-3 space-y-1.5 border-t border-hairline/70 pt-3">
      <div className="text-[10px] font-medium text-ink-2">Envelope step-down</div>
      {rows.map(({ step, label, binding }) => {
        const width = Math.max(2, (step.gfaAfter / max) * 100);
        return (
          <div key={step.id}>
            <div className="flex items-baseline justify-between gap-2 text-[10px]">
              <span className={binding ? 'font-medium text-ink' : 'text-ink-2'}>{plain(label)}</span>
              <span className="num text-ink">{formatArea(step.gfaAfter, unit)}</span>
            </div>
            <div className="mt-0.5 h-1 overflow-hidden rounded-full bg-paper">
              <div className={cn('h-full rounded-full', binding ? 'bg-ink' : 'bg-ink/30')} style={{ width: `${width}%` }} />
            </div>
          </div>
        );
      })}
      <div className="flex items-baseline justify-between pt-1 text-[10.5px]">
        <span className="text-ink-2">Practical GFA</span>
        <span className="num font-medium text-ink">
          {formatAreaPair(envelope.maxGfaPractical, envelope.maxGfaLegal, unit)}
        </span>
      </div>
    </div>
  );
}

export function AllowedPanel() {
  const result = useApp((s) => s.result)!;
  const site = useApp((s) => s.site);
  const presetId = useApp((s) => s.presetId);
  const unit = useApp((s) => s.settings.areaUnit);
  const sectionOpen = useApp((s) => s.sectionOpen);
  const setSectionOpen = useApp((s) => s.setSectionOpen);
  const meta = siteMetaFor(site, presetId);
  const { top, rest, costOf, roadName, rulesOff, toggleRuleOff } = ShapingRules();

  return (
    <div>
      <NothingBuildableCard />
      <BuildingFootprintNotice />
      <EditPlotHint />
      <HeroSummary />

      <section className="border-t border-hairline/80 py-4">
        <SectionTitle hint="hover to spotlight">Shaping rules</SectionTitle>

        {rulesOff.length > 0 ? (
          <div className="mb-3 flex items-center justify-between gap-2 rounded-[6px] border border-fail/30 bg-fail/[0.04] px-2.5 py-1.5">
            <span className="text-[10.5px] font-medium text-fail">
              What-if: {rulesOff.length} {rulesOff.length === 1 ? 'rule' : 'rules'} off
            </span>
            <button
              type="button"
              onClick={() => rulesOff.forEach((id) => toggleRuleOff(id))}
              className="sl-focus text-[10.5px] font-medium text-fail underline underline-offset-2"
            >
              Reset
            </button>
          </div>
        ) : null}

        <div className="divide-y divide-hairline/70">
          {top.map((r) => (
            <RuleRowItem key={r.def.id} row={r} cost={costOf(r.def.id)} roadName={roadName} explain />
          ))}
        </div>
      </section>

      <Accordion
        label="2:1 Section Cut"
        meta="A–A′"
        open={sectionOpen}
        onToggle={setSectionOpen}
      >
        <Section />
      </Accordion>

      <Accordion
        label="Site & Roads"
        meta={zoneDisplay(meta.zoneId)}
      >
        <div className="space-y-2 text-[11px] text-ink-2">
          <div className="flex items-baseline justify-between">
            <span>Plot area</span>
            <span className="num font-medium text-ink">
              {formatArea(result.plotAreaM2, unit)} · {formatRaiNganWah(result.plotAreaM2)}
            </span>
          </div>
          <div className="flex items-baseline justify-between">
            <span>Zone limits</span>
            <span className="num text-ink">FAR {Y10.far} · OSR {Y10.osrPct}%</span>
          </div>
          <RoadChips />
          <WaterfallMini />
        </div>
      </Accordion>

      {rest.length > 0 ? (
        <Accordion
          label={`Other rules checked (${rest.length})`}
          testId="other-rules"
        >
          <div className="divide-y divide-hairline/70">
            {rest.map((r) => (
              <RuleRowItem key={r.def.id} row={r} cost={costOf(r.def.id)} roadName={roadName} explain={false} />
            ))}
          </div>
        </Accordion>
      ) : null}

      <UnitsAssumptionsFooter />

      {!result.concepts ? (
        <EmptyHint>Concept designs are still solving in the background.</EmptyHint>
      ) : null}
    </div>
  );
}
