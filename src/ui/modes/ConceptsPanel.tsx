import { useEffect, useState } from 'react';
import {
  TUNE_FLOORS_OVER,
  TUNE_SLIM_MAX,
  TUNE_SLIM_MIN,
  type AreaSchedule,
  type CheckResult,
  type Concept,
  type EngineResult,
  type Mismatch,
} from '../../contracts/engine';
import { useApp } from '../../app/store';
import { Section } from '../../app/Section';
import { RULE_BY_ID } from '../../law/rules';
import { buildChecklist } from '../registry';
import { cn } from '../cn';
import {
  displayConceptName,
  formatArea,
  formatCheckComparison,
  formatFar,
  formatLength,
  formatNumber,
  formatPercent,
  formatRaiNganWah,
  formatUnits,
  formatVolume,
  gfaSplit,
  plain,
  scheduleLines,
  shortConceptName,
} from '../format';
import { BuildingFootprintNotice, NothingBuildableCard } from '../components/Notices';
import { isOutsideY10 } from '../site';
import { Accordion, EmptyHint, MoreDetails, SectionTitle } from '../components/Primitives';
import { RoadChips } from '../components/RoadChips';
import { roadBtn, useRecovery } from '../components/useRecovery';
import { StatuteLink } from '../components/StatuteLink';
import { UnitsAssumptionsFooter } from '../components/UnitsAssumptionsFooter';

function checkFor(checks: CheckResult[], id: Concept['id']): CheckResult | null {
  return checks.find((check) => check.conceptId === id) ?? null;
}

const SPLIT_COLOR: Record<string, string> = {
  residential: '#A9B39C',
  hotel: '#C2B49B',
  office: '#B9B3A8',
  retail: '#CDBFA8',
  lobby: '#D9D2C5',
  parking: '#B2B6B5',
  plant: '#BDB6AA',
};

const BEST_FOR: Partial<Record<Concept['id'], string>> = {
  tower: 'Maximum sellable floor area',
  'tower-slim': 'Views, daylight, and premium per m²',
  'lowrise-block': 'Simpler ordinary-building approval path',
  'lowrise-cluster': 'Phased build with shared open ground',
  courtyard: 'Quiet daylit units around a garden court',
  'shophouse-row': 'Street-facing retail with living above',
  'retail-block': 'Large contiguous retail floor plate',
};

/**
 * Why a Shophouse Row leaves much of a larger plot open, from its own design: the shophouse
 * form caps a row at 24 m deep plus a 3 m rear lane (MR 55 shophouse clauses), the recipe
 * builds along one frontage, and the open ground carries the row's required surface parking
 * and permeable soil. Null when the row already covers most of the plot.
 */
export function shophouseOpenNote(c: Concept, plotAreaM2: number): { short: string; full: string } | null {
  if (c.id !== 'shophouse-row' || !c.design || plotAreaM2 <= 0) return null;
  let cover = 0;
  for (const b of c.design.buildings)
    for (const p of b.prisms) {
      if (p.z0 > 0.01) continue;
      const r = p.footprint.outer;
      let a = 0;
      for (let i = 0; i < r.length; i++) a += r[i][0] * r[(i + 1) % r.length][1] - r[(i + 1) % r.length][0] * r[i][1];
      cover += Math.abs(a) / 2;
    }
  const openPct = Math.round(100 * (1 - cover / plotAreaM2));
  if (openPct < 35) return null;
  const parked = c.design.parking.surface;
  return {
    short: `Row ≤ 24 m deep · ${openPct}% left open`,
    full: `The shophouse form caps a row at 24 m deep plus a 3 m rear lane (MR 55), built along one frontage, so ${openPct}% of this plot stays open for the row's ${parked} surface parking space${parked === 1 ? '' : 's'} and permeable ground. For more floor area here, compare the Retail Block.`,
  };
}

export function conceptTagline(c: Concept): string {
  const sch = c.schedule;
  const fl = sch ? sch.floors : 0;
  const n = c.design?.buildings.length ?? 0;
  switch (c.id) {
    case 'tower':
      return 'Full-yield tower stepped under the 2:1 sky plane with podium parking.';
    case 'tower-slim':
      return 'Slimmer tower plate for daylight and views, with a podium roof terrace.';
    case 'lowrise-block':
      return /^Compact/.test(c.name)
        ? `Compact single-loaded block (< 12 m plate width), ${fl} floors under ordinary-building rules.`
        : `${fl}-floor block under 23 m staying within ordinary-building rules.`;
    case 'lowrise-cluster':
      return `${n} low ${fl}-floor blocks around shared open ground under ordinary code.`;
    case 'courtyard':
      return /L-shaped/.test(c.reason ?? '')
        ? `${fl}-floor L-block wrapping a corner garden court.`
        : `${fl}-floor U-block around a central garden court.`;
    case 'shophouse-row':
      return `${sch?.units ?? ''} shophouses on 4 m bays with street retail below.`;
    case 'retail-block':
      return `Single ${fl}-floor retail block maximizing contiguous plate area.`;
    default:
      return '';
  }
}

