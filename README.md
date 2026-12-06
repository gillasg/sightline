# Sightline

**What a Bangkok plot can hold.** A 3D zoning and concept-feasibility tool for
Bangkok's high-density residential Zone ย.10 (Y.10, all 13 sub-zones).

Live: **https://gillasg.github.io/sightline/**

Pick a plot (four presets on real sois, or draw your own on the 2D map) and a
building type (condo, hotel, office, retail). Sightline shows:

- **What's allowed:** the legal envelope for both regimes (ordinary < 23 m and
  < 10,000 m², or high-rise), drawn as a sage volume. A one-sentence takeaway
  sits under the headline figure (for example "Room for ~26 floors of condos,
  capped by floor area (FAR 8) and shaped mainly by the 6 m fire clearance and
  Soi 22's 2:1 sky slope"). The rules that actually cut or cap the building come
  first, biggest cost first, each with a plain-English line. The passing and
  not-applicable rules fold into one "N other rules checked" row. Each rule that removes
  space can be cut away in brick hatch with the area it costs (`−X m²`) and its
  Thai clause. Hovering (or keyboard-focusing) a rule row lights that rule up
  in 3D: the 2:1 plane rising from the far ROW line, the setback or 6 m
  clearance strip, the open ground ring, or the FAR fill line against a dashed
  wireframe of the taller height cap a slimmer plan could still reach.
- **Concepts:** up to five generated massing schemes per type, each re-measured
  by an independent checker (`15/15 PASS`):
  - *Sukhumvit Tower:* podium plus a stepped tower that fills the 2:1 wedge for
    maximum floor area.
  - *Slim Point Tower:* a compact, near-square shaft (about 55–65% of the
    podium plate) set back towards the rear of a landscaped podium terrace,
    where the 2:1 plane rises highest, so it is taller and less dense.
  - *Low-Rise Single Block* and *Low-Rise Split Cluster:* under 23 m, with each
    building under 10,000 m².
  - *Courtyard Mid-Rise:* a U-shaped block with arms at least 12 m wide around a
    landscaped court. On tight plots it becomes an L around a corner court.
  - *Retail:* Shophouse Row, Low-Rise Retail Block and Courtyard Retail.

  On the four presets, high-rise plots get 5 passing schemes, and the 5 m soi and
  every retail case get 3. You can compare the schemes side by side: GFA, net
  saleable area at an editable (ochre, assumed) efficiency, units, height and
  checker score up front, then the GFA limit, FAR, parking and tightest check
  under "More details". The compare view also gives "Best for" and the
  regulatory path (high-rise under MR 33 or an ordinary building, and whether
  the checker's numbers trigger an EIA under the MoNRE 2566 annex).
- **Tune massing:** a collapsed tuner inside the selected concept. It has a
  storeys slider (up to 6 past the legal stack) and a tower-slimness slider
  (35–100% of the full plate). Each move re-stacks the massing in the worker
  and the independent checker measures it again. Floors that break a rule turn
  translucent brick red in 3D, the compliance header names the tightest overrun
  (for example "Height plane exceeded by +10.7 m"), and "Snap to legal"
  restores the generated, fully passing scheme.
- **Redevelop a neighbour:** on the 2D map (one click from 3D with the Map
  button), click any existing building and its cleaned wall outline becomes the
  plot; "+6 m lot margin" estimates the land around it. The 2D map has a search
  over the 61 baked rail stations and every named road.
- **Outside Zone Y.10:** the Y.10 edge is drawn on the 3D ground; a plot beyond
  it is still solved as a labelled Y.10 preview, and the checker fails its zone
  check, so nothing there reads as legal.
- **The sightline section:** a live 2D cut A–A′ showing the 2:1 height plane
  from the far ROW line. A slider moves the cut across the frontage, and the
  same cut is drawn on the 3D site.
- **Sun and context:** real solar position for Bangkok (06:00–19:00, any date)
  with crisp shadows on 83,783 official BMA buildings plus 1,706 OpenStreetMap
  gap-fill footprints, plus Day / Dusk lighting. Canals and ponds are drawn in
  slate blue, and the three nearest BTS / MRT stations within 1 km are pinned
  with their straight-line distance and a 500 m ring.
- **Model craft:** concept towers carry a procedural facade (pale slab bands
  over warm recessed glazing, slatted parking screens, a darker lobby base) in
  a few lines of shader with no texture assets. At Dusk the glazed floors
  glow a soft amber against a cooler sky. The 10 × 10 m roof deck is marked
  with an inset frame and an H. Faceted sage model trees stand on planted
  ground, garden courts and podium terraces, never on the fire road or truck
  pads. Context buildings darken towards their base for contact shadow. Nearby
  street names are painted on the road surface, with pale kerb lines.
- **Viewer:** Iso · Street · Top camera presets, live edge lengths while dragging
  a plot corner, filmic lighting with paper-toned distance fog, and callouts
  tied to the massing by hairline leaders.
- **Output:** a one-page A4 feasibility sheet through the browser's print dialog
  (Save as PDF), an SVG export of the section, and a shareable URL that keeps
  the preset, type, mode, concept, cut, hour and camera.

## Quickstart

```bash
npm install
npm run dev        # http://localhost:5173/sightline/
npm test           # unit, golden and fuzz tests
npm run build      # typecheck + production build to dist/
```

Node 20+ is needed. The site data is already baked into `public/data/`. To
rebuild it from the live BMA services, see [`data-bake/README.md`](data-bake/README.md)
(Python 3.12, standard library only).

## Architecture

```
src/law/       rule registry: every rule, its numbers and its primary-text clauses
src/engine/    envelope solver + concept recipes (runs in a Web Worker)
src/checker/   independent checker: re-measures each concept from its geometry
src/data/      static data loader, tile cache, site resolver (zone, road edges, ROW)
src/view3d/    three.js viewer: envelope, cutaways, concepts, shadows, section cut
src/ui/        React panels, print sheet, 2D map (MapLibre, lazy-loaded)
src/app/       store (zustand), worker bridge, section geometry, URL state
```

- **The engine builds and the checker verifies.** The engine slices the plot into
  per-floor legal areas (setbacks, 2:1 plane, clearances, fire road, open-space
  and FAR caps) and fits concepts into them. The checker shares only the
  contracts and the law numbers. It re-derives the regime and re-measures GFA,
  heights, setbacks, open space, permeable area, fire-road ring, roof deck and
  parking from the final prisms. A disagreement between the two is shown as a
  mismatch, never hidden.
- **The rule registry** (`src/law/rules.ts`) is the single source for the rule
  list, the checklist, the cutaway labels, the print sheet and the Reference
  drawer.
- **Geometry** uses Clipper2 integer offsets in a local millimetre frame, with
  mitred joins. World coordinates are UTM 47N metres minus (668000, 1520800).
- **Interpretations:** where the law is genuinely ambiguous (for example which
  road a corner plot's height plane is measured from), the reading is a visible
  ochre switch, not a hidden default.

## Legal scope

Encoded from the primary texts, with each rule citing its clause:

- Bangkok Comprehensive Plan B.E. 2556 (Ministerial Regulation, Royal Gazette
  vol. 130 part 41 ก): Zone ย.10 uses, FAR 8, OSR 4%, rain-retention bonus,
  planned road widenings.
- BMA Building Control Ordinance B.E. 2544: road setbacks, the 2:1 height plane,
  open space, parking.
- Ministerial Regulations No. 33 (B.E. 2535, as amended): high-rise and very large
  buildings. No. 55 (B.E. 2543, as amended): floor heights, open space, spacing.
  No. 7 (B.E. 2517, as amended): parking.

**Not checked:** structural design, detailed fire-code layouts, EIA approval,
traffic and environmental studies, title, easements and municipal discretion.
Sightline is a concept feasibility study, not a permit review or legal advice.

## Data provenance

All site data comes from the BMA City Planning Department (CPUD) public GIS
services, plus an OpenStreetMap gap-fill, baked on 2026-12-05 (layers
snapshotted 2026-12-04):

| Layer | Source | Survey |
|---|---|---|
| Y.10 sub-zones (13) | CPUD land-use plan B.E. 2556 | 2556 plan |
| Roads (703) and right-of-way widths | CPUD ROAD_BMA | 2026 snapshot |
| Planned widenings (e.g. Soi 26 ข54, 11.4 → 16 m) | CPUD 2556 transport projects | 2556 plan |
| Buildings (83,783 BMA) | CPUD buildings B.E. 2569 | 2564–2568 |
| Building gap-fill (1,706) | OpenStreetMap via Geofabrik Thailand extract | 2026-12-05 |
| Road areas, water | CPUD Basemap 2564 | 2564 |
| Special areas (27), rail stations (61) | CPUD thematic layers | 2026 / 2564 |

- **OpenStreetMap gap-fill is complete.** Geofabrik's direct Thailand extract
  (`thailand-latest.osm.pbf`, 331 MB) is cached and parsed locally with
  pyosmium over the union of all 13 Y.10 sub-zones plus 300 m. 1,706
  post-survey footprints that do not overlap the BMA layer are added (Emsphere
  and recent Sukhumvit towers among them), and 23 BMA buildings with no
  recorded height take an overlapping OSM height or `building:levels`. 466 of
  83,783 BMA buildings still have no recorded height and use an estimate
  (`levels × 3.2 m`, else 6 m), and the sun bar says how many.
- **Road widths** are official where the CPUD layer gives one. Otherwise they
  are measured from basemap road areas and labelled `measured`: 12–88% of each
  centreline is sampled, the local corridor is taken at each cross-section and
  the median across the road, so intersection flares no longer inflate side
  sois. Narrow alleys are clamped to a sensible 2–40 m range. All four presets
  use official widths.
- **Road names:** Thai names are romanised (RTGS) from a curated table and OSM
  `name:en` backfills genuinely missing names by exact Thai-name match or
  strict parallel geometry. Curated English overrides are kept, and names with
  no confident match stay in Thai rather than being machine-transliterated.
- **The presets are hypothetical study plots** placed on real roads and checked
  against every official ROW polygon. They are not real land titles.

## Performance (measured)

Measured on 2026-12-05 on a 6-core AMD EPYC VM. The browser was headless Chrome
with **SwiftShader software GL (no GPU)**, so frame rates are a lower bound, not
a real-device figure.

| Metric | Value |
|---|---|
| Main JS bundle | 1,275 kB, **348 kB gzip** |
| Engine worker | 189 kB, 55 kB gzip |
| 2D map (MapLibre, lazy chunk) | 298 kB gzip, loaded only when opened |
| Preset fixtures (lazy, first frame) | 10–17 kB gzip each |
| First load transfer, preset view (live site) | 767 kB |
| First contentful paint (live GitHub Pages, phone / desktop) | 0.5 s / 2.0 s |
| First 3D frame with envelope (live, software GL) | 3.5 s / 5.3 s |
| Envelope solve (Node, median of 15) | 2.7–21 ms per preset |
| Concept generation, all recipes (Node, median of 15, in a Web Worker) | 13–307 ms per preset |
| Live tuner re-stack (Node, Soi 22 condo) | 2–15 ms per move |
| Independent re-check of a tuned scheme (Node) | 10–56 ms (more stepped floors cost more) |
| Orbit frame rate, 1440×900 at DPR 1 (software GL) | 11–12 fps |
| Orbit frame rate, 390×844 at DPR 2 (software GL) | 12–13 fps |

GPU frame rate on real desktop and mobile devices has not been measured.

## Tests

- **359 tests across 25 files** (Vitest): law numbers, envelope, resolver,
  tiles, road names, formatting, UI registry, sun helpers, an app smoke test, a
  regression test that road tags stay on the right edge when the plot guard
  merges, drops or re-winds vertices, the live tuner (untouched at its own
  parameters, red failing floors past the legal stack, snap to legal),
  building picking, footprint cleanup, map search, the takeaway sentence, and
  a **199-test monotonicity & statutory-cliff audit** (`tests/monotonicity.test.ts`)
  covering plot-scale sweeps (`0.6×`–`4.0×`), statutory use/regime caps (`1,000` /
  `2,000` / `5,000` / `10,000` / `30,000 m²`, 80 hotel rooms), road-width sweeps
  (`5`–`40 m`), corner-plot side-soi isolation, concept yield scaling, and
  every single what-if rule toggle across all 4 presets and 4 building types.
- **Golden checker cases** (D1–D6) with hand-worked expected values.
- **Fuzz:** 200 random plots (convex, concave, star, sliver, tiny and very large)
  across all four building types gave 519 designs (all seven recipes, including
  Slim Point Tower and Courtyard), none of which crashed, went non-finite, left
  the plot or exceeded FAR. The independent checker passes **510 of 510 (100%)**,
  including the 6 m fire-road ring on acute-corner plots and the 10 × 10 m roof
  deck on slim tapered tower tops;
  `npm test` asserts every checker row passes, not just structural safety.
  Checker fuzz covers 120 random rings and 80 random designs.
- `npm run lint` (ESLint) and `tsc -b` are clean.
