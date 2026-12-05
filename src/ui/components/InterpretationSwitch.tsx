import { useApp } from '../../app/store';
import { Segmented } from './Primitives';
import { SWITCH_LABEL, SWITCH_OPTIONS, type SwitchQuestion } from '../registry';

/** Ochre, live interpretation switch. The answer is our call, not law. */
export function InterpretationSwitch({
  question,
  showQuestion = false,
}: {
  question: SwitchQuestion;
  showQuestion?: boolean;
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
    </div>
  );
}