function useLiveCheck(id: Concept['id']): { check: CheckResult; concept: Concept } | null {
  const tuned = useApp((s) => s.tuned);
  return tuned && tuned.out.changed && tuned.out.concept.id === id
    ? { check: tuned.check, concept: tuned.out.concept }
    : null;
}

function MismatchBanner({ mismatches }: { mismatches: Mismatch[] }) {
  const unit = useApp((s) => s.settings.areaUnit);
  const fields = mismatches.map((m) =>
    m.field === 'heightM' ? 'height' : m.field === 'openSpaceM2' ? 'open space' : m.field === 'parkingProvided' ? 'parking' : 'GFA',
  );
  const format = (field: Mismatch['field'], value: number) => {
    if (field === 'heightM') return formatLength(value);
    if (field === 'parkingProvided') return `${formatNumber(value)} spaces`;
    return formatArea(value, unit);
  };
  return (
    <div className="rounded-[6px] border border-fail/35 bg-fail/[0.04] px-2.5 py-2">
      <p className="text-[10.5px] font-medium leading-snug text-fail">
        Recipe and checker disagree on {fields.join(', ')}.
      </p>
      {mismatches.map((m) => (
        <p key={m.field} className="num mt-0.5 text-[9.5px] leading-snug text-ink-2">
          {m.field === 'heightM' ? 'Height' : m.field === 'openSpaceM2' ? 'Open space' : m.field === 'parkingProvided' ? 'Parking' : 'GFA'}: recipe {format(m.field, m.recipe)} · checker {format(m.field, m.checker)}
        </p>
      ))}
    </div>
  );
}

function utilisation(r: CheckResult['rows'][number]): number | null {
  if (r.status !== 'pass' || r.measured === null || r.limit === null || r.limit <= 0 || r.measured <= 0) return null;
  if ((r.unit === '%' && r.limit === 100) || r.unit === 'count') return null;
  if (r.ruleId === 'floor-height' || r.ruleId === 'plate-width') return null;
  const u = r.op === '<=' || r.op === '<' ? r.measured / r.limit : r.op === '>=' || r.op === '>' ? r.limit / r.measured : 0;
  return u > 0 ? Math.min(u, 1) : null;
}

export function overrun(r: CheckResult['rows'][number], unit: Parameters<typeof formatArea>[1]): { text: string; severity: number } | null {
  if (r.status !== 'fail' || r.measured === null || r.limit === null) return null;
  const over = r.op === '<=' || r.op === '<';
  const d = over ? r.measured - r.limit : r.limit - r.measured;
  if (!(d > 0)) return null;
  const amount =
    r.unit === 'm'
      ? formatLength(d)
      : r.unit === 'm2'
        ? formatArea(d, unit)
        : r.unit === '%'
          ? `${formatNumber(d, 1)} pts`
          : r.unit === 'ratio'
            ? formatNumber(d, 2)
            : `${formatNumber(Math.ceil(d))}${r.unit === 'spaces' ? ' spaces' : ''}`;
  return { text: over ? `exceeded by +${amount}` : `short by ${amount}`, severity: d / Math.max(Math.abs(r.limit), 1e-6) };
}

function failHeadline(check: CheckResult, unit: Parameters<typeof formatArea>[1]): string {
  let best: { title: string; text: string; sev: number } | null = null;
  for (const r of check.rows) {
    const o = overrun(r, unit);
    const title = RULE_BY_ID[r.ruleId]?.title ?? r.ruleId;
    if (o && (!best || o.severity > best.sev)) best = { title, text: o.text, sev: o.severity };
  }
  if (best) return `${best.title} ${best.text}`;
  const first = check.rows.find((r) => r.status === 'fail');
  return first ? RULE_BY_ID[first.ruleId]?.title ?? first.ruleId : '';
}

export function tightestCheck(check: CheckResult | null, concept?: Concept): string {
  if (!check) return '—';
  let best: { u: number; id: CheckResult['rows'][number]['ruleId'] | 'ordinary' } | null = null;
  const sch = concept?.schedule;
  if (sch && concept?.design?.buildings[0]?.regime === 'ordinary') {
    best = { u: Math.max(sch.heightM / 23, sch.gfaTotal / 10000), id: 'ordinary' };
  }
  for (const r of check.rows) {
    if (r.status !== 'pass' || r.measured === null || r.limit === null || r.limit <= 0 || r.measured <= 0) continue;
    if ((r.unit === '%' && r.limit === 100) || r.unit === 'count') continue;
    if (r.ruleId === 'floor-height' || r.ruleId === 'plate-width') continue;
    const u = r.op === '<=' || r.op === '<' ? r.measured / r.limit : r.op === '>=' || r.op === '>' ? r.limit / r.measured : 0;
    if (u > 0 && (!best || u > best.u)) best = { u, id: r.ruleId };
  }
  if (!best) return '—';
  const title = best.id === 'ordinary' ? 'Under 23 m & 10,000 m²' : RULE_BY_ID[best.id]?.title ?? best.id;
  return `${title} · ${formatPercent(Math.min(best.u, 1) * 100, 0)}`;
}

