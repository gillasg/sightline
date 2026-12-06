import { useState } from 'react';
import { TUNE_FLOORS_OVER, TUNE_SLIM_MAX, TUNE_SLIM_MIN, type AreaSchedule, type CheckResult, type Concept, type Mismatch } from '../../contracts/engine';
import { useApp } from '../../app/store';
import { Section } from '../../app/Section';
import { RULE_BY_ID } from '../../law/rules';
import { buildChecklist } from '../registry';
import { cn } from '../cn';
import {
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
import { EmptyHint, ModeHeader, MoreDetails, SectionTitle } from '../components/Primitives';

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

/** Who each scheme suits, in a few words (a trade-off, not a recommendation). */
const BEST_FOR: Partial<Record<Concept['id'], string>> = {
  tower: 'Maximum sellable area',
  'tower-slim': 'Views, daylight and a premium per m²',
  'lowrise-block': 'A simpler ordinary-building path',
  'lowrise-cluster': 'Phased build, shared open ground',
  courtyard: 'Quiet, daylit units around a garden',
  'shophouse-row': 'Small owner-occupiers, street retail',
  'retail-block': 'One large retail floor plate',
};

/** One plain-English line on what each scheme is, architecturally. */
export function conceptTagline(c: Concept): string {
  const sch = c.schedule;
  const fl = sch ? sch.floors : 0;
  const n = c.design?.buildings.length ?? 0;
  switch (c.id) {
    case 'tower':
      return 'Most floor area: a tower stepped back under the 2:1 plane, parking in the podium';
    case 'tower-slim':
      return 'Smaller floors, more height and daylight, a garden on the podium roof';
    case 'lowrise-block':
      return `One ${fl}-floor block under 23 m · ordinary-building rules, no high-rise fire code`;
    case 'lowrise-cluster':
      return `${n} low ${fl}-floor blocks around shared open ground · each stays an ordinary building`;
    case 'courtyard':
      return /L-shaped/.test(c.reason ?? '') ? `${fl}-floor L-block around a corner garden` : `${fl}-floor U-block around a central garden`;
    case 'shophouse-row':
      return `${sch?.units ?? ''} shophouses on 4 m bays · shop below, living above`;
    case 'retail-block':
      return `Single ${fl}-floor retail block`;
    default:
      return '';
  }
}

/** The tuned check for a concept while the live tuner has changed it, else null. */
function useLiveCheck(id: Concept['id']): { check: CheckResult; concept: Concept } | null {
  const tuned = useApp((s) => s.tuned);
  return tuned && tuned.out.changed && tuned.out.concept.id === id ? { check: tuned.check, concept: tuned.out.concept } : null;
}

function ConceptRow({ concept, selected }: { concept: Concept; selected: boolean }) {
  const checks = useApp((s) => s.checks);
  const unit = useApp((s) => s.settings.areaUnit);
  const selectConcept = useApp((s) => s.selectConcept);
  const live = useLiveCheck(concept.id);
  const check = live?.check ?? checkFor(checks, concept.id);
  const schedule = (live?.concept ?? concept).schedule!;
  const allPass = check ? check.pass === check.total : false;

  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={() => selectConcept(selected ? null : concept.id)}
      className={cn(
        'sl-focus block w-full rounded-[2px] border border-l-[3px] px-2.5 py-1.5 text-left transition-colors',
        selected ? 'border-ink border-l-wood bg-paper' : 'border-hairline border-l-transparent bg-panel hover:bg-card/40',
      )}
    >
      <div className="flex items-center gap-2">
        <span className="min-w-0 flex-1 truncate text-[12px] font-medium leading-snug text-ink">{concept.name}</span>
        <span
          className={cn(
            'num shrink-0 rounded-[2px] border px-1 text-[9px] leading-[15px]',
            // a pass is the quiet default; bold brick is kept for a real (live) failure
            !check ? 'border-hairline text-ink-2' : allPass ? 'border-hairline text-ink-2/80' : 'border-fail bg-fail font-medium text-panel',
          )}
          data-testid={`badge-${concept.id}`}
        >
          {check ? `${allPass ? '✓' : '✗'} ${check.pass}/${check.total}` : 'checking'}
        </span>
      </div>
      <div className="num mt-0.5 truncate text-[11px] leading-snug text-ink">
        {formatArea(schedule.gfaTotal, unit)} · {formatNumber(schedule.floors)} fl · {formatNumber(schedule.units)} {schedule.unitsLabel}
        <span className="text-ink-2"> · {formatLength(schedule.heightM)}</span>
      </div>
      <div className="mt-0.5 truncate text-[10px] leading-snug text-ink-2">{conceptTagline(concept)}</div>
    </button>
  );
}

