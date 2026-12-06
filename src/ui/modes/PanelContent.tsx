import { useApp } from '../../app/store';
import { AllowedPanel } from './AllowedPanel';
import { ConceptsPanel } from './ConceptsPanel';

export function PanelContent() {
  const mode = useApp((s) => s.mode);
  return (
    <div className="px-4 pb-6 pt-4">
      {mode === 'concepts' ? <ConceptsPanel /> : <AllowedPanel />}
    </div>
  );
}
