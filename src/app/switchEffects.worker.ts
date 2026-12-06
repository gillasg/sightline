/// <reference lib="webworker" />
/** Background worker for the interpretation-switch effects (see switchEffects.ts). */
import type { ConceptKind, EngineInput } from '../contracts/engine';
import { switchEffects } from './switchEffects';

self.onmessage = (ev: MessageEvent<{ seq: number; input: EngineInput; conceptId: ConceptKind | null }>) => {
  const { seq, input, conceptId } = ev.data;
  try {
    (self as unknown as DedicatedWorkerGlobalScope).postMessage({ seq, effects: switchEffects(input, conceptId) });
  } catch (e) {
    (self as unknown as DedicatedWorkerGlobalScope).postMessage({ seq, effects: null, error: (e as Error).message });
  }
};