function MismatchBanner({ mismatches }: { mismatches: Mismatch[] }) {
  const unit = useApp((s) => s.settings.areaUnit);
  const fields = mismatches.map((m) => (m.field === 'heightM' ? 'height' : m.field === 'openSpaceM2' ? 'open space' : m.field === 'parkingProvided' ? 'parking' : 'GFA'));
  const format = (field: Mismatch['field'], value: number) => {
    if (field === 'heightM') return formatLength(value);
    if (field === 'parkingProvided') return `${formatNumber(value)} spaces`;
    return formatArea(value, unit);
  };
  return (
    <div className="relative overflow-hidden rounded-[2px] border border-fail/50 bg-fail/5 px-2 py-1.5">
      <span aria-hidden="true" className="hatch-fail absolute inset-y-0 left-0 w-1.5 opacity-80" />
      <p className="text-[10px] font-medium leading-snug text-fail">
        Recipe and checker disagree on {fields.join(', ')}.
      </p>
      {mismatches.map((m) => (
        <p key={m.field} className="num mt-0.5 text-[9px] leading-snug text-ink-2">
          {m.field === 'heightM' ? 'Height' : m.field === 'openSpaceM2' ? 'Open space' : m.field === 'parkingProvided' ? 'Parking' : 'GFA'}: recipe {format(m.field, m.recipe)} · checker {format(m.field, m.checker)}
        </p>
      ))}
    </div>
  );
}

/** How close a passing check is to its limit (1 = at the limit); null for met-or-not checks. */
function utilisation(r: CheckResult['rows'][number]): number | null {
  if (r.status !== 'pass' || r.measured === null || r.limit === null || r.limit <= 0 || r.measured <= 0) return null;
  if ((r.unit === '%' && r.limit === 100) || r.unit === 'count') return null;
  if (r.ruleId === 'floor-height' || r.ruleId === 'plate-width') return null;
  const u = r.op === '<=' || r.op === '<' ? r.measured / r.limit : r.op === '>=' || r.op === '>' ? r.limit / r.measured : 0;
  return u > 0 ? Math.min(u, 1) : null;
}

function CheckLine({ row, def, onFocus, focused }: { row: CheckResult['rows'][number]; def: (typeof RULE_BY_ID)[keyof typeof RULE_BY_ID]; onFocus?: () => void; focused?: boolean }) {
  const unit = useApp((s) => s.settings.areaUnit);
  const fail = row.status === 'fail';
  const cmp = formatCheckComparison(row, unit);
  const body = (
    <div className="flex items-center gap-1.5">
      <span
        aria-hidden="true"
        className={cn(
          'flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-[2px] border text-[8px] leading-none',
          row.status === 'pass' && 'border-pass/50 text-pass',
          fail && 'border-fail/60 bg-fail/10 text-fail',
          (row.status === 'info' || row.status === 'na') && 'border-hairline text-ink-2',
        )}
      >
        {row.status === 'pass' ? '✓' : fail ? '✗' : row.status === 'info' ? 'i' : '–'}
      </span>
      <span className={cn('min-w-0 truncate text-[11px] leading-snug', fail ? 'font-medium text-fail' : 'text-ink')}>{def.title}</span>
      {cmp ? <span className="num ml-auto shrink-0 text-[10px] text-ink-2">{cmp}</span> : <span className="ml-auto" />}
      <span className="shrink-0 text-[9px] text-ink-2/80">{def.clauses[0]?.short}</span>
    </div>
  );
  return (
    <div title={plain(row.text)}>
      {fail && onFocus ? (
        <button type="button" onClick={onFocus} aria-pressed={focused} className={cn('sl-focus block w-full rounded-[2px] px-1.5 py-1 text-left', focused ? 'bg-fail/10' : 'hover:bg-fail/5')}>
          {body}
          <p className="mt-0.5 pl-5 text-[10px] leading-snug text-fail/90">{plain(row.text)}</p>
        </button>
      ) : (
        <div className="px-1.5 py-1">{body}</div>
      )}
    </div>
  );
}

