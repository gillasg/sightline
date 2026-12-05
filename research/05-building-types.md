# Rules by building type (zone ย.10, 2556 plan)

Research date: 2026-12-04. All rules come from verified primary texts (see `sources/SOURCES.md`). Clause references:
- "Plan" = 2556 Comprehensive Plan
- "Ord." = BMA Building Control Ordinance 2544
- "MR" = ministerial regulation

## 1. What changes when the building type changes

| Rule | Condo / apartment | Office | Retail (shops, mall, restaurants) | Hotel |
|---|---|---|---|---|
| **Allowed in ย.10?** (Plan ข้อ 17) | Yes, no size cap | ≤ 10,000 m² of business area: yes. More: road ROW ≥ 12 m **or** ≤ 500 m from a station platform (17(10)) | ≤ 5,000 m²: yes. 5,000–10,000 m²: road ≥ 12 m or ≤ 500 m. > 10,000 m²: road ≥ 16 m or ≤ 500 m (17(9)) | ≤ 80 rooms: yes. More: road ≥ 12 m or ≤ 500 m (17(8)) |
| FAR / OSR | 8 / 4% | same | same | same |
| **Building-control open space** | **30%**: of land (Ord. 52(1)) and of the largest floor (MR 55 ข้อ 33(1)); high-rise: 30% of land (MR 33 ข้อ 6) | **10%** of land (Ord. 52(2)) and of the largest floor (MR 55 ข้อ 33(2)) | 10% (same clauses) | 10% (same), **plus** 10% of the largest floor (Hotel MR 2566 ข้อ 18) |
| Rear walkway | — | Commercial buildings and public buildings: a clear walkway ≥ 2 m behind the building (Ord. 52(7)) | same (Ord. 52(7)) | same (a hotel is a "public building", Ord. def. (109)) |
| Setbacks, height plane, 6 m high-rise clearance, 10 m road rule | Same for every type (Ord. 49–55; MR 55; MR 33) | same | same | same; Hotel MR 2566 ข้อ 20 restates them |
| **EIA** (MoNRE 2566 annex) | ≥ 80 units or ≥ 4,000 m² (item 31) | **High-rise (≥ 23 m) or ≥ 10,000 m²** (item 27.3) | **High-rise or ≥ 10,000 m²** (item 27.2) | ≥ 80 rooms or ≥ 4,000 m² (item 30) |
| Other type-specific law | — | — | **BMA "retail/wholesale" ordinance 2548** (§3 below) | **Hotel MR 2566**: rooms ≥ 6 m² (1 guest) / 8 m² (2 guests); room floor-to-floor ≥ 2.60 m; corridors ≥ 1.50 m (1.00 m if ≤ 10 rooms per floor, 1.20 m if ≤ 20) (ข้อ 14–16) |

Notes:
- **⚠️ Road tests are not just "fronts a road ≥ X m" (correction, 08 §1.1).** Plan ข้อ 36 adds conditions. The plot needs a side ≥ 12 m (16 m for the 16 m class, 30 m for the 30 m class) on that road. The road must run continuously to another public road. The road must be on the plan's annex list. On roads due to be widened, the **planned** ROW line is the one used for setbacks and the height plane. Reach of 200/300/500 m: open question #28.
- **Mixed use:** if any part of a non-residential building is lived in, the residential 30% open-space rule applies to it (Ord. 52(2); MR 55 ข้อ 33(2)).
- **"Business area" (พื้นที่ประกอบการ, Plan ข้อ 4)** is the area used for the activity, inside **or outside** the building. It is not the same as GFA. Call: the tool uses the floor area assigned to that use, plus any outdoor area the user marks as part of it.
- **"Commerce" (การประกอบพาณิชยกรรม, Plan ข้อ 4)** means trade or services, but **excludes** hotels, entertainment venues, offices, markets and fuel stations. Those have their own items. Markets have their own tests (17(15)): ≤ 1,000 m² free; 1,000–2,500 m² needs road ≥ 12 m or ≤ 500 m; > 2,500 m² is banned.
- Convention or exhibition centres need road ≥ 16 m or ≤ 500 m (17(13)).

