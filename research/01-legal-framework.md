# What controls what you can build on a Bangkok plot

Research date: 2026-12-04 (authenticity pass done the same day). **Every rule below comes from a Thai primary text** (the law itself, or a verified copy of it). Nothing here relies on secondary accounts. Where a statement is context rather than law, it says so.
Thai numerals were converted to Arabic numerals. Clause numbers are given as "ข้อ N" so anyone can check them against the original.

**How the copies were verified** (details in [sources/SOURCES.md](sources/SOURCES.md)): the Royal Gazette and BMA sites are geo-blocked from our server, so we used mirrors and checked each one by (a) comparing independent copies from different publishers character by character, and/or (b) OCR-ing the Royal Gazette page scans and reading the numbers off the page images.

---

## 0. The stack of rules (who decides what)

A building in Bangkok has to pass **two separate legal systems at once**. Whichever is stricter wins.

| Layer | Law | What it controls | Status Dec 2026 |
|---|---|---|---|
| **A. Zoning (town planning)** | กฎกระทรวงให้ใช้บังคับผังเมืองรวมกรุงเทพมหานคร พ.ศ. 2556 (Royal Gazette vol. 130 part 41 ก, 16 May 2013). Issued under the Town Planning Act. | *What* you may build in each colour zone, and *how much*: banned uses, size caps that depend on road width, **FAR**, **OSR**, FAR bonuses | **In force.** It is the law today. |
| A′. Zoning, next version | ร่างผังเมืองรวมกรุงเทพมหานคร (ปรับปรุงครั้งที่ 4) | Same topics, but with new zone codes (ย.1–ย.15, พ.1–พ.8) and new FAR values | **Draft only.** The 90-day public posting ran 10 Aug–9 Nov 2026. No in-force date yet. **We use the 2556 plan (decided 2026-12-04).** |
| **B. Building control (national)** | พ.ร.บ.ควบคุมอาคาร พ.ศ. 2522 → **กฎกระทรวง ฉบับที่ 55 (2543)**, amended by 58 (2546), 61 (2550), 66 (2559), 68 (2563) (setbacks, open space, height vs road). **กฎกระทรวง ฉบับที่ 33 (2535)**, amended by 42 (2537), 50 (2540), 69 (2564) (high-rise and very large buildings). **กฎกระทรวง ฉบับที่ 7 (2517)**, amended by 64 (2555) (parking, national). | *Shape*: setbacks from roads and neighbours, the height-to-road-width rule, open space, the 6 m high-rise clearance, frontage needed for towers | In force |
| **B′. Building control (Bangkok's own)** | **ข้อบัญญัติกรุงเทพมหานคร เรื่อง ควบคุมอาคาร พ.ศ. 2544** (Royal Gazette vol. 118, special part 75 ง, 3 Aug 2544) | Bangkok's version of MR 55's shape rules, plus parking. Where both apply, the **stricter** one wins in practice. | In force. Verified against an independent 2003 copy. No amendment to the general ordinance found |
| C. Others | EIA notification (MoNRE 2566); Condominium Act; air-navigation height limits; Bangkok special-area building ordinances (Rattanakosin, riverside, parks, palaces, certain roads) | Approvals, ownership, special height zones | See §5 |

**How the layers combine (Building Control Act 2522, verified text in `sources/asa/cba22-upd60.pdf`):**
- **s. 9:** once a ministerial regulation (MR) covers a topic, local government must follow it, except under s. 10.
- **s. 10:** a local ordinance may (1) add detail that doesn't conflict with the MR, or (2) conflict with it for special local reasons, but only with Building Control Committee approval and the Minister's approval. The BMA Ordinance 2544 cites both s. 9 and s. 10. We can't tell clause by clause which route was used, so **the tool applies both the MR and the Ordinance and takes the stricter.** A design that meets the stricter rule meets both.
- **s. 12:** if an MR or ordinance conflicts with the town-planning law, **the town-planning law (zoning) prevails.**

**Key point for the tool:** zoning (A) sets the *amount* (FAR caps total floor area). Building control (B/B′) sets the *shape* (setbacks, the height plane from the road, fire lanes). On real plots, especially on narrow sois, the shape rules often stop you before you reach the FAR. Showing that interaction is what makes the tool useful.

---

## 1. Zoning rules (2556 plan, in force)

### 1.1 Definitions (ข้อ 4)
- **FAR (อัตราส่วนพื้นที่อาคารรวมต่อพื้นที่ดิน)** = total floor area of **all floors of all buildings** ÷ plot area.
- **OSR (อัตราส่วนของที่ว่างต่อพื้นที่อาคารรวม)** = uncovered open ground on the plot ÷ **total floor area** (×100%).
- **What "floor area" includes** (basements, parking floors and balconies count; uncovered roof decks don't): see [06-floor-area-and-parking.md](06-floor-area-and-parking.md).
  ⚠️ OSR is measured against **floor area, not land area**. It is easy to misread as "% of plot". Because of this, the more you build, the more ground you must leave open.

### 1.2 FAR and OSR by zone (from each zone's clause, ข้อ 8–33)

| Zone | Colour | Clause | FAR max | OSR min |
|---|---|---|---|---|
| ย.5 | orange | ข้อ 12 | 4 | 7.5% |
| ย.6 | orange | ข้อ 13 | 4.5 | 6.5% |
| ย.7 | orange | ข้อ 14 | 5 | 6% |
| ย.8 | brown | ข้อ 15 | 6 | 5% |
| ย.9 | brown | ข้อ 16 | 7 | 4.5% |
| **ย.10** | **brown** | **ข้อ 17** | **8** | **4%** |
| พ.1 | red | ข้อ 18 | 5 | 6% |
| พ.2 | red | ข้อ 19 | 6 | 5% |
| พ.3 | red | ข้อ 20 | 7 | 4.5% |
| พ.4 | red | ข้อ 21 | 8 | 4% |
| พ.5 | red | ข้อ 22 | 10 | 3% |
| อ.1 | purple | ข้อ 23 | 2 | 15% |

Every zone clause also says:
- **OSR may not fall below the building-control open-space minimum** (so the stricter one wins).
- **At least 50% of the open space must be permeable ground for planting** (พื้นที่น้ำซึมผ่านได้).
- If a used plot is later subdivided, FAR and OSR apply to **all the pieces together** (no subdividing to dodge the rule).
- Source check: the plan PDF (ASA mirror) has continuous gazette page headers (vol. 130 part 41 ก, pp. 1–81) and the errata (vol. 130 part 91 ก p. 65, 9 Oct 2556). Each FAR/OSR value was read from its own zone clause.

### 1.3 Condo (อาคารอยู่อาศัยรวม) size caps by zone (2556)

| Zone | Rule for condos |
|---|---|
| ย.5, ย.6 (ข้อ 12–13 (11)) | Banned above 10,000 m² unless on a road with right-of-way ≥ 30 m **or** within 500 m of a mass-transit station (or a BMA/NHA low-income project) |
| ย.7 (ข้อ 14 (11)) | Same 10,000 m² / 30 m / 500 m rule |
| **ย.8, ย.9, ย.10** | **No condo size cap in the zoning clause.** (We checked the full text of ข้อ 15–17: the word อยู่อาศัยรวม does not appear.) |
| พ.1 | Banned above 5,000 m², with no exception |
| พ.2, พ.3 | Above 5,000 m² only if road ≥ 16 m or within 500 m of a station. Above 10,000 m² only if road ≥ 30 m or within 500 m |

The station distance is measured **from the edge of the station platform** (ข้อ 37).

### 1.4 Other building types in ย.10 (ข้อ 17), for the "building type" input
- **Hotel** > 80 rooms: only if road ≥ 12 m or ≤ 500 m from a station.
- **Commercial** > 5,000 m²: up to 10,000 m² needs road ≥ 12 m or ≤ 500 m. Above 10,000 m² needs road ≥ 16 m or ≤ 500 m.
- **Office** > 10,000 m²: road ≥ 12 m or ≤ 500 m.
- **Exhibition/convention**: road ≥ 16 m or ≤ 500 m. **University/vocational**: road ≥ 16 m or ≤ 500 m.
- **Market** > 1,000 m²: up to 2,500 m² needs road ≥ 12 m or ≤ 500 m. Larger is banned.
- Banned outright: factories > 500 m², warehouses (unless road ≥ 30 m), zoos, race tracks, waste disposal, and others (29 items in all; full text in `sources/law-2556/clause17_y10.txt`).

### 1.5 FAR bonus (ข้อ 51–57). **Total bonus is capped at +20%** (ข้อ 57)
| Bonus | Clause | Rule |
|---|---|---|
| Affordable / original-resident housing | ข้อ 52 | ≤ +20%. Extra floor area ≤ 4× the affordable area provided |
| Public open space or park (ย.8–ย.10, พ.2–พ.5 only, public buildings) | ข้อ 53 | ≤ +20%. Extra floor area ≤ 5× the park area. The legally required open space doesn't count |
| Public parking near listed stations (public buildings) | ข้อ 54 | ≤ +20% |
| **Rainwater retention** | ข้อ 55 | ≥ 1 m³ per 50 m² of land → +5%, scaling up to +20% |
| Green building (TREES or approved) | ข้อ 56 | Levels 1–4 → +5 / 10 / 15 / 20% |

*(Context, not law: an academic paper in `sources/` reports that most projects claiming a bonus use rainwater retention. We don't rely on this for any rule.)*

---

## 2. Building-control rules (shape of the building)

### 2.1 Setback from the road (BMA Ordinance 2544 ข้อ 50, same as MR 55 ข้อ 41)
For buildings > 2 storeys or > 8 m, or a large building (exempt: homes ≤ 3 storeys or ≤ 10 m and ≤ 1,000 m²):

| Road width | Building line must be at least… |
|---|---|
| < 6 m (any building) | 3 m from the **road centreline** |
| < 10 m | **6 m from the road centreline** |
| 10–20 m | **1/10 of road width**, measured from the road edge |
| > 20 m | **2 m** from the road edge |

### 2.2 Height plane from the road (ข้อ 49 Ordinance, MR 55 ข้อ 44)
> Height at **any point** ≤ **2 × the horizontal distance** from that point, measured at right angles, to the **far side of the nearest public road**.

This gives a sloped "sky plane" rising away from the road. The further back from the street, the taller you can go.
- Exception: within 100 m of a road ≥ 80 m wide, with an access road ≥ 12 m → use the widest road.
- MR 55 ข้อ 45–46: plot between two roads ≤ 60 m apart, or on a corner → use the **wider** road. On a corner, the frontage along the narrower road is ≤ 60 m.
- Height is measured from road or ground level to the highest point of the building (for gable or hip roofs, to the top of the wall of the highest storey). MR 55 ข้อ 44 para 2.
- **MR 55 ข้อ 44 para 3 (added by MR 68, 2563):** if a separate structure that is itself a "building" under the Act (e.g. a sign or mast) stands on the roof, its height is **not** added to the building's height.
- Verified: MR 55 ข้อ 37–50 against the Royal Gazette scan (vol. 117 part 75 ก, pp. 27–29). Amendments taken from the ASA consolidation to MR 68.

### 2.3 Distance to neighbours (Ordinance ข้อ 54–55)
- Walls with windows, doors, vents or balconies: **≥ 2 m** from the boundary up to 9 m high (2 storeys). **≥ 3 m** above 9 m (3rd storey up).
- Clear space all round the building: **≥ 1 m** if height ≤ 15 m. **≥ 2 m** if height > 15 m.
- MR 55 ข้อ 50 says the same (2 m / 3 m for buildings under 23 m).
- MR 55 ข้อ 48: distances between two buildings on the **same plot** (4–6 m depending on heights and openings). This matters if a design has two towers.

### 2.4 Open space (Ordinance ข้อ 52, MR 55 ข้อ 33)
- **Residential building: open space ≥ 30% of plot area** (Ordinance ข้อ 52(1), measured against **land**). MR 55 ข้อ 33 says 30% of the largest floor plate. Both are in force in Bangkok, so the tool applies **both and takes the stricter**.
- Non-residential: ≥ 10%.
- **What counts as open space (ที่ว่าง):** MR 33 ข้อ 1 (as amended by MR 50) defines it as space with no roof or building covering it. It **may** be a pool, a wastewater pond, a refuse collection point or an **open-air car park**, and includes structures ≤ 1.20 m high with nothing over them. So surface parking counts as open space, but the zoning rule still needs **half of the open space to be permeable**.
- **High-rise residential: MR 33 ข้อ 6** separately requires open space ≥ 30% of the plot for a high-rise or very large residential building, which is the same number.
- This is the "building-control minimum" that zoning OSR may not go below (§1.2). So for a ย.10 condo:
  **required open space = max(4% × total floor area, 30% × plot area)**. At full FAR 8, 4% × 8 = 32% of the plot, so OSR is the binding rule and **building coverage is ≤ 68%**.
- ข้อ 52(6): a building > 2 storeys or > 8 m that is not on a public way needs front open space ≥ 6 m (≥ 12 m if > 3 storeys). It must be continuous for ≥ 1/6 of the building's perimeter and linked by a ≥ 6 m internal road to the public way. ข้อ 53 sets the alternative for buildings **on** a public way: frontage > 1/8 of the perimeter, within 20 m of the road. *(How these two combine is an open question; see 04.)*

### 2.5 High-rise and very large buildings (MR 33, as amended by MR 50 2540)
Definitions (BMA Ordinance ข้อ 5):
- **High-rise (อาคารสูง)**: height **≥ 23 m**, measured from ground to roof deck.
- **Very large building (อาคารขนาดใหญ่พิเศษ)**: total floor area **≥ 10,000 m²** in one building.
- **Large building (อาคารขนาดใหญ่)**: > 2,000 m², or ≥ 15 m tall and > 1,000 m².

Rules (MR 33 as amended by MR 50. Read from the MR 50 Royal Gazette scan, vol. 114 part 67 ก pp. 58–59, and identical in 4 independent copies. MR 69 (2564) did not change ข้อ 2–6):
- **ข้อ 2, the road-access rule.** The plot must have a side **≥ 12 m long** on a public road with **right-of-way ≥ 10 m**, and that width must continue **all the way to another ≥ 10 m road**. If total floor area **> 30,000 m²**, the road must be **≥ 18 m**. The 12 m frontage strip must stay clear for fire trucks.
- **ข้อ 3.** A road at least **6 m wide**, clear of any cover, must run **around the building** so fire trucks can get round it.
- **ข้อ 4, the 6 m clearance.** The **outermost extent** of a high-rise or very large building, **above or below ground**, must be **≥ 6.00 m from any neighbour's land or public road**. Foundations are excluded. In practice this means **a 6 m inset from every boundary, basements included**, as soon as the building is ≥ 23 m or ≥ 10,000 m². This usually beats the ordinary road setback.
- **ข้อ 5.** FAR ≤ 10 for high-rise or very large buildings (not binding in ย.10, where FAR is 8).
- **ข้อ 6.** Residential high-rise or very large building: open space ≥ 30% of the plot.

**What this means in practice:** on a soi with right-of-way under 10 m, you cannot build ≥ 23 m or ≥ 10,000 m², **whatever the zoning FAR says**. Real case: the Supreme Administrative Court (อ.588/2557) found a high-rise on **Soi Ruamrudee** unlawful because the soi was under 10 m wide at 8 points between the site and Ploenchit Road. **Right-of-way width along the whole access route matters, not just in front of the plot.**

### 2.6 Parking (Ordinance ข้อ 83–88; verified in two independent copies)
- **Which buildings need parking (ข้อ 83):** among others, (3) a condo or apartment building **whose units are each ≥ 60 m²**, and (16) **any large building** (> 2,000 m², or ≥ 15 m and > 1,000 m²).
- **How many (ข้อ 84):** (3) condo: **1 space per unit**. (16) large building: **1 space per 120 m²** of floor area, **or** the sum of each use's requirement, **whichever is greater**.
- **ข้อ 85:** compute by combined uses or by building type, and use the larger total. Round each use up.
- **What this means for a ย.10 condo tower:** it's always a large building, so parking = max(GFA ÷ 120, 1 per unit for units ≥ 60 m²). With small units (< 60 m²), the 1-per-120 m² rule decides.
- **Bay size (ข้อ 86):** 90° bay ≥ **2.40 × 5.00 m**. Parallel (or < 30°) ≥ 2.40 × 6.00 m. Angled ≥ 30° ≥ 2.40 × 5.50 m.
- **Aisles (ข้อ 88):** driveway ≥ 6 m (one-way ≥ 3.50 m). Aisle for 90° parking (> 60°) ≥ 6 m.
- **Car entrance (ข้อ 89–91):** ≥ 20 m from an intersection, ≥ 50 m from the foot of a bridge ramp. With ≥ 15 spaces it must connect to a public road ≥ 6 m wide.
- The national MR 7 (2517) has the same "units ≥ 60 m² → 1 per unit" rule for the old Bangkok municipality (ข้อ 2(3), ข้อ 3(1)(ค)). That is where the "≥ 60 m²" figure circulating online comes from.

---

## 3. The draft 4th revision (not law yet, but coming)
From the official posting documents (`sources/draft-rev4/`, downloaded from plan4bangkok.com, the BMA project site):
- **New zone codes:** residential ย.1–ย.15, commercial พ.1–พ.8, industrial อ.1–อ.3, rural ก.1–ก.2, อก.
- **New FAR/OSR** (summary table, doc 28): ย.1 = 1 … ย.15 = 8 (in 0.5 steps); พ.1 = 3, พ.2 = 4, พ.3 = 5, พ.4 = 6, พ.5 = 7, พ.6 = 7, พ.7 = 8, **พ.8 = 10**. OSR runs from 50% (ย.1) down to 3.5% (พ.8).
  ⚠️ **The same code means something different** in each version: ย.8 is FAR 6 in 2556 but FAR 4.5 in the draft. Never mix the two tables.
- **Transit-oriented conditions** replace many road-width rules: e.g. "road ≥ 20 m **or** within 500 m of a station **or** within 800 m of an interchange station". The draft also adds 650 m and 800 m radii.
- Up to **+20% FAR bonus**, with 5 new bonus conditions (e.g. a public shortcut between two roads; a mobility hub within 200 m of a station).
- Low-density zones now have explicit setbacks, a 12 m height cap and minimum plot sizes.
- Raw text: `sources/draft-rev4/12.txt` (regulations), `13.txt` (annex tables), `28.txt` (summary table).

---

## 4. What the tool needs to compute (rule → geometry)

| Rule | Effect on the allowed space |
|---|---|
| FAR (zone, + bonus ≤ 20%) | Caps **total floor area** (the sum over all storeys) |
| OSR (zone) and the 30% open-space minimum | Caps the **footprint**: footprint ≤ plot − max(OSR × GFA, 0.30 × plot) (simplified: everything not covered counts as open) |
| Road setback (by road width) | Shrinks the buildable area along the road edge |
| Height plane (2 × distance to far side of road) | Sloped ceiling rising away from the road |
| Side/rear 2 m / 3 m, all-round 1 m / 2 m | Inset from the other boundaries; inset grows above 9 m and 15 m |
| High-rise access rule (12 m frontage on ≥ 10 m ROW; ≥ 18 m if > 30,000 m²) | Hard height cap of < 23 m and GFA < 10,000 m² if not met |
| 6 m clearance for high-rise / very large (MR 33 ข้อ 4) | Inset of **6 m from every boundary and the road, basements included**, if the building is ≥ 23 m or ≥ 10,000 m². The 6 m fire road (ข้อ 3) can sit in this strip |
| Parking (Ordinance ข้อ 84) | Count of spaces; affects podium/basement area (bay 2.40 × 5.00 m, aisle 6 m) |
| Condo / hotel / office / commercial caps (zone clause) | Pass/fail per building type, depending on road width and station distance |

---

## 5. Out of scope for now (noted so we can say it was considered)
- **EIA:** MoNRE notification on projects that need an EIA report, พ.ศ. 2566 (Royal Gazette vol. 141 special part 4 ง, 5 Jan 2567, from p. 240; downloaded from ONEP, the regulator). Annex item 31: an **apartment/condo building with ≥ 80 units or ≥ 4,000 m² of usable floor area** needs an EIA at the building-permit stage. Item 30: the same thresholds for hotels (≥ 80 rooms or ≥ 4,000 m²). **Item 27:** a high-rise (≥ 23 m) or very large (≥ 10,000 m²) building needs an EIA if it is (27.1) next to a listed river, the sea or a national park, **or (27.2) used for retail/wholesale, or (27.3) a private office**, wherever it is. Show it as an info flag. Read off the gazette page images (pp. 23–24 of the file), because the PDF's text layer is garbled. (OCR had misread item 27 as "23".)
- **Aviation height limits** around Suvarnabhumi and Don Mueang, plus **Bangkok special-area ordinances** (ASA lists ~70: Rattanakosin, the Chao Phraya banks, around Chitralada Palace, Benjakitti Park, Lumphini-area residential zones, Victory Monument, some roads such as Ratchadaphisek Sunthornkosa–Sukhumvit). Several are near Y.10 areas. **Check the chosen demo site against them** (open question #10).
- **Condominium Act:** foreign ownership ≤ 49% of unit area. Not spatial.
- **Planned road widening:** the 2556 plan includes a transport-projects map (new and widened roads). A plot on a road due for widening may lose land to it. *Not yet checked against the demo site; do this during site selection.*

## 6. Thai land units (needed for user input)
1 **rai** = 1,600 m² · 1 **ngan** = 400 m² · 1 **square wa (ตร.ว.)** = 4 m². Plot sizes in Thailand are almost always quoted as "X-Y-Z" rai-ngan-wa.