function CheckLine({
  row,
  def,
  onFocus,
  focused,
}: {
  row: CheckResult['rows'][number];
  def: (typeof RULE_BY_ID)[keyof typeof RULE_BY_ID];
  onFocus?: () => void;
  focused?: boolean;
}) {
  const unit = useApp((s) => s.settings.areaUnit);
  const fail = row.status === 'fail';
  const cmp = formatCheckComparison(row, unit);
  const firstClause = def.clauses[0];

  return (
    <div title={plain(row.text)} className={cn('py-2', fail && focused && 'rounded-[5px] bg-fail/[0.06] px-1.5 -mx-1.5')}>
      <div className="flex items-center gap-2">
        <span
          aria-hidden="true"
          className={cn(
            'flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[9px] font-medium leading-none',
            row.status === 'pass' && 'bg-pass/12 text-pass',
            fail && 'bg-fail/15 text-fail',
            (row.status === 'info' || row.status === 'na') && 'bg-paper text-ink-2',
          )}
        >
          {row.status === 'pass' ? '✓' : fail ? '✗' : row.status === 'info' ? 'i' : '–'}
        </span>

        {fail && onFocus ? (
          <button
            type="button"
            onClick={onFocus}
            aria-pressed={focused}
            className="sl-focus min-w-0 flex-1 truncate text-left text-[11.5px] font-medium text-fail hover:underline"
          >
            {def.title}
          </button>
        ) : (
          <span className="min-w-0 flex-1 truncate text-[11.5px] text-ink">{def.title}</span>
        )}

        {firstClause ? (
          <StatuteLink ruleId={def.id} label={firstClause.short} />
        ) : null}
      </div>

      {cmp ? (
        <div className="num mt-0.5 pl-6 text-[10px] text-ink-2">{cmp}</div>
      ) : null}
      {fail ? (
        <p className="mt-0.5 pl-6 text-[10px] leading-snug text-fail/90">{plain(row.text)}</p>
      ) : null}
    </div>
  );
}

function TunerAccordion({ conceptId }: { conceptId: Concept['id'] }) {
  const result = useApp((s) => s.result);
  const tune = useApp((s) => s.tune);
  const tuned = useApp((s) => s.tuned);
  const requestTune = useApp((s) => s.requestTune);
  const [open, setOpen] = useState(false);

  const generated = result?.concepts?.find((c) => c.id === conceptId && c.status === 'ok') ?? null;
  const out = tuned && tuned.out.concept.id === conceptId ? tuned.out : null;
  if (!generated?.schedule) return null;

  const podium = out ? Math.max(0, generated.schedule.floors - out.base.floors) : 0;
  const floors = tune?.floors ?? out?.base.floors ?? 0;
  const slim = tune?.slimPct ?? out?.base.slimPct ?? TUNE_SLIM_MAX;
  const maxFloors = out ? Math.max(out.base.floors, out.legalFloors) + TUNE_FLOORS_OVER : 1;

  const set = (p: { floors?: number; slimPct?: number }) => {
    if (!out) return;
    requestTune({ floors: p.floors ?? floors, slimPct: p.slimPct ?? slim });
  };

  const failing = !!out?.changed && tuned!.check.pass < tuned!.check.total;
  const over = out ? floors - out.legalFloors : 0;

  return (
    <Accordion
      label="Tune massing"
      meta={out?.changed ? (failing ? <span className="text-fail">Over limit</span> : 'Tuned') : 'Live sliders'}
      open={open}
      onToggle={(next) => {
        setOpen(next);
        if (next && !out) requestTune(null);
      }}
    >
      {out ? (
        <div className="space-y-3">
          <label className="block">
            <span className="flex items-baseline justify-between text-[11px] text-ink">
              <span>Storeys</span>
              <span className={cn('num', over > 0 && 'font-medium text-fail')}>
                {podium + floors}
                <span className="font-normal text-ink-2"> / legal ≤ {podium + out.legalFloors}</span>
              </span>
            </span>
            <input
              type="range"
              min={1}
              max={maxFloors}
              step={1}
              value={floors}
              onChange={(e) => set({ floors: Number(e.target.value) })}
              aria-label="Storeys above the podium"
              data-testid="tune-floors"
              className="sl-range mt-1.5 w-full"
            />
          </label>

          {out.base.slimmable ? (
            <label className="block">
              <span className="flex items-baseline justify-between text-[11px] text-ink">
                <span>Tower slimness</span>
                <span className="num text-ink-2">{slim}% plate</span>
              </span>
              <input
                type="range"
                min={TUNE_SLIM_MIN}
                max={TUNE_SLIM_MAX}
                step={1}
                value={slim}
                onChange={(e) => set({ slimPct: Number(e.target.value) })}
                aria-label="Tower slimness, percent of the full envelope plate"
                data-testid="tune-slim"
                className="sl-range mt-1.5 w-full"
              />
            </label>
          ) : null}

          <p className="text-[10.5px] leading-snug text-ink-2">
            Legal envelope allows up to <span className="num font-medium text-ink">{podium + out.legalFloors}</span> storeys at this plate width.
            {failing ? ' Breaching floors are highlighted in red in 3D.' : ''}
          </p>

          {out.changed ? (
            <button
              type="button"
              onClick={() => requestTune(null)}
              data-testid="snap-legal"
              className={cn(
                'sl-focus inline-flex h-[32px] items-center rounded-[6px] border px-3 text-[11px] font-medium transition-colors',
                failing
                  ? 'border-fail bg-fail text-panel hover:bg-fail/90'
                  : 'border-hairline bg-panel text-ink hover:bg-paper',
              )}
            >
              Snap to legal
            </button>
          ) : null}
        </div>
      ) : (
        <p className="text-[10.5px] text-ink-2">Measuring envelope bounds…</p>
      )}
    </Accordion>
  );
}