/** How far a failing check is past its limit, in its own unit ("exceeded by +3.2 m"). */
export function overrun(r: CheckResult['rows'][number], unit: Parameters<typeof formatArea>[1]): { text: string; severity: number } | null {
  if (r.status !== 'fail' || r.measured === null || r.limit === null) return null;
  const over = r.op === '<=' || r.op === '<';
  const d = over ? r.measured - r.limit : r.limit - r.measured;
  if (!(d > 0)) return null;
  const amount =
    r.unit === 'm' ? formatLength(d) : r.unit === 'm2' ? formatArea(d, unit) : r.unit === '%' ? `${formatNumber(d, 1)} pts` : r.unit === 'ratio' ? formatNumber(d, 2) : `${formatNumber(Math.ceil(d))}${r.unit === 'spaces' ? ' spaces' : ''}`;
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

/**
 * Live concept tuner (progressive disclosure: closed by default). Every slider move re-stacks
 * the massing in the worker and the independent checker measures it; failing floors turn brick
 * red in 3D and the header names the tightest overrun. "Snap to legal" restores the generated,
 * fully passing scheme.
 */
function Tuner({ conceptId }: { conceptId: Concept['id'] }) {
  const result = useApp((s) => s.result);
  const tune = useApp((s) => s.tune);
  const tuned = useApp((s) => s.tuned);
  const requestTune = useApp((s) => s.requestTune);
  const [open, setOpen] = useState(false);
  const generated = result?.concepts?.find((c) => c.id === conceptId && c.status === 'ok') ?? null;
  const out = tuned && tuned.out.concept.id === conceptId ? tuned.out : null;
  if (!generated?.schedule) return null;
  // the tuner counts floors above the podium; show whole-building storeys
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
    <details
      className="group mb-1.5"
      open={open}
      onToggle={(e) => {
        const o = e.currentTarget.open;
        setOpen(o);
        if (o && !out) requestTune(null);
      }}
    >
      <summary className="sl-focus flex min-h-[44px] cursor-pointer list-none items-center gap-1.5 text-[10px] text-ink-2 hover:text-ink lg:min-h-[24px] [&::-webkit-details-marker]:hidden">
        <span aria-hidden="true" className="inline-block w-2 text-[9px] transition-transform group-open:rotate-90">›</span>
        <span className="underline decoration-hairline underline-offset-2">Tune massing</span>
        {out?.changed ? <span className="ml-auto text-[9px] text-ink-2">tuned · checked in {Math.max(1, Math.round(tuned!.ms))} ms</span> : null}
      </summary>
      {out ? (
        <div className="mt-1.5 space-y-2.5 rounded-[2px] border border-hairline px-2.5 py-2">
          <label className="block">
            <span className="flex items-baseline justify-between text-[10px] text-ink">
              <span>Storeys</span>
              <span className={cn('num', over > 0 && 'font-medium text-fail')}>
                {podium + floors}
                <span className="font-normal text-ink-2"> · legal ≤ {podium + out.legalFloors}</span>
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
              className="sl-range mt-1 w-full accent-ink"
            />
          </label>
          {out.base.slimmable ? (
            <label className="block">
              <span className="flex items-baseline justify-between text-[10px] text-ink">
                <span>Tower slimness</span>
                <span className="num text-ink-2">{slim}% of the full plate</span>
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
                className="sl-range mt-1 w-full accent-ink"
              />
            </label>
          ) : null}
          <p className="text-[10px] leading-snug text-ink-2">
            Envelope allows up to <span className="num text-ink">{podium + out.legalFloors}</span> storeys at this slimness.
            {failing ? ' Floors in brick red break a rule.' : ''}
          </p>
          {out.changed ? (
            <button
              type="button"
              onClick={() => requestTune(null)}
              data-testid="snap-legal"
              className={cn(
                'sl-focus inline-flex min-h-[40px] items-center rounded-[2px] border px-2.5 text-[10px] lg:min-h-[26px]',
                failing ? 'border-fail bg-panel font-medium text-fail hover:bg-fail/5' : 'border-hairline bg-panel text-ink hover:bg-card/40',
              )}
            >
              Snap to legal
            </button>
          ) : null}
        </div>
      ) : open ? (
        <p className="mt-1 text-[10px] text-ink-2">Measuring the envelope…</p>
      ) : null}
    </details>
  );
}

