# What counts as floor area, and how parking eats the FAR

Research date: 2026-12-04. Primary texts only (see `sources/SOURCES.md`).

## 1. Which definition of "floor area" applies to FAR

- The 2556 plan defines FAR as "the total floor area of **all storeys of all buildings** ÷ the land the buildings stand on" (Plan ข้อ 4). The plan does **not** define "floor area" (พื้นที่อาคาร) itself. Its other definitions point to the building-control law (e.g. OSR "not below the building-control minimum").
- The building-control law has **two** definitions:
  - **MR 33 as amended by MR 50 (2540), ข้อ 1**, read on the Royal Gazette scan (vol. 114 part 67 ก): "floor area of **each storey** that people can occupy or use, measured to the **outer edge of the beams or floor, or the outer face of the walls**, **including verandas and balconies**, **but excluding the roof deck (ดาดฟ้า) and stairs outside the roof**."
  - **BMA Ordinance 2544, def. (62)**, identical in both independent copies: the same wording ("all storeys… including verandas or balconies"), but **without** the roof-deck exclusion.
- **Call:** use the MR 33/50 definition. It is the national regulation, it is the most explicit, and it is the only one that deals with roof decks. The difference is only the uncovered roof deck; the tool can toggle "count roof deck" for a conservative run.

## 2. Edge cases

