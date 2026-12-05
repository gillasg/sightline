/**
 * "Sightline" cross-section: a 2D drawing cut perpendicular to the main road,
 * showing the ROW, the setback, the 2:1 height plane from the far ROW line,
 * the allowed envelope and the selected concept. Drawing conventions follow
 * the paper palette (SPEC §9.4): ink lines, sage for what fits, brick for limits.
 */
import { useMemo, useRef } from 'react';
import { shownRegime, useApp } from './store';
import { buildSection, type SectionBand, type SectionData } from './section';

/** viewBox width in user units = phone sheet width, so 9-unit text reads as ~9 px there. */
const W = 390;
const MAX_DRAW_H = 260;
const PAD = { l: 30, r: 12, t: 16, b: 48 };

function mergeBands(bands: SectionBand[]): SectionBand[] {
  // stack identical horizontal intervals across consecutive floors into one rectangle
  const key = (b: SectionBand) => `${b.s0.toFixed(2)}|${b.s1.toFixed(2)}`;
  const sorted = [...bands].sort((a, b) => key(a).localeCompare(key(b)) || a.z0 - b.z0);
  const out: SectionBand[] = [];
  for (const b of sorted) {
    const last = out[out.length - 1];
    if (last && key(last) === key(b) && Math.abs(last.z1 - b.z0) < 0.01) last.z1 = b.z1;
    else out.push({ ...b });
  }
  return out;
}

/** The live section for the current selection and cut (shared by the panel and the 3D cut line). */
export function useSection(): { sec: SectionData | null; conceptName: string | null } {
  const result = useApp((s) => s.result);
  const regimeView = useApp((s) => s.regimeView);
  const selected = useApp((s) => s.selectedConcept);
  const mode = useApp((s) => s.mode);
  const cut = useApp((s) => s.sectionCut);
  const regime = shownRegime({ regimeView, result });
  const concept = mode === 'concepts' ? result?.concepts?.find((c) => c.id === selected && c.status === 'ok') ?? null : null;
  const sec = useMemo(
    () => (result ? buildSection(result, concept?.design?.buildings[0]?.regime ?? regime, concept, cut) : null),
    [result, regime, concept, cut],
  );
  return { sec, conceptName: concept?.name ?? null };
}

export function Section() {
  const { sec, conceptName } = useSection();
  const cut = useApp((s) => s.sectionCut);
  const setCut = useApp((s) => s.setSectionCut);
  const svgRef = useRef<HTMLDivElement>(null);
  return (
    <div>
      {sec ? (
        <div className="mb-1 flex items-center gap-2 print:hidden">
          <span className="smallcaps w-10 text-[9px] text-ink-2">A–A′ cut</span>
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={Math.round(cut * 100)}
            onChange={(e) => setCut(Number(e.target.value) / 100)}
            aria-label="Section cut position across the frontage"
            className="sl-range h-11 min-w-0 flex-1 lg:h-6"
          />
          <span className="num w-9 text-right text-[10px] text-ink-2">{Math.round(cut * 100)}%</span>
          <button
            type="button"
            onClick={() => svgRef.current && downloadSvg(svgRef.current, `sightline-section-${Math.round(cut * 100)}.svg`)}
            title="Save the section as SVG"
            aria-label="Save section SVG"
            className="sl-focus inline-flex h-11 min-w-11 items-center justify-center rounded-[2px] border border-hairline px-1.5 text-[10px] text-ink-2 hover:bg-card/60 lg:h-6 lg:min-w-0"
          >
            SVG ↓
          </button>
        </div>
      ) : null}
      <div ref={svgRef}>
        <SectionView sec={sec} conceptName={conceptName} />
      </div>
    </div>
  );
}

