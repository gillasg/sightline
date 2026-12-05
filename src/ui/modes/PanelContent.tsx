import { useApp } from '../../app/store';
import { Section } from '../../app/Section';
import { AllowedPanel } from './AllowedPanel';
import { ConceptsPanel } from './ConceptsPanel';

export function PanelContent() {
  const mode = useApp((s) => s.mode);
  return (
    <div className="px-3 pb-10 pt-3 lg:px-4">
      {mode === 'allowed' ? <AllowedPanel /> : <ConceptsPanel />}
      <section className="mt-6 border-t border-hairline pt-3">
        <h3 className="smallcaps m-0 mb-1 text-[10px] text-ink-2">Section · the sightline</h3>
        <Section />
      </section>
    </div>
  );
}
