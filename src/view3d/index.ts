/**
 * Public API of the 3D view.
 *
 *   const viewer = createViewer(el, { onPlotChange, onRefuse });
 *   viewer.setContext(buildings, roads);
 *   viewer.setPlot(ring, roadEdgeIndices);
 *   viewer.setResult(result, checks);
 *   viewer.setView({ mode: 'allowed', regime: 'ordinary', ... });
 *
 * React consumers normally use <Viewport3D /> from ./Viewport3D.
 */
export { createViewer } from './viewer';
export type { Viewer, ViewerOptions, ViewerView, ViewerStats } from './viewer';
export { Viewport3D } from './Viewport3D';
export type { Viewport3DProps } from './Viewport3D';
export { computeSun, sunDirectionFrom, sunDirectionThree, BANGKOK } from './sun';
export type { SunPosition } from './sun';
export { ringCentroid, focusFromRing, worldToThree, threeToWorld, worldToThreeXZ } from './frame';
export { findSelfIntersections, ringIsSimple } from './plot';