## 2. Parking by type

**Both rule sets apply and the stricter wins** (Act s. 9–10; see 01 §0):
- **BMA Ordinance 2544, ข้อ 83–88:** verified against two independent copies.
- **MR 7 (2517) as amended by MR 64 (2555), ข้อ 3(1):** the column for the old Bangkok municipal area (เทศบาลนครหลวง, 2514). *Whether a given ย.10 site lies in that old area isn't checked yet (open question #13). The tool uses this column, because it is the stricter of MR 7's two columns.*

| Use | Needs parking when… (Ord. 83) | Ordinance 2544 (ข้อ 84) | MR 7 ข้อ 3(1) (Bangkok municipal area) |
|---|---|---|---|
| Condo / apartment | each unit ≥ 60 m² | 1 per unit | 1 per unit (units ≥ 60 m²) |
| Office | office (work-room) area ≥ 300 m² | **1 per 60 m²** | 1 per 60 m² |
| Department store / retail "อาคารสรรพสินค้า" (sales area ≥ 300 m², split by product or tenant) | sales area ≥ 300 m² | **1 per 20 m²** | 1 per 20 m² |
| Commercial building (other trade or services) | commercial area ≥ 300 m² | 1 per 60 m² (84(18)) | — |
| Restaurant | table area ≥ 150 m² | 10 for the first 150 m² of table area, then 1 per 20 m² | ≤ 750 m²: 1 per 15 m²; beyond 750 m²: 1 per 30 m² |
| Hotel | always | ≤ 100 rooms: 10 for the first 30 rooms, then 1 per 5 rooms. > 100 rooms: the same for the first 100 (= 24), then 1 per 10 rooms | 1 per 10 m² of hall area **plus** 1 per 20 m² of commercial area |
| Hall (function room, ballroom) in a hotel, restaurant or large building | always | 1 per 10 m² (84(17)) | 1 per 10 m² |
| **Any large building** (> 2,000 m², or ≥ 15 m and > 1,000 m²) | always | **max(1 per 120 m² of floor area, the sum of each use above)** (84(16)) | same rule |

Mixed-use buildings (Ord. 85): compute by each use and sum, compare with the by-building-type figure, and take the larger. Round up within each use.

**Layout rules for every type:**
- **Bays** (Ord. 86): 90° bay 2.40 × 5.00 m; parallel bay 2.40 × 6.00 m; angled ≥ 30° bay 2.40 × 5.50 m.
- **Aisles** (Ord. 88): ≥ 6 m for 90° parking; two-way access ≥ 6 m; one-way access ≥ 3.50 m.
- **Car entrance** (Ord. 89–91): ≥ 20 m from an intersection; ≥ 50 m from the foot of a bridge ramp; ≥ 15 spaces need a ≥ 6 m public road.

Rule of thumb for the tool: one bay plus its share of aisle is about **25–30 m² per car** (design assumption, not law). The tool turns the space count into parking floor area so it can show whether parking floors fit inside the envelope.

**What this means:** retail is the parking-heavy use. 1 space per 20 m² is about 1.2–1.5 m² of parking for every 1 m² of shop. A 5,000 m² retail podium needs ~250 spaces, around 7,000 m² of parking. Offices need about half a square metre of parking per square metre of office. Condos with small units use the 1-per-120 m² rule and need the least.

## 3. The BMA retail/wholesale ordinance (2548) can block a supermarket outright

ข้อบัญญัติกรุงเทพมหานคร เรื่อง กำหนดบริเวณห้ามก่อสร้าง ดัดแปลง หรือเปลี่ยนการใช้อาคารบางชนิดหรือบางประเภท ในพื้นที่บางส่วนในท้องที่กรุงเทพมหานคร พ.ศ. 2548 (Royal Gazette vol. 122 special part 36 ง, 30 Apr 2548; file `sources/building-types/bb48-bma_retail-wholesale.pdf`, from ASA, which lists it as current).

