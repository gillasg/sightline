import { useEffect } from 'react';
import { useApp } from '../../app/store';
import { QUESTIONS } from '../../law/questions';
import { PLAN_STATUS } from '../../law/zones';
import { RULES, ruleCategoryLabel, switchQuestions } from '../registry';
import { siteMetaFor } from '../site';
import { cn } from '../cn';
import { Chip } from './Primitives';
import { InterpretationSwitch } from './InterpretationSwitch';

export function ReferenceDrawer() {
  const open = useApp((s) => s.referenceOpen);
  const setReferenceOpen = useApp((s) => s.setReferenceOpen);
  const presetId = useApp((s) => s.presetId);
  const buildingType = useApp((s) => s.buildingType);
  const meta = siteMetaFor(presetId, buildingType);
  const switchById = new Map(switchQuestions().map((q) => [q.id, q]));

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setReferenceOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, setReferenceOpen]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50">
      <div
        className="absolute inset-0 bg-ink/15"
        aria-hidden="true"
        onClick={() => setReferenceOpen(false)}
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="reference-title"
        className="absolute right-0 top-0 flex h-full w-full max-w-[560px] flex-col border-l border-hairline bg-panel"
      >
        <header className="flex items-start justify-between gap-3 border-b border-hairline px-4 py-3">
          <div>
            <h2 id="reference-title" className="smallcaps text-[11px] tracking-[0.12em] text-ink">
              Reference
            </h2>
            <p className="mt-1 text-[10px] leading-snug text-ink-2">
              Every rule, its clause, our readings of the unclear points, and where the data came from.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setReferenceOpen(false)}
            aria-label="Close reference"
            className="sl-focus flex h-11 w-11 shrink-0 items-center justify-center rounded-[2px] border border-hairline text-[18px] leading-none text-ink-2 hover:text-ink"
          >
            ×
          </button>
        </header>

        <div className="sl-scroll flex-1 overflow-y-auto overscroll-contain px-4 pb-[calc(24px+env(safe-area-inset-bottom))] pt-3">
          <section className="border-b border-hairline pb-3">
            <div className="smallcaps text-[9px] text-ink-2">Plan status</div>
            <p className="mt-1 text-[11px] leading-relaxed text-ink">{PLAN_STATUS}</p>
            <p className="mt-2 text-[10px] leading-relaxed text-ink-2">
              {meta.provenance ?? 'Data: BMA CPUD; OSM (ODbL).'}
            </p>
          </section>

          <section className="border-b border-hairline py-4">
            <h3 className="smallcaps text-[10px] tracking-[0.1em] text-ink-2">Rules · {RULES.length} entries</h3>
            <div className="mt-2">
              {RULES.map((def) => (
                <article key={def.id} id={`rule-${def.id}`} className="border-t border-hairline py-2.5 first:border-t-0 first:pt-0">
                  <div className="flex flex-wrap items-baseline gap-1.5">
                    <span className="smallcaps text-[8px] text-ink-2">{ruleCategoryLabel(def)}</span>
                    <h4 className="text-[12px] font-medium leading-tight text-ink">{def.title}</h4>
                    {!def.isLaw ? <Chip tone="flag">not law</Chip> : null}
                    {def.questions?.length ? (
                      <span className="num text-[8px] text-flag">
                        {def.questions.map((q) => `#${q}`).join(' · ')}
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-1 text-[10px] leading-snug text-ink">{def.summary}</p>
                  <p className="mt-1 text-[10px] leading-relaxed text-ink-2">{def.detail}</p>
                  {def.clauses.length ? (
                    <div className="mt-1.5 space-y-1 border-l border-hairline pl-2">
                      {def.clauses.map((clause) => (
                        <div key={clause.short}>
                          <div className="flex flex-wrap items-baseline gap-1.5">
                            <span className="smallcaps text-[8px] text-ink-2">{clause.short}</span>
                            <span className="text-[10px] leading-snug text-ink">{clause.full}</span>
                          </div>
                          <div lang="th" className="mt-0.5 text-[9px] leading-snug text-ink-2">
                            {clause.th}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </article>
              ))}
            </div>
          </section>

          <section className="border-b border-hairline py-4">
            <h3 className="smallcaps text-[10px] tracking-[0.1em] text-ink-2">Our calls · {QUESTIONS.length} questions</h3>
            <p className="mt-1 text-[9px] leading-snug text-ink-2">
              Resolved means the text settles it; call means a legitimate reading remains. Ochre switches are live.
            </p>
            <div className="mt-2 space-y-2">
              {QUESTIONS.map((question) => {
                const live = switchById.get(question.id);
                return (
                  <article key={question.id} className="rounded-[2px] border border-hairline px-2 py-1.5">
                    <div className="flex items-start gap-2">
                      <span className="num mt-px text-[9px] text-ink-2">#{question.id}</span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[10px] font-medium leading-snug text-ink">{question.question}</span>
                          <Chip tone={question.status === 'resolved' ? 'pass' : 'flag'}>
                            {question.status === 'resolved' ? 'resolved' : 'our call'}
                          </Chip>
                        </div>
                        <p className="mt-0.5 text-[10px] leading-snug text-ink-2">{question.call}</p>
                        {live ? <div className="mt-1.5"><InterpretationSwitch question={live} /></div> : null}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>

          <footer className={cn('pt-4', 'text-[10px] leading-relaxed text-ink-2')}>
            <p className="font-medium text-ink">Indicative only, not a permit decision. Data: BMA CPUD; OSM (ODbL)</p>
            <p className="mt-2">
              Plots are hypothetical study shapes on real land. Clause text is paraphrased for reading;
              the Thai label is the gazetted form. Confirm any design with the BMA and the relevant authority.
            </p>
          </footer>
        </div>
      </aside>
    </div>
  );
}
