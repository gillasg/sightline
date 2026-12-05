import { describe, it, expect } from 'vitest';
import type {
  CheckInput,
  CheckResult,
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
  Vec2,
} from '../../src/contracts';
import { defaultSettings } from '../../src/contracts';
import { roadSetback } from '../../src/law';
import { checkConcept } from '../../src/checker';

type Offset = [number, number];
type LocalRing = [number, number][];

const OFFSET: Offset = [1000, -3000];
const FAR_OFFSET: Offset = [5000, -5000];

function pt(o: Offset, u: number, v: number): Vec2 {
  return [o[0] + u, o[1] + v];
}

function ring(o: Offset, local: LocalRing): Ring {
  return local.map(([u, v]) => pt(o, u, v));
}

function polygon(o: Offset, local: LocalRing): Polygon {
  return { outer: ring(o, local), holes: [] };
}

interface SiteSpec {
  kind: SiteElementKind;
  area: LocalRing;
}

interface DesignSpec {
  footprint: LocalRing;
  z1: number;
  floors: number;
  parking: number;
  roofDeck?: LocalRing;
  site?: SiteSpec[];
}

function makeDesign(o: Offset, spec: DesignSpec): Design {
  const prism: Prism = {
    footprint: polygon(o, spec.footprint),
    z0: 0,
    z1: spec.z1,
    floors: spec.floors,
    use: 'residential',
    countsGfa: true,
  };
  const building: DesignBuilding = {
    id: 'B1',
    regime: spec.z1 >= 23 ? 'highrise' : 'ordinary',
    prisms: [prism],
    roofDeck: spec.roofDeck ? ring(o, spec.roofDeck) : undefined,
    roofZ: spec.z1,
    topZ: spec.z1,
  };
  return {
    buildings: [building],
    site: (spec.site ?? []).map((s) => ({ kind: s.kind, area: polygon(o, s.area) })),
    parking: { podium: spec.parking, surface: 0, basement: 0 },
  };
}

interface Claims {
  gfa: number;
  heightM: number;
  openSpaceM2: number;
  parkingProvided: number;
}

function makeCase(
  id: ConceptKind,
  design: Design,
  claims: Claims,
  offset: Offset = OFFSET,
): CheckInput {
  const plot = ring(offset, [
    [0, 0],
    [50, 0],
    [50, 55],
    [0, 55],
  ]);
  const centreline = [pt(offset, -100, -5.5), pt(offset, 150, -5.5)];
  const nearRow = [pt(offset, -100, 0), pt(offset, 150, 0)];
  const farRow = [pt(offset, -100, -11), pt(offset, 150, -11)];
  const road: Road = {
    id: 'soi22',
    name: 'Sukhumvit Soi 22',
    centreline,
    rowWidth: 11,
    rowSource: 'official',
    publicAccess: true,
    continuity10m: 'yes',
  };
  const setback = roadSetback(11);
  const roadEdge: ResolvedRoadEdge = {
    edgeIndex: 0,
    road,
    widthUsed: 11,
    nearRow,
    farRow,
    setbackDatum: nearRow,
    setbackM: setback.distanceM,
    clippedM2: 0,
  };
  const edges: EdgeTag[] = [
    { edgeIndex: 0, kind: 'road', roadId: 'soi22', score: 1, manual: false },
    { edgeIndex: 1, kind: 'boundary', score: 1, manual: false },
    { edgeIndex: 2, kind: 'boundary', score: 1, manual: false },
    { edgeIndex: 3, kind: 'boundary', score: 1, manual: false },
  ];
  const site: SiteContext = {
    plot,
    zone: { zoneId: 'Y10-7', fractionInY10: 1, straddles: false },
    edges,
    roads: [road],
    specialAreas: [],
    nearestStation: null,
    ghosts: [],
    provenance: 'golden soi22',
  };
  const concept: Concept = {
    id,
    name: 'golden test design',
    status: 'ok',
    design,
    schedule: null,
    claims,
  };
  return {
    plot,
    plotAreaM2: 2750,
    buildingType: 'condo',
    settings: defaultSettings('condo'),
    roadEdges: [roadEdge],
    site,
    farCapM2: 22000,
    concept,
  };
}

function rowOf(result: CheckResult, id: string) {
  const found = result.rows.find((r) => r.ruleId === id);
  if (!found) throw new Error(`missing row ${id}`);
  return found;
}

function expectClose(actual: number | null, expected: number, tolerance: number) {
  expect(actual).not.toBeNull();
  expect(Math.abs((actual as number) - expected)).toBeLessThanOrEqual(tolerance);
}

