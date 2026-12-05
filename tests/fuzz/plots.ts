/**
 * Seeded plot and design generators for the independent checker fuzz harness.
 *
 * Plot rings are in WORLD metres around zone Y.10, CCW, simple (non
 * self-intersecting) and inside |x|, |y| < 5000. The generators are exported
 * separately so the lead can feed the same cases to the engine later.
 */
import type {
  CheckInput,
  Concept,
  ConceptKind,
  Design,
  DesignBuilding,
  EdgeTag,
  Polygon,
  Prism,
  ResolvedRoadEdge,
  Ring,
  Road,
  SiteContext,
  SiteElementKind,
  Use,
  Vec2,
} from '../../src/contracts';
import { defaultSettings } from '../../src/contracts';
import { roadSetback } from '../../src/law';

export type Rng = () => number;

/** Fast deterministic PRNG (mulberry32). */
export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function rnd(rng: Rng, lo: number, hi: number): number {
  return lo + (hi - lo) * rng();
}

function rndInt(rng: Rng, lo: number, hi: number): number {
  return Math.floor(rnd(rng, lo, hi + 1 - 1e-9));
}

function pick<T>(rng: Rng, items: readonly T[]): T {
  return items[Math.min(items.length - 1, Math.floor(rng() * items.length))];
}

function shoelace(ring: Ring): number {
  const n = ring.length;
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % n];
    sum += a[0] * b[1] - b[0] * a[1];
  }
  return sum / 2;
}

function ccw(ring: Ring): Ring {
  return shoelace(ring) < 0 ? [...ring].reverse() : ring;
}

function localHull(points: Ring): Ring {
  const pts = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (pts.length <= 2) return pts;
  const cross = (o: Vec2, a: Vec2, b: Vec2) =>
    (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower: Ring = [];
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
    lower.push(p);
  }
  const upper: Ring = [];
  for (let i = pts.length - 1; i >= 0; i--) {
    const p = pts[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop();
    upper.push(p);
  }
  upper.pop();
  lower.pop();
  return lower.concat(upper);
}

function isSimple(ring: Ring): boolean {
  const n = ring.length;
  if (n < 3 || Math.abs(shoelace(ring)) < 1e-9) return false;
  const orient = (a: Vec2, b: Vec2, c: Vec2) => {
    const v = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    return v > 1e-10 ? 1 : v < -1e-10 ? -1 : 0;
  };
  const on = (a: Vec2, b: Vec2, p: Vec2) =>
    p[0] >= Math.min(a[0], b[0]) - 1e-9 &&
    p[0] <= Math.max(a[0], b[0]) + 1e-9 &&
    p[1] >= Math.min(a[1], b[1]) - 1e-9 &&
    p[1] <= Math.max(a[1], b[1]) + 1e-9;
  const hit = (a: Vec2, b: Vec2, c: Vec2, d: Vec2) => {
    const o1 = orient(a, b, c);
    const o2 = orient(a, b, d);
    const o3 = orient(c, d, a);
    const o4 = orient(c, d, b);
    if (o1 !== o2 && o3 !== o4) return true;
    if (o1 === 0 && on(a, b, c)) return true;
    if (o2 === 0 && on(a, b, d)) return true;
    if (o3 === 0 && on(c, d, a)) return true;
    if (o4 === 0 && on(c, d, b)) return true;
    return false;
  };
  for (let i = 0; i < n; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % n];
    for (let j = i + 1; j < n; j++) {
      if (j === i + 1 || (i === 0 && j === n - 1)) continue;
      if (hit(a, b, ring[j], ring[(j + 1) % n])) return false;
    }
  }
  return true;
}

function scaleToArea(points: Ring, targetArea: number): Ring {
  const area = Math.abs(shoelace(points));
  if (!(area > 1e-9) || !(targetArea > 0)) return points;
  const s = Math.sqrt(targetArea / area);
  return points.map(([x, y]) => [x * s, y * s] as Vec2);
}

function place(points: Ring, cx: number, cy: number, angle: number): Ring {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return points.map(([x, y]) => [cx + x * c - y * s, cy + x * s + y * c] as Vec2);
}

function starPoints(rng: Rng, n: number, inner: number, outer: number): Ring {
  const angles = Array.from({ length: n }, () => rnd(rng, 0, Math.PI * 2)).sort((a, b) => a - b);
  return angles.map((a, i) => {
    const r = i % 2 === 0 ? outer : inner;
    const jitter = rnd(rng, 0.75, 1.25);
    return [Math.cos(a) * r * jitter, Math.sin(a) * r * jitter] as Vec2;
  });
}

