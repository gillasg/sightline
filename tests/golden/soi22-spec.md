# Golden case: idealised Sukhumvit Soi 22 plot (hand-calculated)

Every number below is worked by hand from the rules in `src/law/numbers.ts`
(which cite the primary texts). Tests in `tests/golden/` must reproduce them
to the stated tolerance. If code and this sheet disagree, the sheet is checked
first, then the code.

## G0. Geometry

WORLD frame (see `src/contracts/frame.ts`). Golden offset `O = (1000, -3000)`:
every coordinate below is local `(u, v)` → world `(1000 + u, -3000 + v)`.
(The offset proves nothing depends on the plot sitting at the origin.)

- **Plot**: rectangle `u ∈ [0, 50]`, `v ∈ [0, 55]` → ring
  `[(0,0), (50,0), (50,55), (0,55)]` (CCW). Area **2,750.00 m²**.
- **Road**: "Soi 22", straight, centreline `v = -5.5` from `u = -100` to `u = 150`,
  ROW **11 m** (official), public, continuity ≥ 10 m = yes.
  - Near ROW line (plot side): `v = 0` (the plot's south edge, edge index 0).
  - Far ROW line: `v = -11`.
- Edges 1, 2, 3 (east, north, west) are neighbour boundaries.
- Building type **condo**; floors 3.6 m ground + 2.7 m upper.
- No station within 500 m. No special area. No planned widening.

## G1. Zoning numbers

| Item | Working | Value |
|---|---|---|
| FAR cap, no bonus | 8 × 2,750 | **22,000 m²** |
| FAR cap, rain bonus 5% | 22,000 × 1.05 | **23,100 m²** |
| Tank for 5% | (5/5) × 2,750 / 50 | **55 m³** |
| FAR cap, rain bonus 20% | 22,000 × 1.20 | **26,400 m²** |
| Tank for 20% | (20/5) × 2,750 / 50 | **220 m³** |
| Rain bonus 25% requested | clamped to 20% (ข้อ 57) | 26,400 m² |
| OSR at full FAR, no bonus | 4% × 22,000 | 880 m² |
| OSR at full FAR, 20% bonus | 4% × 26,400 (#38) | **1,056 m²** |
| Building-control open space (condo) | 30% × 2,750 | **825 m²** |

## G2. Setbacks

| Item | Working | Value |
|---|---|---|
| Road setback (Ord. 50), ROW 11 m | 10 ≤ 11 ≤ 20 → 1/10 × 11 from ROW line | **1.10 m** → buildable `v ≥ 1.1` |
| If ROW were 8 m | < 10 → 6 m from centreline | centreline + 6 |
| If ROW were 5 m | < 6 → 3 m from centreline | centreline + 3 |
| If ROW were 24 m | > 20 → 2 m from ROW line | 2.00 m |
| Side/rear, floor top ≤ 9 m, building H = 22.5 m | max(openings 2, clear 2 (H > 15)) | **2 m** |
| Side/rear, floor top > 9 m | max(3, 2) | **3 m** |
| Side/rear, building H = 12 m, floor top ≤ 9 m | max(2, clear 1 (H ≤ 15)) | 2 m |
| High-rise clearance (MR 33 ข้อ 4) | all edges incl. road side | **6 m** |

Call used: Ord. 54–55 distances apply to the neighbour boundaries; the road
side is governed by Ord. 50 + the height plane (and MR 33 ข้อ 4 for high-rises).

## G3. Ordinary envelope (one building, < 23 m and < 10,000 m²)

Floor tops: 3.6, 6.3, 9.0, 11.7, 14.4, 17.1, 19.8, **22.5** (8 storeys, < 23 ✓).

Height plane at `v`: `H ≤ 2 × (v + 11)`. At `v = 1.1`: 24.2 m ≥ 22.5 → **not binding** for the ordinary regime.

| Floors | Inset | Slice | Area |
|---|---|---|---|
| 1–3 (top ≤ 9 m) | 2 m sides/rear, 1.1 m road | `u ∈ [2,48]`, `v ∈ [1.1,53]` | 46 × 51.9 = **2,387.40 m²** |
| 4–8 (top > 9 m) | 3 m sides/rear | `u ∈ [3,47]`, `v ∈ [1.1,52]` | 44 × 50.9 = **2,239.60 m²** |

Open-space cap: volume-limited GFA would be 8 × footprint. Required open space
= max(4% × GFA, 825, 30% × largest floor). With footprint F and 8 floors:
4% × 8F = 0.32F vs 825 → for F ≤ 2,578 the 825 governs → **F ≤ 2,750 − 825 = 1,925 m²**
→ volume GFA = 8 × 1,925 = **15,400 m²**.

Regime cap: one ordinary building must stay **< 10,000 m²** → ordinary
envelope max legal GFA = **9,999 m²** (reported as "< 10,000"; tests accept
`9,999 ≤ x < 10,000`). The waterfall shows `highrise-rules` as binding.

## G4. High-rise envelope

Allowed (ROW 11 ≥ 10, frontage 50 ≥ 12, continuity yes).

- 6 m clearance: `u ∈ [6,44]`, `v ∈ [6,49]` → 38 × 43 = **1,634.00 m²** per floor.
- Height plane cut at floor top `z`: `v ≥ z/2 − 11`. Binding once `z/2 − 11 > 6`, i.e. **z > 34 m**.
  - Floor top 35.7 m (floor 13: 3.6 + 12 × 2.7): `v ≥ 6.85` → 38 × (49 − 6.85) = **1,601.70 m²**.
  - Floor top 49.5 m (floor 18): `v ≥ 13.75` → 38 × 35.25 = **1,339.50 m²**.
- Fire-road + permeable balance (#36, provided reading), centred rectangle
  shrunk uniformly by `t` from 38 × 43 with a 6 m paved ring around it:
  `permeable = 2,750 − ab − (12(a + b) + 144) ≥ 0.5 × (2,750 − ab)`
  → `2t² − 129t + 558 = 0` → **t = 4.6626**, footprint **28.675 × 33.675 = 965.61 m²**
  (open space 1,784.39 m², fire ring 892.19 m², permeable 892.19 m² = exactly 50%).
  This is the hand model; recipes may place the ring differently, but any
  passing design must satisfy permeable ≥ 50% of open space provided.

## G5. Test designs and expected checker output

Prisms in local `(u, v)`; floors 3.6 + 2.7 m; all `use: 'residential'` unless noted.
"dist" = shortest distance from the footprint to that boundary.

### D1 — ordinary block, all pass
Footprint `u ∈ [3,47]`, `v ∈ [4,32]` (44 × 28 = **1,232 m²**), z 0 → 22.5, 8 floors.
| Row | Measured | Limit | Status |
|---|---|---|---|
| GFA / FAR | 9,856 m² / 3.584 | ≤ 22,000 / 8 | pass |
| regime | H 22.5 < 23, GFA 9,856 < 10,000 → **ordinary** | | info |
| road setback | 4.00 m from ROW line | ≥ 1.10 | pass |
| side/rear | sides 3.00, rear 23.00 | ≥ 3.00 | pass |
| height plane | worst point v = 4: 22.5 vs 2 × 15 = 30 | ≤ | pass |
| open space | 1,518 m² | ≥ max(394.24, 825, 369.6) = 825 | pass |
| OSR | 1,518 / 9,856 = 15.40% | ≥ 4% | pass |
| highrise rows | n/a (ordinary) | | na |

### D2 — same footprint, 9 floors (crosses 23 m)
z 0 → 25.2, 9 floors, GFA 11,088 → **high-rise and very large**.
| Row | Measured | Limit | Status |
|---|---|---|---|
| regime | H 25.2 ≥ 23 and GFA ≥ 10,000 | | info (high-rise) |
| 6 m clearance | min dist 3.00 m (sides) | ≥ 6 | **fail** |
| height plane | v = 4: 25.2 vs 30 | | pass |

### D3 — tower, all pass
Footprint `u ∈ [10,40]`, `v ∈ [15,45]` (30 × 30 = **900 m²**), 18 floors, z 0 → **49.5**.
| Row | Measured | Limit | Status |
|---|---|---|---|
| GFA | 16,200 m² (FAR 5.891) | ≤ 22,000 | pass |
| height plane | v = 15: 49.5 vs 52.0 | | pass |
| 6 m clearance | min dist 10.00 m | ≥ 6 | pass |
| access | ROW 11 ≥ 10; frontage 50 ≥ 12 | | pass |
| open space | 1,850 m² vs max(648, 825, 270) | | pass |
| roof deck | 30 × 30 top holds 10 × 10 | | pass |

### D4 — tower too tall
As D3 with **22 floors**, z 0 → **60.3**, GFA 19,800.
| Row | Measured | Limit | Status |
|---|---|---|---|
| height plane | v = 15: 60.3 vs 52.0 → over by **8.30 m**; offending strip `v ∈ [15, 19.15]` | | **fail** |
| GFA | 19,800 | ≤ 22,000 | pass |

### D5 — exactly 23.0 m
Footprint as D1, 8 floors, z 0 → **23.0** (heights 3.6 + 7 × 2.7714…). Regime = **high-rise** (≥ 23 is high-rise; ordinary is strictly < 23). 6 m clearance **fails** (3 m).

### D6 — too much GFA
Footprint as D1 (1,232 m²) but split into two prisms stacked: z 0 → 22.5 (8 floors) and a second building elsewhere is not needed — instead use footprint `u ∈ [2,48]`, `v ∈ [2,53]` (46 × 51 = 2,346 m²), 10 floors to z 27.9 → GFA 23,460 > 22,000 → **FAR fail**; open space 404 < 938.4 (4% × 23,460) and < 825 → **open space fail**.

## G6. Parking and other functions

| Call | Value |
|---|---|
| `parkingRequired` condo, baseGfa 20,000, H 49.5, avgUnit 35 | large → ceil(20,000/120) = **167** |
| condo, avgUnit 65, units 200, baseGfa 20,000 | max(200, 167) = **200** |
| office 12,000 m² office use, baseGfa 15,000 | max(ceil(12,000/60)=200, ceil(15,000/120)=125) = **200** |
| retail 4,000 m² retail use, baseGfa 6,000 | max(200, 50) = **200** |
| retail 250 m² retail use, baseGfa 250, H 4.5 | not large, sales < 300 → **0** |
| hotel 80 rooms | 10 + ceil(50/5) = **20** |
| hotel 150 rooms | 10 + 14 + ceil(50/10) = **29** |
| `accessibleBays(25 / 26 / 167 / 200 / 250 / 251 / 300)` | **1 / 2 / 6 / 6 / 6 / 7 / 7** |
| `restaurantParkingMr7(900)` | 50 + 5 = **55** |
| `restaurantParkingOrd(190)` | 10 + 2 = **12** |
| `useTest('hotel', 120 rooms, ROW 11, frontage 50, station 600)` | **fail** (needs 12 m) |
| `useTest('retail', 6,000, ROW 11, frontage 50, station 600)` | **fail**, cap 5,000 |
| `useTest('retail', 6,000, ROW 11, frontage 50, station 450)` | pass (station) |
| `useTest('office', 12,000, ROW 12, frontage 10, null)` | **fail** (frontage < 12, ข้อ 36) |
| `buildingSpacingM(22.5, 22.5)` | max(6, 2 + 2) = **6** |
| `buildingSpacingM(8, 8)` | max(4, 1 + 1) = **4** |
| `buildingSpacingM(8, 20)` | max(5, 1 + 2) = **5** |