const D1_SITE: SiteSpec[] = [{ kind: 'permeable', area: [[0, 32], [50, 32], [50, 55], [0, 55]] }];
const D3_SITE: SiteSpec[] = [
  { kind: 'permeable', area: [[0, 0], [50, 0], [50, 12], [0, 12]] },
  { kind: 'permeable', area: [[0, 48], [50, 48], [50, 55], [0, 55]] },
  { kind: 'fire-road', area: [[7, 12], [43, 12], [43, 48], [7, 48]] },
  { kind: 'fire-truck-pad', area: [[0, 0], [10, 0], [10, 3], [0, 3]] },
  { kind: 'ambulance-pad', area: [[0, 5], [7, 5], [7, 7.4], [0, 7.4]] },
];

const D1: DesignSpec = { footprint: [[3, 4], [47, 4], [47, 32], [3, 32]], z1: 22.5, floors: 8, parking: 83, site: D1_SITE };
const D2: DesignSpec = { ...D1, z1: 25.2, floors: 9, parking: 93 };
const D3: DesignSpec = {
  footprint: [[10, 15], [40, 15], [40, 45], [10, 45]],
  z1: 49.5,
  floors: 18,
  parking: 135,
  roofDeck: [[20, 25], [30, 25], [30, 35], [20, 35]],
  site: D3_SITE,
};
const D4: DesignSpec = { ...D3, z1: 60.3, floors: 22, parking: 165 };
const D5: DesignSpec = { ...D1, z1: 23 };
const D6: DesignSpec = {
  footprint: [[2, 2], [48, 2], [48, 53], [2, 53]],
  z1: 27.9,
  floors: 10,
  parking: 196,
};

const C1: Claims = { gfa: 9856, heightM: 22.5, openSpaceM2: 1518, parkingProvided: 83 };
const C2: Claims = { gfa: 11088, heightM: 25.2, openSpaceM2: 1518, parkingProvided: 93 };
const C3: Claims = { gfa: 16200, heightM: 49.5, openSpaceM2: 1850, parkingProvided: 135 };
const C4: Claims = { gfa: 19800, heightM: 60.3, openSpaceM2: 1850, parkingProvided: 165 };
const C5: Claims = { gfa: 9856, heightM: 23, openSpaceM2: 1518, parkingProvided: 83 };
const C6: Claims = { gfa: 23460, heightM: 27.9, openSpaceM2: 404, parkingProvided: 196 };