const L_SHAPE: Ring = [
  [0, 0],
  [1, 0],
  [1, 0.4],
  [0.4, 0.4],
  [0.4, 1],
  [0, 1],
];
const U_SHAPE: Ring = [
  [0, 0],
  [1, 0],
  [1, 1],
  [0.7, 1],
  [0.7, 0.4],
  [0.3, 0.4],
  [0.3, 1],
  [0, 1],
];

function nearDegenerateBase(rng: Rng): Ring {
  const w = rnd(rng, 20, 45);
  const h = rnd(rng, 18, 40);
  return [
    [0, 0],
    [0.3, 0], // a deliberately tiny 0.3 m edge
    [w * 0.4, 0],
    [w * 0.8, 0], // collinear run
    [w, 0],
    [w, h * 0.5],
    [w, h],
    [w * 0.6, h],
    [w * 0.2, h], // collinear run
    [0, h],
    [0, h * 0.5],
  ];
}

function buildPlot(seed: number): Ring {
  const kind = ((seed % 9) + 9) % 9;
  const rng = mulberry32((seed * 2654435761) >>> 0);
  let targetArea =
    kind === 5 ? rnd(rng, 45, 55) : kind === 6 ? rnd(rng, 45000, 50000) : rnd(rng, 120, 15000);
  let local: Ring;
  switch (kind) {
    case 0: {
      const pts: Ring = Array.from({ length: rndInt(rng, 6, 12) }, () => [
        rnd(rng, -1, 1),
        rnd(rng, -1, 1),
      ]);
      local = localHull(pts);
      break;
    }
    case 1:
      local = starPoints(rng, rndInt(rng, 7, 12), 0.2, 1);
      break;
    case 2:
      local = starPoints(rng, rndInt(rng, 14, 26), 0.12, 1);
      break;
    case 3:
      local = L_SHAPE.map(([x, y]) => [x, y] as Vec2);
      break;
    case 4:
      local = U_SHAPE.map(([x, y]) => [x, y] as Vec2);
      break;
    case 5: {
      const pts: Ring = Array.from({ length: rndInt(rng, 5, 8) }, () => [
        rnd(rng, -1, 1),
        rnd(rng, -1, 1),
      ]);
      local = localHull(pts);
      break;
    }
    case 6:
      local = seed % 2 === 0 ? L_SHAPE.map(([x, y]) => [x, y] as Vec2) : U_SHAPE.map(([x, y]) => [x, y] as Vec2);
      break;
    case 7:
      local = nearDegenerateBase(rng);
      // Keep the deliberate 0.3 m edge and collinear runs unscaled.
      targetArea = Math.abs(shoelace(local));
      break;
    default: {
      const pts: Ring = Array.from({ length: rndInt(rng, 5, 9) }, () => [
        rnd(rng, -1, 1),
        rnd(rng, -1, 1),
      ]);
      local = localHull(pts);
      break;
    }
  }
  local = scaleToArea(ccw(local), targetArea);
  const cx = rnd(rng, -4200, 4200);
  const cy = rnd(rng, -4200, 4200);
  // Keep near-degenerate rings unrotated so collinear runs stay exactly
  // collinear (the self-intersection guard is deliberately strict).
  const angle = kind === 7 ? 0 : rnd(rng, 0, Math.PI * 2);
  return place(local, cx, cy, angle);
}

/** Random CCW simple plot ring in WORLD coords, |x|,|y| < 5000. */
export function randomPlot(seed: number): Ring {
  for (let attempt = 0; attempt < 40; attempt++) {
    const ring = buildPlot((seed + attempt * 7919) >>> 0);
    if (!isSimple(ring)) continue;
    let inside = true;
    for (const [x, y] of ring) {
      if (!(Math.abs(x) < 5000 && Math.abs(y) < 5000)) {
        inside = false;
        break;
      }
    }
    if (inside) return ccw(ring);
  }
  // Deterministic fallback: a valid 50 × 50 rectangle near the origin.
  return [
    [0, 0],
    [50, 0],
    [50, 50],
    [0, 50],
  ];
}

function bboxOf(ring: Ring): { minX: number; maxX: number; minY: number; maxY: number } {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [x, y] of ring) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  if (!Number.isFinite(minX)) return { minX: 0, maxX: 1, minY: 0, maxY: 1 };
  return { minX, maxX, minY, maxY };
}

function rectPoly(cx: number, cy: number, w: number, h: number): Polygon {
  const x0 = cx - w / 2;
  const x1 = cx + w / 2;
  const y0 = cy - h / 2;
  const y1 = cy + h / 2;
  return {
    outer: [
      [x0, y0],
      [x1, y0],
      [x1, y1],
      [x0, y1],
    ],
    holes: [],
  };
}

const USES: Use[] = ['residential', 'hotel', 'office', 'retail', 'lobby', 'parking', 'plant'];
const SITE_KINDS: SiteElementKind[] = [
  'fire-road',
  'fire-truck-pad',
  'ambulance-pad',
  'surface-parking',
  'permeable',
  'pavers',
  'paved',
  'driveway',
  'rear-lane',
  'light-court',
  'courtyard',
];

