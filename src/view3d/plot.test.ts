import { describe, expect, it } from 'vitest';
import type { ContextBuilding } from '../contracts/site';
import type { Ring } from '../contracts/geometry';
import {
  edgeMidpoints,
  findPlotOverlaps,
  findSelfIntersections,
  insertVertex,
  midpoint,
  moveVertex,
  pointInRing,
  ringBBox,
  ringIsSimple,
  segmentsIntersect,
} from './plot';

const SQUARE: Ring = [
  [0, 0],
  [10, 0],
  [10, 10],
  [0, 10],
];

describe('self-intersection guard', () => {
  it('accepts a simple square (adjacent + wrap edges are not crossings)', () => {
    expect(findSelfIntersections(SQUARE)).toEqual([]);
    expect(ringIsSimple(SQUARE)).toBe(true);
  });

  it('rejects a bow-tie', () => {
    const bow: Ring = [
      [0, 0],
      [10, 10],
      [10, 0],
      [0, 10],
    ];
    expect(findSelfIntersections(bow).length).toBeGreaterThan(0);
    expect(ringIsSimple(bow)).toBe(false);
  });

  it('rejects a vertex dropped onto a non-adjacent edge', () => {
    const r: Ring = [
      [0, 0],
      [10, 0],
      [10, 10],
      [5, 0],
      [0, 10],
    ];
    expect(ringIsSimple(r)).toBe(false);
  });

  it('rejects zero-length edges', () => {
    const r: Ring = [
      [0, 0],
      [10, 0],
      [10, 0],
      [10, 10],
      [0, 10],
    ];
    expect(ringIsSimple(r)).toBe(false);
  });

  it('detects a proper crossing and ignores a disjoint pair', () => {
    expect(segmentsIntersect([0, 0], [10, 10], [0, 10], [10, 0])).toBe(true);
    expect(segmentsIntersect([0, 0], [1, 1], [5, 5], [6, 6])).toBe(false);
  });
});

describe('ring editing', () => {
  it('inserts a vertex on an edge at its midpoint', () => {
    const { ring, index } = insertVertex(SQUARE, 0);
    expect(ring).toHaveLength(5);
    expect(index).toBe(1);
    expect(ring[1]).toEqual([5, 0]);
    expect(ringIsSimple(ring)).toBe(true);
  });

  it('inserts on the wrap edge', () => {
    const { ring, index } = insertVertex(SQUARE, 3);
    expect(index).toBe(4);
    expect(ring[4]).toEqual([0, 5]);
  });

  it('moves a vertex without mutating the input', () => {
    const moved = moveVertex(SQUARE, 2, [12, 12]);
    expect(moved[2]).toEqual([12, 12]);
    expect(SQUARE[2]).toEqual([10, 10]);
  });

  it('lists midpoints', () => {
    expect(midpoint([0, 0], [10, 0])).toEqual([5, 0]);
    expect(edgeMidpoints(SQUARE)).toHaveLength(4);
  });
});

describe('plot containment', () => {
  it('finds interior points and rejects outside points', () => {
    expect(pointInRing([5, 5], SQUARE)).toBe(true);
    expect(pointInRing([15, 5], SQUARE)).toBe(false);
  });

  it('computes the ring bbox', () => {
    expect(ringBBox(SQUARE)).toEqual({ minX: 0, minY: 0, maxX: 10, maxY: 10 });
  });
});

describe('ghost detection', () => {
  const building = (id: string, ring: Ring): ContextBuilding => ({
    id,
    footprint: ring,
    height: 12,
    source: 'bma',
    estimated: false,
  });

  it('finds context buildings overlapping the plot and skips far ones', () => {
    const inside = building('inside', [
      [2, 2],
      [4, 2],
      [4, 4],
      [2, 4],
    ]);
    const crossing = building('crossing', [
      [9, 9],
      [13, 9],
      [13, 13],
      [9, 13],
    ]);
    const far = building('far', [
      [100, 100],
      [101, 100],
      [101, 101],
      [100, 101],
    ]);
    const ids = findPlotOverlaps([inside, crossing, far], SQUARE).map((b) => b.id);
    expect(ids).toContain('inside');
    expect(ids).toContain('crossing');
    expect(ids).not.toContain('far');
  });
});