| Space | Counts toward FAR? | Why (primary text) |
|---|---|---|
| Basement floors (any use, incl. parking) | **Yes** | "every storey that people can occupy or use"; no exemption for being below ground |
| Parking floors (podium or basement) | **Yes** | No exemption in the plan. Plan ข้อ 54 exempts **only** extra public parking provided for the station-area bonus ("the extra parking area is exempt from FAR and OSR"), which implies ordinary parking **does** count |
| Open-air surface parking | No (not a floor) | It also **counts as open space** (MR 33/50 def. of ที่ว่าง), but not as the permeable half (Plan ข้อ 17) |
| Balconies, verandas | **Yes** | Named explicitly in both definitions |
| Uncovered, usable roof deck | **No** | MR 33/50 excludes ดาดฟ้า ("top floor with no roof over it that people can go up to use") |
| Roofed rooftop structures (lift machine room, roofed terrace, gym, sala) | **Yes**, if people can enter | Not a ดาดฟ้า once roofed, so it is a storey people can use |
| External stairs not under a roof | No | MR 33/50 exclusion |
| Plant rooms, storage, "unused" rooms | **Yes** | The test is "**can** occupy or use", not "does". Unused but enterable space counts |
| Mezzanines | Yes | They are floors people use |
| Shafts, double-height voids, atrium voids | No floor at that level, so no area | Only floor is measured; a void has none. *(Interpretation; logged as open question #17)* |
| Wall thickness | Included | Measured to the **outer** face of walls / outer edge of beams (gross external area) |
| Every building on the plot (guardhouse, sala, parking building) | Yes | "all buildings" (Plan ข้อ 4) |
| FAR bonus parking (Plan ข้อ 54, public parking near listed stations) | No | Explicitly exempt from FAR and OSR |

**Open space side-effects** (MR 33/50 def. of ที่ว่าง: ground "**free of any roof or structure over it**"):
- Ground under a **cantilever, balcony or canopy** is covered, so it is **not open space**. The tool uses the **projection of every floor and canopy** as the covered area, not just the ground-floor footprint.
- Structures ≤ 1.20 m high with nothing above them (e.g. a low plinth, an uncovered pool) **do** count as open space.
- OSR is 4% of total floor area **including parking floors**, so parking also raises the open space required.

## 3. How parking eats the FAR

Since parking floors count toward FAR, every space a use requires takes floor area away from that use. Basis:
- requirements: Ord. 84 / MR 7 (see 05 §2);
- **30 m² of floor per space**: the figure the plan itself uses for parking (ข้อ 54 allows ≤ 30 m² of bonus floor area per extra space);
- FAR 8, no bonus.

| Use | Requirement | **Usable FAR left for the use** | FAR used by parking |
|---|---|---|---|
| Retail ("department store" type) | 1 per 20 m² | **≈ 3.2** | ≈ 4.8 |
| Office | 1 per 60 m² | **≈ 5.3** | ≈ 2.7 |
| Condo (small units) or hotel: the large-building rule of 1 per 120 m² governs | 1 per 120 m² | **≈ 6.0** (6.4 if the 120 m² base excludes parking floors) | ≈ 2.0 |
| Condo with ~80 m² units (1 per unit) | 1 per unit | ≈ 6.0 | ≈ 2.0 |

So a "FAR 8" retail scheme is really **about FAR 3 of shops**. This is a strong thing for the tool to show: the FAR bar split into "use" and "parking".

**Circularity:** 84(16) says 1 space per 120 m² of "floor area", and floor area includes the parking floors. Read literally, adding parking raises the requirement for parking. The tool solves this exactly (P = 0.25 × (U + P) at 30 m²/car) by default and offers "exclude parking from the 120 m² base" as a toggle (open question #18).

### Levers that change this (all from primary texts)
- **Mechanical parking or car lifts (MR 41, 2537, ข้อ 5–6):** for mechanical systems designed for parking, the bay-size, marking and headroom rules (ข้อ 2–4) **don't apply**. At ~15 m² per car (a design assumption, not law), usable FAR rises to about 4.6 (retail), 6.4 (office) and 7.0 (condo). Conditions:
  - ≥ 20 m of driveway from the entrance to the lift or machine;
  - car lifts: 1 per 30 spaces, at least 2 per building, inside the building, never used as passenger lifts;
  - a mechanical parking building must be ≥ 6 m from neighbours and the road if ≥ 23 m tall, or ≥ 3 m if lower.
- **Surface parking:** costs no floor area and counts as open space. But it takes footprint, and half the open space must stay permeable.
- **The FAR bonus for public parking (Plan ข้อ 54):** only for "public buildings" within 500 m of a station. Extra public spaces earn up to +20% FAR at ≤ 30 m² per space, and those spaces don't count toward FAR or OSR.
- **Draft rev-4 (not law):** would let projects near stations provide up to 25% fewer spaces. Comparison only.

### Parking-floor geometry (MR 41 ข้อ 2–4; Ord. 86–88)
- Clear height ≥ **2.10 m** under anything (beams, ducts) on parking floors and ramps. Split levels may overlap ≤ 1.00 m. Typical floor-to-floor: ~3.0 m (design assumption).
- 90° bays (2.40 × 5.00 m) are **not allowed with a one-way access** (MR 41 ข้อ 2(2)).
- Parking floors in a podium **add height**. That matters for the 23 m threshold and the height plane.

## 4. Coverage checklist (so gaps like the supermarket ordinance surface early)

For **each building type**, these law families were searched. ✅ = found and read in a primary text. — = searched, nothing applies.

| Law family | Condo | Office | Retail | Supermarket | Hotel |
|---|---|---|---|---|---|
| Zoning plan 2556, ข้อ 17 use tests, FAR/OSR, bonus | ✅ | ✅ | ✅ | ✅ | ✅ |
| MR 55 (setbacks, height plane, open space) | ✅ | ✅ | ✅ | ✅ | ✅ |
| MR 33/50 (high-rise / very large) | ✅ | ✅ | ✅ | ✅ | ✅ |
| BMA Ordinance 2544 (setbacks, open space, parking) | ✅ | ✅ | ✅ | ✅ | ✅ |
| MR 7 / MR 41 (parking count, geometry, mechanical) | ✅ | ✅ | ✅ | ✅ | ✅ |
| Type-specific building MR | — | — | — | — | ✅ Hotel MR 2566 |
| Mixed-use rules (open space, parking, basements) — see 07 | ✅ | ✅ | ✅ | ✅ | ✅ |
| Shophouse (row building) rules — see 07 §1.2 | ✅ (as its own type) | | | | |
| Several buildings on one plot — see 07 §5 | ✅ | ✅ | ✅ | ✅ | ✅ |
| Parking-building rules (Ord. 92–103) | ✅ | ✅ | ✅ | ✅ | ✅ |
| Water setbacks (MR 55 ข้อ 42), corner splay (Ord. 51) | ✅ | ✅ | ✅ | ✅ | ✅ |
| BMA area-ban ordinances by **use** | — | — | — | ✅ Retail 2548 | — |
| BMA special-area ordinances by **place** (~70) — 20 near ย.10 read, see 08 §4 | ✅ (site-dependent) | same | same | same | same |
| EIA notification 2566 | ✅ item 31 | ✅ 27.3 | ✅ 27.2 | ✅ 27.2 | ✅ item 30 |
| Aviation height limits — Don Mueang 2540 read; CAAT navaids blocked (08 §5) | ⚠️ partial | same | same | same | same |
| Plan general clauses ข้อ 34–45 (road tests, ล.2/ล.3 strips, planned roads) — 08 §1 | ✅ | ✅ | ✅ | ✅ | ✅ |
| MR 33 ข้อ 29 / 29/1 (10 × 10 m roof deck, fire-truck and ambulance pads) — 08 §2 | ✅ high-rise | ✅ | ✅ | ✅ | ✅ |
| MR 55 ข้อ 19–22 (minimum storey heights, unit and room sizes) — 08 §3 | ✅ | ✅ | ✅ | ✅ | ✅ |
| Accessibility MR 2548/2564 (accessible bays) — 08 §7 | ✅ (large bldg) | ✅ | ✅ | ✅ | ✅ |
| Excavation Act 2543 (basement digs: notice only) — 08 §6 | ✅ | ✅ | ✅ | ✅ | ✅ |
| MRT/expressway, power lines, Fine Arts — 08 §8 | not verified (site-dependent) | same | same | same | same |

**Not modelled:** fire and egress (stairs, travel distance), sanitation, accessibility, energy code. These shape the inside of the building, not the envelope or the FAR. The tool will say so.