describe('golden Soi 22 — checker', () => {
  it('emits one row per applicable rule in registry order', () => {
    const result = checkConcept(makeCase('lowrise-block', makeDesign(OFFSET, D1), C1));
    expect(result.rows).toHaveLength(26); // condo skips rear-walkway, shophouse-form, hotel-room
    expect(new Set(result.rows.map((r) => r.ruleId)).size).toBe(result.rows.length);
  });

  it('D1 — ordinary block, every applicable legal row passes', () => {
    const result = checkConcept(makeCase('lowrise-block', makeDesign(OFFSET, D1), C1));
    expectClose(result.gfa, 9856, 0.5);
    expect(result.mismatches).toEqual([]);
    expect(result.rows.filter((r) => r.status === 'fail')).toEqual([]);

    const far = rowOf(result, 'far');
    expect(far.status).toBe('pass');
    expectClose(far.measured, 9856, 0.5);
    expectClose(far.limit, 22000, 0.5);
    expect(far.text).toContain('3.584');

    const regime = rowOf(result, 'regime');
    expect(regime.status).toBe('info');
    expect(regime.text).toContain('ordinary');

    const road = rowOf(result, 'road-setback');
    expect(road.status).toBe('pass');
    expectClose(road.measured, 4.0, 0.01);
    expectClose(road.limit, 1.1, 0.01);

    const side = rowOf(result, 'side-rear');
    expect(side.status).toBe('pass');
    expectClose(side.measured, 3.0, 0.01);
    expectClose(side.limit, 3.0, 0.01);
    expect(side.text).toContain('23');

    const hp = rowOf(result, 'height-plane');
    expect(hp.status).toBe('pass');
    expectClose(hp.measured, 22.5, 0.01);
    expectClose(hp.limit, 30, 0.01);

    const open = rowOf(result, 'open-space-bc');
    expect(open.status).toBe('pass');
    expectClose(open.measured, 1518, 0.5);
    expectClose(open.limit, 825, 0.5);

    const osr = rowOf(result, 'osr');
    expect(osr.status).toBe('pass');
    expectClose(osr.measured, (1518 / 9856) * 100, 0.01);
    expectClose(osr.limit, 4, 1e-9);

    expect(rowOf(result, 'permeable').status).toBe('pass');
    const floor = rowOf(result, 'floor-height');
    expect(floor.status).toBe('pass');
    expectClose(floor.measured, 22.5 / 8, 0.001);
    expectClose(floor.limit, 2.6, 0.001);

    const parking = rowOf(result, 'parking');
    expect(parking.status).toBe('pass');
    expect(parking.measured).toBe(83);
    expect(parking.limit).toBe(83);

    for (const id of ['highrise-access', 'highrise-clearance', 'fire-road', 'roof-deck', 'emergency-pads']) {
      expect(rowOf(result, id).status).toBe('na');
    }
    expect(result.pass).toBe(result.total);
  });

  it('D2 — 9 floors crosses 23 m: high-rise, 3 m clearance fails', () => {
    const result = checkConcept(makeCase('lowrise-block', makeDesign(OFFSET, D2), C2));
    expectClose(result.gfa, 11088, 0.5);
    const regime = rowOf(result, 'regime');
    expect(regime.status).toBe('info');
    expect(regime.text).toContain('high-rise');

    const hp = rowOf(result, 'height-plane');
    expect(hp.status).toBe('pass');
    expectClose(hp.measured, 25.2, 0.01);
    expectClose(hp.limit, 30, 0.01);

    const clear = rowOf(result, 'highrise-clearance');
    expect(clear.status).toBe('fail');
    expectClose(clear.measured, 3.0, 0.01);
    expectClose(clear.limit, 6.0, 0.01);
    expect(clear.pins.length).toBeGreaterThan(0);
  });

  it('D3 — tower: GFA, height plane, 10 m clearance, access, open space and roof deck pass', () => {
    const result = checkConcept(makeCase('tower', makeDesign(OFFSET, D3), C3));
    expectClose(result.gfa, 16200, 0.5);
    expect(result.mismatches).toEqual([]);
    expect(result.rows.filter((r) => r.status === 'fail')).toEqual([]);

    const far = rowOf(result, 'far');
    expect(far.status).toBe('pass');
    expectClose(far.measured, 16200, 0.5);
    expectClose(far.limit, 22000, 0.5);

    const hp = rowOf(result, 'height-plane');
    expect(hp.status).toBe('pass');
    expectClose(hp.measured, 49.5, 0.01);
    expectClose(hp.limit, 52.0, 0.01);

    const clear = rowOf(result, 'highrise-clearance');
    expect(clear.status).toBe('pass');
    expectClose(clear.measured, 10.0, 0.01);
    expectClose(clear.limit, 6.0, 0.01);

    const access = rowOf(result, 'highrise-access');
    expect(access.status).toBe('pass');
    expectClose(access.measured, 11, 0.01);
    expectClose(access.limit, 10, 0.01);
    expect(access.text).toContain('50');

    const open = rowOf(result, 'open-space-bc');
    expect(open.status).toBe('pass');
    expectClose(open.measured, 1850, 0.5);
    expectClose(open.limit, 825, 0.5);

    const deck = rowOf(result, 'roof-deck');
    expect(deck.status).toBe('pass');
    expectClose(deck.measured, 10, 0.01);
    expectClose(deck.limit, 10, 0.01);

    expect(rowOf(result, 'fire-road').status).toBe('pass');
    expect(rowOf(result, 'emergency-pads').status).toBe('pass');
  });

  it('D4 — 22 floors: height plane exceeds by 8.30 m', () => {
    const result = checkConcept(makeCase('tower', makeDesign(OFFSET, D4), C4));
    expectClose(result.gfa, 19800, 0.5);
    const far = rowOf(result, 'far');
    expect(far.status).toBe('pass');
    expectClose(far.measured, 19800, 0.5);
    expectClose(far.limit, 22000, 0.5);

    const hp = rowOf(result, 'height-plane');
    expect(hp.status).toBe('fail');
    expectClose(hp.measured, 60.3, 0.01);
    expectClose(hp.limit, 52.0, 0.01);
    expectClose((hp.measured as number) - (hp.limit as number), 8.3, 0.01);
    expect(hp.pins).toHaveLength(1);
    expect(hp.pins[0][2]).toBeCloseTo(60.3, 2);
  });

  it('D5 — exactly 23.0 m is high-rise and fails 6 m clearance', () => {
    const result = checkConcept(makeCase('lowrise-block', makeDesign(OFFSET, D5), C5));
    const regime = rowOf(result, 'regime');
    expect(regime.status).toBe('info');
    expect(regime.text).toContain('high-rise');

    const clear = rowOf(result, 'highrise-clearance');
    expect(clear.status).toBe('fail');
    expectClose(clear.measured, 3.0, 0.01);
    expectClose(clear.limit, 6.0, 0.01);

    const hp = rowOf(result, 'height-plane');
    expect(hp.status).toBe('pass');
    expectClose(hp.measured, 23.0, 0.01);
    expectClose(hp.limit, 30.0, 0.01);
  });

  it('D6 — too much GFA and too little open space', () => {
    const result = checkConcept(makeCase('tower', makeDesign(OFFSET, D6), C6));
    expectClose(result.gfa, 23460, 0.5);

    const far = rowOf(result, 'far');
    expect(far.status).toBe('fail');
    expectClose(far.measured, 23460, 0.5);
    expectClose(far.limit, 22000, 0.5);

    const open = rowOf(result, 'open-space-bc');
    expect(open.status).toBe('fail');
    expectClose(open.measured, 404, 0.5);
    expectClose(open.limit, 938.4, 0.5);

    const osr = rowOf(result, 'osr');
    expect(osr.status).toBe('fail');
    expectClose(osr.measured, (404 / 23460) * 100, 0.01);
    expectClose(osr.limit, 4, 1e-9);
  });

  it('is translation-invariant: a far-from-origin plot gives identical rows', () => {
    const base = checkConcept(makeCase('lowrise-block', makeDesign(OFFSET, D1), C1));
    const far = checkConcept(makeCase('lowrise-block', makeDesign(FAR_OFFSET, D1), C1, FAR_OFFSET));
    expect(far.gfa).toBeCloseTo(base.gfa, 6);
    expect(far.rows).toHaveLength(base.rows.length);
    for (let i = 0; i < base.rows.length; i++) {
      const a = base.rows[i];
      const b = far.rows[i];
      expect(b.ruleId).toBe(a.ruleId);
      expect(b.status).toBe(a.status);
      expect(b.op).toBe(a.op);
      expect(b.unit).toBe(a.unit);
      expect(b.measured).toBeCloseTo(a.measured ?? 0, 6);
      expect(b.limit).toBeCloseTo(a.limit ?? 0, 6);
      expect(b.text).toBe(a.text);
    }
  });

  it('reports a mismatch when the recipe claim differs from the measurement', () => {
    const input = makeCase('lowrise-block', makeDesign(OFFSET, D1), { ...C1, gfa: 9000 });
    const result = checkConcept(input);
    const mismatch = result.mismatches.find((m) => m.field === 'gfa');
    expect(mismatch).toBeDefined();
    expect(mismatch?.recipe).toBe(9000);
    expectClose(mismatch?.checker ?? null, 9856, 0.5);
  });

  it('groups blocks connected by a shared basement into one building (#35)', () => {
    const prism = (
      local: LocalRing,
      z0: number,
      z1: number,
      floors: number,
      countsGfa = true,
    ): Prism => ({
      footprint: polygon(OFFSET, local),
      z0,
      z1,
      floors,
      use: 'residential',
      countsGfa,
    });
    const design: Design = {
      buildings: [
        {
          id: 'A',
          regime: 'highrise',
          prisms: [prism([[4, 4], [14, 4], [14, 14], [4, 14]], 0, 25, 8)],
          roofZ: 25,
          topZ: 25,
        },
        {
          id: 'B',
          regime: 'ordinary',
          prisms: [prism([[38, 4], [48, 4], [48, 14], [38, 14]], 0, 10, 4)],
          roofZ: 10,
          topZ: 10,
        },
        {
          id: 'C',
          regime: 'ordinary',
          prisms: [prism([[4, 4], [48, 4], [48, 14], [4, 14]], -4, 0, 1, false)],
          roofZ: 0,
          topZ: 0,
        },
      ],
      site: [],
      parking: { podium: 0, surface: 0, basement: 0 },
    };
    const result = checkConcept(
      makeCase('lowrise-cluster', design, {
        gfa: 1200,
        heightM: 25,
        openSpaceM2: 2550,
        parkingProvided: 0,
      }),
    );
    const clear = rowOf(result, 'highrise-clearance');
    expect(clear.status).toBe('fail');
    // With the shared basement, block B (2 m from the east edge) is part of
    // the high-rise building; without it the high-rise would measure 4 m.
    expectClose(clear.measured, 2.0, 0.01);
  });

  it('returns empty results for an unavailable concept or a null design', () => {
    const unavailable = makeCase('tower', makeDesign(OFFSET, D1), C1);
    unavailable.concept.status = 'unavailable';
    const a = checkConcept(unavailable);
    expect(a.rows).toEqual([]);
    expect(a.pass).toBe(0);
    expect(a.total).toBe(0);
    expect(a.gfa).toBe(0);
    expect(a.mismatches).toEqual([]);

    const nullDesign = makeCase('tower', makeDesign(OFFSET, D1), C1);
    nullDesign.concept.design = null;
    const b = checkConcept(nullDesign);
    expect(b.rows).toEqual([]);
    expect(b.total).toBe(0);
  });
});
