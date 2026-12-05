import { describe, it, expect } from 'vitest';
import type { CheckResult } from '../../src/contracts';
import { checkConcept } from '../../src/checker';
import { ringIsSimple } from '../../src/checker/geometry';
import { randomCase, randomDesign, randomPlot } from './plots';

function walkNumbers(
  value: unknown,
  path: string,
  visit: (n: number, path: string) => void,
): void {
  if (typeof value === 'number') {
    visit(value, path);
    return;
  }
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) walkNumbers(value[i], `${path}[${i}]`, visit);
    return;
  }
  if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      walkNumbers(v, `${path}.${k}`, visit);
    }
  }
}

describe('plot generators', () => {
  it('produce CCW, simple, finite rings inside |x|,|y| < 5000', () => {
    for (let seed = 1; seed <= 120; seed++) {
      const ring = randomPlot(seed);
      expect(ring.length).toBeGreaterThanOrEqual(3);
      expect(ringIsSimple(ring), `seed ${seed}`).toBe(true);
      let signed = 0;
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i];
        const b = ring[(i + 1) % ring.length];
        signed += a[0] * b[1] - b[0] * a[1];
        expect(Number.isFinite(a[0])).toBe(true);
        expect(Number.isFinite(a[1])).toBe(true);
        expect(Math.abs(a[0])).toBeLessThan(5000);
        expect(Math.abs(a[1])).toBeLessThan(5000);
      }
      expect(signed).toBeGreaterThan(0); // CCW
    }
  });

  it('produce designs with finite prism data', () => {
    for (let seed = 1; seed <= 80; seed++) {
      const plot = randomPlot(seed);
      const design = randomDesign(seed, plot);
      for (const b of design.buildings) {
        for (const p of b.prisms) {
          expect(p.footprint.outer.length).toBeGreaterThanOrEqual(3);
          for (const [x, y] of p.footprint.outer) {
            expect(Number.isFinite(x)).toBe(true);
            expect(Number.isFinite(y)).toBe(true);
          }
          expect(Number.isFinite(p.z0)).toBe(true);
          expect(Number.isFinite(p.z1)).toBe(true);
          expect(Number.isFinite(p.floors)).toBe(true);
        }
      }
    }
  });
});

describe('checker fuzz — 2,000 seeded cases', () => {
  it('never throws, never emits NaN/Infinity, and keeps invariants', () => {
    const cases = 2000;
    for (let seed = 1; seed <= cases; seed++) {
      const input = randomCase(seed);
      let result: CheckResult;
      try {
        result = checkConcept(input);
      } catch (error) {
        throw new Error(`checkConcept threw on seed ${seed}: ${String(error)}`, { cause: error });
      }

      walkNumbers(result, 'result', (n, path) => {
        if (!Number.isFinite(n)) {
          throw new Error(`non-finite number at ${path} for seed ${seed}`);
        }
      });

      if (!(result.gfa >= 0)) {
        throw new Error(`negative GFA ${result.gfa} on seed ${seed}`);
      }
      if (!(result.pass <= result.total)) {
        throw new Error(`pass ${result.pass} > total ${result.total} on seed ${seed}`);
      }

      const open = result.rows.find((r) => r.ruleId === 'open-space-bc');
      if (open && open.measured !== null && open.measured > input.plotAreaM2 + 1e-6) {
        throw new Error(
          `open space ${open.measured} > plot ${input.plotAreaM2} on seed ${seed}`,
        );
      }

      const seen = new Set<string>();
      for (const row of result.rows) {
        if (seen.has(row.ruleId)) {
          throw new Error(`duplicate row ${row.ruleId} on seed ${seed}`);
        }
        seen.add(row.ruleId);
        if (row.measured !== null && row.limit !== null) {
          const unitOk =
            row.unit === 'm2' ||
            row.unit === 'm' ||
            row.unit === 'ratio' ||
            row.unit === '%' ||
            row.unit === 'spaces' ||
            row.unit === 'count' ||
            row.unit === '';
          if (!unitOk) throw new Error(`bad unit ${row.unit} on seed ${seed}`);
        }
      }
    }
  });
});