/** Random design with 0–3 buildings, occasional degenerate prisms and site elements. */
export function randomDesign(seed: number, plot: Ring): Design {
  const rng = mulberry32((seed * 2246822519 + 0x9e3779b9) >>> 0);
  const bbox = bboxOf(plot);
  const padX = Math.max(2, (bbox.maxX - bbox.minX) * 0.1);
  const padY = Math.max(2, (bbox.maxY - bbox.minY) * 0.1);
  const cx0 = bbox.minX - padX;
  const cx1 = bbox.maxX + padX;
  const cy0 = bbox.minY - padY;
  const cy1 = bbox.maxY + padY;

  const nBuildings = rndInt(rng, 0, 3);
  const buildings: DesignBuilding[] = [];
  for (let b = 0; b < nBuildings; b++) {
    const nPrisms = rndInt(rng, 1, 2);
    const prisms: Prism[] = [];
    for (let p = 0; p < nPrisms; p++) {
      const w = rng() < 0.08 ? rnd(rng, 0.2, 1.5) : rnd(rng, 8, 60);
      const h = rng() < 0.08 ? rnd(rng, 0.2, 1.5) : rnd(rng, 8, 60);
      const cx = rnd(rng, cx0, cx1);
      const cy = rnd(rng, cy0, cy1);
      const z0 = rng() < 0.12 ? -rnd(rng, 1, 6) : rng() < 0.1 ? rnd(rng, 0, 8) : 0;
      let z1 = z0 + rnd(rng, 3, 60);
      if (rng() < 0.05) z1 = z0 - 2; // inverted band: must not produce NaN
      prisms.push({
        footprint: rectPoly(cx, cy, w, h),
        z0,
        z1,
        floors: rndInt(rng, 0, 22),
        use: pick(rng, USES),
        countsGfa: rng() < 0.9,
      });
    }
    let topZ = 0;
    for (const p of prisms) if (p.z1 > topZ) topZ = p.z1;
    const deckSize = rnd(rng, 8, 14);
    const roofDeck =
      rng() < 0.5
        ? rectPoly(rnd(rng, cx0, cx1), rnd(rng, cy0, cy1), deckSize, deckSize).outer
        : undefined;
    buildings.push({
      id: `B${b + 1}`,
      regime: topZ >= 23 ? 'highrise' : 'ordinary',
      prisms,
      roofDeck,
      roofZ: topZ,
      topZ: topZ + rnd(rng, 0, 2),
    });
  }

  const site: { kind: SiteElementKind; area: Polygon }[] = [];
  const nSite = rndInt(rng, 0, 8);
  for (let i = 0; i < nSite; i++) {
    site.push({
      kind: pick(rng, SITE_KINDS),
      area: rectPoly(
        rnd(rng, cx0, cx1),
        rnd(rng, cy0, cy1),
        rnd(rng, 3, 30),
        rnd(rng, 3, 30),
      ),
    });
  }

  return {
    buildings,
    site,
    parking: {
      podium: rndInt(rng, 0, 250),
      surface: rndInt(rng, 0, 60),
      basement: rng() < 0.3 ? rndInt(rng, 0, 200) : 0,
    },
  };
}

const ZONE_IDS = ['Y10-1', 'Y10-4', 'Y10-7', 'Y10-11', 'Y10-13'] as const;
const TYPES = ['condo', 'hotel', 'office', 'retail'] as const;
const CONCEPT_IDS: ConceptKind[] = ['tower', 'lowrise-block', 'lowrise-cluster', 'shophouse-row', 'retail-block'];