function Checklist({ check, concept, live = false }: { check: CheckResult; concept: Concept; live?: boolean }) {
  const focusRule = useApp((s) => s.focusRule);
  const setFocusRule = useApp((s) => s.setFocusRule);
  const unit = useApp((s) => s.settings.areaUnit);
  const rows = buildChecklist(check.rows);
  const allSorted = [...rows.filter((r) => r.row.status === 'fail'), ...rows.filter((r) => r.row.status !== 'fail')];
  const fails = rows.filter((r) => r.row.status === 'fail');
  const allPass = fails.length === 0 && check.pass === check.total;
  // the key checks: failures first, then the passing checks closest to their limits
  const ranked = rows
    .filter((r) => r.row.status === 'pass')
    .map((r) => ({ r, u: utilisation(r.row) }))
    .filter((x) => x.u !== null)
    .sort((a, b) => (b.u ?? 0) - (a.u ?? 0))
    .map((x) => x.r);
  const key = [...fails, ...ranked].slice(0, Math.max(4, fails.length));
  const tight = tightestCheck(check, concept);

  return (
    <section>
      <SectionTitle hint={live ? `${concept.name} · tuned` : concept.name}>Compliance check</SectionTitle>
      <div
        data-testid="compliance-header"
        className={cn(
          'mb-1.5 rounded-[2px] border px-2 py-1.5 text-[11px] leading-snug',
          allPass ? 'border-pass/40 bg-pass-tint/30 text-ink' : 'border-fail bg-fail/10 text-fail',
        )}
      >
        {allPass ? (
          <>
            <span className="font-medium text-pass">✓ {check.pass}/{check.total} pass</span>
            {tight !== '—' ? <span className="text-ink-2"> · Tightest: {tight.replace(/ · (\d+%)$/, ' ($1)')}</span> : null}
          </>
        ) : (
          <span className="font-medium">
            ✗ {check.pass}/{check.total} · {failHeadline(check, unit)}
            {fails.length > 1 ? <span className="font-normal"> · {fails.length} checks fail</span> : null}
          </span>
        )}
      </div>
      <Tuner key={concept.id} conceptId={concept.id} />
      {check.mismatches.length ? <div className="mb-1.5"><MismatchBanner mismatches={check.mismatches} /></div> : null}
      <div className="divide-y divide-hairline/70 rounded-[2px] border border-hairline">
        {key.map(({ row, def }) => (
          <CheckLine key={def.id} row={row} def={def} focused={focusRule === def.id} onFocus={() => setFocusRule(focusRule === def.id ? null : def.id)} />
        ))}
      </div>
      <MoreDetails className="mt-1" label={`Show all ${check.total} checks`}>
        <div className="divide-y divide-hairline/70 rounded-[2px] border border-hairline">
          {allSorted.map(({ row, def }) => (
            <CheckLine key={def.id} row={row} def={def} focused={focusRule === def.id} onFocus={() => setFocusRule(focusRule === def.id ? null : def.id)} />
          ))}
        </div>
        <p className="text-[9px] leading-snug text-ink-2">Checker measurements from the final geometry, never the recipe&apos;s claims. Thai clause text is in § Rules.</p>
      </MoreDetails>
    </section>
  );
}

