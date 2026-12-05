import { useApp } from '../../app/store';
import { AllowedPanel } from './AllowedPanel';
import { ConceptsPanel } from './ConceptsPanel';

export function PanelContent() {
  const mode = useApp((s) => s.mode);
  return (
    <div className="px-3 pb-10 pt-3 lg:px-4">
      {mode === 'allowed' ? <AllowedPanel /> : <ConceptsPanel />}
    </div>
  );
}
