/// <reference lib="webworker" />
/**
 * Engine worker: envelope first (fast frame), then concepts + independent checks.
 * Requests carry a revision; a newer request arriving mid-solve wins, because
 * the main thread drops stale responses and may terminate/respawn us.
 */
import type { WorkerRequest, WorkerResponse, CheckResult } from '../contracts/engine';
import { solveEnvelope, solveConcepts, guardedSite, tuneFor } from '../engine/solve';
import { checkConcept } from '../checker';

const post = (m: WorkerResponse) => (self as unknown as DedicatedWorkerGlobalScope).postMessage(m);
let latest = 0;

self.onmessage = (ev: MessageEvent<WorkerRequest>) => {
  const msg = ev.data;
  if (msg.type === 'tune') {
    // live tuner: re-stack the concept, then the independent checker measures it (never the tuner)
    const { seq, input, concept, params } = msg.req;
    try {
      const t0 = performance.now();
      const t = tuneFor(input, concept, params);
      if (!t) {
        post({ type: 'error', rev: -1, message: 'Tuner: plot is not valid' });
        return;
      }
      const check = checkConcept({ ...t.checkInput, buildingType: input.buildingType, settings: input.settings, concept: t.out.concept });
      post({ type: 'tuned', seq, out: t.out, check, ms: performance.now() - t0 });
    } catch (e) {
      post({ type: 'error', rev: -1, message: `Tuner: ${(e as Error).message}` });
    }
    return;
  }
  if (msg.type !== 'solve') return;
  const input = msg.input;
  latest = input.rev;
  try {
    const result = solveEnvelope(input);
    post({ type: 'envelope', rev: input.rev, result });
    // Yield so a newer request queued meanwhile can supersede the slow part.
    setTimeout(() => {
      if (latest !== input.rev) return;
      try {
        const t0 = performance.now();
        const concepts = solveConcepts(input, result);
        const t1 = performance.now();
        const checks: CheckResult[] = concepts.map((concept) =>
          checkConcept({
            plot: result.plot, plotAreaM2: result.plotAreaM2, buildingType: input.buildingType, settings: input.settings,
            roadEdges: result.roadEdges, site: guardedSite(input, result), farCapM2: result.farCap.total, concept,
          }),
        );
        if (latest !== input.rev) return;
        post({ type: 'concepts', rev: input.rev, concepts, checks, timingsMs: { concepts: t1 - t0, checker: performance.now() - t1 } });
      } catch (e) {
        post({ type: 'error', rev: input.rev, message: (e as Error).message });
      }
    }, 0);
  } catch (e) {
    post({ type: 'error', rev: input.rev, message: (e as Error).message });
  }
};