/** Serialise the section drawing with resolved colours so it opens standalone. */
function downloadSvg(host: HTMLElement, name: string) {
  const svg = host.querySelector('svg');
  if (!svg) return;
  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  const cs = getComputedStyle(document.documentElement);
  let text = new XMLSerializer().serializeToString(clone);
  text = text.replace(/var\((--[a-z0-9-]+)\)/gi, (_m, v: string) => cs.getPropertyValue(v).trim() || '#1F1D1A');
  text = text.replace('<svg ', '<svg font-family="Inter, Helvetica, Arial, sans-serif" style="background:#FBF8F2" ');
  const url = URL.createObjectURL(new Blob([text], { type: 'image/svg+xml' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function SectionView({ sec, conceptName }: { sec: SectionData | null; conceptName: string | null }) {
  if (!sec) {
    return <p className="text-ink-2 text-sm p-3">No road edge: the section is cut perpendicular to the plot's road.</p>;
  }
  const topZ = Math.max(sec.heightCapM < 200 ? sec.heightCapM : 0, ...sec.envelope.map((b) => b.z1), ...sec.masses.map((b) => b.z1), 12);
  const zMax = Math.min(topZ * 1.08, 320);
  const s0 = Math.min(sec.farS - 2, -4);
  const s1 = Math.max(sec.plotS1 + 3, 20);
  const k = Math.min((W - PAD.l - PAD.r) / (s1 - s0), MAX_DRAW_H / zMax); // equal scale: a drawing, not a chart
  const H = PAD.t + PAD.b + zMax * k;
  const X = (s: number) => PAD.l + (s - s0) * k;
  const Y = (z: number) => H - PAD.b - z * k;
  const vbW = W;
  const vbH = H;
  const env = mergeBands(sec.envelope);
  const masses = mergeBands(sec.masses);
  // 2:1 plane: z = 2 (s − farS)
  const planeTopS = Math.min(s1, sec.farS + zMax / 2);
  const capY = sec.regime === 'ordinary' ? 23 : null;
  const fmt = (n: number) => (Math.abs(n) >= 10 ? n.toFixed(0) : n.toFixed(1));
  return (
    <figure className="m-0">
      <svg viewBox={`0 0 ${vbW.toFixed(1)} ${vbH}`} className="w-full h-auto block max-h-[60vh]" role="img" aria-label={`Section through the plot from ${sec.roadName}`}>
        <defs>
          <pattern id="sec-road" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1="0" y1="0" x2="0" y2="5" stroke="var(--color-ink-2)" strokeWidth="0.5" />
          </pattern>
          <pattern id="sec-cut" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
            <line x1="0" y1="0" x2="0" y2="4" stroke="var(--color-fail)" strokeWidth="0.6" />
          </pattern>
        </defs>
        {/* road */}
        <rect x={X(sec.farS)} y={Y(0)} width={(0 - sec.farS) * k} height={4} fill="url(#sec-road)" stroke="var(--color-ink)" strokeWidth={0.6} />
        <line x1={X(sec.centreS)} x2={X(sec.centreS)} y1={Y(0) - 6} y2={Y(0) + 10} stroke="var(--color-ink)" strokeWidth={0.6} strokeDasharray="6 2 1 2" />
        {/* ground */}
        <line x1={X(s0)} x2={X(s1)} y1={Y(0)} y2={Y(0)} stroke="var(--color-ink)" strokeWidth={1.2} />
        {/* envelope */}
        {env.map((b, i) => (
          <rect key={`e${i}`} x={X(b.s0)} y={Y(b.z1)} width={(b.s1 - b.s0) * k} height={(b.z1 - b.z0) * k} fill="var(--color-pass-tint)" fillOpacity={0.55} stroke="var(--color-pass)" strokeWidth={0.5} />
        ))}
        {/* setback zone */}
        <rect x={X(0)} y={Y(zMax)} width={Math.max(0, (sec.setbackS - 0) * k)} height={zMax * k} fill="url(#sec-cut)" opacity={0.5} />
        <line x1={X(sec.setbackS)} x2={X(sec.setbackS)} y1={Y(0)} y2={Y(zMax)} stroke="var(--color-fail)" strokeWidth={0.7} strokeDasharray="3 2" />
        {/* height plane */}
        <line x1={X(sec.farS)} y1={Y(0)} x2={X(planeTopS)} y2={Y(2 * (planeTopS - sec.farS))} stroke="var(--color-fail)" strokeWidth={1} />
        {(() => {
          // label runs along the ray, on its open (road) side, high enough to clear the setback line
          const zl = Math.min(zMax * 0.72, 2 * (planeTopS - sec.farS) - 4);
          const sl = sec.farS + zl / 2;
          const ang = (-Math.atan2(2, 1) * 180) / Math.PI;
          return (
            <text
              x={X(sl)}
              y={Y(zl)}
              transform={`rotate(${ang.toFixed(1)} ${X(sl).toFixed(1)} ${Y(zl).toFixed(1)}) translate(0 -4)`}
              textAnchor="end"
              className="smallcaps"
              fontSize={10}
              fill="var(--color-fail)"
            >
              2 : 1 sightline
            </text>
          );
        })()}
        {capY !== null && capY < zMax && (
          <>
            <line x1={X(0)} x2={X(s1)} y1={Y(capY)} y2={Y(capY)} stroke="var(--color-flag)" strokeWidth={0.8} strokeDasharray="5 3" />
            <text x={X(s1) - 2} y={Y(capY) - 3} textAnchor="end" fontSize={10.5} fill="var(--color-flag)">under 23 m</text>
          </>
        )}
        {/* concept masses */}
        {masses.map((b, i) => (
          <rect key={`m${i}`} x={X(b.s0)} y={Y(b.z1)} width={(b.s1 - b.s0) * k} height={(b.z1 - b.z0) * k} fill="var(--color-card)" stroke="var(--color-ink)" strokeWidth={0.8} />
        ))}
        {/* plot boundary ticks */}
        {[sec.plotS0, sec.plotS1].map((s, i) => (
          <line key={`p${i}`} x1={X(s)} x2={X(s)} y1={Y(0) - 4} y2={Y(0) + 4} stroke="var(--color-ink)" strokeWidth={1} />
        ))}
        {/* section marks */}
        <g fontSize={11} fontWeight={600} fill="var(--color-ink)">
          <text x={X(s0) + 2} y={Y(0) - 6}>A</text>
          <text x={X(s1) - 2} y={Y(0) - 6} textAnchor="end">A′</text>
        </g>
        {/* dimensions */}
        <g fontSize={10.5} fill="var(--color-ink)" className="num">
          <line x1={X(sec.farS)} x2={X(0)} y1={Y(0) + 18} y2={Y(0) + 18} stroke="var(--color-ink)" strokeWidth={0.5} />
          <text x={(X(sec.farS) + X(0)) / 2} y={Y(0) + 28} textAnchor="middle">ROW {fmt(sec.rowWidth)} m</text>
          {sec.setbackS > 0.2 && (
            <>
              <line x1={X(0)} x2={X(sec.setbackS)} y1={Y(0) + 34} y2={Y(0) + 34} stroke="var(--color-fail)" strokeWidth={0.5} />
              <text x={(X(0) + X(sec.setbackS)) / 2} y={Y(0) + 43} textAnchor="middle" fill="var(--color-fail)">
                setback {fmt(sec.setbackM)} m{sec.setbackDatum === 'centreline' ? ' from ℄' : ''}
              </text>
            </>
          )}
          {[0, ...niceTicks(zMax)].map((z) => (
            <g key={`z${z}`}>
              <line x1={PAD.l - 4} x2={PAD.l} y1={Y(z)} y2={Y(z)} stroke="var(--color-ink-2)" strokeWidth={0.5} />
              <text x={PAD.l - 6} y={Y(z) + 3} textAnchor="end" fill="var(--color-ink-2)">{z}</text>
            </g>
          ))}
        </g>
      </svg>
      <figcaption className="text-ink-2 text-xs px-1 pt-1">
        Section from {sec.roadName}, {Math.abs(sec.cut - 0.5) < 0.01 ? 'cut A–A′ through the plot centre' : `cut A–A′ at ${Math.round(sec.cut * 100)}% across the frontage`}. Green: allowed {sec.regime === 'highrise' ? 'high-rise' : 'ordinary'} envelope{conceptName ? `; grey: ${conceptName}` : ''}. Heights in metres.
      </figcaption>
    </figure>
  );
}

function niceTicks(max: number): number[] {
  const step = max > 150 ? 50 : max > 60 ? 20 : max > 25 ? 10 : 5;
  const out: number[] = [];
  for (let z = step; z < max; z += step) out.push(z);
  return out;
}