function Checklist({ check, concept }: { check: CheckResult; concept: Concept }) {
  const focusRule = useApp((s) => s.focusRule);
  const setFocusRule = useApp((s) => s.setFocusRule);
  const unit = useApp((s) => s.settings.areaUnit);
  const rows = buildChecklist(check.rows);
  const allSorted = [...rows.filter((r) => r.row.status === 'fail'), ...rows.filter((r) => r.row.status !== 'fail')];
  const fails = rows.filter((r) => r.row.status === 'fail');
  const allPass = fails.length === 0 && check.pass === check.total;

  const ranked = rows
    .filter((r) => r.row.status === 'pass')
    .map((r) => ({ r, u: utilisation(r.row) }))
    .filter((x) => x.u !== null)
    .sort((a, b) => (b.u ?? 0) - (a.u ?? 0))
    .map((x) => x.r);
  const key = [...fails, ...ranked].slice(0, Math.max(4, fails.length));
  const tight = tightestCheck(check, concept);
  const outside = useApp((s) => isOutsideY10(s.result));

  return (
    <section className="border-t border-hairline/80 py-4">
      <SectionTitle
        hint={
          <span className={cn('font-medium', allPass ? 'text-pass' : 'text-fail')}>
            {allPass ? `✓ ${check.pass}/${check.total} pass` : `✗ ${check.pass}/${check.total}`}
          </span>
        }
      >
        Compliance checklist
      </SectionTitle>

      {outside ? (
        <div data-testid="outside-preview" className="mb-2 rounded-[6px] border border-flag/40 bg-flag/[0.07] px-2.5 py-2 text-[11px] leading-snug text-flag">
          <span className="font-medium">Preview (outside Y.10).</span> This plot is not in Zone Y.10, so the zone check fails and no design here is legal; the massing shows what Y.10 rules would allow.
        </div>
      ) : null}

      <div
        data-testid="compliance-header"
        className={cn(
          'mb-2.5 rounded-[6px] border px-2.5 py-2 text-[11px] leading-snug',
          allPass ? 'border-hairline bg-paper/60 text-ink-2' : 'border-fail/40 bg-fail/[0.06] text-fail',
        )}
      >
        {allPass ? (
          <>
            All statutory checks pass.
            {tight !== '—' ? (
              <span className="text-ink"> Tightest: {tight.replace(/ · (\d+%)$/, ' ($1)')}.</span>
            ) : null}
          </>
        ) : (
          <span className="font-medium">
            {failHeadline(check, unit)}
            {fails.length > 1 ? ` · ${fails.length} rules breached` : ''}
          </span>
        )}
      </div>

      {check.mismatches.length > 0 ? (
        <div className="mb-2.5">
          <MismatchBanner mismatches={check.mismatches} />
        </div>
      ) : null}

      <div className="divide-y divide-hairline/70">
        {key.map(({ row, def }) => (
          <CheckLine
            key={def.id}
            row={row}
            def={def}
            focused={focusRule === def.id}
            onFocus={() => setFocusRule(focusRule === def.id ? null : def.id)}
          />
        ))}
      </div>

      <MoreDetails className="mt-2" label={`Show all ${check.total} checks`}>
        <div className="divide-y divide-hairline/70">
          {allSorted.map(({ row, def }) => (
            <CheckLine
              key={def.id}
              row={row}
              def={def}
              focused={focusRule === def.id}
              onFocus={() => setFocusRule(focusRule === def.id ? null : def.id)}
            />
          ))}
        </div>
      </MoreDetails>
    </section>
  );
}

