# Gap audit: rule families not covered before

Research date: 2026-12-04. Question (Angad): "are we missing whole classes of Bangkok rules that affect 3D shape, height or floor area?"

**Answer: yes, we were.** This audit found seven families that change shape, height or floor area, and none had been modelled:

1. the plan's general clauses (§1);
2. the 2010s-era high-rise extras (§2);
3. minimum storey heights (§3);
4. special-area ordinances (§4);
5. aviation zones (§5);
6. excavation (§6, procedural only);
7. accessibility (§7, parking only).

§8 lists what is still not verified. Every rule below was read in a primary text; numbers in scans were read off the page image.

---

## 1. Plan 2556, general clauses we had skipped (ข้อ 34–45)

We had read the zone clause (ข้อ 17) and the bonus clauses (51–57), but **not** the general clauses that apply to every zone. Source: `sources/law-2556/plan2556_arabic.txt` (gazette pp. 72–76).

### 1.1 ข้อ 36: how the road-width tests actually work
The zone tests (e.g. "hotel > 80 rooms only on a road ≥ 12 m", 05 §1) say they apply to roads "listed in the annex", subject to ข้อ 36.

| Road class in the zone clause | Plot must have a side of at least… | …on a public access road with ROW ≥ | That road runs continuously to another public road, with ROW on one side / the other ≥ | Plot within … of that ROW edge |
|---|---|---|---|---|
| ≥ 10 m | 12 m | 10 m | 10 m / 8 m | 200 m |
| ≥ 12 m | 12 m | 12 m | 12 m / 8 m | 200 m |
| ≥ 16 m | 16 m | 16 m | 16 m / 12 m | 300 m |
| ≥ 30 m | 30 m | 30 m | 30 m / 16 m | 500 m |

Consequences:
- **Frontage width matters.** A plot needs a side at least as wide as the class (12 / 16 / 30 m) on that road. A 10 m-wide plot never passes the 12 m test.
- **"Within 200/300/500 m of the ROW edge"** is ambiguous. It could mean:
  - (a) the qualifying road must be the one the plot fronts; or
  - (b) a plot set back from the main road can still qualify, for example via a soi.

  This is open question #28. Until it is settled, the tool uses (a), the strict reading, and **shows the reading it used**.
- **The roads are listed in the annex.** We still do **not** have the annex road list: the BMA and DPT hosts are blocked from this server. So the tool takes the road's ROW from the user and flags the result "subject to the annex list".

### 1.2 ข้อ 36 para 2: planned widening moves the ROW line
For ก/ข-class **existing roads to be widened** (listed in the transport-plan annex), the **planned ROW line** counts as the ROW line for building lines and every distance under building control. Effect on the envelope:
- the road setback is measured from the **future** ROW line;
- the height plane is measured from the **future far edge**;
- the land between the current and future lines is lost to the plot for building, as far as setbacks go.

→ This is the spec's "road-widening line" site edit. It is now a **law-based** input, not a nice-to-have.

### 1.3 ข้อ 45: planned project roads
Land inside the ROW of a **planned new road** on the transport map is for transport or public use only. The classes and ROWs are ก 12 m, ข 16 m, ค 20 m, ง 30 m, จ 40 m, ฉ 50 m and ช 60 m. → In the tool: a "planned road crosses plot" edit, where that strip is unbuildable.

### 1.4 ข้อ 34, 38–42: the open-space map (ล. zones)
Land use is also subject to the open-space map (ข้อ 34).

| Type | Rule | Shape effect |
|---|---|---|
| ล.2 (ข้อ 40(1)) | Plots on roads **listed in the annex** keep **≥ 2 m from the ROW line** as open space for planting. Fences, a guardhouse, signs and entrances are allowed | Road setback becomes **max(Ordinance setback, 2 m)** on listed roads, and the strip must be planted |
| ล.3 (ข้อ 40(2)) | Along public waterways: a planting strip **≥ 3 m** if the waterway is < 10 m wide, **≥ 6 m** if it is ≥ 10 m wide | Combine with the MR 55 ข้อ 42 water setbacks (07): take the larger |
| ล.4 / ล.5 (ข้อ 41–42) | Restrictions on fill and flood-retention areas | Outer Bangkok; not relevant to ย.10 |

The roadside list for ล.2 is in the same unavailable annex. Until we have it, the tool offers a "road is on the ล.2 list" toggle per road.

