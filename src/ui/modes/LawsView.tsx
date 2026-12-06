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
 * Full top-level Laws & Plan view organized by the 4 real Bangkok statutes
 * plus supporting checks, live plot status, Thai statutory text, and deep-link scroll/highlight.
 */
export function LawsView() {
  const result = useApp((s) => s.result);
  const site = useApp((s) => s.site);
  const presetId = useApp((s) => s.presetId);
  const lawTarget = useApp((s) => s.lawTarget);
  const closeLaws = useApp((s) => s.closeLaws);
  const hasEntered3D = useApp((s) => s.hasEntered3D);
  const prevMode = useApp((s) => s.prevMode);

  const appByRule = new Map((result?.rules ?? []).map((r) => [r.ruleId, r]));
  const switches = switchQuestions();
  const switchByQuestion = new Map(switches.map((q) => [q.id, q]));
  const meta = siteMetaFor(site, presetId);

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
    <div className="sl-scroll absolute inset-0 z-20 overflow-y-auto overscroll-contain bg-paper pt-[56px] lg:pt-[48px]">
      <div className="mx-auto max-w-[920px] px-4 pb-20 pt-6 sm:px-6 lg:px-8">
        {/* Top bar inside view: back button + title */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline pb-5">
          <div>
            <button
              type="button"
              onClick={closeLaws}
              className="sl-focus mb-3 inline-flex items-center gap-1.5 rounded-[6px] border border-hairline bg-panel px-3 py-1.5 text-[11.5px] font-medium text-ink transition-colors hover:bg-paper"
            >
              <span aria-hidden="true">←</span>
              <span>
                {hasEntered3D
                  ? `Back to 3D (${prevMode === 'concepts' ? 'Concept Designs' : 'Allowed Envelope'})`
                  : 'Back to 2D Map'}
              </span>
            </button>
            <h1 className="text-[22px] font-semibold tracking-tight text-ink">
              Bangkok Zoning &amp; Building Control Laws
            </h1>
            <p className="mt-1 max-w-[620px] text-[12.5px] leading-relaxed text-ink-2">
              Every rule enforced by the 3D envelope engine and independent checker, organized by primary statute with live values for your current plot.
            </p>
          </div>
          <div className="rounded-[8px] border border-hairline bg-panel px-3.5 py-2.5 text-[11px] text-ink-2">
            <div className="font-medium text-ink">{RULES.length} statutory rules &amp; checks</div>
            <div className="mt-0.5">{PLAN_STATUS}</div>
          </div>
        </div>

        {/* Quick statute jump bar */}
        <nav aria-label="Statutes" className="mt-4 flex flex-wrap gap-1.5">
          {STATUTE_GROUPS.map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => jumpToGroup(g.id)}
              className="sl-focus rounded-full border border-hairline bg-panel px-3 py-1 text-[11px] text-ink-2 transition-colors hover:border-ink/40 hover:text-ink"
            >
              {g.title.replace(/ \(.*\)$/, '')}
            </button>
          ))}
        </nav>

        {/* Statute groups */}
        <div className="mt-8 space-y-10">
          {STATUTE_GROUPS.map((group) => {
            const defs = group.ruleIds
              .map((id) => RULE_MAP.get(id))
              .filter((d): d is RuleDef => Boolean(d));
            return (
              <section key={group.id} id={`statute-${group.id}`} className="scroll-mt-16">
                <div className="border-b border-hairline pb-3">
                  <h2 className="text-[16px] font-semibold tracking-tight text-ink">{group.title}</h2>
                  <div lang="th" className="mt-0.5 text-[11px] text-ink-2">
                    {group.thai}
                  </div>
                  <p className="mt-1.5 text-[12px] leading-relaxed text-ink-2">{group.subtitle}</p>
                </div>

                <div className="mt-3 divide-y divide-hairline/80 rounded-[10px] border border-hairline bg-panel">
                  {defs.map((def) => {
                    const app = appByRule.get(def.id);
                    const linkedSwitches = (def.questions ?? [])
                      .map((qid) => switchByQuestion.get(qid))
                      .filter((q): q is NonNullable<typeof q> => Boolean(q));

                    return (
                      <article
                        key={def.id}
                        id={`law-${def.id}`}
                        className="scroll-mt-24 px-4 py-4 transition-colors sm:px-5"
                      >
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-[13.5px] font-semibold text-ink">{def.title}</h3>
                            {!def.isLaw ? <Chip tone="plain">Design check · not law</Chip> : null}
                            {app?.status === 'binding' ? <Chip tone="solid">Binding on plot</Chip> : null}
                            {app?.status === 'off' ? <Chip tone="fail">Ignored (What-if)</Chip> : null}
                          </div>
                          {app ? (
                            <span className="num text-[11px] font-medium text-ink">{plain(app.value)}</span>
                          ) : null}
                        </div>

                        <p className="mt-1.5 text-[12.5px] leading-relaxed text-ink">{plain(def.summary)}</p>
                        <p className="mt-1 text-[11.5px] leading-relaxed text-ink-2">{plain(def.detail)}</p>

                        {def.clauses.length > 0 ? (
                          <div className="mt-3 grid gap-2 rounded-[6px] border border-hairline/70 bg-paper/45 px-3 py-2.5 sm:grid-cols-2">
                            {def.clauses.map((clause) => (
                              <div key={clause.short}>
                                <div className="flex flex-wrap items-baseline gap-1.5">
                                  <span className="rounded-[3px] border border-hairline bg-panel px-1.5 py-[1px] text-[9.5px] font-medium text-ink">
                                    {clause.short}
                                  </span>
                                  <span className="text-[10.5px] text-ink">{clause.full}</span>
                                </div>
                                <div lang="th" className="mt-0.5 text-[10px] text-ink-2">
                                  {clause.th}
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : null}

                        {linkedSwitches.length > 0 ? (
                          <div className="mt-3 grid gap-2 sm:grid-cols-2">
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
        <section className="mt-12 border-t border-hairline pt-6">
          <h2 className="text-[15px] font-semibold text-ink">
            Legal Interpretation Notes ({QUESTIONS.length})
          </h2>
          <p className="mt-1 text-[11.5px] text-ink-2">
            Where Bangkok statutes leave legitimate room for interpretation, every engineering call is documented below.
          </p>
          <div className="mt-3 divide-y divide-hairline/70 rounded-[10px] border border-hairline bg-panel">
            {QUESTIONS.map((q) => (
              <div key={q.id} className="px-4 py-3 sm:px-5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="num text-[10px] text-ink-2">#{q.id}</span>
                  <span className="text-[12px] font-medium text-ink">{q.question}</span>
                  <Chip tone={q.status === 'resolved' ? 'pass' : 'flag'}>
                    {q.status === 'resolved' ? 'Resolved' : 'Engine call'}
                  </Chip>
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-ink-2">{q.call}</p>
              </div>
            ))}
          </div>
        </section>

        <footer className="mt-8 border-t border-hairline pt-4 text-[11px] leading-relaxed text-ink-2">
          <p className="font-medium text-ink">
            Indicative feasibility study only — not a building permit decision.
          </p>
          <p className="mt-1">
            {meta.provenance ?? 'Data: BMA CPUD 2556; OpenStreetMap (ODbL).'} Confirm any development with the Bangkok Metropolitan Administration (BMA) and relevant authorities.
          </p>
        </footer>
      </div>
    </div>
  );
}
