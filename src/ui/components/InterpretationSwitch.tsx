import { useApp } from '../../app/store';
import { Segmented } from './Primitives';
import { SWITCH_LABEL, SWITCH_OPTIONS, type SwitchQuestion } from '../registry';
import type { SwitchEffect } from '../../app/switchEffects';
import { cn } from '../cn';

/** What each switch changes in the live result, in one line. */
const IMPACT: Partial<Record<SwitchQuestion['switch'], string>> = {
  parkingBaseIncludesParking: 'Adjusts the required parking count and the podium-vs-sellable split.',
  paversPermeable: 'Counts grass pavers toward the 50% permeable open-space requirement.',
  permeableBase: 'Sets how much open space must stay soil; the fire road never counts.',
  cornerRule: 'Picks which road’s 2:1 height plane caps a corner plot.',
  roadReach: 'Decides which roads count for the hotel, office and retail road-width test.',
};

/** Ochre, live interpretation switch. The answer is our call, not law. */
export function InterpretationSwitch({
  question,
  showQuestion = false,
  effect,
}: {
  question: SwitchQuestion;
  showQuestion?: boolean;
  /** Measured effect of flipping this switch on the current plot; null while measuring. */
  effect?: SwitchEffect | null;
}) {
  const value = useApp((s) => s.settings.interpretations[question.switch]);
  const setInterpretation = useApp((s) => s.setInterpretation);
  const options = SWITCH_OPTIONS[question.switch];
  const selected = options.find((o) => o.value === value);

  return (
    <div className="rounded-[2px] border border-flag/40 bg-panel px-2 py-1.5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-baseline gap-1.5">
            <span className="num text-[9px] text-flag">#{question.id}</span>
            <span className="smallcaps text-[9px] leading-none text-flag">{SWITCH_LABEL[question.switch]}</span>
          </div>
          {showQuestion ? (
            <p className="mt-1 text-[10px] leading-snug text-ink-2">{question.question}</p>
          ) : null}
        </div>
      </div>
      <Segmented
        value={value as string | boolean}
        options={options.map((o) => ({ value: o.value, label: o.label, title: o.hint }))}
        onChange={(v) => setInterpretation(question.switch, v as never)}
        ariaLabel={SWITCH_LABEL[question.switch]}
        tone="flag"
        full
        className="mt-1.5"
      />
      {selected?.hint ? <p className="mt-1 text-[9px] leading-snug text-ink-2">{selected.hint}</p> : null}
      {IMPACT[question.switch] ? (
        <p data-testid="switch-impact" className="mt-0.5 text-[9px] italic leading-snug text-ink-3">
          {IMPACT[question.switch]}
        </p>
      ) : null}
      {effect !== undefined ? (
        <p
          data-testid="switch-effect"
          className={cn('mt-1 text-[9.5px] leading-snug', effect?.changed ? 'font-medium text-ink' : 'text-ink-2')}
        >
          {effect ? effect.text : 'Measuring the effect on this plot…'}
        </p>
      ) : null}
    </div>
  );
}