- **What it covers:** a "retail/wholesale commercial building", meaning one or more buildings with **≥ 300 m² used to sell many kinds of everyday consumer goods**. In plain terms: supermarkets, hypermarkets, big grocery and household stores. Fresh markets and community-product shops are excluded. **A fashion mall, offices or restaurants are not this type**; that is our reading of the definition (call written in open question #12).
- **Where:** Bangkok is split into 4 areas.
  - Area 1 (whatever isn't in 2, 3 or 4): **banned**.
  - Area 2 (outer east/west fringes): up to 2,000 m², with conditions.
  - Area 4 (suburban centres such as Min Buri): banned above 4,000 m² unless the area-2 conditions are met.
  - **Area 3 is a ring through the middle suburbs** (Bangkok Noi canal, Lat Phrao canal, Khlong Tan, Phra Khanong canal, Srinakarin…). Read from the boundary text, it **encloses the inner city, including every ย.10 area**. *To be confirmed on the ordinance's map at site selection.*
- **Area 3 rule:** allowed only at **300–1,000 m²**, and only if all of these hold (ข้อ 4(ค)):
  - plot on a public road ≥ **30 m** ROW that joins an equal or wider road;
  - car entrance ≥ **200 m** from a junction of roads ≥ 12 m;
  - front open space ≥ **50 m** from the road or neighbours; sides and rear ≥ 6 m;
  - open space ≥ 30% of the plot, half of it garden;
  - plot ≥ **500 m** from any temple, historic site, school or hospital;
  - EIA where required; a traffic plan if ≥ 100 parking spaces; BMA consent for kerb drops.
- **What this means:** in ย.10 a new supermarket ≥ 300 m² will almost always **fail**. The 500 m from any temple or school alone rules out nearly all of inner Bangkok. The tool should split retail into "general retail / mall / F&B" and "supermarket / grocery (daily goods)" and run this check on the second.

## 4. L-shaped and other non-rectangular buildings

The envelope engine works on any polygon, so an L, a U, a T or two towers is just a different set of footprints. What changes is which rules kick in:

| Shape issue | Rule | Effect |
|---|---|---|
| **One L-shaped building vs two separate buildings** | MR 55 ข้อ 48 (spacing between buildings on the same plot) applies only to **separate** buildings | A connected L has no internal spacing rule. Split it into two blocks and they must be 4–6 m apart if both walls have windows (2–3.5 m if one wall is blank), depending on height up to 23 m. Ord. 55 also says each building's 1 m / 2 m clear space can't be shared with another building's |
| **Height plane per wing** | MR 55 ข้อ 44 / Ord. 49 | Each wing is checked against its own top height. An L lets you keep a **low wing along the road and the tall wing at the back**, a classic way to use more of the FAR on a narrow road |
| **Fire road around a high-rise** | MR 33 ข้อ 3: a ≥ 6 m clear road **around the building** | The road follows the whole outline, **including the inside corner of the L**. So the courtyard between the arms must be ≥ 6 m wide and drivable. Call: inside corners < 6 m apart fail for high-rises (open question #14) |
| **6 m clearance** | MR 33 ข้อ 4 | Applies to every point of the outline, so all wings stay 6 m from every boundary |
| **Front open space / frontage** | Ord. 52(6): front open space ≥ 1/6 of the building's **perimeter**. Ord. 53: road-facing side > 1/8 of the perimeter, within 20 m of the road | An L has a **longer perimeter** than a box of the same area, so these get harder. The tool computes them from the real perimeter |
| **Corner plots** | MR 55 ข้อ 46 | Building length along the narrower road ≤ 60 m |
| **Open space** | MR 33 / plan definitions | A courtyard counts as open space only if nothing covers it (no roof or bridge over it) |

Courtyard light and ventilation: no courtyard-size rule was found in the Ordinance (searched for light-well and courtyard terms).
