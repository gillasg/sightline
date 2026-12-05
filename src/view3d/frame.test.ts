import { describe, expect, it } from 'vitest';
import {
  distance2,
  focusFromRing,
  ringCentroid,
  ringSignedArea,
  ringToThree,
  threeToWorld,
  worldToThree,
  worldToThreeXZ,
} from './frame';

const FOCUS = { x: 100, y: -200 };

describe('WORLD ↔ THREE frame', () => {
  it('maps (x east, y north, z up) to (x, z, −y)', () => {
    expect(worldToThree(103, -196, 5, FOCUS)).toEqual([3, 5, -4]);
    expect(worldToThreeXZ(103, -196, FOCUS)).toEqual([3, -4]);
  });

  it('round-trips through threeToWorld', () => {
    const [x, y, z] = threeToWorld(3, 5, -4, FOCUS);
    expect(x).toBeCloseTo(103, 9);
    expect(y).toBeCloseTo(-196, 9);
    expect(z).toBeCloseTo(5, 9);
  });

  it('puts the focus at the origin', () => {
    expect(worldToThree(FOCUS.x, FOCUS.y, 0, FOCUS)).toEqual([0, 0, 0]);
  });

  it('builds a ring at a real height', () => {
    expect(ringToThree([[101, -198]], 12, FOCUS)).toEqual([[1, 12, -2]]);
  });
});

describe('ring centroid', () => {
  const square: [number, number][] = [
    [0, 0],
    [10, 0],
    [10, 10],
    [0, 10],
  ];

  it('computes shoelace area (CCW positive)', () => {
    expect(ringSignedArea(square)).toBeCloseTo(100, 9);
  });

  it('computes the area centroid, not the bbox centre', () => {
    expect(ringCentroid(square)).toEqual([5, 5]);
    expect(focusFromRing(square)).toEqual({ x: 5, y: 5 });
  });

  it('falls back to the vertex mean for a degenerate ring', () => {
    expect(ringCentroid([[0, 0], [2, 0], [4, 0]])).toEqual([2, 0]);
  });

  it('measures distances', () => {
    expect(distance2([0, 0], [3, 4])).toBe(5);
  });
});
