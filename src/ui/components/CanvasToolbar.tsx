import type { CheckResult, Concept } from '../../contracts/engine';
import { useApp } from '../../app/store';
import { cn } from '../cn';
import { formatArea, formatClock, formatNumber, shortConceptName, SUN_MAX_MINUTES, SUN_MIN_MINUTES } from '../format';
import { POPOVER_CLASS, usePopover } from './Primitives';
import { shophouseOpenNote } from '../modes/ConceptsPanel';

const SOLAR_DATES = [
  { date: '2026-03-20', label: 'Equinox' },
  { date: '2026-06-21', label: 'Jun' },
  { date: '2026-12-21', label: 'Dec' },
];

function SunPopoverButton() {
  const { open, setOpen, ref } = usePopover();
  const sun = useApp((s) => s.sun);
  const setSun = useApp((s) => s.setSun);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-label={`Sun time ${formatClock(sun.minutes)}, adjust daylight shadows`}
        onClick={() => setOpen(!open)}
        className={cn(
          'sl-focus inline-flex h-[30px] items-center gap-1.5 rounded-full px-2.5 text-[11px] transition-colors',
          open ? 'bg-ink text-panel' : 'text-ink hover:bg-paper',
        )}
      >
        <span aria-hidden="true" className="text-[12px] leading-none">☀</span>
        <span className="num font-medium">{formatClock(sun.minutes)}</span>
      </button>

      {open ? (
        <div
          role="dialog"
          aria-label="Sun time of day"
          className={cn(POPOVER_CLASS, 'bottom-[calc(100%+10px)] right-0 w-[236px]')}
        >
          <div className="flex items-baseline justify-between">
            <span className="text-[10.5px] font-medium text-ink">Daylight study</span>
            <span className="num text-[11px] text-ink-2">{formatClock(sun.minutes)} ICT</span>
          </div>

          <input
            type="range"
            min={SUN_MIN_MINUTES}
            max={SUN_MAX_MINUTES}
            step={15}
            value={sun.minutes}
            aria-label="Sun time of day, Bangkok"
            onChange={(e) => setSun({ minutes: Number(e.target.value) })}
            className="sl-range sl-focus mt-2.5 h-5 w-full"
          />
          <div className="num flex justify-between text-[9px] text-ink-2">
            <span>08:00</span>
            <span>12:00</span>
            <span>17:00</span>
          </div>

          <div className="mt-2.5 flex items-center gap-1 border-t border-hairline/80 pt-2">
            {SOLAR_DATES.map((d) => {
              const active = sun.date === d.date;
              return (
                <button
                  key={d.date}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setSun({ date: d.date })}
                  className={cn(
                    'sl-focus flex-1 rounded-[4px] py-1 text-[10px] transition-colors',
                    active ? 'bg-ink font-medium text-panel' : 'text-ink-2 hover:bg-paper hover:text-ink',
                  )}
                >
                  {d.label}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function ToolAndCameraPill() {
  const tool = useApp((s) => s.tool);
  const setTool = useApp((s) => s.setTool);
  const enterMapDraw = useApp((s) => s.enterMapDraw);
  const requestView = useApp((s) => s.requestView);
  const lastView = useApp((s) => s.viewRequest?.kind ?? 'iso');

  const btn = (active: boolean) =>
    cn(
      'sl-focus inline-flex h-[30px] items-center whitespace-nowrap rounded-full px-2.5 text-[11px]',
      active
        ? 'bg-ink font-medium text-panel'
        : 'bg-transparent font-normal text-ink/75 hover:bg-paper hover:text-ink',
    );

  return (
    <div
      role="toolbar"
      aria-label="3D viewport tools"
      className="pointer-events-auto inline-flex items-center gap-0.5 rounded-full border border-hairline bg-panel/92 p-1 shadow-[0_6px_24px_rgba(28,25,23,0.10)] backdrop-blur-md"
    >
      <button
        type="button"
        aria-pressed={tool === 'orbit'}
        title="Orbit, pan, zoom. In Allowed Envelope: drag corners · drag a midpoint to slide the whole edge · click a midpoint to split it"
        onClick={() => setTool('orbit')}
        className={btn(tool === 'orbit')}
      >
        Orbit
      </button>
      <button
        type="button"
        aria-pressed={tool === 'pick'}
        title="Click any neighboring building to study its site"
        onClick={() => setTool('pick')}
        className={btn(tool === 'pick')}
      >
        Pick building
      </button>
      <button
        type="button"
        title="Return to 2D map to draw a custom plot"
        onClick={enterMapDraw}
        className={btn(false)}
      >
        Draw plot
      </button>

      <span aria-hidden="true" className="mx-1 h-4 w-px bg-hairline" />

      <button
        type="button"
        aria-pressed={lastView === 'iso'}
        title="Three-quarter studio view"
        onClick={() => requestView('iso')}
        className={btn(lastView === 'iso')}
      >
        Iso
      </button>
      <button
        type="button"
        aria-pressed={lastView === 'top'}
        title="Plan view from above"
        onClick={() => requestView('top')}
        className={btn(lastView === 'top')}
      >
        Top
      </button>

      <span aria-hidden="true" className="mx-1 h-4 w-px bg-hairline" />

      <SunPopoverButton />
    </div>
  );
}

function checkFor(checks: CheckResult[], id: Concept['id']): CheckResult | null {
  return checks.find((c) => c.conceptId === id) ?? null;
}

function ConceptSwitcherStrip() {
  const result = useApp((s) => s.result);
  const checks = useApp((s) => s.checks);
  const selectedId = useApp((s) => s.selectedConcept);
  const selectConcept = useApp((s) => s.selectConcept);
  const tuned = useApp((s) => s.tuned);
  const unit = useApp((s) => s.settings.areaUnit);
  const compareOpen = useApp((s) => s.compareOpen);
  const setCompareOpen = useApp((s) => s.setCompareOpen);

  const fitted = (result?.concepts ?? []).filter((c) => c.status === 'ok' && c.schedule);
  if (fitted.length === 0) return null;

  return (
    <div
      role="group"
      aria-label="Concept designs"
      className="pointer-events-auto flex max-w-full items-stretch gap-1.5 overflow-x-auto rounded-[12px] border border-hairline bg-panel/94 p-1.5 shadow-[0_8px_28px_rgba(28,25,23,0.12)] backdrop-blur-md"
    >
      {fitted.map((concept) => {
        const selected = concept.id === selectedId;
        const live = tuned && tuned.out.changed && tuned.out.concept.id === concept.id ? tuned : null;
        const schedule = (live?.out.concept ?? concept).schedule!;
        const check = live?.check ?? checkFor(checks, concept.id);
        const allPass = check ? check.pass === check.total : false;

        return (
          <button
            key={concept.id}
            type="button"
            aria-pressed={selected}
            data-testid={`concept-chip-${concept.id}`}
            onClick={() => selectConcept(concept.id)}
            className={cn(
              'sl-focus flex min-w-[138px] max-w-[172px] shrink-0 flex-col justify-between rounded-[8px] border px-2.5 py-2 text-left transition-colors',
              selected
                ? 'border-ink/80 bg-panel shadow-[0_1px_4px_rgba(28,25,23,0.08)]'
                : 'border-transparent bg-paper/55 hover:border-hairline hover:bg-panel/80',
            )}
          >
            <div className="flex items-center justify-between gap-1.5">
              <span className="truncate text-[11.5px] font-medium leading-tight text-ink">
                {shortConceptName(concept.name)}
              </span>
              {check ? (
                <span
                  data-testid={`badge-${concept.id}`}
                  className={cn(
                    'num shrink-0 rounded-[4px] px-1 py-[1px] text-[9px] leading-tight',
                    allPass ? 'bg-paper text-ink-2' : 'bg-fail font-medium text-panel',
                  )}
                >
                  {allPass ? '✓' : '✗'} {check.pass}/{check.total}
                </span>
              ) : null}
            </div>
            <div className="num mt-1 truncate text-[10.5px] text-ink-2">
              <span className="font-medium text-ink">{formatArea(schedule.gfaTotal, unit)}</span>
              <span> · {formatNumber(schedule.floors)} fl</span>
            </div>
            {(() => {
              const note = result ? shophouseOpenNote(concept, result.plotAreaM2) : null;
              return note ? (
                <div data-testid="shophouse-chip-note" title={note.full} className="mt-0.5 truncate text-[9.5px] text-ink-3">
                  {note.short}
                </div>
              ) : null;
            })()}
          </button>
        );
      })}

      <div className="mx-0.5 w-px self-stretch bg-hairline/80" aria-hidden="true" />

      <button
        type="button"
        aria-pressed={compareOpen}
        onClick={() => setCompareOpen(!compareOpen)}
        className={cn(
          'sl-focus flex shrink-0 flex-col items-center justify-center rounded-[8px] border px-3 text-[11px] font-medium transition-colors',
          compareOpen
            ? 'border-ink bg-ink text-panel'
            : 'border-transparent text-ink-2 hover:border-hairline hover:bg-paper hover:text-ink',
        )}
      >
        <span>Compare</span>
        <span className="text-[9px] font-normal opacity-75">{fitted.length}</span>
      </button>
    </div>
  );
}

/**
 * Floating bottom-center 3D toolbar.
 * Centered within the visible 3D viewport (clear of the 316px floating inspector on desktop).
 */
export function CanvasToolbar() {
  const mode = useApp((s) => s.mode);
  const tool = useApp((s) => s.tool);
  const lawsOpen = useApp((s) => s.lawsOpen);

  return (
    <div
      data-chrome="bottom"
      className={cn(
        'pointer-events-none fixed bottom-4 left-3 right-3 z-20 flex flex-col items-center gap-2 max-lg:bottom-[124px] lg:left-4',
        lawsOpen ? 'lg:right-[408px]' : 'lg:right-[348px]',
      )}
    >
      {tool === 'pick' ? (
        <div className="pointer-events-none rounded-full border border-hairline bg-panel/92 px-3 py-1 text-[10.5px] text-ink shadow-sm backdrop-blur-md">
          Click any neighboring building to study its site
        </div>
      ) : null}
      {mode === 'concepts' ? <ConceptSwitcherStrip /> : null}
      <ToolAndCameraPill />
    </div>
  );
}
