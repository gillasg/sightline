/**
 * Geometry primitives (frozen contract). All coordinates are WORLD-frame
 * metres (see frame.ts) unless a type says otherwise.
 */

/** [x, y] metres, WORLD frame. */
export type Vec2 = [number, number];
/** [x, y, z] metres, WORLD frame, z up. */
export type Vec3 = [number, number, number];

/**
 * A closed ring. Not repeated: the last vertex is NOT equal to the first.
 * Outer rings are counter-clockwise (positive shoelace area); holes clockwise.
 */
export type Ring = Vec2[];

export interface Polygon {
  outer: Ring;
  holes: Ring[];
}

/** Zero or more disjoint polygons. An empty array is a valid "nothing". */
export type MultiPolygon = Polygon[];

/** Open polyline (roads, ROW lines). */
export type Polyline = Vec2[];

export interface BBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}