function roadEdgeFor(
  side: 'bottom' | 'top' | 'left' | 'right',
  bbox: { minX: number; maxX: number; minY: number; maxY: number },
  width: number,
  rng: Rng,
): ResolvedRoadEdge {
  const ext = 40;
  let nearRow: Vec2[];
  let farRow: Vec2[];
  let centreline: Vec2[];
  if (side === 'bottom') {
    const y = bbox.minY;
    nearRow = [[bbox.minX - ext, y], [bbox.maxX + ext, y]];
    farRow = [[bbox.minX - ext, y - width], [bbox.maxX + ext, y - width]];
    centreline = [[bbox.minX - ext, y - width / 2], [bbox.maxX + ext, y - width / 2]];
  } else if (side === 'top') {
    const y = bbox.maxY;
    nearRow = [[bbox.minX - ext, y], [bbox.maxX + ext, y]];
    farRow = [[bbox.minX - ext, y + width], [bbox.maxX + ext, y + width]];
    centreline = [[bbox.minX - ext, y + width / 2], [bbox.maxX + ext, y + width / 2]];
  } else if (side === 'left') {
    const x = bbox.minX;
    nearRow = [[x, bbox.minY - ext], [x, bbox.maxY + ext]];
    farRow = [[x - width, bbox.minY - ext], [x - width, bbox.maxY + ext]];
    centreline = [[x - width / 2, bbox.minY - ext], [x - width / 2, bbox.maxY + ext]];
  } else {
    const x = bbox.maxX;
    nearRow = [[x, bbox.minY - ext], [x, bbox.maxY + ext]];
    farRow = [[x + width, bbox.minY - ext], [x + width, bbox.maxY + ext]];
    centreline = [[x + width / 2, bbox.minY - ext], [x + width / 2, bbox.maxY + ext]];
  }
  const setback = roadSetback(width);
  const road: Road = {
    id: `fuzz-road-${side}`,
    name: `Fuzz ${side} road`,
    centreline,
    rowWidth: width,
    rowSource: pick(rng, ['official', 'measured', 'override'] as const),
    publicAccess: rng() < 0.8,
    continuity10m: pick(rng, ['yes', 'no', 'unknown'] as const),
  };
  return {
    edgeIndex: rndInt(rng, 0, 3),
    road,
    widthUsed: width,
    nearRow,
    farRow,
    setbackDatum: setback.datum === 'row' ? nearRow : centreline,
    setbackM: setback.distanceM,
    clippedM2: 0,
  };
}

/** A full random CheckInput, ready for checkConcept (or the engine later). */
export function randomCase(seed: number): CheckInput {
  const rng = mulberry32((seed * 1103515245 + 12345) >>> 0);
  const plot = randomPlot(seed);
  const area = Math.abs(shoelace(plot));
  const bbox = bboxOf(plot);
  const type = pick(rng, TYPES);
  const settings = defaultSettings(type);
  settings.rainBonusPct = rnd(rng, 0, 20);
  settings.efficiencyPct = pick(rng, [60, 70, 75, 80]);
  settings.interpretations = {
    ...settings.interpretations,
    permeableBase: pick(rng, ['provided', 'required'] as const),
    cornerRule: pick(rng, ['nearest', 'wider'] as const),
    paversPermeable: rng() < 0.5,
  };

  const nRoads = rndInt(rng, 0, 2);
  const roadEdges: ResolvedRoadEdge[] = [];
  for (let i = 0; i < nRoads; i++) {
    roadEdges.push(
      roadEdgeFor(pick(rng, ['bottom', 'top', 'left', 'right'] as const), bbox, rnd(rng, 3, 24), rng),
    );
  }

  const edges: EdgeTag[] = [];
  for (let i = 0; i < plot.length; i++) {
    const road = roadEdges.find((e) => e.edgeIndex === i);
    edges.push(
      road
        ? { edgeIndex: i, kind: 'road', roadId: road.road.id, score: 1, manual: false }
        : { edgeIndex: i, kind: 'boundary', score: 0.5, manual: false },
    );
  }

  const nearestStation =
    rng() < 0.5
      ? {
          station: {
            id: 'fuzz-station',
            name: 'Fuzz station',
            line: 'Fuzz line',
            pos: [rnd(rng, -4000, 4000), rnd(rng, -4000, 4000)] as Vec2,
          },
          distM: rnd(rng, 80, 900),
        }
      : null;

  const site: SiteContext = {
    plot,
    zone: {
      zoneId: rng() < 0.85 ? pick(rng, ZONE_IDS) : null,
      fractionInY10: rng() < 0.8 ? 1 : rnd(rng, 0, 1),
      straddles: rng() < 0.2,
    },
    edges,
    roads: roadEdges.map((e) => e.road),
    specialAreas:
      rng() < 0.15
        ? [
            {
              code: '7.1',
              name: 'Fuzz special area',
              kind: 'heightCap',
              capM: rnd(rng, 8, 30),
              fraction: 1,
            },
          ]
        : [],
    nearestStation,
    ghosts: [],
    provenance: 'fuzz',
  };

  const design = randomDesign(seed + 17, plot);
  const id = pick(rng, CONCEPT_IDS);
  const unavailable = rng() < 0.08;
  const concept: Concept = {
    id,
    name: 'fuzz concept',
    status: unavailable ? 'unavailable' : 'ok',
    reason: unavailable ? 'fuzz unavailable card' : undefined,
    design: rng() < 0.04 ? null : design,
    schedule: null,
    claims: {
      gfa: rnd(rng, 0, 30000),
      heightM: rnd(rng, 0, 80),
      openSpaceM2: rnd(rng, 0, Math.max(1, area)),
      parkingProvided: rndInt(rng, 0, 400),
    },
  };

  return {
    plot,
    plotAreaM2: area,
    buildingType: type,
    settings,
    roadEdges,
    site,
    farCapM2: area * 8,
    concept,
  };
}
