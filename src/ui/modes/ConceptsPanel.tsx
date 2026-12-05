import type { AreaSchedule, CheckResult, Concept, Mismatch } from '../../contracts/engine';
import { useApp } from '../../app/store';
import { Section } from '../../app/Section';
import { Y10 } from '../../law/zones';
import { RULE_BY_ID } from '../../law/rules';
import { buildChecklist } from '../registry';
import { cn } from '../cn';
import {
  formatArea,
  formatCheckComparison,
  formatCheckStatus,
  formatFar,
  formatLength,
  formatNumber,
  formatPercent,
  formatRaiNganWah,
  formatUnits,
  formatVolume,
  gfaSplit,
  scheduleLines,
  shortConceptName,
} from '../format';
import { Chip, EmptyHint, MoreDetails, SectionTitle } from '../components/Primitives';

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

function ConceptCard({ concept, selected }: { concept: Concept; selected: boolean }) {
  const result = useApp((s) => s.result)!;
  const checks = useApp((s) => s.checks);
  const unit = useApp((s) => s.settings.areaUnit);
  const selectConcept = useApp((s) => s.selectConcept);
  const check = checkFor(checks, concept.id);
  const schedule = concept.schedule;
  const regime = concept.design?.buildings[0]?.regime ?? result.winner;
  const envelope = result.envelopes[regime];

  if (concept.status !== 'ok' || !schedule) {
    return (
      <div className="rounded-[2px] border border-hairline bg-card/20 px-2.5 py-2 opacity-70">
        <div className="flex items-start justify-between gap-2">
          <span className="text-[12px] font-medium leading-tight text-ink-2">{concept.name}</span>
          <Chip>unavailable</Chip>
        </div>
        <p className="mt-1 text-[10px] leading-snug text-ink-2">{concept.reason ?? 'The recipe could not fit a legal design on this plot.'}</p>
      </div>
    );
  }

  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={() => selectConcept(selected ? null : concept.id)}
      className={cn(
        'sl-focus w-full rounded-[2px] border px-2.5 py-2 text-left transition-colors',
        selected ? 'border-ink bg-paper' : 'border-hairline bg-panel hover:bg-card/40',
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate text-[12px] font-medium leading-tight text-ink">{concept.name}</div>
          <div className="smallcaps mt-0.5 text-[8px] text-ink-2">
            {regime === 'highrise' ? 'high-rise recipe' : 'ordinary recipe'} · {concept.id} · ok
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {selected ? <Chip tone="solid">selected</Chip> : null}
          <Chip tone={check ? 'pass' : 'plain'}>{check ? `${check.pass}/${check.total} pass` : 'ok'}</Chip>
        </div>
      </div>
      {/* three headline numbers, then one subdued line of detail */}
      <div className="mt-2 grid grid-cols-3 gap-2">
        {[
          ['floor area', formatArea(schedule.gfaTotal, unit)],
          ['height', `${formatLength(schedule.heightM)} · ${formatNumber(schedule.floors)} fl`],
          [schedule.unitsLabel, formatNumber(schedule.units)],
        ].map(([label, value]) => (
          <div key={label} className="min-w-0">
            <div className="num truncate text-[13px] font-medium leading-tight text-ink">{value}</div>
            <div className="text-[9px] leading-tight text-ink-2">{label}</div>
          </div>
        ))}
      </div>
      <div className="num mt-1.5 text-[9px] leading-tight text-ink-2/85">
        FAR {formatFar(schedule.far)} of {formatFar(Y10.far)} · height cap {formatLength(envelope.heightCapM)} · footprint {formatArea(schedule.footprintM2, unit)}
      </div>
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

function Checklist({ check, concept }: { check: CheckResult; concept: Concept }) {
  const unit = useApp((s) => s.settings.areaUnit);
  const focusRule = useApp((s) => s.focusRule);
  const setFocusRule = useApp((s) => s.setFocusRule);
  const rows = buildChecklist(check.rows);

  return (
    <section>
      <SectionTitle hint={`${check.pass}/${check.total} pass`}>Checklist · {concept.name}</SectionTitle>
      {check.mismatches.length ? <div className="mb-2"><MismatchBanner mismatches={check.mismatches} /></div> : null}
      <div className="space-y-1">
        {rows.map(({ row, def }) => {
          const fail = row.status === 'fail';
          const focus = focusRule === def.id;
          const body = (
            <>
              <div className="flex items-start gap-1.5">
                <span
                  aria-hidden="true"
                  className={cn(
                    'mt-px flex h-4 w-4 shrink-0 items-center justify-center rounded-[2px] border text-[9px] leading-none',
                    row.status === 'pass' && 'border-pass/50 text-pass',
                    fail && 'border-fail/60 bg-fail/10 text-fail',
                    row.status === 'info' && 'border-hairline text-ink-2',
                    row.status === 'na' && 'border-hairline text-ink-2/60',
                  )}
                >
                  {row.status === 'pass' ? '✓' : fail ? '✗' : row.status === 'info' ? 'i' : '–'}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline gap-1.5">
                    <span className={cn('text-[10px] font-medium leading-tight', fail ? 'text-fail' : 'text-ink')}>{def.title}</span>
                    <span className="smallcaps text-[8px] text-ink-2">{formatCheckStatus(row.status)}</span>
                  </div>
                  <div className="mt-0.5 text-[10px] leading-snug text-ink-2">{row.text}</div>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    {formatCheckComparison(row, unit) ? <span className="num text-[10px] text-ink">{formatCheckComparison(row, unit)}</span> : null}
                    {def.clauses.slice(0, 2).map((clause) => (
                      <Chip key={clause.short} title={clause.full}>{clause.short}</Chip>
                    ))}
                  </div>
                </div>
              </div>
            </>
          );
          return fail ? (
            <button
              key={def.id}
              type="button"
              onClick={() => setFocusRule(focus ? null : def.id)}
              aria-pressed={focus}
              className={cn(
                'sl-focus relative block w-full overflow-hidden rounded-[2px] border border-l-2 px-2 py-1.5 text-left transition-colors',
                focus ? 'border-fail border-l-fail bg-fail/10' : 'border-fail/30 border-l-fail/60 bg-fail/5 hover:bg-fail/10',
              )}
            >
              <span aria-hidden="true" className="hatch-fail absolute inset-y-0 left-0 w-1.5 opacity-70" />
              {body}
            </button>
          ) : (
            <div
              key={def.id}
              className="rounded-[2px] border border-hairline border-l-2 border-l-transparent px-2 py-1.5"
            >
              {body}
            </div>
          );
        })}
      </div>
      <p className="mt-1.5 text-[9px] leading-snug text-ink-2">
        Checker measurements, never the recipe&apos;s claims. {check.pass} of {check.total} pass.
      </p>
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

  if (!concepts) {
    return <EmptyHint>Concepts are still solving. The envelope in “What&apos;s allowed” is already usable.</EmptyHint>;
  }

  const selected = selectedId ? concepts.find((c) => c.id === selectedId) ?? null : null;
  const selectedCheck = selected ? checkFor(checks, selected.id) : null;

  return (
    <div className="space-y-5">
      <section>
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="smallcaps text-[9px] text-ink-2">
            Concepts · {concepts.filter((c) => c.status === 'ok').length}/{concepts.length} fitted
          </span>
          <div role="group" aria-label="Concept layout" className="flex">
            {(['cards', 'compare'] as const).map((v, i) => (
              <button
                key={v}
                type="button"
                aria-pressed={conceptView === v}
                onClick={() => setConceptView(v)}
                className={cn(
                  'sl-focus h-11 border border-hairline px-2.5 text-[10px] lg:h-6',
                  i > 0 && '-ml-px',
                  conceptView === v ? 'border-ink bg-ink text-panel' : 'bg-panel text-ink hover:bg-card/60',
                )}
              >
                {v === 'cards' ? 'Cards' : 'Compare'}
              </button>
            ))}
          </div>
        </div>
        {conceptView === 'compare' ? (
          <CompareTable concepts={concepts.filter((c) => c.status === 'ok')} />
        ) : (
          <div className="space-y-1.5">
            {concepts.map((concept) => (
              <ConceptCard key={concept.id} concept={concept} selected={concept.id === selectedId} />
            ))}
          </div>
        )}
      </section>

      <section>
        <SectionTitle hint="2 : 1 from the far ROW line">Section · the sightline</SectionTitle>
        <Section />
      </section>

      {selected && selected.schedule ? (
        <>
          {selectedCheck ? (
            <Checklist check={selectedCheck} concept={selected} />
          ) : (
            <EmptyHint>The checker is still measuring this concept.</EmptyHint>
          )}
          <FarSplit schedule={selected.schedule} />
          <AreaScheduleView schedule={selected.schedule} plotAreaM2={result.plotAreaM2} />
        </>
      ) : (
        <EmptyHint>Select a fitted concept to see its independent checklist, FAR split and area schedule.</EmptyHint>
      )}

    </div>
  );
}