---

## 2. High-rise extras in MR 33 (as amended by MR 50 and MR 69)

Source: `sources/verify/asa_mr33-upd69.txt` (ASA consolidation to MR 69).
- ข้อ 29 is from MR 50 ข้อ 13; we have the MR 50 gazette scan.
- ข้อ 29/1–29/2 are from MR 69 (2564), via the consolidation only.

| Clause | Rule | Shape effect |
|---|---|---|
| **ข้อ 29** | A high-rise **must have a roof deck** with a clear, open area of **≥ 10.00 × 10.00 m** usable as an "air escape", with fire-escape routes from the deck to every stair | **Minimum top plate**: the top storey must hold a clear 10 × 10 m square. A fully pitched roof or a sharply tapered top is not allowed. Plate-width check: the top slice must have an inscribed square ≥ 10 m |
| **ข้อ 29/1(1)** | Space for **≥ 1 fire truck**, **≥ 3.00 × 10.00 m**, open and **not under a skybridge**, as close as possible to the external fire-service inlet | Site layout: a 3 × 10 m pad on the ground, usually on the 6 m fire road |
| **ข้อ 29/1(2)** | Space for **≥ 1 ambulance**, **≥ 2.40 × 7.00 m**, **headroom ≥ 2.85 m**, within **60 m walking distance** of the fire lift or the fire-exit discharge | Site layout check. If the bay is inside a podium, its floor-to-floor must give ≥ 2.85 m clear |
| ข้อ 29/2 | AED location in public high-rise or very large buildings | None (interior) |

Note: the 10 × 10 m roof deck is **excluded** from floor area (it is a ดาดฟ้า, 06 §2). It must stay open, so a roofed rooftop structure cannot cover it.

---

## 3. Minimum storey heights (MR 55 ข้อ 19–22): floors per metre of height

Source: `sources/asa/mr43-55-upd68(bm).txt` (consolidation; matched against the scan elsewhere).

| Space | Min. floor-to-floor (ข้อ 22) |
|---|---|
| Dwelling rooms, hotel rooms, residential kitchens, corridors | **2.60 m** |
| Offices, classrooms, dining rooms, restaurant halls, factories | **3.00 m** |
| Sales floors, meeting rooms, warehouses, markets | **3.50 m** |
| Shophouse | ground **3.50 m**, upper floors **3.00 m** |
| Balconies | 2.20 m |
| WC | 2.00 m |
| Mezzanine | only in a room ≥ 5 m floor-to-floor; ≤ 40% of the room; ≥ 2.40 m above and below |

Other sizes (ข้อ 19–21):
- condo unit ≥ 20 m²;
- bedroom ≥ 8 m², narrow side ≥ 2.50 m;
- corridors ≥ 1.00 m (houses) or ≥ 1.50 m (condo, office, public and commercial buildings).

Why it matters: the 23 m threshold and the height plane cap **metres**, and these minimums turn metres into **floors**. For example, under 23 m:
- retail at 3.50 m fits 6 storeys;
- office at 3.00 m fits 7;
- condo at 2.60 m fits 8 (practical ~3.0 m, so 7).

→ The spec's floor-to-floor setting gets a **legal floor per use**; the user can raise it but not go below it.

---

## 4. BMA special-area ordinances near ย.10 areas

About 70 ordinances and area MRs add **height caps, roadside no-build strips or use bans** in named places. They override nothing; they **add** restrictions (the stricter rule wins, Act s. 9/10).

Read for this audit, in `sources/special-areas/`:
- the scans were OCR'd;
- **every number below was read off the page image**, because the OCR had misread several of them. Bad readings: bb40-04 "5 m"/"2 m" are really 4 m and 6 m; bb22-02 "1 m"/"25 m" are really 16 m and 24 m; bb30-03 "35 m" is really 15 m.

