/**
 * One-page A4 client feasibility sheet, printed straight from the browser
 * (no PDF library): plot and provenance, the 2:1 section, regime comparison,
 * concept comparison, the selected concept's checklist with Thai clauses, and
 * the assumptions / legal scope. Rendered only while printing.
 */
import { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import { useApp } from '../app/store';
import { buildSection } from '../app/section';
import { SectionView } from '../app/Section';
import { Y10 } from '../law/zones';
import { buildChecklist } from './registry';
import { CompareTable } from './modes/ConceptsPanel';
import { lineShort, stationNameEn } from '../app/stationNames';
import { siteMetaFor, presetName } from './site';
import { formatArea, formatCheckComparison, formatLength, formatRaiNganWah } from './format';

let openSheet: (() => void) | null = null;

/** Render the sheet, then open the browser's print dialog (Save as PDF lives there). */
export function printSheet(): void {
  openSheet?.();
  window.print();
}

export function PrintSheet() {
  const [printing, setPrinting] = useState(false);
  useEffect(() => {
    const on = () => flushSync(() => setPrinting(true));
    const off = () => setPrinting(false);
    openSheet = on;
    window.addEventListener('beforeprint', on);
    window.addEventListener('afterprint', off);
    return () => {
      openSheet = null;
      window.removeEventListener('beforeprint', on);
      window.removeEventListener('afterprint', off);
    };
  }, []);
  if (!printing) return null;
  return <Sheet />;
}

function Sheet() {
  const result = useApp((s) => s.result);
  const checks = useApp((s) => s.checks);
  const site = useApp((s) => s.site);
  const presetId = useApp((s) => s.presetId);
  const buildingType = useApp((s) => s.buildingType);
  const settings = useApp((s) => s.settings);
  const selectedId = useApp((s) => s.selectedConcept);
  const cut = useApp((s) => s.sectionCut);
  const siteData = useApp((s) => s.siteData);
  if (!result) return null;
  const unit = settings.areaUnit;
  const meta = siteMetaFor(site, presetId);
  const concepts = result.concepts ?? [];
  const concept = concepts.find((c) => c.id === selectedId && c.status === 'ok') ?? concepts.find((c) => c.status === 'ok') ?? null;
  const check = concept ? checks.find((c) => c.conceptId === concept.id) ?? null : null;
  const regime = concept?.design?.buildings[0]?.regime ?? result.winner;
  const sec = buildSection(result, regime, concept, cut);
  const roads = result.roadEdges.filter((e, i, a) => a.findIndex((x) => x.road.id === e.road.id) === i);
  const bakedAt = siteData?.bakedAt ?? '2026-12-05';
  const rows = check ? buildChecklist(check.rows).filter(({ row }) => row.status === 'pass' || row.status === 'fail') : [];
  const date = new Date().toISOString().slice(0, 10);

  return (
    <div className="print-sheet hidden print:block">
      <header className="flex items-baseline justify-between gap-4 whitespace-nowrap border-b border-ink pb-1">
        <div>
          <span className="text-[13pt] font-semibold">Sightline</span>
          <span className="ml-2 text-[8pt]">Concept feasibility sheet · Bangkok Zone Y.10</span>
        </div>
        <span className="num truncate text-[6.5pt]">{date} · {window.location.host}{window.location.pathname}{window.location.search}</span>
      </header>

      <section className="mt-1.5 grid grid-cols-[1.25fr_1fr] gap-x-4 text-[7.5pt] leading-snug">
        <div>
          <div className="text-[10pt] font-medium">{presetName(presetId)}</div>
          <div className="num">
            {formatArea(result.plotAreaM2, 'm2')} · {formatRaiNganWah(result.plotAreaM2)} ·{' '}
            {presetId === 'custom' ? 'drawn plot (estimate, not a surveyed title)' : 'hypothetical study plot on real roads'}
          </div>
          <div>
            Zone {meta.zoneId ?? 'Y.10'} ({meta.zoneTh ?? 'ย.10'}) · FAR {Y10.far} · OSR {Y10.osrPct}% · {buildingType}
          </div>
          <div>
            {roads.map((e) => `${e.road.name} · ROW ${formatLength(e.widthUsed)} (${e.road.planned && Math.abs(e.road.planned.width - e.widthUsed) < 0.05 ? `planned widening ${e.road.planned.projectCode}, current ${formatLength(e.road.rowWidth)} ${e.road.rowSource}` : e.road.rowSource})`).join(' · ') || 'No public road frontage'}
          </div>
          {site.nearestStation ? <div>Nearest rail station: {lineShort(site.nearestStation.station.line)} {stationNameEn(site.nearestStation.station.name)}, {Math.round(site.nearestStation.distM)} m</div> : null}
        </div>
        <div className="text-[6.5pt] leading-snug">
          <div className="font-medium">Data provenance</div>
          <div>BMA CPUD land-use plan B.E. 2556 (ย.10 sub-zones, layer snapshot 2026-12-04), ROAD_BMA right-of-way, buildings B.E. 2569 survey (2564–2568). Baked {bakedAt}.</div>
          <div>{site.provenance.replace(/^Data: .*?·\s*/, '')}</div>
        </div>
      </section>

      <section className="mt-2 grid grid-cols-[1.1fr_1fr] gap-x-4">
        <div>
          <div className="smallcaps border-b border-ink text-[7pt]">Section A–A′ · the 2:1 sightline</div>
          <SectionView sec={sec} conceptName={concept?.name ?? null} />
        </div>
        <div>
          <div className="smallcaps border-b border-ink text-[7pt]">Regime comparison</div>
          <table className="num w-full border-collapse text-[7.5pt]">
            <thead>
              <tr>
                <th className="text-left font-normal" />
                {(['ordinary', 'highrise'] as const).map((r) => (
                  <th key={r} className="text-right font-medium">
                    {r === 'ordinary' ? 'Ordinary' : 'High-rise'}
                    {result.winner === r ? ' ★' : ''}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[
                ['Available', (r: 'ordinary' | 'highrise') => (result.envelopes[r].allowed ? 'yes' : 'no')],
                ['Max legal GFA', (r: 'ordinary' | 'highrise') => formatArea(result.envelopes[r].maxGfaLegal, unit)],
                ['Practical GFA', (r: 'ordinary' | 'highrise') => formatArea(result.envelopes[r].maxGfaPractical, unit)],
                ['Height cap', (r: 'ordinary' | 'highrise') => formatLength(result.envelopes[r].heightCapM)],
                ['Footprint cap', (r: 'ordinary' | 'highrise') => formatArea(result.envelopes[r].footprintCapM2, unit)],
              ].map(([label, f]) => (
                <tr key={label as string} className="border-t border-hairline">
                  <td>{label as string}</td>
                  <td className="text-right">{(f as (r: 'ordinary' | 'highrise') => string)('ordinary')}</td>
                  <td className="text-right">{(f as (r: 'ordinary' | 'highrise') => string)('highrise')}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-0.5 text-[6.5pt]">Ordinary: under 23 m and under 10,000 m². High-rise: 23 m or more, or 10,000 m² or more. ★ = larger practical GFA.</p>
        </div>
      </section>

      {concepts.length ? (
        <section className="mt-2">
          <div className="smallcaps border-b border-ink text-[7pt]">Concept comparison</div>
          <CompareTable concepts={concepts.filter((c) => c.status === 'ok')} printable />
        </section>
      ) : null}

      {check && concept ? (
        <section className="mt-2">
          <div className="smallcaps flex justify-between border-b border-ink text-[7pt]">
            <span>Independent checklist · {concept.name}</span>
            <span className="num">{check.pass}/{check.total} {check.pass === check.total ? 'PASS' : 'FAIL'}</span>
          </div>
          <div className="columns-2 gap-x-4 text-[6.5pt] leading-[1.3]">
            {rows.map(({ row, def }) => (
              <div key={def.id} className="break-inside-avoid border-b border-hairline py-[1px]">
                <span className="mr-1 font-semibold">{row.status === 'pass' ? '✓' : '✗'}</span>
                <span className="font-medium">{def.title}</span>
                <span className="num ml-1">{formatCheckComparison(row, unit)}</span>
                <span className="ml-1 text-ink-2">{def.clauses.map((c) => c.th || c.short).join('; ')}</span>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      <footer className="mt-2 border-t border-ink pt-1 text-[6.3pt] leading-snug">
        <div className="font-semibold">Assumed / estimated inputs &amp; legal scope</div>
        <p>
          Assumed: net efficiency {settings.efficiencyPct}%, average unit {settings.avgUnitM2} m², floor-to-floor {settings.groundFloorM} m ground / {settings.upperFloorM} m upper / {settings.parkingFloorM} m parking,
          {' '}{settings.parkingM2PerCar} m² per car, minimum plate width {settings.minPlateWidthM} m (design assumption, not law), rain bonus {settings.rainBonusPct}%.
          Road widths marked “measured” are estimated from basemap road areas; context building heights without a recorded BMA height are estimated.
        </p>
        <p>
          Scope: Bangkok Comprehensive Plan B.E. 2556 Zone ย.10 controls, Bangkok Building Control Ordinance B.E. 2544, Ministerial Regulations 33 and 55, as encoded in Sightline; each clause above is cited from the primary text.
          Not checked: structural, detailed fire-code layouts, EIA approval, environmental and traffic impact studies, title, easements and municipal discretion.
          This is a concept feasibility study, not a permit review or legal advice; confirm with a licensed architect and the BMA before acting.
        </p>
      </footer>
    </div>
  );
}
