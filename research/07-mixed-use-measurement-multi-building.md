# Mixed use, measurement edge cases, building shapes, driveways, and several buildings on one plot

Research date: 2026-12-04. All rules come from verified primary texts (`sources/SOURCES.md`). New clauses used here were diffed against the independent Ordinance copy, and all matched.
- "Ord." = BMA Building Control Ordinance 2544
- "MR 55" = as amended to MR 68
- "MR 33" = as amended by MR 50

## 1. Mixed use

### 1.1 Mixed-use towers (e.g. retail podium + condo / hotel / office above)
| Topic | Rule | Source |
|---|---|---|
| Open space | If **any part is residential**, the whole building uses the residential rate: 30% of land (Ord. 52(2); MR 33 ข้อ 6(2) for high-rises) and 30% of the largest floor (MR 55 ข้อ 33(2)). Otherwise 10% | primary |
| Hotel + residences | Hotel MR 2566 ข้อ 18: 10% of the largest floor, or **30% if part of it is residential** | primary |
| Zoning tests | Applied **per use**: the retail part is tested against 17(9) by its own business area, the office part against 17(10), hotel rooms against 17(8). FAR/OSR apply to everything on the plot | Plan ข้อ 4, 17 |
| Parking | Sum per use, vs the by-building-type rule (large building: 1 per 120 m²); take the larger (Ord. 85). Round up within each use | primary |
| Parking floors inside a mixed building | Fire walls between the car park and other uses; openings only through fire doors (Ord. 98) | primary |
| Basements | High-rise / very large: basement floors **may not be residential** (MR 33 ข้อ 7) | primary |
| EIA | Each component is checked against its own item: condo units (31), hotel rooms (30). A high-rise with a **retail or office component** is flagged under 27.2/27.3 (call: conservative, flag whenever the high-rise contains that use) | annex; call in open question #21 |

### 1.2 Shophouses (ตึกแถว), the classic Thai shop-below, home-above building
Rules only for row buildings (MR 55 ข้อ 2, 4, 34–35; Ord. 52(3)–(5), 57, 28, 84(11)):
- **Unit (bay):**
  - width ≥ **4 m** between column centres;
  - depth 4–**24 m**;
  - ground floor ≥ 30 m² per unit;
  - doors front and back.
  - If depth > 16 m: an **uncovered light court** between 12 m and 16 m deep, of ≥ 10% of the ground floor.
- **Row:** ≤ **10 units and ≤ 40 m** long (column centre to column centre).
  - Between rows: a full-depth gap ≥ **4 m**. A gap under 4 m doesn't count, and the rows are treated as one row.
  - Fire walls at least every 5 units.
- **Open space:**
  - **3 m clear at the rear**, with nothing built in it (except an external fire stair ≤ 1.40 m);
  - **2 m** from a neighbour's land at the side;
  - 6 m (≤ 3 storeys) or 12 m (> 3 storeys) in front if the row doesn't face a public road (Ord. 52(3)).
  - A row that provides the rear space and the road setback does **not** also need the ordinary 30%/10% open space (MR 55 ข้อ 35).
- **Parking:** at least 1 per unit; for units > 240 m², 1 per 120 m² (Ord. 84(11)).
- **Zoning:** a shophouse is fine in ย.10. The shop part is "commerce" and well below the 5,000 m² test.
- **Tool:** offer "shophouse row" as a building type with these as its rules. It is a realistic low-rise alternative on narrow sois where towers are banned.

## 2. Measurement: what is measured from where

