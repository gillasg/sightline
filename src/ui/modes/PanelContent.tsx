import { useApp } from '../../app/store';
import { AllowedPanel } from './AllowedPanel';
import { ConceptsPanel } from './ConceptsPanel';

export function PanelContent() {
  const mode = useApp((s) => s.mode);
  return (
    <div className="px-3 pb-10 pt-3 lg:px-4">
      <p className="mb-3 text-[11px] leading-snug text-ink-2">
        {mode === 'allowed'
          ? 'The largest building the law allows on this plot, and the rules that shape it.'
          : 'Building options that fit inside the legal envelope, each re-measured by an independent checker.'}
      </p>
      {mode === 'allowed' ? <AllowedPanel /> : <ConceptsPanel />}
    </div>
  );
}
