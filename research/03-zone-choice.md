# Which single zone to pick

## Decision: **ย.10, high-density residential (brown), 2013 plan**

✅ **Decided 2026-12-04 by Angad: 2556 plan, zone ย.10.**

Clause: ข้อ 17 of the 2556 Ministerial Regulation. FAR 8:1, OSR ≥ 4%, FAR bonus allowed (up to +20%).

### Why ย.10
1. **It matches the brief's example user.** The brief's example is "a developer… a condo". ย.10 is the zone whose stated purpose is high-density living "next to the CBD and within the mass-transit service area". From the community GIS extract, its 19 polygons (≈12.7 km²) sit in **Sukhumvit (Asok–Phrom Phong–Thong Lo–Ekkamai)**, the **Sathorn/Rama IV edge** and **Phaya Thai**, which is the core of Bangkok's condo market.
2. **The interesting rules are road-driven.** The zone puts **no size cap on condos**, so what limits a condo here is mostly the **road**: the setback depends on road width, the height plane depends on road width, and the high-rise access rule needs a ≥ 10 m road (≥ 18 m above 30,000 m²). "Change the road → everything changes" will be very visible, which is exactly what the brief asks the tool to show.
3. **Building type still matters.** In the same zone, a hotel > 80 rooms, an office > 10,000 m² or commercial > 5,000 m² each have their own road-width or station tests. So switching building type changes the checklist, not just labels.
4. **It has the highest FAR of any residential zone,** so it gives the most dramatic 3D envelope and real trade-offs (tower vs podium vs slab).
5. **The site context is dense and real.** These are the city's most built-up areas: lots of existing towers and many narrow sois next to big roads. That makes good "real site" 3D, and good demo plots that pass in one place and fail next door.
6. **It's one clean primary source.** One clause (ข้อ 17), with every number verified from the Royal Gazette text.

### Runners-up (and why not)
| Zone | FAR / OSR | Why not first choice |
|---|---|---|
| **พ.3, city commercial (red)** | 7 / 4.5% | Strong second. Condo size caps tied to road width (16 m / 30 m) and station distance would make good rules. But it's scattered across 54 polygons city-wide, the uses are broader (more building types to model well in 48 h), and the brief's example is a condo |
| ย.9, brown | 7 / 4.5% | Same rule set as ย.10 with lower numbers. Less central |
| พ.5, CBD | 10 / 3% | Silom/Sathorn/Ratchaprasong. Mostly fully built, few plots, and the high-rise rules rarely bite on its wide roads, so it's a less interesting tool |
| Orange ย.5–ย.7 | 4–5 | Condo cap (10,000 m² unless road ≥ 30 m or within 500 m of a station) is interesting, but these zones are being heavily re-mapped in the draft |

## Plan version: 2013 plan (in force) vs the draft 4th revision (decided: 2013)
- The **2556 plan is the only one with legal force** on 4 Dec 2026. A developer deciding *today* is bound by it.
- The draft revision finished its 90-day posting on 9 Nov 2026. It changes codes and numbers, and the "ย.10" areas will be re-coded.
- **Call made:** build on **2556 ย.10** as the legal answer, with the rule set kept as **data, not code**. If time allows, add the draft's matching zone as a "what the draft would change" comparison. Write this decision down in the one-pager (the brief rewards written calls).

## Still to verify before we commit
- [ ] Exact ย.10 polygon boundaries. The community GeoJSON is approximate; check it against the BMA ArcGIS service (DOL/LupDolWms) or the official map image, and note which demo site we use.
- [ ] Pick **one demo street**: ideally a block where a ≥ 10 m road plot and a < 10 m soi plot are both in ย.10, so the road toggle shows pass/fail.
- [ ] Check that the demo site is outside airport height limits and the Bangkok special-area ordinances (list in `sources/web/asa_bb-zonings.html`; near Y.10: Benjakitti Park, Ratchadaphisek Sunthornkosa–Sukhumvit, the 2502/2525 residential zones in Yannawa/Bang Rak/Pathum Wan/Phaya Thai, Phaya Thai–Ratchathewi MR 2563, Victory Monument, Chitralada).
- [ ] Check the plot's road against the 2556 plan's transport-projects map (planned widening).
- [ ] Check OSM coverage there: building footprints, heights or levels, and road widths. That's next: the site-data research.