| Quantity | Measured as | Source |
|---|---|---|
| **Plot area** for FAR/OSR | Area of the land title(s) in the permit application. Several titles count as one plot **only if contiguous** | MR 33/50 def. "land used for the building" |
| **Road width** | **Right-of-way** (เขตทาง): full width between the land lines on both sides, including footpaths, verges and drains | Ord. def. (4) |
| Road width if a widening line is in force | The 6 m fire road is measured **from the widening line** (MR 33 ข้อ 3 para 3). For setbacks: the tool lets the user set the widening line as the road edge | MR 33 ข้อ 3 |
| **"Public road"** | MR 33 / MR 55: a road **open or permitted** for public use, toll or not, so a private soi opened to the public counts. The Ordinance's "public way" (ทางสาธารณะ) is land the public **has a right** to use, not a private way. **Call:** a private soi qualifies only if the user confirms it is open to the public. The tool asks (open question #22) | MR 33/55 def.; Ord. def. (31) |
| **Building line** (setbacks are measured to this) | The outermost wall, column or stair, **excluding** an open (see-through) external fire stair | MR 55 def. "แนวอาคาร" (MR 68) |
| Projections into setbacks | Road setback: "no part of the building may project into it, except a boundary fence ≤ 2 m" (Ord. 50). Side distances to openings are measured to the **balcony edge** (Ord. 54). **Call:** balconies and bay windows count as building for every setback; decorative fins ≤ 0.50 m are ignored (the MR 55 ข้อ 43 tolerance) | primary + call (#23) |
| **Height, for the height plane** | From road level (Ord.) or ground level (MR 55) to the **highest point**, minus a separate rooftop "building" such as a sign (MR 55 ข้อ 44 para 3) | primary |
| **Height, for the 23 m high-rise threshold** | From ground level **to the roof-deck floor** (pitched roof: to the top of the highest storey's wall). Parapets and rooftop rooms do **not** count here | MR 33 / Ord. def. (110) |
| Very large / large building | Floor area **in one building** (ในหลังเดียวกัน): ≥ 10,000 m² (very large); > 2,000 m², or ≥ 15 m and > 1,000 m² (large) | MR 33 def.; MR 55 def. |
| **Corner plots** on roads 3–8 m wide with a corner angle < 135° | A **4 m corner splay**: the fence is cut back, and no fence or building may enter the splay | Ord. 51 (MR 55 ข้อ 5 similar) |
| **Canals / water** | Setback from the edge of a public waterway: < 10 m wide → 3 m; ≥ 10 m → 6 m; large water bodies (lake, sea) → 12 m. Open-air parking may sit in the strip | MR 55 ข้อ 42 |

**The two height measurements, side by side:** a building with its roof deck at 22.9 m is **not** a high-rise, even with a 3 m parapet or plant room above. But the parapet or plant room still has to fit under the height plane. The tool tracks both numbers.

## 3. Common building shapes and how the rules treat them

| Shape | What to watch |
|---|---|
| **Slab / bar** | Simple. A long slab on a corner: length along the narrower road ≤ 60 m (MR 55 ข้อ 46) |
| **Point tower** | Height plane and 6 m clearance usually bind. Plate-width check (SPEC §3) |
| **Tower on podium** | Podium and tower are **one building** (connected), so the high-rise rules apply to the **whole** thing, podium included: 6 m clearance, fire road around the podium. Podium car parks: ramps ≤ 15% (curved ≤ 12%, inner radius ≥ 6 m; ≤ 5 m rise per flight); open-sided parking floors need openings ≥ 20% of the floor area **and 3 m from neighbours or any other building**, otherwise mechanical ventilation; car-park walls < 3 m from a boundary must be blank fire walls (Ord. 95–99) |
| **L, U** | One connected building has no internal spacing rule. High-rise: the fire road runs around the outline, including inside corners (call: arms ≥ 6 m apart, #14). The longer perimeter makes the frontage rules (Ord. 52(6)/53) harder |
| **Closed courtyard (O)** | The courtyard counts as open space if uncovered. **Call:** the fire road must go around the **outer** perimeter only; an enclosed courtyard can't be reached by a fire truck, so it isn't required inside (#24). No minimum courtyard size was found in the Ordinance |
| **Stepped / terraced** | The natural answer to the height plane. Each step is checked at its own top height |
| **Cantilevers / overhangs** | The ground underneath is **covered**, so it isn't open space. The floor counts as area |
| **Shophouse row** | §1.2 |
| **Separate buildings** (twin towers, cluster) | §5 |

## 4. Driveways, fire roads and other open ground

- **Uncovered driveways, ramps-to-grade, drop-offs and surface parking** count as **open space** (ที่ว่าง: ground free of any roof or structure). A **covered** drop-off (porte-cochère) or a covered ramp does **not**.
- They do **not** count toward the **permeable 50%**: the plan requires permeable ground "**for planting trees**" (Plan ข้อ 17). **Call:** only plantable soil counts. Grass pavers are toggleable, default off (open question #25).
- **The high-rise squeeze:** a high-rise needs a ≥ 6 m paved fire road all round (MR 33 ข้อ 3), and it sits right in the 6 m clearance strip. On a plot where the building fills the inset, the **whole** open ring is fire road, so permeable area = 0, which **fails** the 50% rule. The permeable area has to come from shrinking the footprint further. The tool shows this as a separate check.
- **Driveway widths:**
  - two-way ≥ 6 m, one-way ≥ 3.50 m;
  - aisles depend on the parking angle (Ord. 88);
  - entrance ≥ 20 m from an intersection and ≥ 50 m from the foot of a bridge ramp (Ord. 89, 91);
  - ≥ 15 spaces need a ≥ 6 m public road (Ord. 90);
  - a ground-level ramp must be ≥ 6 m from the entrance and exit (Ord. 99).
- **Ord. 52(6):** front open space for buildings > 2 storeys not on a public way. It must be linked to an internal road ≥ 6 m wide out to the public way; if that road passes under the building, clear height ≥ 5 m.
- **Fences:** allowed in the road setback up to 2 m high (Ord. 50).
- **Off-site parking:** allowed on a separate, non-contiguous title within **200 m** walking distance of the building entrance (Ord. 87).

## 5. Several buildings on one plot (e.g. an L-shaped plot with a building at each end)

| Rule | How it works with several buildings | Source |
|---|---|---|
| FAR, OSR | Counted over **all buildings** on the plot | Plan ข้อ 4, 17 |
| FAR 10 cap | If any building is a high-rise or very large, the cap applies to **all buildings** together (not binding in ย.10) | MR 33 ข้อ 5 |
| **High-rise / very large status** | Decided **per building** (height of that building; floor area "in the same building"). So **two separate mid-rises of 9,999 m² each are not "very large"**, even though together they exceed 10,000 m² | MR 33 def. |
| **Height plane** | Each building is measured to **the public road nearest to that building**. On an L-shaped plot touching two roads, the two buildings can be governed by **different roads** | MR 55 ข้อ 44 ("nearest to that building") |
| **10 m road rule** for a high-rise at the back | The plot must have a ≥ 12 m side on the ≥ 10 m road, **and that 12 m-wide strip of land must run continuously to the building's site** and stay clear for fire trucks. On an L or flag-shaped plot, the far tower fails if the connecting strip is < 12 m wide | MR 33 ข้อ 2 para 3 |
| 6 m clearance | To boundaries and roads only, not between buildings on the same plot | MR 33 ข้อ 4 |
| Spacing between buildings (< 23 m) | Window wall to window wall: 4 m (both ≤ 9 m), 5 m (≤ 9 m vs 9–23 m), 6 m (both 9–23 m). Blank wall to window wall: 2–3.5 m. Blank to blank (both 15–23 m): 1 m. The roof-deck parapet facing the other building is solid, ≥ 1.80 m | MR 55 ข้อ 48 |
| Clear space around each building | 1 m (≤ 15 m) or 2 m (> 15 m) per building, and it **can't be shared** with another building's clear space, except a high-rise's or very large building's. So two low-rises > 15 m need ≥ 4 m between them | Ord. 55 |
| Between high-rises | Each needs a 6 m fire road around it. **Call:** one shared 6 m road can serve both, so the minimum gap is 6 m (#26) | MR 33 ข้อ 3 |
| Open-sided car-park building | ≥ 3 m from any other building, even the same owner's (Ord. 95(1)) | Ord. 95 |
| **Skybridges** between large / very large / high-rise buildings | 3–6 m wide; ≥ 5.50 m clear underneath; ≥ 30 m apart if more than one; fire-rated ≥ 2 h; no other use. **Not counted as floor area, not counted as covering**: the ground below stays open space. Columns may not stand on the fire road | MR 55 ข้อ 32/1–32/2 (MR 66) |
| Open space (building control) | Ord. 52 and MR 55 ข้อ 33 say "each building or unit". **Call:** the land-based 30%/10% is applied **once per plot** at the strictest rate present; the floor-based 30%/10% (MR 55) is **summed per building** (#27) | call |
| EIA unit count | No rule in the notification adds buildings together (pages 1–24 read). **Call:** count units and rooms across all buildings of one project (conservative) (#21) | call |

**A real design lever this creates:** on a big plot, one 7-storey block of 19,600 m² is "very large", so it gets the 6 m clearance, the fire road and the 10 m road rule. **Two separate 9,800 m² blocks** are not, so each uses the ordinary setbacks. The tool should show that in the regime comparison.