| Ordinance (gazette) | Where | Rule | Shape effect |
|---|---|---|---|
| **bb02** (2502, vol. 76 part 115) & **bb25** (2525, vol. 99 part 33 special) | **Two inner-city residential zones.** Area 1: between Khlong Saen Saep, the Chong Nonsi railway line, Khlong Phai Sing To and Khlong Orachon (Pathumwan / Lumphini). Area 2: from a line 100 m south of Silom Rd to a line 100 m south of Sathorn Tai Rd, between Rama IV and the Surasak Rd line (Silom–Sathorn) | bb02: only **residential** buildings (plus walls, drains, bridges) may be built. bb25: no **changing** a building to a "controlled-use" type (Act s. 32: warehouse, **hotel, condominium**, healthcare, commerce…) | Use ban, not geometry. A Y.10 plot inside one of these areas could be **limited to residential**, and a hotel or retail scheme fails. Status: listed as current by ASA, but it dates from 1959/1982 and how it interacts with plan 2556 needs a call (#30) |
| **bb40-04** (2540, vol. 114 part 90 ง) | **Narathiwat Ratchanakharin Rd**, both sides, from Surawong Rd to the Chao Phraya (Sathorn / Yan Nawa / Bang Rak) | Within **15 m of the ROW**, no: shophouses, commercial buildings, theatres, hotels, malls, warehouses, factories; buildings **> 12 m** tall (road level to highest point); buildings **> 1,000 m²** in one building; buildings < 2 m from another building or < 1 m from the boundary. Exceptions: a single-storey kiosk ≤ 4 m and ≤ 50 m², 6 m from the road; a basement car park ≤ 1.20 m above road level, 3 m from the road and boundaries | **Height step**: inside the 15 m strip, ≤ 12 m. In practice a high-rise must sit **behind a 15 m strip** (any building > 1,000 m² can't touch the strip) |
| **bb30-03** (2530, vol. 104 part 147) | **Ratchadaphisek Rd**, Sunthornkosa → Sukhumvit (Khlong Toei) | Within **15 m of the ROW**: no shophouses, commercial buildings, **large buildings (อาคารขนาดใหญ่)**, theatres, hotels, malls, warehouses, factories | 15 m no-build strip for large or commercial buildings |
| **bb28** (2528) / **bb30-05** (2530) | Ratchadaphisek (Asok-Din Daeng → Vibhavadi); **Rama 9** Rd (Ratchada → Ramkhamhaeng) | Same 15 m pattern, including large buildings | Same |
| **bb40-03** (2540) | Expressway parallel road, Ram Inthra → Ekkamai | Within 15 m: no buildings > 15 m tall or > 2,000 m², plus the commercial list | 15 m strip, 15 m cap |
| **bb24 / bb45** (2524 / 2545) | Chao Phraya Rd (**Rama 3**) and Ratchada (Charoen Krung → Rama 3) | Within 15 m: no buildings > 15 m or > 2,000 m², < 4 m between buildings, < 2 m from the boundary, plus the commercial list | Same |
| **bb42-03** (2542) | **Both banks of the Chao Phraya**, 45 m deep (incl. Bang Rak, Sathorn, Khlong Toei) | 0–3 m: only walls, piers, drains. 3–15 m: **≤ 8 m** tall, no shophouses, 2 m from the boundary or 4 m between buildings. 15–45 m: **≤ 16 m** | **Stepped envelope** on riverside plots |
| **bb22-02** (2522, vol. 96 part 8) + **MR 2563** (vol. 137 part 41 ก) | **Victory Monument** | ≤ **16 m** within 200 m; ≤ **24 m** within 200–300 m. MR 2563 adds, within 300 m: cream walls, dark-grey roofs, non-reflective cladding | Radial height caps |
| **bb47-04 + bb57-02** (2547 / 2557) | **Benjakitti Park** | The 2557 amendment **repealed areas 2–6** (the 45 m caps around the park). Only area 1 (the park land itself, ≤ 23 m) remains | No effect on private plots now |
| bb05 / bb09-08 | Phetchaburi Rd and Si Ayutthaya Rd (old 30 m / 15 m roadside bans on row houses etc., 1962/1966) | Old use bans along these roads | Check if the site is on these roads |
| bb26 (+2565 amendment) | Around Chitralada Palace (Dusit) | Area 1 ≤ 12 m, area 2 ≤ 20 m, limited uses | Not ย.10 (listed for completeness) |
| bb63-02 | Suvarnabhumi surroundings | Use bans | Outer Bangkok; not relevant |

The ASA file `bb40.pdf` (titled "Phetchaburi–Rama 9 link road") actually contains the bb40-03 text. We have **not** read the real 2540 Phetchaburi–Rama 9 ordinance.

**How the tool uses this:**
- A **special-area layer** checks whether the plot is inside a mapped area. Boundaries are traced by hand from the ordinance maps, only for the areas near the chosen demo site.
- Hits apply the rule as a **height cap per region** (the 15 m roadside strip, river bands, radii) or a **use ban** (checklist FAIL).
- Outside the traced areas the tool shows "special-area check: not traced here".

---

## 5. Aviation height limits (Air Navigation Act 2497 s. 58)

| Notice | Gazette | Area | Content |
|---|---|---|---|
| **Don Mueang safety zone, MoT 2540** | vol. 114 part 86 ง, 28 Oct 2540 (`sources/aviation/ma40-bkk.pdf`, scan; numbers read off the image) | Zone ก covers the approach funnels **15 km north and 15 km south** of the runway thresholds, 150 m each side widening outward. **The southern funnel covers Dusit, Phaya Thai, Chatuchak, Bang Khen and Don Mueang districts.** Zone ข: a 6 km radius around the airfield | Map legend: approach surface **0–3,000 m at 1:50, 3,000–6,600 m at 1:40, then horizontal to 15,000 m**. That gives a cap of about **150 m** above the threshold over most of the southern funnel (aerodrome elevation 2.65 m; "all heights in metres above ground"). Inner horizontal surface 45 m; conical 1:20 |
| Suvarnabhumi safety zone, MoT 2551 | vol. 125 special part 26 ง | Eastern districts (Lat Krabang, Prawet, Min Buri…) | Map only; not near ย.10 |
| Navigation-aid sites (e.g. Thung Maha Mek, Yan Nawa) | CAAT list | 0.5 km radius per site | **Not obtained.** The CAAT site returned 403, including via the fetch agent. Logged as open question #31 |

Effect: a ย.10 plot in **Phaya Thai or Ratchathewi** can sit under the Don Mueang approach funnel. With a ~150 m cap, this binds only for very tall towers (~40+ storeys). The funnel is drawn on a 1:50,000 map, so placing a plot against it needs georeferencing (±100 m). The tool should show an **aviation flag** with the computed surface height, and treat it as "confirm with CAAT", not as a hard number.

---

## 6. Excavation (Excavation and Filling Act 2543; MR 2548; BMA notice 2545)

- **Notice:** any dig deeper than **2.50 m** or with a pit area of **≥ 1,600 m²** in Bangkok must be notified (BMA notice 2545, under Act s. 17).
- **Shoring:** digs ≤ 3 m deep within **2 × depth** of a neighbour's boundary must be shored against collapse (s. 24). MR 2548 sets the protection measures.
- **No fixed basement setback** from the boundary comes from this law. → Basements stay limited only by the 6 m high-rise clearance (MR 33 ข้อ 4) and the Ordinance. **Checklist: info row** ("basement: excavation notice needed").

## 7. Accessibility (MR 2548 as amended 2564)
Applies to offices, condos/apartments that are large buildings, hotels, malls and retail ≥ 50 m² of business area (ข้อ 3). Accessible bays are counted **within** the total parking (ข้อ 12):

| Total spaces | Accessible bays |
|---|---|
| ≤ 25 | 1 |
| 26–50 | 2 |
| 51–75 | 3 |
| 76–100 | 4 |
| 101–150 | 5 |
| 151–200 | 6 |
| > 200 | 6, +1 per extra 100 (remainder > 50 counts as 100) |

Bay size follows MR 41 ข้อ 2–3 (ข้อ 14), and the bays must be next to the entrance. Small effect on parking area; the tool adds these to the count shown.

---

## 8. Not verified (named honestly)

| Family | Why it might matter | Status |
|---|---|---|
| Mass-transit (MRT/BTS) and expressway authority controls near lines | Possible construction limits next to viaducts and tunnels | **Not checked in a primary text.** Site-dependent; check at site selection |
| High-voltage line clearances (MEA/EGAT) | Horizontal clearance from overhead lines | Utility standards, not found as building law. Site-dependent |
| Fine Arts Department (Ancient Monuments Act 2504) | Building near registered monuments | Registered areas are mostly Rattanakosin; check at site selection |
| Navigation-aid zones (CAAT) | 0.5 km radius sites | Blocked (§5) |
| Plan annex road lists (ข้อ 36, ล.2, transport plan) | Road tests, the 2 m planting strip, widening lines | Blocked. User inputs + toggles |
| Plots split across two zones | Which zone's FAR applies | No clause found in the plan. Call #29 |
| Energy code (BEC) | Envelope U-values, not shape | Out of scope; noted |
