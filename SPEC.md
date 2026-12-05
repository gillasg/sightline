# Sightline: tool spec (working draft)

**Name:** Sightline, *what a Bangkok plot can hold*. (The height plane is literally a sightline from the far side of the road.)

Status: draft, 2026-12-04. Legal basis: `research/01-legal-framework.md` and `research/05-building-types.md`. Scope: 2556 plan, zone ย.10.

## 1. Envelope engine

### 1.1 Plot and road inputs
- **Plot:** any polygon drawn on the map.
- **Each plot edge:** tagged as road frontage (with its road's right-of-way width) or neighbour boundary.
- **Each fronting road:** a far-edge polyline (the far side of the ROW). Curves are allowed.

### 1.2 Height plane as a distance field
- Ceiling at point p = **2 × distance(p, far edge of the governing road)**. MR 55 ข้อ 44 / Ord. 49.
- **Straight road:** gives a 2:1 sloping plane, the "wedge".
- **Curved road:** gives a curved surface that follows the road (cone-like on the outside of a bend, tighter on the inside).
- **Governing road:** two roads ≤ 60 m apart, or a corner plot → use the **wider** road (MR 55 ข้อ 45–46). Otherwise use the nearest road.
- **Call:** "perpendicular to the far side" is read as the shortest distance to the far-edge polyline (open question #6).

### 1.3 Envelope as floor slices
For each floor level z (floor-to-floor height is user-set, default 3.2 m):

```
allowed(z) = buildable(plot)
             minus buffer(farEdge, z_top / 2)
buildable  = plot minus road setback (Ord. 50)
                  minus side/rear insets (Ord. 54/55, by height)
                  minus a 6 m inset everywhere, basements included,
                    if the scheme is a high-rise or very large building (MR 33 ข้อ 4)
```

Rendered as:
- stacked slices, used for the calculations;
- a smooth surface on top, for looks.

### 1.4 Checking a design
- A design is a set of **prisms**: footprint polygon + base height + top height. This covers L, U, T shapes and multiple towers.
- A prism passes if its footprint ⊆ `allowed(top)`. If not, show how far it pokes out and highlight that region in red.
- GFA = Σ (footprint × floors) over all prisms.

### 1.5 Regime switch
The rules for "high-rise / very large" vs "ordinary" depend on the design itself:
- **High-rise / very large** = height ≥ 23 m **or** GFA ≥ 10,000 m².
- Crossing either line switches on: the 10 m road rule, the 6 m clearance, the 6 m fire road, and the EIA items.

## 2. ⭐ Two-envelope comparison: "stay under 23 m" vs "go high-rise"

Always compute **both regimes** for the current plot and show them side by side:

| | Under 23 m and < 10,000 m² | High-rise / very large |
|---|---|---|
| Envelope | Ordinary setbacks; height < 23 m | 6 m inset all round; height from the wedge only |
| Shown | max GFA, effective FAR, floors, footprint, **floor plate width** | same |
| Allowed at all? | yes | only if the 10 m ROW frontage rule holds (≥ 18 m if > 30,000 m²) |

- Show a **winner badge**, plus a delta: "+X m² (+Y%) by going high", or "high-rise not allowed: road < 10 m".
- **Live:** dragging plot vertices, changing road widths or switching building type updates both columns. On narrow plots the user can watch the winner flip.
- **Max GFA per regime:** fill slices bottom-up until FAR × plot (+ bonus) is reached, or no slice is left. The open-space cap on the footprint applies to every slice.

## 3. ⭐ Plate-width check ("legal but impractical")

- **Plate width** = for each slice, the largest inscribed width (2 × the maximum distance from any point inside the slice to its edge). Also show the minimum side of the slice's bounding rectangle.
- A user setting, **"minimum usable plate width"**, defaults by building type. These defaults are **design assumptions, not law**, and are labelled as such:
  - condo / hotel: 12 m (core + single-loaded corridor + units);
  - office: 15 m;
  - retail: 20 m.
- **Flags:**
  - in the comparison: "High-rise envelope is legal but its plate is 8 m wide, below your 12 m minimum".
  - per slice: plates under the minimum are greyed out in 3D, and the "practical GFA" counts only slices that pass.
- So the comparison shows **legal GFA** and **practical GFA** for each regime.

## 4. Building types

Selector: **Condo · Office · Retail (general / mall / F&B) · Retail (supermarket / daily goods) · Hotel · Mixed** (GFA split by use).

Each type switches on:
- the zoning road/station tests (Plan ข้อ 17);
- open space: 30% residential vs 10% other;
- the 2 m rear walkway (commercial / public buildings);
- the EIA flags;
- the parking formula;
- type-specific checks:
  - hotel: minimum room size and floor-to-floor height;
  - supermarket: the BMA 2548 retail ordinance (expected FAIL in ย.10 in most cases).

Mixed use: the residential 30% applies if any part is residential. Parking follows Ord. 85 (the larger of the summed per-use figure and the by-type figure).

## 5. Floor area and parking
- **Floor area rule** (research/06): every storey people can use, measured to the outer face of walls or beams. This includes basements, parking floors, balconies, mezzanines, plant rooms and roofed rooftop structures. It excludes uncovered roof decks, external stairs and voids. Toggles cover the open calls (roof deck, voids).
- **Parking count:** the larger of the Ordinance 2544 and MR 7 figures (formulas in research/05 §2). The 1-per-120 m² circularity is solved exactly, with a toggle to exclude parking from the base.
- **Parking area:** spaces × **30 m²** (the plan's own figure in ข้อ 54; user-adjustable). Mechanical parking is an option (default 15 m²/car, a design assumption; MR 41 conditions apply: 20 m queue, ≥ 2 car lifts, 6 m / 3 m setbacks).
- **Placement:** basement / podium / surface.
  - Surface parking counts as open space, but not as permeable area.
  - Basements are inside the 6 m clearance for high-rises.
  - Podium parking floors use ≥ 2.10 m clear height (~3.0 m floor-to-floor) and add to building height.
- **⭐ FAR split bar:** each design's FAR is shown as **use + parking**, e.g. retail "FAR 8 = 3.2 shops + 4.8 parking". The two-regime comparison reports **usable** floor area as well as legal floor area.
- **Covered vs open:** open space is computed from the projection of every floor and canopy (cantilevers and balconies cover the ground).

## 6. Checklist output (per design)

Every row shows: pass / fail / info, the measured value vs the limit, and the clause reference (Thai clause + English summary). Rows:
- FAR
- OSR
- building-control open space
- permeable 50%
- road setback
- side/rear insets
- height plane
- high-rise access (10 m / 18 m road)
- 6 m clearance
- fire road
- use permitted (zone tests)
- parking provided vs required
- plate width (design check, labelled "not law")
- EIA (info)
- special-area ordinance (info / fail)

## 7. Several buildings, shapes and measurement (research/07)
- **Design model:** a design is a set of **buildings**; each building is a set of prisms. Connected prisms make one building (podium + tower = one building).
  - **Per building:** high-rise / very-large status, height plane (to *its* nearest road), the 12 m access strip running to *its* site, fire road around it, clear space, spacing to other buildings (MR 55 ข้อ 48 / Ord. 55).
  - **Per plot:** FAR, OSR, permeable 50%, parking total.
- **Skybridges:** a special prism type. Not floor area, not covering. Checks: width 3–6 m, ≥ 5.50 m clear underneath, ≥ 30 m apart.
- **Two heights tracked per building:** roof-deck height (for the 23 m threshold) and highest point (for the height plane).
- **Building types added:** **Shophouse row** (unit width ≥ 4 m, depth ≤ 24 m, ≤ 10 units / 40 m, 3 m rear space, 4 m between rows) and **Mixed** (use per floor range; residential share triggers the 30% open-space rule).
- **Site edits:**
  - corner splay (4 m on 3–8 m roads);
  - canal/waterway edges with 3 / 6 / 12 m setbacks;
  - road-widening line;
  - "private soi open to the public?" checkbox;
  - contiguous multi-title plots.
- **Extra checks:**
  - permeable area vs the fire-road ring;
  - open-sided car park 3 m from other buildings;
  - shophouse light court when depth > 16 m.
- **Regime comparison extension:** for large plots, also offer "split into two buildings under 10,000 m² each" as a third option.


## 8. Added by the gap audit (research/08)
- **Legal minimum floor-to-floor by use** (MR 55 ข้อ 22):
  - 2.60 m residential / hotel rooms;
  - 3.00 m office / restaurant;
  - 3.50 m retail / meeting;
  - shophouse ground floor 3.50 m.

  The user's setting can go above these, never below. Floors-per-height (and so FAR under 23 m) follows from it.
- **High-rise roof deck** (MR 33 ข้อ 29): the top slice must hold a clear **10 × 10 m** square. It is part of the plate check; it fails if the top is too small or fully roofed.
- **Emergency pads** (MR 33 ข้อ 29/1):
  - fire truck: 3 × 10 m, open, not under a skybridge;
  - ambulance: 2.4 × 7 m, ≥ 2.85 m headroom, ≤ 60 m walk to the fire lift or exit.

  Placed on the site plan; checklist rows.
- **Road model per edge:** current ROW line, optional **planned ROW line** (Plan ข้อ 36 para 2: setbacks and the height plane use the planned line), "on annex list" toggle, "ล.2 roadside list" toggle (adds a ≥ 2 m planted strip).
- **Road-test check (Plan ข้อ 36):** frontage width ≥ class (12/16/30 m) + the road continues to another public road. Reach reading shown (#28).
- **Planned new road across plot** (Plan ข้อ 45): unbuildable strip.
- **Waterway strip:** max(MR 55 ข้อ 42 setback, ล.3 planting strip of 3 m / 6 m).
- **Special-area layer** (hand-traced near the demo site):
  - **height-cap regions**: Narathiwat 15 m strip ≤ 12 m; Ratchada/Rama 9 15 m strips with no large or commercial buildings; river bands ≤ 8 m and ≤ 16 m; Victory Monument radii;
  - **use bans**: bb02/bb25 residential-only zones. Fail non-residential uses.

  Shown as "not traced here" elsewhere.
- **Aviation layer:** the Don Mueang approach surface (1:50 to 3 km, 1:40 to 6.6 km, flat ~150 m to 15 km) as an info row with the computed cap, labelled "confirm with CAAT".
- **Accessible bays** included in the parking count (1 per 25 up to 6 at 200, then +1 per 100).
- **Info rows:** excavation notice (basement > 2.50 m deep or pit ≥ 1,600 m²); "not checked: MRT/expressway, power lines, Fine Arts, navaid zones".

## 9. Layout, UX and look (decided with Angad, 2026-12-04)

### 9.1 Structure
- **3D is the main view.** It fills the window. A **2D map toggle** (MapLibre + OpenFreeMap) is for finding a spot anywhere in ย.10 (zone overlay, street names) and drawing a new plot. It loads on first use.
- **Plot editing works in both views.** Corner and edge handles can be dragged on the 3D ground (three.js raycast) or on the 2D map. Both views share one plot state.
- **Top bar (always visible)** holds the brief's inputs; any change updates everything live:
  - plot picker (4 presets + "Draw my own");
  - building type;
  - 2D/3D toggle.
- **Two modes:**
  1. **What's allowed:**
     - the envelope and its setbacks;
     - the rule list, where each rule can be switched off to show what it cuts away;
     - the "Under 23 m" vs "High-rise" switch with a winner badge and the floor-area difference;
     - a **road chip on each road edge** ("Soi 22 · ROW 11 m · official"); tapping it overrides the width.
  2. **Concepts:**
     - 2–3 designs fitted to the envelope (tower + podium, slab, low-rise under 23 m);
     - a card per design with its pass/fail checklist;
     - failures highlighted in 3D;
     - a compare table: floor area, FAR split (use + parking), height, floors, open space.
- **Sun bar (floating, every mode):** time-of-day slider, date picker, quick picks for 21 Jun / 21 Dec / today. Bangkok time (UTC+7). Shadows are always live.
- **Reference drawer:** every rule with its clause and an English summary; data sources and dates; our calls on unclear points (04).
- **Existing buildings on the plot** are shown as ghosts ("to be demolished"), so the envelope stays visible.

### 9.2 Presets (exact shapes picked from the baked data at build time; hypothetical plots on real land, labelled as such)
| # | Plot | What it shows |
|---|---|---|
| 1 | **Sukhumvit Soi 22 car park** (opener, ย.10-7, ~13.7266 N 100.5654 E) | ROW 11 m: high-rise allowed; hotel > 80 rooms / office > 10,000 m² / commercial > 5,000 m² fail (road < 12 m, BTS > 500 m) |
| 2 | **Narrow plot on a 4–5 m soi** next to Soi 22 | High-rise not allowed (ROW < 10 m); "Under 23 m" wins |
| 3 | **L-shaped corner plot** | Two frontages; the wider road sets the height plane (MR 55 ข้อ 45–46); open space and fire road on an L |
| 4 | **Soi 26 plot** | Planned widening ข54 (11.4 → 16 m): setbacks and the height plane measured from the planned ROW line (Plan ข้อ 36 para 2) |

### 9.3 Phone layout
- The 3D view is full screen.
- The top bar collapses to a plot chip and a menu; modes become a two-segment control.
- Panels become a **bottom sheet** (peek / half / full). The sun bar collapses to a chip showing the time and expands on tap.
- Touch handles ≥ 44 px. One finger on a handle edits; one finger elsewhere orbits; two fingers pan and zoom.
- Lower shadow-map size and fewer edge lines on phones.

### 9.4 Look: "a printed architectural study"
**Not wanted:** dark dashboards, gradients, glow, bloom, saturated colours, toy-city or game-like 3D.

**Palette (light only, by design):**

| Token | Hex | Use |
|---|---|---|
| paper | `#F4EFE6` | page and 3D background (flat, no skybox) |
| panel | `#FBF8F2` | panels and sheets |
| ink | `#1F1D1A` | text, plot outline, model edges |
| ink-2 | `#5E5A53` | secondary text |
| hairline | `#D9D2C5` | 1 px borders, dividers |
| fail | `#A84B3C` (tint `#E9CFC8`) | muted brick red: cutaways, setbacks, failures |
| pass | `#5E7A55` (tint `#D5DFCC`) | muted sage: passes, correct values |
| flag | `#B08A3E` | ochre: estimated or unofficial data ("measured, not official ROW") |

- **Never colour alone:** failures and cutaways also get 45° hatching and ✗; passes get ✓.
- **Type:** one clean sans for the interface plus tabular figures for numbers, self-hosted (no font CDN at runtime). Small caps for labels, like drawing title blocks.
- **Panels:** thin 1 px hairlines, no drop shadows (at most one very soft shadow on floating elements), small radii (2–4 px).

**3D: an architectural massing model**
- **Context buildings:** matte warm off-white (`#E8E3D9`), as if made of card or basswood, with **thin ink edge lines** (EdgesGeometry, crease angle ~30°).
- **Ground:** paper colour. Roads are a slightly darker warm grey from the BMA road-area polygons; canals are pale grey-blue; there are no textures. A satellite layer is optional and off by default.
- **Envelope:** a translucent warm volume with hairline edges. Areas cut away by a rule are shown in hatched fail-red with a label ("Road setback 6 m · Ord. 50").
- **Concept massings:** solid white with ink edges; the selected concept is fully opaque and the others are ghosted.
- **Light:** sun + soft sky light only. Real shadow maps. No bloom, no outlines that glow, no fog.
- **Camera:** low field of view (~30°), so it reads like a photo of a model; an axonometric (orthographic) option; the default view is a three-quarter aerial of the plot.


## 10. Concepts (recipes that re-solve on every change)
Each concept is a recipe, not a fixed box. In the worker it searches over position, orientation, footprint and floors to find the **most legal floor area**. If the plot makes it impossible, the card stays, greyed, with the reason.

1. **Sukhumvit tower** (condo; hotel/office variants)
   - Podium: lobby + parking floors (counted in FAR, ~3.0 m).
   - Tower placed where the height plane allows most height, aligned to the long axis. Plate ≥ 12 m (15 m office). Top holds a 10 × 10 m open deck (MR 33 ข้อ 29).
   - Site layout:
     - 6 m fire road loop;
     - fire-truck pad 3 × 10 m;
     - ambulance bay 2.4 × 7 m with 2.85 m headroom, ≤ 60 m walk to the fire lift (MR 33 ข้อ 29/1);
     - 12 m access strip;
     - car entrance ≥ 20 m from the junction.
   - Offered only if ROW ≥ 10 m and frontage ≥ 12 m.
2. **Low-rise cluster** (condo/hotel)
   - < 23 m and **each block < 10,000 m²** (status is per building, research 07). Splits into N blocks as the plot grows.
   - Gaps between blocks per MR 55 ข้อ 48 / Ord. 55 (4–6 m), with courtyards.
   - **Each block has its own parking** (surface or a separate basement). A shared basement joins them into one building (#35).
   - Works on sois < 10 m.
3. **Shophouse row** (retail): 4 m units, ≤ 24 m deep, ≤ 10 units / 40 m then a break, 3 m rear lane, light court if > 16 m deep. Follows the frontage, including bends.
4. **Community mall** (retail): 2–4 terraced levels stepping back around an open court, with front drop-off and surface parking. Sized to the zone tests (Soi 22: ≤ 5,000 m², with the reason shown).

Mixed use = retail podium under a condo tower (built last).

**Order:** tower → low-rise cluster → shophouse → mall → hotel/office/mixed (as settings on the recipes above).

**Detail:** model level. Show real site elements (fire road, pads, ramps, drop-off, roof deck), floor lines and parking bands. No facade decoration.

## 11. Showing the rules: explain, don't disable
- **Tap a rule:** the volume it removes is hatched red, with its cost ("Height plane: −3,200 m²").
- **Rule waterfall:**
  1. plot × FAR 8 (+ bonus);
  2. − open-space cap;
  3. − setbacks;
  4. − height plane;
  5. − high-rise rules;
  6. − plate width (gives practical GFA).

  The binding step is highlighted.
- **Interpretation switches** (ochre) for our calls in 04 (e.g. #18 parking base, #25 pavers, #28 road reach). These are legitimate readings, so the concepts recompute.
- Laws are never switched off for concepts. If a user turns one off to compare, a banner reads "Rule off: not a legal result".

## 12. Robustness ("we will try to break it")
**Plot input guard:**

| Input | Handling |
|---|---|
| Self-intersecting plot | the drag is refused (the handle snaps back, the crossing edge flashes red) |
| Vertices < 0.5 m apart | merged |
| Collinear points | dropped |
| Winding order | normalised |
| Vertex count | capped at 60 |
| Area | limits 50 m² – 5 ha |
| Slivers | thinner than 4 m flagged |
| Plot outside ย.10 | refused with a message |
| Plot straddling the zone edge | flagged (#29) |
| Plot overlapping a road surface | clipped to the road edge, with a note |
| No road frontage | "No public road access", envelope still shown, high-rise fails |

**Engine safety:**
- Pure TypeScript and deterministic, in local metres (UTM 47N).
- Clipper2 on integer-scaled coordinates (no float drift).
- NaN/empty guards at every step. An empty envelope is a valid result ("nothing buildable"), not an error.
- Worker timeout (300 ms): keep the last good result and show "recalculating…".

**Independent checker:**
- Remeasures each design's **final geometry** from scratch with separate code: GFA from footprints × floors, heights, distance to every boundary and to the road far edges, height-plane containment sampled at vertices + 1 m grid, open space from the ground projection, parking count.
- The checklist shows the checker's numbers, never the recipe's.
- A mismatch with the recipe → a visible warning + a test failure.

**Tests:**
- Golden cases: hand-calculated Soi 22 numbers.
- Fuzz harness in Node: thousands of random, concave, spiky, tiny, huge and near-degenerate plots. Asserts: no throw, no NaN, envelope ⊆ plot, checker = engine, GFA ≤ FAR cap.
- Runs before every deploy.
