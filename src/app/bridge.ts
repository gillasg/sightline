/**
 * Main-thread side of the engine worker.
 * - latest-wins: while a solve runs, only the newest pending input is kept;
 * - stale responses (rev < latest sent) are dropped;
 * - overrun: if a solve takes longer than OVERRUN_MS the worker is terminated
 *   and respawned, the last good result stays on screen ("recalculating…").
 */
import type { EngineInput, EngineResult, Concept, CheckResult, WorkerResponse } from '../contracts/engine';

const OVERRUN_MS = 6000;

export interface BridgeHandlers {
  onEnvelope(result: EngineResult): void;
  onConcepts(rev: number, concepts: Concept[], checks: CheckResult[], timings: Record<string, number>): void;
  onError(rev: number, message: string): void;
  onBusy(busy: boolean): void;
}

export class EngineBridge {
  private worker: Worker | null = null;
  private inflight: EngineInput | null = null;
  private pending: EngineInput | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private lastRev = 0;

  constructor(private h: BridgeHandlers) {}

  private spawn(): Worker {
    const w = new Worker(new URL('./engine.worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (ev: MessageEvent<WorkerResponse>) => this.receive(ev.data);
    w.onerror = (ev) => {
      ev.preventDefault();
      const rev = this.inflight?.rev ?? 0;
      this.h.onError(rev, ev.message || 'Engine crashed');
      this.restart();
    };
    return w;
  }

  solve(input: EngineInput): void {
    this.lastRev = Math.max(this.lastRev, input.rev);
    if (this.inflight) {
      this.pending = input;
      return;
    }
    this.start(input);
  }

  private start(input: EngineInput) {
    if (!this.worker) this.worker = this.spawn();
    this.inflight = input;
    this.h.onBusy(true);
    this.worker.postMessage({ type: 'solve', input });
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.h.onError(input.rev, 'Calculation took too long; showing the last result.');
      this.restart();
    }, OVERRUN_MS);
  }

  private restart() {
    this.worker?.terminate();
    this.worker = null;
    this.inflight = null;
    if (this.timer) clearTimeout(this.timer);
    const next = this.pending;
    this.pending = null;
    if (next) this.start(next);
    else this.h.onBusy(false);
  }

  private next() {
    if (this.timer) clearTimeout(this.timer);
    this.inflight = null;
    const p = this.pending;
    this.pending = null;
    if (p) this.start(p);
    else this.h.onBusy(false);
  }

  private receive(m: WorkerResponse) {
    if (m.type === 'envelope') {
      if (m.rev >= this.lastRev) this.h.onEnvelope(m.result);
      // A newer input is waiting: skip this rev's concepts and move on.
      if (this.pending) {
        this.worker?.terminate();
        this.worker = null;
        this.next();
      }
      return;
    }
    if (m.type === 'concepts') {
      if (m.rev >= this.lastRev) this.h.onConcepts(m.rev, m.concepts, m.checks, m.timingsMs);
      this.next();
      return;
    }
    if (m.type === 'error') {
      this.h.onError(m.rev, m.message);
      this.next();
    }
  }

  dispose() {
    this.worker?.terminate();
    this.worker = null;
  }
}
