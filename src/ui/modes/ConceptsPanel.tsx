import type { AreaSchedule, CheckResult, Concept, Mismatch } from '../../contracts/engine';
import { useApp } from '../../app/store';
import { Section } from '../../app/Section';
import { Y10 } from '../../law/zones';
import { buildChecklist } from '../registry';
import { cn } from '../cn';
import {
  formatArea,
  formatAreaPair,
  formatCheckComparison,
  formatCheckStatus,
  formatFar,
  formatLength,
  formatLengthPair,
  formatNumber,
  formatPercent,
  formatUnits,
  formatVolume,
  gfaSplit,
  scheduleLines,
  shortConceptName,
} from '../format';
import { Chip, EmptyHint, KeyValue, SectionTitle } from '../components/Primitives';

function checkFor(checks: CheckResult[], id: Concept['id']): CheckResult | null {
  return checks.find((check) => check.conceptId === id) ?? null;
}

const SPLIT_COLOR: Record<string, string> = {
  residential: '#A9B39C',
  hotel: '#C2B49B',
  office: '#B9B3A8',
  retail: '#CDBFA8',
  lobby: '#D9D2C5',
  parking: '#8F887C',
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
      <div className="mt-1.5 grid grid-cols-2 gap-x-3 gap-y-0.5">
        <KeyValue label="GFA" value={formatAreaPair(schedule.gfaTotal, result.farCap.total, unit)} />
        <KeyValue label="FAR" value={`${formatFar(schedule.far)} / ${formatFar(Y10.far)}`} />
        <KeyValue label="Height" value={formatLengthPair(schedule.heightM, envelope.heightCapM)} />
        <KeyValue label="Floors" value={formatNumber(schedule.floors)} />
        <KeyValue label="Units" value={formatUnits(schedule.units, schedule.unitsLabel)} />
        <KeyValue label="Footprint" value={formatArea(schedule.footprintM2, unit)} />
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

function CompareTable({ concepts }: { concepts: Concept[] }) {
  const result = useApp((s) => s.result)!;
  const checks = useApp((s) => s.checks);
  const unit = useApp((s) => s.settings.areaUnit);
  const row = (label: string, render: (c: Concept, check: CheckResult | null) => string) => (
    <tr className="border-t border-hairline">
      <th scope="row" className="py-1 pr-1 text-left text-[9px] font-normal text-ink-2">{label}</th>
      {concepts.map((concept) => (
        <td key={concept.id} className="num py-1 pl-1 text-right text-[9px] text-ink">
          {concept.status === 'ok' && concept.schedule ? render(concept, checkFor(checks, concept.id)) : '—'}
        </td>
      ))}
    </tr>
  );

  return (
    <section>
      <SectionTitle hint={`${concepts.filter((c) => c.status === 'ok').length}/${concepts.length} fitted`}>Compare</SectionTitle>
      <table className="w-full table-fixed border-collapse">
        <colgroup>
          <col style={{ width: '31%' }} />
          {concepts.map((concept) => <col key={concept.id} style={{ width: `${69 / Math.max(concepts.length, 1)}%` }} />)}
        </colgroup>
        <thead>
          <tr>
            <th scope="col" className="pb-1 text-left text-[8px] font-normal text-ink-2">metric</th>
            {concepts.map((concept) => (
              <th key={concept.id} scope="col" title={concept.name} className="truncate pb-1 pl-1 text-right text-[8px] font-normal text-ink">
                {shortConceptName(concept.name)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {row('GFA', (c) => formatArea(c.schedule!.gfaTotal, unit))}
          {row('FAR', (c) => formatFar(c.schedule!.far))}
          {row('Height', (c) => formatLength(c.schedule!.heightM))}
          {row('Floors', (c) => formatNumber(c.schedule!.floors))}
          {row('Open space', (c) => formatArea(c.schedule!.openSpaceM2, unit))}
          {row('Parking', (c) => `${formatNumber(c.schedule!.parkingProvided)}/${formatNumber(c.schedule!.parkingRequired)}`)}
          {row('Pass', (_c, check) => (check ? `${check.pass}/${check.total}` : '—'))}
        </tbody>
      </table>
      <p className="mt-1 text-[9px] leading-snug text-ink-2">
        FAR cap {formatArea(result.farCap.total, unit)} · checks are independent.
      </p>
    </section>
  );
}

export function ConceptsPanel() {
  const result = useApp((s) => s.result)!;
  const selectedId = useApp((s) => s.selectedConcept);
  const checks = useApp((s) => s.checks);
  const concepts = result.concepts;

  if (!concepts) {
    return <EmptyHint>Concepts are still solving. The envelope in “What&apos;s allowed” is already usable.</EmptyHint>;
  }

  const selected = selectedId ? concepts.find((c) => c.id === selectedId) ?? null : null;
  const selectedCheck = selected ? checkFor(checks, selected.id) : null;

  return (
    <div className="space-y-5">
      <section>
        <SectionTitle hint={`${concepts.filter((c) => c.status === 'ok').length}/${concepts.length} fitted`}>
          Concepts · select to inspect
        </SectionTitle>
        <div className="space-y-1.5">
          {concepts.map((concept) => (
            <ConceptCard key={concept.id} concept={concept} selected={concept.id === selectedId} />
          ))}
        </div>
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

      <CompareTable concepts={concepts} />
    </div>
  );
}
