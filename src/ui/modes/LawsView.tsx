import { useEffect } from 'react';
import type { RuleId } from '../../contracts/rules';
import { useApp } from '../../app/store';
import { PLAN_STATUS } from '../../law/zones';
import { QUESTIONS } from '../../law/questions';
import { RULES, switchQuestions, type RuleDef } from '../registry';
import { siteMetaFor } from '../site';
import { plain } from '../format';
import { Chip } from '../components/Primitives';
import { InterpretationSwitch } from '../components/InterpretationSwitch';

interface StatuteGroup {
  id: string;
  title: string;
  thai: string;
  subtitle: string;
  ruleIds: RuleId[];
}

const STATUTE_GROUPS: StatuteGroup[] = [
  {
    id: 'comprehensive-plan',
    title: 'Bangkok Comprehensive Plan B.E. 2556 (Zone Y.10)',
    thai: 'กฎกระทรวงให้ใช้บังคับผังเมืองรวมกรุงเทพมหานคร พ.ศ. 2556 (เขต ย.10)',
    subtitle: 'High-density residential zoning: FAR 8, OSR 4%, rainwater retention bonus, 50% permeable open space, use thresholds, and planned road widenings.',
    ruleIds: ['zone', 'far', 'far-bonus-rain', 'osr', 'permeable', 'use-permitted', 'planned-road'],
  },
  {
    id: 'mr55',
    title: 'Ministerial Regulation No. 55 (B.E. 2543)',
    thai: 'กฎกระทรวง ฉบับที่ 55 (พ.ศ. 2543) ออกตามความใน พ.ร.บ.ควบคุมอาคาร',
    subtitle: 'National building geometry standards: minimum floor-to-floor heights, spacing between buildings on one plot, shophouse form, and general envelope rules.',
    ruleIds: ['floor-height', 'building-spacing', 'shophouse-form'],
  },
  {
    id: 'mr33',
    title: 'Ministerial Regulation No. 33 & 50 (High-Rise & Very Large)',
    thai: 'กฎกระทรวง ฉบับที่ 33 (พ.ศ. 2535) แก้ไขเพิ่มเติมโดยฉบับที่ 50 และ 69',
    subtitle: 'Triggered at ≥ 23 m height or ≥ 10,000 m² floor area: 10 m / 18 m road access, 6 m perimeter clearance, 6 m fire road loop, 10 × 10 m roof escape deck, and emergency pads.',
    ruleIds: ['regime', 'highrise-access', 'highrise-clearance', 'fire-road', 'roof-deck', 'emergency-pads'],
  },
  {
    id: 'bma-ord',
    title: 'BMA Building Control Ordinance B.E. 2544',
    thai: 'ข้อบัญญัติกรุงเทพมหานคร เรื่อง ควบคุมอาคาร พ.ศ. 2544',
    subtitle: 'Bangkok-specific geometry and site controls: the 2:1 height sightline plane, road setbacks, side and rear window distances, rear walkways, building-control open space, and parking.',
    ruleIds: ['height-plane', 'road-setback', 'side-rear', 'rear-walkway', 'open-space-bc', 'parking'],
  },
  {
    id: 'supporting',
    title: 'Supporting Statutes & Study Notes',
    thai: 'กฎหมายอื่นที่เกี่ยวข้องและสมมติฐานการออกแบบ',
    subtitle: 'Accessibility, hotel room standards, BMA special-area ordinances, EIA thresholds, excavation notices, and non-statutory design checks.',
    ruleIds: ['accessible-parking', 'hotel-room', 'special-area', 'eia', 'excavation', 'plate-width', 'not-checked'],
  },
];

const RULE_MAP = new Map<RuleId, RuleDef>(RULES.map((r) => [r.id, r]));

/**
 * Docked right-edge Laws & Plan drawer attached flush to the bottom of the top bar,
 * organized by the 4 real Bangkok statutes plus supporting checks, live plot status,
 * Thai statutory text, and deep-link scroll/highlight.
 */
