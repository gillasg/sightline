import { useMemo } from 'react';
import { distToPolyline, nearestRoadConnection, type RoadConnection } from '../../app/connectRoad';
import { footprintHug, nearestWideRoad, tallNeighbour, type FootprintHug } from '../../app/plotRecovery';
import { useApp } from '../../app/store';
import { formatNumber, shortRoad } from '../format';

export interface Recovery {
  /** Replacement text for the road.none notice when nearby context explains the cap. */
  roadNoneText: string | null;
  /** Road the no-frontage button connects. */
  connect: RoadConnection | null;
  /** Narrow-alley trap: text + the wider road to front on instead. */
  alley: { text: string; conn: RoadConnection } | null;
  hug: FootprintHug | null;
}

export const roadName = (c: RoadConnection) => (c.road.name ? shortRoad(c.road.name) : 'nearest road');
export const roadBtn = (verb: string, c: RoadConnection) => `${verb} ${roadName(c)} (${formatNumber(c.road.rowWidth)} m)`;

/** Everything the plot-recovery hints need, derived from the live solve and the loaded context. */
export function useRecovery(): Recovery {
  const result = useApp((s) => s.result);
  const plot = useApp((s) => s.plot);
  const siteRoads = useApp((s) => s.site.roads);
  const allRoads = useApp((s) => s.roads);
  const buildings = useApp((s) => s.contextBuildings);
  return useMemo(() => {
    const none: Recovery = { roadNoneText: null, connect: null, alley: null, hug: null };
    if (!result || result.status === 'invalid') return none;
    const roads = [...siteRoads, ...allRoads];
    const hug = footprintHug(plot, buildings);
    const roadNone = result.notices.some((n) => n.code === 'road.none');
    const capped = !result.envelopes.highrise.allowed;
    const tower = capped ? tallNeighbour(plot, buildings) : null;
    // the storeys the fitted designs actually reach (the envelope count stops where FAR fills)
    const fitted = (result.concepts ?? []).filter((c) => c.status === 'ok' && c.schedule);
    const floors = fitted.length ? Math.max(...fitted.map((c) => c.schedule!.floors)) : result.envelopes.ordinary.floors;
    const away = (c: RoadConnection) => (c.gapM < 3 ? 'runs right beside this plot' : `is ${Math.round(c.gapM)} m away`);
    const minW = result.farCap.total > 30000 ? 18 : 10;
    const fronts = (c: RoadConnection) =>
      !!tower && tower.building.footprint.some((v) => distToPolyline(v, c.road.centreline) - c.road.rowWidth / 2 <= 15);

    let roadNoneText: string | null = null;
    let connect: RoadConnection | null = null;
    if (roadNone) {
      const wide = nearestWideRoad(plot, roads, minW, 250) ?? (minW > 10 ? nearestWideRoad(plot, roads, 10, 250) : null);
      connect = wide && wide.gapM <= 100 ? wide : nearestRoadConnection(plot, roads);
      const w = connect ? `${roadName(connect)} (${formatNumber(connect.road.rowWidth)} m)` : '';
      roadNoneText =
        tower && connect
          ? fronts(connect)
            ? `Capped at ${floors} fl (23 m) — no public road touches this plot (MR 33 §2), though ${tower.label} fronts ${w}.`
            : `Capped at ${floors} fl (23 m) — no public road touches this plot (MR 33 §2), though ${tower.label} stands within 80 m; ${w} ${away(connect)}.`
          : `Capped at ${floors} fl (23 m) — no public road touches this plot (MR 33 §2).`;
    }

    let alley: Recovery['alley'] = null;
    if (!roadNone && tower && result.roadEdges.length) {
      const widest = Math.max(...result.roadEdges.map((e) => e.widthUsed));
      const fronting = new Set(result.roadEdges.map((e) => e.road.id));
      if (widest < 10) {
        const wide = nearestWideRoad(plot, roads, 10, 60);
        if (wide && !fronting.has(wide.road.id)) {
          alley = {
            text: `Capped at ${floors} fl by ${formatNumber(widest)} m road — wider ${roadName(wide)} (${formatNumber(wide.road.rowWidth)} m) ${away(wide)}; ${tower.label} stands within 80 m.`,
            conn: wide,
          };
        }
      }
    }
    return { roadNoneText, connect, alley, hug };
  }, [result, plot, siteRoads, allRoads, buildings]);
}
