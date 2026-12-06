/**
 * Compact client-side search over the baked rail stations and named roads (2D map only).
 * Roads are listed once per distinct name: the baked network splits one road into many
 * records, so a pick frames every segment that carries the name.
 */
import { useMemo, useState } from 'react';
import type { Vec2 } from '../../contracts/geometry';
import { useApp } from '../../app/store';
import { roadLabel } from '../../data/roadNames';
import { lineShort, stationNameEn } from '../../app/stationNames';
import { cn } from '../cn';

export interface SearchHit {
  kind: 'station' | 'road';
  label: string;
  /** Extra text matched but not shown (Thai name). */
  alt: string;
  /** WORLD bounds; a station is a point (min = max). */
  min: Vec2;
  max: Vec2;
}

const MAX_RESULTS = 8;

export function buildSearchIndex(
  stations: { name: string; line: string; pos: Vec2 }[],
  roads: { name: string; nameTh?: string; centreline: Vec2[] }[],
): SearchHit[] {
  const out: SearchHit[] = [];
  for (const s of stations) {
    out.push({ kind: 'station', label: `${lineShort(s.line)} ${stationNameEn(s.name)}`, alt: s.name, min: [s.pos[0], s.pos[1]], max: [s.pos[0], s.pos[1]] });
  }
  const byName = new Map<string, SearchHit>();
  for (const r of roads) {
    if (!r.name || r.centreline.length < 2) continue;
    const label = roadLabel(r);
    let hit = byName.get(label);
    if (!hit) {
      hit = { kind: 'road', label, alt: r.nameTh ?? r.name, min: [Infinity, Infinity], max: [-Infinity, -Infinity] };
      byName.set(label, hit);
    }
    for (const [x, y] of r.centreline) {
      hit.min = [Math.min(hit.min[0], x), Math.min(hit.min[1], y)];
      hit.max = [Math.max(hit.max[0], x), Math.max(hit.max[1], y)];
    }
  }
  out.push(...byName.values());
  return out;
}

export function searchHits(index: SearchHit[], q: string): SearchHit[] {
  const t = q.trim().toLowerCase();
  if (t.length < 2) return [];
  const scored: { h: SearchHit; s: number }[] = [];
  for (const h of index) {
    const l = h.label.toLowerCase();
    const i = l.indexOf(t);
    const j = h.alt.toLowerCase().indexOf(t);
    if (i < 0 && j < 0) continue;
    // exact, then whole-word, then word-start, then anywhere; stations before roads; shorter first
    const wordStart = i === 0 || (i > 0 && /[\s(-]/.test(l[i - 1])) || j === 0;
    const wordEnd = i >= 0 && !/[a-z0-9]/.test(l[i + t.length] ?? ' ');
    const tier = l === t ? 0 : wordStart && wordEnd ? 1 : wordStart ? 2 : 3;
    scored.push({ h, s: tier * 1000 + (h.kind === 'station' ? 0 : 100) + Math.min(99, l.length) });
  }
  return scored.sort((a, b) => a.s - b.s).slice(0, MAX_RESULTS).map((x) => x.h);
}

export function MapSearch({ onPick }: { onPick(hit: SearchHit): void }) {
  const siteData = useApp((s) => s.siteData);
  const [q, setQ] = useState('');
  const [active, setActive] = useState(0);
  const index = useMemo(() => (siteData ? buildSearchIndex(siteData.stations ?? [], siteData.roads ?? []) : []), [siteData]);
  const hits = useMemo(() => searchHits(index, q), [index, q]);
  const choose = (h: SearchHit) => {
    onPick(h);
    setQ(h.label);
    setActive(-1);
  };
  const open = hits.length > 0 && active >= 0 && !hits.some((h) => h.label === q);

  return (
    <div className="relative w-[min(260px,calc(100vw-24px))]">
      <input
        type="search"
        value={q}
        placeholder={siteData ? 'Find a station or road' : 'Loading places…'}
        disabled={!siteData}
        aria-label="Find a station or road"
        data-testid="map-search"
        onChange={(e) => {
          setQ(e.target.value);
          setActive(0);
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') setActive((a) => Math.min(hits.length - 1, a + 1));
          else if (e.key === 'ArrowUp') setActive((a) => Math.max(0, a - 1));
          else if (e.key === 'Enter' && hits[Math.max(0, active)]) choose(hits[Math.max(0, active)]);
          else if (e.key === 'Escape') setQ('');
        }}
        className="sl-focus h-11 w-full rounded-[2px] border border-hairline bg-panel px-2.5 text-[11px] text-ink placeholder:text-ink-2/70 lg:h-8"
      />
      {open ? (
        <ul role="listbox" className="absolute left-0 right-0 top-full z-[4] mt-1 max-h-[280px] overflow-y-auto rounded-[2px] border border-hairline bg-panel py-0.5 shadow-[0_6px_24px_rgba(31,29,26,0.12)]">
          {hits.map((h, i) => (
            <li key={`${h.kind}:${h.label}`} role="option" aria-selected={i === active}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => choose(h)}
                className={cn('flex min-h-[40px] w-full items-center gap-2 px-2.5 text-left text-[11px] text-ink lg:min-h-[28px]', i === active ? 'bg-card/60' : 'hover:bg-card/40')}
              >
                <span className="smallcaps w-10 shrink-0 text-[8px] text-ink-2">{h.kind === 'station' ? 'Rail' : 'Road'}</span>
                <span className="min-w-0 truncate">{h.label}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