function FarSplit({ schedule }: { schedule: AreaSchedule }) {
  const unit = useApp((s) => s.settings.areaUnit);
  const segments = gfaSplit(schedule);
  return (
    <div className="space-y-2">
      <div className="flex h-2 overflow-hidden rounded-full bg-paper">
        {segments.map((segment) => (
          <div
            key={segment.use}
            title={`${segment.label} ${formatArea(segment.m2, unit)}`}
            style={{ width: `${segment.share}%`, backgroundColor: SPLIT_COLOR[segment.use] ?? '#D9D2C5' }}
          />
        ))}
      </div>
      <div className="space-y-1">
        {segments.map((segment) => (
          <div key={segment.use} className="flex items-center gap-2 text-[10.5px]">
            <span
              aria-hidden="true"
              className="h-2 w-2 shrink-0 rounded-[2px]"
              style={{ backgroundColor: SPLIT_COLOR[segment.use] ?? '#D9D2C5' }}
            />
            <span className="text-ink-2">{segment.label}</span>
            <span className="num ml-auto text-ink">{formatArea(segment.m2, unit)}</span>
            <span className="num w-8 text-right text-ink-2">{formatPercent(segment.share, 0)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function AreaScheduleView({ schedule, plotAreaM2 }: { schedule: AreaSchedule; plotAreaM2: number }) {
  const unit = useApp((s) => s.settings.areaUnit);
  const lines = scheduleLines(schedule, plotAreaM2, unit);
  return (
    <div className="mt-3 space-y-1 border-t border-hairline/70 pt-3">
      {lines.map((line) => (
        <div key={line.label} className="flex items-baseline justify-between gap-2 py-0.5 text-[10.5px]">
          <span className={line.label.startsWith('·') ? 'pl-2 text-ink-2' : 'text-ink'}>{line.label}</span>
          <span className="num text-right text-ink">
            {line.value}
            {line.detail ? <span className="ml-1 text-[9.5px] text-ink-2">{line.detail}</span> : null}
          </span>
        </div>
      ))}
      <p className="pt-1.5 text-[9.5px] leading-snug text-ink-2">
        Rain tank {formatVolume(schedule.rainTankM3)} for current bonus setting.
      </p>
    </div>
  );
}

export function CompareTable({ concepts, onPick }: { concepts: Concept[]; onPick?: () => void }) {
  const result = useApp((s) => s.result)!;
  const checks = useApp((s) => s.checks);
  const unit = useApp((s) => s.settings.areaUnit);
  const efficiencyPct = useApp((s) => s.settings.efficiencyPct);
  const buildingType = useApp((s) => s.buildingType);
  const setSettings = useApp((s) => s.setSettings);
  const selectedId = useApp((s) => s.selectedConcept);
  const selectConcept = useApp((s) => s.selectConcept);
  const ok = (c: Concept) => c.status === 'ok' && c.schedule;

  const row = (label: string, render: (c: Concept, check: CheckResult | null) => React.ReactNode, strong = false) => (
    <tr className="border-t border-hairline/80">
      <th scope="row" className="py-2 pr-3 text-left align-top text-[11px] font-normal text-ink-2">
        {label}
      </th>
      {concepts.map((concept) => (
        <td
          key={concept.id}
          className={cn(
            'num py-2 pl-3 text-right align-top text-[11.5px] text-ink',
            strong && 'font-medium',
            concept.id === selectedId && 'bg-paper/65',
          )}
        >
          {ok(concept) ? render(concept, checkFor(checks, concept.id)) : '—'}
        </td>
      ))}
    </tr>
  );

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-2">
        <span className="num text-ink">
          Plot {formatArea(result.plotAreaM2, 'm2')} · {formatRaiNganWah(result.plotAreaM2)}
        </span>
        <label className="flex items-center gap-1.5">
          <span>Net saleable efficiency</span>
          <input
            type="number"
            min={40}
            max={95}
            step={1}
            value={efficiencyPct}
            onChange={(e) => {
              const v = Number(e.target.value);
              if (Number.isFinite(v) && v >= 40 && v <= 95) setSettings({ efficiencyPct: v });
            }}
            aria-label={`Net saleable efficiency for ${buildingType}, percent`}
            className="num sl-focus h-7 w-12 rounded-[5px] border border-hairline bg-panel px-1.5 text-right text-[11px] text-ink"
          />
          <span>%</span>
        </label>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[460px] border-collapse">
          <thead>
            <tr>
              <th scope="col" className="w-[26%] pb-2 text-left text-[10px] font-normal text-ink-2" />
              {concepts.map((concept) => (
                <th
                  key={concept.id}
                  scope="col"
                  className={cn(
                    'pb-2 pl-3 text-right align-bottom text-[12px] font-semibold text-ink',
                    concept.id === selectedId && 'bg-paper/65',
                  )}
                >
                  <button
                    type="button"
                    onClick={() => {
                      selectConcept(concept.id);
                      onPick?.();
                    }}
                    className="sl-focus rounded-[4px] px-1 py-0.5 text-right hover:underline"
                  >
                    {shortConceptName(concept.name)}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {row('Floor area (GFA)', (c) => formatArea(c.schedule!.gfaTotal, unit), true)}
            {row('Net saleable', (c) => formatArea(c.schedule!.netM2, unit), true)}
            {row('Units / keys', (c) => formatUnits(c.schedule!.units, c.schedule!.unitsLabel))}
            {row('Height · storeys', (c) => `${formatLength(c.schedule!.heightM)} · ${formatNumber(c.schedule!.floors)} fl`)}
            {row('FAR used', (c) => `${formatFar(c.schedule!.far)} / ${formatFar(result.farCap.total / Math.max(result.plotAreaM2, 1))}`)}
            {row('Parking', (c) => `${formatNumber(c.schedule!.parkingProvided)} / ${formatNumber(c.schedule!.parkingRequired)} req.`)}
            {row('Regulatory path', (c, check) => {
              const hr = c.design?.buildings.some((b) => b.regime === 'highrise');
              const eia = check?.rows.find((r) => r.ruleId === 'eia');
              const needs = !!eia && /EIA item/.test(eia.text);
              return (
                <span className="font-sans text-[10.5px]">
                  <span className="block text-ink">{hr ? 'High-rise (MR 33)' : 'Ordinary (< 23 m)'}</span>
                  <span className="block text-ink-2">{eia ? (needs ? 'EIA required' : 'No EIA trigger') : '—'}</span>
                </span>
              );
            })}
            {row('Best for', (c) => <span className="font-sans text-[10.5px] text-ink-2">{BEST_FOR[c.id] ?? '—'}</span>)}
            {row('Tightest rule', (c, check) => <span className="font-sans text-[10.5px] text-ink-2">{tightestCheck(check, c)}</span>)}
            {row(
              'Independent check',
              (_c, check) =>
                check ? (
                  <span className={check.pass === check.total ? 'text-pass' : 'text-fail'}>
                    {check.pass === check.total ? '✓' : '✗'} {check.pass}/{check.total}
                  </span>
                ) : (
                  '—'
                ),
              true,
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** Clean centered overlay opened by the "Compare" button in the bottom Concept Switcher strip. */
export function CompareOverlay() {
  const open = useApp((s) => s.compareOpen);
  const setOpen = useApp((s) => s.setCompareOpen);
  const result = useApp((s) => s.result);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, setOpen]);

  if (!open || !result?.concepts) return null;
  const fitted = result.concepts.filter((c) => c.status === 'ok' && c.schedule);
  if (fitted.length === 0) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-ink/20 backdrop-blur-[2px]"
        aria-hidden="true"
        onClick={() => setOpen(false)}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Compare concept designs"
        className="relative z-10 max-h-[85vh] w-full max-w-[760px] overflow-hidden rounded-[12px] border border-hairline bg-panel shadow-[0_20px_60px_rgba(28,25,23,0.18)]"
      >
        <div className="flex items-center justify-between border-b border-hairline px-5 py-3.5">
          <div>
            <h2 className="text-[14px] font-semibold text-ink">Compare strategies</h2>
            <p className="text-[11px] text-ink-2">
              {fitted.length} fitted Bangkok strategies, independently checked against every statute.
            </p>
          </div>
          <button
            type="button"
            aria-label="Close comparison"
            onClick={() => setOpen(false)}
            className="sl-focus flex h-8 w-8 items-center justify-center rounded-[6px] text-[16px] text-ink-2 hover:bg-paper hover:text-ink"
          >
            ×
          </button>
        </div>
        <div className="sl-scroll max-h-[calc(85vh-68px)] overflow-y-auto px-5 py-4">
          <CompareTable concepts={fitted} onPick={() => setOpen(false)} />
        </div>
      </div>
    </div>
  );
}

/**
 * One line on what stops this design growing, read from the solve (never a new rule):
 * no frontage / a road under 10 m keeps it ordinary (< 23 m); otherwise FAR, the 30,000 m²
 * high-rise cap on a road under 18 m, or the 2:1 plane and setbacks.
 */
export function bindingLimit(result: EngineResult, c: Concept): string {
  const s = c.schedule!;
  const fl = s.floors;
  if (c.name.startsWith('Compact')) return 'Compact plate · < 12 m width';
  if (!result.envelopes.highrise.allowed) {
    if (!result.roadEdges.length) return `Capped at ${fl} fl · No road frontage`;
    const widest = Math.max(...result.roadEdges.map((e) => e.widthUsed));
    if (widest < 10) return `Capped at ${fl} fl · Road < 10 m`;
    return `Capped at ${fl} fl · 23 m ordinary-building limit`;
  }
  if (s.gfaTotal >= result.farCap.total * 0.995) return `Capped at FAR ${formatFar(s.far)}×`;
  if (result.notices.some((n) => n.code === 'highrise.capped') && s.gfaTotal >= 29_500) return 'Capped at 30,000 m² · Road < 18 m';
  if (!c.design?.buildings.some((b) => b.regime === 'highrise')) return `${fl} fl · Ordinary-building strategy (< 23 m)`;
  return `Capped at ${fl} fl · 2:1 setback plane`;
}

/** Plot area, road edges and any one-click recovery for this plot. */
function PlotInputs() {
  const result = useApp((s) => s.result);
  const unit = useApp((s) => s.settings.areaUnit);
  const connectRoad = useApp((s) => s.connectRoad);
  const expandBuildingLot = useApp((s) => s.expandBuildingLot);
  const rec = useRecovery();
  if (!result) return null;
  const btn =
    'sl-focus inline-flex h-[28px] items-center rounded-[5px] border border-ink/75 bg-panel px-2.5 text-[11px] font-medium text-ink transition-colors hover:bg-ink hover:text-panel';
  return (
    <section data-testid="plot-inputs" className="mt-4 border-t border-hairline/80 pt-3">
      <div className="flex items-baseline justify-between">
        <span className="text-[11px] font-medium text-ink">Plot &amp; road inputs</span>
        <span className="num text-[11px] text-ink-2">{formatArea(result.plotAreaM2, unit)}</span>
      </div>
      <RoadChips />
      {rec.hug || rec.connect || rec.alley ? (
        <div className="mt-2.5 space-y-1.5">
          {rec.hug ? (
            <div className="rounded-[6px] bg-flag/[0.06] px-2.5 py-2 text-[10.5px] leading-snug text-flag">
              You outlined a building footprint (~{Math.round(rec.hug.footprintM2).toLocaleString('en-US')} m²) — real parcels include yard &amp; setbacks.
              <div className="mt-1.5">
                <button type="button" onClick={() => expandBuildingLot(5)} className={btn}>Expand to parcel (+5 m)</button>
              </div>
            </div>
          ) : null}
          {rec.connect ? (
            <button type="button" onClick={() => connectRoad(rec.connect!)} className={btn}>{roadBtn('Connect', rec.connect)}</button>
          ) : null}
          {rec.alley ? (
            <button type="button" onClick={() => connectRoad(rec.alley!.conn)} className={btn}>{roadBtn('Front on', rec.alley.conn)}</button>
          ) : null}
          <p className="text-[9.5px] leading-snug text-ink-2">
            Each action edits the plot or its road tags visibly; the full solve and the independent check then run as usual.
          </p>
        </div>
      ) : null}
    </section>
  );
}

function MetricCell({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-[7px] border border-hairline/80 bg-paper/45 px-2.5 py-2">
      <div className="text-[10px] text-ink-2">{label}</div>
      <div className="num mt-0.5 text-[14px] font-semibold leading-tight text-ink">{value}</div>
      {sub ? <div className="num mt-0.5 truncate text-[10px] text-ink-2">{sub}</div> : null}
    </div>
  );
}

export function ConceptsPanel() {
  const result = useApp((s) => s.result)!;
  const selectedId = useApp((s) => s.selectedConcept);
  const selectConcept = useApp((s) => s.selectConcept);
  const checks = useApp((s) => s.checks);
  const unit = useApp((s) => s.settings.areaUnit);
  const sectionOpen = useApp((s) => s.sectionOpen);
  const setSectionOpen = useApp((s) => s.setSectionOpen);
  const concepts = result.concepts;
  const live = useLiveCheck(selectedId ?? 'tower');
  const [tab, setTab] = useState<'details' | 'rules'>('details');

  if (!concepts) {
    return <EmptyHint>Concept designs are still solving in the background.</EmptyHint>;
  }

  const fitted = concepts.filter((c) => c.status === 'ok' && c.schedule);
  const unfit = concepts.filter((c) => !(c.status === 'ok' && c.schedule));
  const selected = (selectedId ? fitted.find((c) => c.id === selectedId) : null) ?? fitted[0] ?? null;

  if (!selected || !selected.schedule) {
    return (
      <div>
        <NothingBuildableCard />
        <BuildingFootprintNotice />
        <EmptyHint>No standard strategy fits this plot shape and road width. Adjust the plot or inspect Allowed Envelope.</EmptyHint>
        {unfit.length > 0 ? (
          <div className="mt-2 divide-y divide-hairline/70">
            {unfit.map((c) => (
              <div key={c.id} className="py-2">
                <div className="text-[11.5px] font-medium text-ink">{displayConceptName(c.name)}</div>
                <div className="mt-0.5 text-[10.5px] text-ink-2">{plain(c.reason ?? 'Does not fit on this plot.')}</div>
              </div>
            ))}
          </div>
        ) : null}
        <UnitsAssumptionsFooter />
      </div>
    );
  }

  const activeConcept = live?.concept ?? selected;
  const schedule = activeConcept.schedule!;
  const selectedCheck = live?.check ?? checkFor(checks, selected.id);
  const regime = activeConcept.design?.buildings.some((b) => b.regime === 'highrise') ? 'High-rise' : 'Ordinary';

  return (
    <div>
      <BuildingFootprintNotice />

      {/* Mobile strategy picker fallback (desktop uses floating bottom strip) */}
      <div className="mb-3 flex gap-1.5 overflow-x-auto pb-1 lg:hidden">
        {fitted.map((c) => (
          <button
            key={c.id}
            type="button"
            aria-pressed={c.id === selected.id}
            onClick={() => selectConcept(c.id)}
            className={cn(
              'sl-focus shrink-0 rounded-full border px-3 py-1 text-[11px]',
              c.id === selected.id ? 'border-ink bg-ink font-medium text-panel' : 'border-hairline bg-panel text-ink-2',
            )}
          >
            {shortConceptName(c.name)}
          </button>
        ))}
      </div>

      {/* Selected Strategy Header + 2x2 Metric Grid */}
      <section className="pb-4">
        <div className="flex items-baseline justify-end gap-2">
          <span className="text-[10.5px] text-ink-2">{regime}</span>
        </div>

        <h2 className="mt-1 text-[18px] font-semibold leading-tight tracking-[-0.015em] text-ink">
          {displayConceptName(selected.name)}
        </h2>
        <p className="mt-1 text-[11.5px] leading-snug text-ink-2">{conceptTagline(activeConcept)}</p>
        {(() => {
          const note = shophouseOpenNote(activeConcept, result.plotAreaM2);
          return note ? (
            <p data-testid="shophouse-note" className="mt-1.5 rounded-[5px] bg-paper/70 px-2 py-1.5 text-[10.5px] leading-snug text-ink-2">
              {note.full}
            </p>
          ) : null;
        })()}

        <p data-testid="binding-limit" className="mt-2 text-[11px] font-medium leading-snug text-ink">
          {bindingLimit(result, activeConcept)}
        </p>

        <div className="mt-3 grid grid-cols-3 gap-2">
          <MetricCell label="GFA" value={formatArea(schedule.gfaTotal, unit)} sub={`Net ${formatArea(schedule.netM2, unit)}`} />
          <MetricCell label="Height" value={formatLength(schedule.heightM)} />
          <MetricCell label="Floors" value={formatNumber(schedule.floors)} sub="storeys" />
          <MetricCell label="FAR" value={formatFar(schedule.far)} sub={`cap ${formatFar(result.farCap.total / Math.max(1, result.plotAreaM2))}`} />
          <MetricCell
            label="OSR"
            value={`${formatNumber(schedule.gfaTotal > 0 ? (schedule.openSpaceM2 / schedule.gfaTotal) * 100 : 0, 1)}%`}
            sub="open ÷ GFA"
          />
          <MetricCell label="Units / Keys" value={formatUnits(schedule.units, schedule.unitsLabel)} />
        </div>
      </section>

      <div role="tablist" aria-label="Inspector section" className="mb-3 flex w-full rounded-[6px] border border-hairline bg-paper/70 p-[2px]">
        {(['details', 'rules'] as const).map((t) => {
          const active = tab === t;
          return (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={active}
              data-testid={`tab-${t}`}
              onClick={() => setTab(t)}
              className={cn(
                'sl-focus inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-[4px] px-2.5 text-[11px] transition-colors lg:min-h-[26px]',
                active ? 'bg-panel font-medium text-ink shadow-[0_1px_2px_rgba(28,25,23,0.08)]' : 'text-ink-2 hover:text-ink',
              )}
            >
              {t === 'details' ? (
                'Details'
              ) : (
                <>
                  {selectedCheck ? (
                    <span
                      aria-hidden="true"
                      className={cn('h-1.5 w-1.5 rounded-full', selectedCheck.pass === selectedCheck.total ? 'bg-pass' : 'bg-fail')}
                    />
                  ) : null}
                  <span className="num">Rules{selectedCheck ? ` · ${selectedCheck.pass}/${selectedCheck.total}` : ''}</span>
                </>
              )}
            </button>
          );
        })}
      </div>

      {tab === 'details' ? (
        <div data-testid="concept-tab-details">
          <Accordion label="Floor area split & schedule" defaultOpen>
            <FarSplit schedule={schedule} />
            <AreaScheduleView schedule={schedule} plotAreaM2={result.plotAreaM2} />
          </Accordion>

          <Accordion label="Section cut" meta="A–A′" open={sectionOpen} onToggle={setSectionOpen}>
            <Section />
          </Accordion>

          <TunerAccordion key={selected.id} conceptId={selected.id} />

          <UnitsAssumptionsFooter label="Legal interpretations & assumptions" parts={['interp', 'units']} />

          <PlotInputs />

          {unfit.length > 0 ? (
            <Accordion label={`Other strategies (${unfit.length} don't fit)`}>
              <div className="divide-y divide-hairline/70">
                {unfit.map((c) => (
                  <div key={c.id} className="py-2 first:pt-0">
                    <div className="text-[11px] font-medium text-ink">{displayConceptName(c.name)}</div>
                    <div className="mt-0.5 text-[10px] leading-snug text-ink-2">
                      {plain(c.reason ?? 'Could not fit a legal building on this plot.')}
                    </div>
                  </div>
                ))}
              </div>
            </Accordion>
          ) : null}
        </div>
      ) : (
        <div data-testid="concept-tab-rules">
          {selectedCheck ? (
            <Checklist check={selectedCheck} concept={activeConcept} />
          ) : (
            <EmptyHint>Running independent compliance check…</EmptyHint>
          )}
          <UnitsAssumptionsFooter defaultOpen label="Rainwater FAR bonus" parts={['rain']} testId="rain-bonus" />
        </div>
      )}
    </div>
  );
}
