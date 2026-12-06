import { useState } from 'react';
import type { ResolvedRoadEdge } from '../../contracts/engine';
import { useApp } from '../../app/store';
import { cn } from '../cn';
import { roadLabel } from '../../data/roadNames';
import { formatNumber } from '../format';
import { Chip } from './Primitives';

function rowLabel(edge: ResolvedRoadEdge, overridden: boolean): string {
  const source = overridden ? 'override' : edge.road.rowSource;
  return `${roadLabel(edge.road)} · ROW ${formatNumber(edge.widthUsed, edge.widthUsed % 1 === 0 ? 0 : 1)} m · ${source}`;
}

function isEstimated(edge: ResolvedRoadEdge, overridden: boolean): boolean {
  return overridden || edge.road.rowSource === 'measured' || edge.road.rowSource === 'override';
}

interface RoadGroup {
  key: string;
  edge: ResolvedRoadEdge;
  edges: number[];
  overridden: boolean;
}

export function RoadChips() {
  const roadEdges = useApp((s) => s.result?.roadEdges ?? []);
  const overrides = useApp((s) => s.overrides);
  const setOverride = useApp((s) => s.setOverride);
  const clearOverride = useApp((s) => s.clearOverride);
  const [editing, setEditing] = useState<string | null>(null);
  const [width, setWidth] = useState('');

  if (!roadEdges.length) {
    return (
      <div className="mt-2 flex items-center gap-2">
        <Chip tone="fail">✗ no public road frontage</Chip>
        <span className="text-[10px] text-ink-2">Envelope shown; high-rise access fails.</span>
      </div>
    );
  }

  const groups = new Map<string, RoadGroup>();
  for (const edge of roadEdges) {
    // overrides are keyed on the submitted plot's edges, not the guarded ring's
    const ix = edge.inputEdgeIndex ?? edge.edgeIndex;
    const overridden = overrides.some((o) => o.edgeIndex === ix && o.rowWidth != null);
    const key = `${edge.road.id}|${edge.widthUsed}|${overridden ? 'override' : edge.road.rowSource}`;
    const existing = groups.get(key);
    if (existing) existing.edges.push(ix);
    else groups.set(key, { key, edge, edges: [ix], overridden });
  }

  const apply = (group: RoadGroup) => {
    const parsed = Number.parseFloat(width);
    if (!Number.isFinite(parsed) || parsed <= 0) return;
    for (const edgeIndex of group.edges) setOverride({ edgeIndex, rowWidth: parsed });
    setEditing(null);
  };

  return (
    <div className="mt-2 space-y-1.5">
      <div className="flex flex-wrap gap-1.5">
        {[...groups.values()].map((group) => {
          const flag = isEstimated(group.edge, group.overridden);
          const open = editing === group.key;
          return (
            <button
              key={group.key}
              type="button"
              aria-expanded={open}
              onClick={() => {
                setEditing(open ? null : group.key);
                setWidth(String(group.edge.widthUsed));
              }}
              className={cn(
                'sl-focus inline-flex min-h-[44px] max-w-full items-center gap-1.5 rounded-[2px] border px-1.5 py-1 text-left text-[10px] leading-tight transition-colors lg:min-h-[28px]',
                flag
                  ? 'border-flag/70 bg-flag/5 text-flag hover:bg-flag/10'
                  : 'border-hairline text-ink hover:bg-card/50',
              )}
            >
              <span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', flag ? 'bg-flag' : 'bg-ink/70')} aria-hidden="true" />
              <span className="truncate">{rowLabel(group.edge, group.overridden)}</span>
              {group.edges.length > 1 ? <span className="num text-[9px] opacity-70">×{group.edges.length}</span> : null}
              {flag ? <span className="smallcaps text-[8px]">unofficial</span> : null}
              {group.edge.road.planned ? (
                <span className="num text-[9px]">
                  → {formatNumber(group.edge.road.planned.width, 0)} m planned
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      {editing ? (() => {
        const group = [...groups.values()].find((g) => g.key === editing);
        if (!group) return null;
        return (
          <div className="rounded-[2px] border border-flag/50 bg-flag/5 px-2 py-2">
            <span className="smallcaps block text-[9px] text-flag">
              Road width override (m)
            </span>
            <div className="mt-1 flex items-center gap-1.5">
              <input
                inputMode="decimal"
                aria-label="Road width override in metres"
                type="number"
                min={2}
                step={0.5}
                value={width}
                onChange={(event) => setWidth(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') apply(group);
                  if (event.key === 'Escape') setEditing(null);
                }}
                className="num sl-focus h-[44px] w-20 rounded-[2px] border border-hairline bg-panel px-2 text-[12px] text-ink lg:h-[28px]"
              />
              <button
                type="button"
                onClick={() => apply(group)}
                className="sl-focus h-[44px] rounded-[2px] border border-ink bg-ink px-3 text-[11px] text-panel lg:h-[28px]"
              >
                Apply
              </button>
              {group.edges.some((i) => overrides.some((o) => o.edgeIndex === i)) ? (
                <button
                  type="button"
                  onClick={() => {
                    for (const edgeIndex of group.edges) clearOverride(edgeIndex);
                    setEditing(null);
                  }}
                  className="sl-focus h-[44px] rounded-[2px] border border-hairline px-2 text-[11px] text-ink-2 hover:text-ink lg:h-[28px]"
                >
                  Official
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="sl-focus ml-auto h-[44px] rounded-[2px] px-2 text-[11px] text-ink-2 lg:h-[28px]"
              >
                Cancel
              </button>
            </div>
            <p className="mt-1 text-[9px] leading-snug text-ink-2">
              Applies to {group.edges.length === 1 ? 'this edge' : `${group.edges.length} edges of this road`}. An override is ochre, never official.
            </p>
          </div>
        );
      })() : null}
    </div>
  );
}