export function LawsView() {
  const result = useApp((s) => s.result);
  const site = useApp((s) => s.site);
  const presetId = useApp((s) => s.presetId);
  const lawTarget = useApp((s) => s.lawTarget);
  const closeLaws = useApp((s) => s.closeLaws);

  const appByRule = new Map((result?.rules ?? []).map((r) => [r.ruleId, r]));
  const switches = switchQuestions();
  const switchByQuestion = new Map(switches.map((q) => [q.id, q]));
  const meta = siteMetaFor(site, presetId);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeLaws();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [closeLaws]);

  useEffect(() => {
    if (!lawTarget) return;
    const el = document.getElementById(`law-${lawTarget.ruleId}`);
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el.classList.remove('sl-law-highlight');
    void el.offsetWidth;
    el.classList.add('sl-law-highlight');
    const timer = window.setTimeout(() => el.classList.remove('sl-law-highlight'), 1900);
    return () => {
      window.clearTimeout(timer);
      el.classList.remove('sl-law-highlight');
    };
  }, [lawTarget]);

  const jumpToGroup = (groupId: string) => {
    document.getElementById(`statute-${groupId}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <aside
      role="dialog"
      aria-label="Bangkok Zoning & Building Control Laws"
      data-testid="laws-drawer"
      className="pointer-events-auto fixed bottom-0 right-0 top-[107px] z-30 flex w-full flex-col border-l border-hairline bg-panel shadow-[-8px_0_28px_rgba(28,25,23,0.08)] sm:w-[392px] lg:top-[48px]"
    >
      {/* Flush sticky drawer header */}
      <div className="shrink-0 border-b border-hairline bg-panel px-4 py-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h1 className="text-[14px] font-semibold tracking-tight text-ink">
              Laws &amp; Plan
            </h1>
            <p className="mt-0.5 text-[10.5px] leading-snug text-ink-2">
              {RULES.length} Bangkok rules &amp; checks · {PLAN_STATUS}
            </p>
          </div>
          <button
            type="button"
            onClick={closeLaws}
            aria-label="Close Laws & Plan"
            className="sl-focus -mr-1 -mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-[5px] text-[16px] text-ink-2 hover:bg-paper hover:text-ink"
          >
            ×
          </button>
        </div>

        {/* Quick statute jump pills */}
        <nav aria-label="Statutes" className="mt-2.5 flex flex-wrap gap-1">
          {STATUTE_GROUPS.map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => jumpToGroup(g.id)}
              className="sl-focus rounded-full border border-hairline bg-paper/65 px-2 py-0.5 text-[10px] text-ink-2 transition-colors hover:border-ink/40 hover:bg-panel hover:text-ink"
            >
              {g.id === 'comprehensive-plan'
                ? 'Comp. Plan 2556'
                : g.id === 'mr55'
                  ? 'MR 55'
                  : g.id === 'mr33'
                    ? 'MR 33 & 50'
                    : g.id === 'bma-ord'
                      ? 'BMA Ord. 2544'
                      : 'Supporting'}
            </button>
          ))}
        </nav>
      </div>

      {/* Scrollable statute reference body */}
      <div className="sl-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-10 pt-4">
        <div className="space-y-7">
          {STATUTE_GROUPS.map((group) => {
            const defs = group.ruleIds
              .map((id) => RULE_MAP.get(id))
              .filter((d): d is RuleDef => Boolean(d));
            return (
              <section key={group.id} id={`statute-${group.id}`} className="scroll-mt-3">
                <div className="border-b border-hairline pb-2">
                  <h2 className="text-[13px] font-semibold tracking-tight text-ink">{group.title}</h2>
                  <div lang="th" className="mt-0.5 text-[10px] text-ink-2">
                    {group.thai}
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-ink-2">{group.subtitle}</p>
                </div>

                <div className="divide-y divide-hairline/80">
                  {defs.map((def) => {
                    const app = appByRule.get(def.id);
                    const linkedSwitches = (def.questions ?? [])
                      .map((qid) => switchByQuestion.get(qid))
                      .filter((q): q is NonNullable<typeof q> => Boolean(q));

                    return (
                      <article
                        key={def.id}
                        id={`law-${def.id}`}
                        className="scroll-mt-4 py-3.5 transition-colors"
                      >
                        <div className="flex flex-wrap items-baseline justify-between gap-1.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <h3 className="text-[12.5px] font-semibold text-ink">{def.title}</h3>
                            {!def.isLaw ? <Chip tone="plain">Design check</Chip> : null}
                            {app?.status === 'binding' ? <Chip tone="solid">Binding</Chip> : null}
                            {app?.status === 'off' ? <Chip tone="fail">Off</Chip> : null}
                          </div>
                        </div>

                        {/* the live value often IS the summary's first sentence: show each text once */}
                        {app && !repeats(def.summary, app.value) ? (
                          <div className="num mt-1 text-[10.5px] font-medium text-ink">
                            {plain(app.value)}
                          </div>
                        ) : null}

                        <p className="mt-1 text-[11.5px] leading-relaxed text-ink">{plain(def.summary)}</p>
                        {def.detail && !repeats(def.summary, def.detail) ? (
                          <p className="mt-1 text-[11px] leading-relaxed text-ink-2">{plain(def.detail)}</p>
                        ) : null}

                        {def.clauses.length > 0 ? (
                          <div className="mt-2.5 space-y-1.5 rounded-[6px] border border-hairline/70 bg-paper/45 px-2.5 py-2">
                            {def.clauses.map((clause) => (
                              <div key={clause.short}>
                                <div className="flex flex-wrap items-baseline gap-1.5">
                                  <span className="rounded-[3px] border border-hairline bg-panel px-1.5 py-[1px] text-[9px] font-medium text-ink">
                                    {clause.short}
                                  </span>
                                  <span className="text-[10px] text-ink">{clause.full}</span>
                                </div>
                                <div lang="th" className="mt-0.5 text-[9.5px] text-ink-2">
                                  {clause.th}
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : null}

                        {linkedSwitches.length > 0 ? (
                          <div className="mt-2.5 space-y-2">
                            {linkedSwitches.map((q) => (
                              <InterpretationSwitch key={q.id} question={q} showQuestion />
                            ))}
                          </div>
                        ) : null}
                      </article>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>

        {/* Legal interpretations log */}
        <section className="mt-8 border-t border-hairline pt-4">
          <h2 className="text-[12.5px] font-semibold text-ink">
            Legal Interpretation Notes ({QUESTIONS.length})
          </h2>
          <p className="mt-0.5 text-[10.5px] text-ink-2">
            Every engineering call where Bangkok statutes leave room for interpretation.
          </p>
          <div className="mt-2 divide-y divide-hairline/70">
            {QUESTIONS.map((q) => (
              <div key={q.id} className="py-2.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="num text-[9.5px] text-ink-2">#{q.id}</span>
                  <span className="text-[11px] font-medium text-ink">{q.question}</span>
                  <Chip tone={q.status === 'resolved' ? 'pass' : 'flag'}>
                    {q.status === 'resolved' ? 'Resolved' : 'Engine call'}
                  </Chip>
                </div>
                <p className="mt-1 text-[10.5px] leading-relaxed text-ink-2">{q.call}</p>
              </div>
            ))}
          </div>
        </section>

        <footer className="mt-6 border-t border-hairline pt-3 text-[10.5px] leading-relaxed text-ink-2">
          <p className="font-medium text-ink">
            Indicative feasibility study only — not a building permit decision.
          </p>
          <p className="mt-1">
            {meta.provenance ?? 'Data: BMA CPUD 2556; OpenStreetMap (ODbL).'} Confirm any development with the Bangkok Metropolitan Administration (BMA).
          </p>
        </footer>
      </div>
    </aside>
  );
}

/** True when `part` adds nothing to `whole` (same words, ignoring case, punctuation and spacing). */
export function repeats(whole: string, part: string): boolean {
  const norm = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}≥≤%]+/gu, ' ').trim();
  const p = norm(part);
  return !p || norm(whole).includes(p);
}