function FarSplit({ schedule }: { schedule: AreaSchedule }) {
  const unit = useApp((s) => s.settings.areaUnit);
  const segments = gfaSplit(schedule);
  return (
    <section>
      <SectionTitle hint={formatArea(schedule.gfaTotal, unit)}>GFA split</SectionTitle>
      <div className="flex h-2.5 overflow-hidden rounded-[1px] border border-hairline">
        {segments.map((segment) => (
          <div
            key={segment.use}
            title={`${segment.label} ${formatArea(segment.m2, unit)}`}
            style={{ width: `${segment.share}%`, backgroundColor: SPLIT_COLOR[segment.use] ?? '#D9D2C5' }}
          />
        ))}
      </div>
      <div className="mt-1.5 space-y-0.5">
        {segments.map((segment) => (
          <div key={segment.use} className="flex items-center gap-1.5">
            <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-[1px] border border-ink/10" style={{ backgroundColor: SPLIT_COLOR[segment.use] ?? '#D9D2C5' }} />
            <span className="text-[9px] text-ink-2">{segment.label}</span>
            <span className="num ml-auto text-[9px] text-ink">{formatArea(segment.m2, unit)}</span>
            <span className="num w-8 text-right text-[9px] text-ink-2">{formatPercent(segment.share, 0)}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

function AreaScheduleView({ schedule, plotAreaM2 }: { schedule: AreaSchedule; plotAreaM2: number }) {
  const unit = useApp((s) => s.settings.areaUnit);
  const lines = scheduleLines(schedule, plotAreaM2, unit);
  return (
    <section>
      <SectionTitle hint="per concept">Area schedule</SectionTitle>
      <div className="divide-y divide-hairline border-y border-hairline">
        {lines.map((line) => (
          <div key={line.label} className="flex items-baseline justify-between gap-2 py-1">
            <span className={cn('text-[10px] leading-tight', line.label.startsWith('·') ? 'pl-2 text-ink-2' : 'text-ink')}>
              {line.label}
            </span>
            <span className="num text-right text-[10px] text-ink">
              {line.value}
              {line.detail ? <span className="ml-1 text-[8px] text-ink-2">{line.detail}</span> : null}
            </span>
          </div>
        ))}
      </div>
      <p className="mt-1.5 text-[9px] leading-snug text-ink-2">
        Rain tank {formatVolume(schedule.rainTankM3)} for the chosen bonus. Open space and permeable areas use the current unit.
      </p>
    </section>
  );
}

/** The passing check closest to its limit: what actually stops the concept growing. */
export function tightestCheck(check: CheckResult | null, concept?: Concept): string {
  if (!check) return '—';
  let best: { u: number; id: CheckResult['rows'][number]['ruleId'] | 'ordinary' } | null = null;
  // an ordinary-regime design is held under 23 m and under 10,000 m² (MR 33 ข้อ 1)
  const sch = concept?.schedule;
  if (sch && concept?.design?.buildings[0]?.regime === 'ordinary') {
    best = { u: Math.max(sch.heightM / 23, sch.gfaTotal / 10000), id: 'ordinary' };
  }
  for (const r of check.rows) {
    if (r.status !== 'pass' || r.measured === null || r.limit === null || r.limit <= 0 || r.measured <= 0) continue;
    // completeness checks (whole plot in zone, full fire-road ring) and counts are met-or-not, not margins
    if ((r.unit === '%' && r.limit === 100) || r.unit === 'count') continue;
    // floor-to-floor and plate width are design settings, not what caps the scheme
    if (r.ruleId === 'floor-height' || r.ruleId === 'plate-width') continue;
    const u = r.op === '<=' || r.op === '<' ? r.measured / r.limit : r.op === '>=' || r.op === '>' ? r.limit / r.measured : 0;
    if (u > 0 && (!best || u > best.u)) best = { u, id: r.ruleId };
  }
  if (!best) return '—';
  const title = best.id === 'ordinary' ? 'Under 23 m & 10,000 m²' : RULE_BY_ID[best.id]?.title ?? best.id;
  return `${title} · ${formatPercent(Math.min(best.u, 1) * 100, 0)}`;
}

export function CompareTable({ concepts, printable = false }: { concepts: Concept[]; printable?: boolean }) {
  const result = useApp((s) => s.result)!;
  const checks = useApp((s) => s.checks);
  const unit = useApp((s) => s.settings.areaUnit);
  const efficiencyPct = useApp((s) => s.settings.efficiencyPct);
  const buildingType = useApp((s) => s.buildingType);
  const setSettings = useApp((s) => s.setSettings);
  const selectedId = useApp((s) => s.selectedConcept);
  const selectConcept = useApp((s) => s.selectConcept);
  const ok = (c: Concept) => c.status === 'ok' && c.schedule;
  const row = (label: string, render: (c: Concept, check: CheckResult | null) => React.ReactNode, opts: { flag?: boolean; strong?: boolean } = {}) => (
    <tr className="border-t border-hairline">
      <th scope="row" className={cn('py-1 pr-1 text-left align-top text-[9px] font-normal leading-tight', opts.flag ? 'text-flag' : 'text-ink-2')}>{label}</th>
      {concepts.map((concept) => (
        <td
          key={concept.id}
          className={cn(
            'num py-1 pl-1 text-right align-top text-[9px] leading-tight text-ink',
            opts.strong && 'font-medium',
            concept.id === selectedId && !printable && 'bg-card/40',
          )}
        >
          {ok(concept) ? render(concept, checkFor(checks, concept.id)) : '—'}
        </td>
      ))}
    </tr>
  );
  // the GFA ceiling each scheme answers to: an ordinary building stays under 10,000 m² each
  // (MR 33 ข้อ 1), so a cluster of n ordinary buildings is capped by n × that or the FAR cap
  const gfaLimit = (c: Concept) => {
    const blds = c.design?.buildings ?? [];
    const regime = blds[0]?.regime ?? result.winner;
    const farCap = result.farCap.total;
    if (regime === 'highrise') return { value: result.envelopes.highrise.maxGfaLegal, note: 'high-rise' };
    const n = Math.max(1, blds.length);
    const perBldg = result.envelopes.ordinary.maxGfaLegal;
    if (n === 1) return { value: perBldg, note: '1 bldg < 10,000' };
    return { value: Math.min(farCap, n * 9_999), note: `${n} × < 10,000 · FAR ${formatNumber(Math.round(farCap))}` };
  };
  const parkingFloors = (c: Concept) => {
    // storeys, not prisms: a podium prism carries several floors; count each level once
    const levels = new Map<string, number>();
    for (const b of c.design?.buildings ?? []) for (const p of b.prisms) if (p.use === 'parking') levels.set(p.z0.toFixed(1), Math.max(levels.get(p.z0.toFixed(1)) ?? 0, p.floors));
    let n = 0;
    for (const f of levels.values()) n += f;
    return n;
  };

  const colgroup = (
    <colgroup>
          <col style={{ width: '27%' }} />
          {concepts.map((concept) => <col key={concept.id} style={{ width: `${73 / Math.max(concepts.length, 1)}%` }} />)}
        </colgroup>
  );
  const head = (
    <thead>
          <tr>
            <th scope="col" className="pb-1 text-left text-[8px] font-normal text-ink-2" />
            {concepts.map((concept) => (
              <th key={concept.id} scope="col" title={concept.name} className="pb-1 pl-1 text-right align-bottom text-[9px] font-medium leading-tight text-ink">
                {printable || !ok(concept) ? (
                  shortConceptName(concept.name)
                ) : (
                  <button type="button" onClick={() => selectConcept(concept.id)} className={cn('sl-focus text-right underline-offset-2 hover:underline', concept.id === selectedId && 'underline')}>
                    {shortConceptName(concept.name)}
                  </button>
                )}
              </th>
            ))}
          </tr>
        </thead>
  );
  const headline = (
    <>
          {row('Floor area (GFA)', (c) => formatArea(c.schedule!.gfaTotal, unit), { strong: true })}
          {row(`Net saleable`, (c) => formatArea(c.schedule!.netM2, unit), { flag: true, strong: true })}
          {row('Units / keys', (c) => formatUnits(c.schedule!.units, c.schedule!.unitsLabel))}
          {row('Height · storeys', (c) => `${formatLength(c.schedule!.heightM)} · ${formatNumber(c.schedule!.floors)}`)}
          {row('Best for', (c) => <span className="font-sans text-[8px] leading-tight text-ink-2">{BEST_FOR[c.id] ?? '—'}</span>)}
          {row('Regulatory path', (c, check) => {
            const hr = c.design?.buildings.some((b) => b.regime === 'highrise');
            const eia = check?.rows.find((r) => r.ruleId === 'eia');
            const needs = !!eia && /EIA item/.test(eia.text);
            return (
              <span className="font-sans text-[8px] leading-tight">
                <span className="text-ink">{hr ? 'High-rise · MR 33' : 'Ordinary · < 23 m, < 10,000 m²'}</span>
                <span className="block text-ink-2" title={eia ? plain(eia.text) : undefined}>{eia ? (needs ? 'EIA required' : 'No EIA trigger') : '—'}</span>
              </span>
            );
          })}
          {row('Checker', (_c, check) => (check ? <span className={check.pass === check.total ? 'text-pass' : 'text-fail'}>{check.pass}/{check.total} {check.pass === check.total ? 'PASS' : 'FAIL'}</span> : '—'), { strong: true })}
            </>
  );
  const details = (
    <>
          {row('GFA limit', (c) => {
            const lim = gfaLimit(c);
            return (
              <>
                {formatArea(lim.value, unit)}
                <span className="block font-sans text-[8px] leading-tight text-ink-2">{lim.note}</span>
              </>
            );
          })}
          {row('FAR used', (c) => `${formatFar(c.schedule!.far)} / ${formatFar(result.farCap.total / Math.max(result.plotAreaM2, 1))}`)}
          {row('Net as % of GFA', (c) => formatPercent((c.schedule!.netM2 / Math.max(c.schedule!.gfaTotal, 1)) * 100, 0))}
          {row('Parking stalls', (c) => `${formatNumber(c.schedule!.parkingProvided)} / ${formatNumber(c.schedule!.parkingRequired)} req.`)}
          {row('Parking floors', (c) => { const n = parkingFloors(c); return n ? `${n} fl` : 'surface'; })}
          {row('Parking area', (c) => (
            <>
              {formatArea(c.schedule!.parkingAreaM2, unit)}
              <span className="block text-[8px] text-ink-2">{formatPercent((c.schedule!.parkingAreaM2 / Math.max(c.schedule!.gfaTotal, 1)) * 100, 0)} of GFA</span>
            </>
          ))}
          {row('Tightest check', (c, check) => <span className="font-sans text-[8px] leading-tight text-ink-2">{tightestCheck(check, c)}</span>)}
    </>
  );

  return (
    <section>
      <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
        <span className="num text-[10px] text-ink">
          Plot {formatArea(result.plotAreaM2, 'm2')} · {formatRaiNganWah(result.plotAreaM2)}
        </span>
        {printable ? (
          <span className="text-[9px] text-ink-2">Net saleable = {efficiencyPct}% of use floors, excluding parking, lobby and plant (assumed)</span>
        ) : (
          <label className="flex items-center gap-1 text-[9px] text-flag" title="Net saleable / lettable share of use floor area: an assumption, edit to match your scheme">
            <span>Saleable efficiency</span>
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
              className="num sl-focus h-11 w-12 rounded-[2px] border border-flag/60 bg-panel px-1 text-right text-[11px] text-ink lg:h-6 lg:w-10 lg:text-[10px]"
            />
            <span>% of use floors · assumed</span>
          </label>
        )}
      </div>
      <table className="w-full table-fixed border-collapse">
        {colgroup}
        {head}
        <tbody>
          {headline}
        </tbody>
      </table>
      {printable ? (
        <table className="w-full table-fixed border-collapse">
          {colgroup}
          <tbody>{details}</tbody>
        </table>
      ) : (
        <MoreDetails className="mt-1" label="More details · GFA limit, FAR, parking, tightest check">
          <table className="w-full table-fixed border-collapse">
            {colgroup}
            <tbody>{details}</tbody>
          </table>
        </MoreDetails>
      )}
      <p className={cn('mt-1 text-[9px] leading-snug text-ink-2', printable && 'hidden')}>
        Net saleable = efficiency × use floors (parking, lobby and plant excluded). Parking area counts in GFA. Tightest check = the passing rule closest to its limit, as measured by the independent checker. Ochre = assumed input.
      </p>
    </section>
  );
}

export function ConceptsPanel() {
  const result = useApp((s) => s.result)!;
  const selectedId = useApp((s) => s.selectedConcept);
  const checks = useApp((s) => s.checks);
  const conceptView = useApp((s) => s.conceptView);
  const setConceptView = useApp((s) => s.setConceptView);
  const concepts = result.concepts;
  const liveFor = useLiveCheck(selectedId ?? 'tower');

  if (!concepts) {
    return <EmptyHint>Concepts are still solving. The envelope in “What&apos;s allowed” is already usable.</EmptyHint>;
  }

  const selected = selectedId ? concepts.find((c) => c.id === selectedId) ?? null : null;
  const selectedCheck = selected ? checkFor(checks, selected.id) : null;
  const live = liveFor;

  const fitted = concepts.filter((c) => c.status === 'ok' && c.schedule);
  const unfit = concepts.filter((c) => !(c.status === 'ok' && c.schedule));
  const viewToggle = (
    <div role="group" aria-label="Concept layout" className="inline-flex">
      {(['cards', 'compare'] as const).map((v, i) => (
        <button
          key={v}
          type="button"
          aria-pressed={conceptView === v}
          onClick={() => setConceptView(v)}
          className={cn(
            'sl-focus h-11 border px-2.5 text-[10px] lg:h-6',
            i > 0 && '-ml-px',
            conceptView === v ? 'border-ink bg-ink text-panel' : 'border-wood/40 bg-panel text-ink hover:bg-card/60',
          )}
        >
          {v === 'cards' ? 'Cards' : 'Compare'}
        </button>
      ))}
    </div>
  );

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <ModeHeader tone="wood" kicker="Fitting designs" right={viewToggle}>
          <div className="text-[17px] font-medium leading-tight text-ink">
            {fitted.length} {fitted.length === 1 ? 'building that fits' : 'buildings that fit'}
          </div>
          <div className="mt-0.5 text-[10px] leading-snug text-ink-2">Each scheme is independently measured against every rule.</div>
        </ModeHeader>
        {conceptView === 'compare' ? (
          <CompareTable concepts={fitted} />
        ) : (
          <div className="space-y-1">
            {fitted.map((concept) => (
              <ConceptRow key={concept.id} concept={concept} selected={concept.id === selectedId} />
            ))}
          </div>
        )}
        {unfit.length ? (
          <MoreDetails label={`${unfit.length} ${unfit.length === 1 ? "scheme doesn't" : "schemes don't"} fit here`}>
            <div className="space-y-1">
              {unfit.map((c) => (
                <div key={c.id} className="rounded-[2px] border border-hairline bg-card/20 px-2.5 py-1.5">
                  <div className="text-[11px] font-medium text-ink-2">{c.name}</div>
                  <div className="text-[10px] leading-snug text-ink-2">{plain(c.reason ?? 'The recipe could not fit a legal design on this plot.')}</div>
                </div>
              ))}
            </div>
          </MoreDetails>
        ) : null}
      </div>

      {selected && selected.schedule ? (
        selectedCheck ? (
          <Checklist check={live?.check ?? selectedCheck} concept={live?.concept ?? selected} live={!!live} />
        ) : (
          <EmptyHint>The checker is still measuring this concept.</EmptyHint>
        )
      ) : (
        <EmptyHint>Select a design to see its compliance check.</EmptyHint>
      )}

      <MoreDetails label="Section cut A–A′">
        <Section />
      </MoreDetails>

      {selected && selected.schedule ? (
        <MoreDetails label="Floor-area split and area schedule">
          <FarSplit schedule={(live?.concept ?? selected).schedule!} />
          <AreaScheduleView schedule={(live?.concept ?? selected).schedule!} plotAreaM2={result.plotAreaM2} />
        </MoreDetails>
      ) : null}
    </div>
  );
}
