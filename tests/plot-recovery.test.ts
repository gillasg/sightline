import { describe, expect, it } from 'vitest';
import type { Ring } from '../src/contracts/geometry';
import type { ContextBuilding, Road } from '../src/contracts/site';
import { cleanDrawnRing, footprintHug, nearestWideRoad, tallNeighbour } from '../src/app/plotRecovery';

const rect = (x: number, y: number, w: number, h: number): Ring => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
const bld = (id: string, fp: Ring, height: number, name?: string): ContextBuilding => ({ id, footprint: fp, height, source: 'bma', estimated: false, name });
const road = (id: string, y: number, w: number): Road =>
  ({ id, name: `Road ${id}`, centreline: [[-500, y], [500, y]], rowWidth: w, publicAccess: true }) as unknown as Road;

describe('cleanDrawnRing', () => {
  it('drops micro-vertices and near-collinear clicks along a street edge', () => {
    const drawn: Ring = [[0, 0], [8, 0.2], [8.5, 0.2], [20, 0], [20, 15], [0, 15]];
    const r = cleanDrawnRing(drawn);
    expect(r).toHaveLength(4);
    // the street edge stays one 20 m edge
    expect(Math.hypot(r[1][0] - r[0][0], r[1][1] - r[0][1])).toBeGreaterThan(19);
  });
  it('keeps real corners', () => {
    expect(cleanDrawnRing(rect(0, 0, 30, 20))).toHaveLength(4);
    const L: Ring = [[0, 0], [30, 0], [30, 10], [15, 10], [15, 25], [0, 25]];
    expect(cleanDrawnRing(L)).toHaveLength(6);
  });
});

describe('footprintHug', () => {
  const b = bld('b1', rect(0, 0, 20, 20), 30);
  it('flags a plot traced around a building', () => {
    expect(footprintHug(rect(-1, -1, 22, 22), [b])?.footprintM2).toBeCloseTo(400, 0);
  });
  it('ignores a real parcel with yard around the building', () => {
    expect(footprintHug(rect(-8, -8, 36, 36), [b])).toBeNull();
  });
  it('ignores a plot beside the building', () => {
    expect(footprintHug(rect(40, 0, 20, 20), [b])).toBeNull();
  });
});

describe('tallNeighbour / nearestWideRoad', () => {
  const plot = rect(0, 0, 20, 20);
  it('finds the tallest > 23 m building within 80 m, by name', () => {
    const t = tallNeighbour(plot, [bld('a', rect(50, 0, 20, 20), 60), bld('b', rect(0, 60, 20, 20), 150, 'Tower B'), bld('c', rect(300, 0, 20, 20), 200)]);
    expect(t?.building.id).toBe('b');
    expect(t?.label).toBe('Tower B (~150 m)');
  });
  it('returns null when nothing nearby exceeds 23 m', () => {
    expect(tallNeighbour(plot, [bld('a', rect(30, 0, 10, 10), 20)])).toBeNull();
  });
  it('picks a wide road within reach and the edge facing it', () => {
    const c = nearestWideRoad(plot, [road('alley', -4, 6), road('main', 60, 20)], 10, 60);
    expect(c?.road.id).toBe('main');
    expect(c?.edgeIndex).toBe(2); // top edge, y = 20
    expect(nearestWideRoad(plot, [road('main', 100, 20)], 10, 60)).toBeNull();
  });
});
