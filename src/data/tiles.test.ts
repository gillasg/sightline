import { describe, expect, it } from 'vitest';
import { emptyTile, parseTileKey, tileBBox, tileKey, tileKeysForBBox } from './tiles';

describe('tile key maths', () => {
  it('floors coordinates into 250 m squares', () => {
    expect(tileKey(0, 0)).toBe('0_0');
    expect(tileKey(249.9, 249.9)).toBe('0_0');
    expect(tileKey(250, 250)).toBe('1_1');
    expect(tileKey(-0.1, -250)).toBe('-1_-1');
    expect(tileKey(-250, 0)).toBe('-1_0');
  });

  it('round-trips keys', () => {
    expect(parseTileKey('12_-3')).toEqual({ ix: 12, iy: -3 });
    expect(parseTileKey('nope')).toBeNull();
  });

  it('derives the same bbox for a missing tile', () => {
    expect(tileBBox('3_4')).toEqual({ minX: 750, minY: 1000, maxX: 1000, maxY: 1250 });
    expect(emptyTile('3_4')).toEqual({
      key: '3_4',
      bbox: { minX: 750, minY: 1000, maxX: 1000, maxY: 1250 },
      buildings: [],
      roadAreas: [],
      water: [],
    });
  });

  it('enumerates every intersecting tile, row-major', () => {
    const keys = tileKeysForBBox({ minX: -10, minY: 240, maxX: 260, maxY: 260 });
    expect(keys).toEqual(['-1_0', '0_0', '1_0', '-1_1', '0_1', '1_1']);
  });
});
