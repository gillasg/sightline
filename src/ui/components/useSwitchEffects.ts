import { useEffect, useRef, useState } from 'react';
import { engineInput, useApp } from '../../app/store';
import type { SwitchEffect } from '../../app/switchEffects';

/**
 * Measured effect of each interpretation switch on the current plot. Re-solves in a
 * dedicated background worker (debounced; a newer plot or setting supersedes the old run).
 * Returns null while measuring.
 */
export function useSwitchEffects(active: boolean): SwitchEffect[] | null {
  const plot = useApp((s) => s.plot);
  const site = useApp((s) => s.site);
  const buildingType = useApp((s) => s.buildingType);
  const settings = useApp((s) => s.settings);
  const overrides = useApp((s) => s.overrides);
  const conceptId = useApp((s) => s.selectedConcept);
  const [effects, setEffects] = useState<SwitchEffect[] | null>(null);
  const worker = useRef<Worker | null>(null);
  const seq = useRef(0);

  useEffect(() => {
    if (!active) return;
    const mySeq = ++seq.current;
    const timer = setTimeout(() => {
      worker.current?.terminate();
      const w = new Worker(new URL('../../app/switchEffects.worker.ts', import.meta.url), { type: 'module' });
      worker.current = w;
      w.onmessage = (ev: MessageEvent<{ seq: number; effects: SwitchEffect[] | null }>) => {
        if (ev.data.seq === seq.current) setEffects(ev.data.effects);
        w.terminate();
        if (worker.current === w) worker.current = null;
      };
      const input = engineInput(useApp.getState());
      w.postMessage({ seq: mySeq, input, conceptId });
    }, 400);
    return () => {
      clearTimeout(timer);
      setEffects(null);
    };
  }, [active, plot, site, buildingType, settings, overrides, conceptId]);

  useEffect(() => () => worker.current?.terminate(), []);
  return effects;
}
