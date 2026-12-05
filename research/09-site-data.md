# Site data: what's real, what works, where we open

Research date: 2026-12-04. Goal (Angad): **a plot can be drawn anywhere in ย.10 across Bangkok**, not one demo block, using official boundaries, real road widths and real surrounding buildings. Every source below was tested live from this server; nothing here is from memory or a secondary account.

## 0. Headline

**BMA's own GIS server is open to us.** `https://cpudgiapp.bangkok.go.th/arcgis/rest/services` is run by the BMA Department of City Planning and Urban Development (สำนักการวางผังและพัฒนาเมือง, CPUD). It:
- answers from this server (France), unlike every other BMA host;
- returns GeoJSON;
- sends open CORS headers, so a browser can query it directly;
- answers in about 1–2 s.

It holds the **official** layers for zoning, road right-of-way, buildings with measured heights, special-area ordinances, planned roads and the open-space map. That closes most of the "blocked annex" gaps listed in 04/08.

## 1. Sources tested

| Need | Source | Result |
|---|---|---|
| Zone boundaries | CPUD `GI_Platform/BMAGI_Planing/MapServer/1` ("land-use plan map", 2556 plan) | ✅ **Official.** 607 polygons. ย.10 = **13 sub-zones (ย.10-1 … ย.10-13), 12.72 km²**, each with FAR 8 / OSR 4%, matching ข้อ 17. Fields include FAR, OSR, colour, and a link to the CPUD-published clause text (Google Drive) |
| | Community GeoJSON (`gis/bkk-zoning-2556_knsmap.geojson`) | Superseded. Same total area but 19 pieces; unofficial |
| | `BMAGI_Planing_2024`, `BMAGI_Thematic/13` | Same 607 polygons (republished copies) |
| | `Plan4BKK/*` | The **draft** rev. 4 (90-day posting, 2026-08-18). Not used; possible "draft comparison" later |
| Road ROW width | CPUD `ROAD/ROAD_BMA/FeatureServer` layers 0–2 (BMA Public Works, district offices, other agencies) | ✅ **Official.** `ROAD_WIDTH` = "ความกว้างเขตถนน (ม.)" (**right-of-way width**), plus carriageway width, lanes and footpaths. ~11,100 segments citywide (UTM 47N; GeoJSON on request) |
| Road surface geometry | CPUD `EXTERNAL/Basemap_2564_Public` layers 12 (centreline), 14 (road edge), 15 (road area) | ✅ 1:1000 basemap (2564). Centrelines sit **≤ 0.5 m** from the middle of the road-area polygon |
| Buildings | CPUD `HID/BUILDING_2569/FeatureServer/0` (also `EXTERNAL/BUILDING`) | ✅ **Official, citywide: 2.56 million footprints.** `BL_HEIGHT` (measured height, m), `BL_NSTOREY`, `BL_USE`, name, road. Update years 2564–2568 mixed |
| | OpenStreetMap (Overpass, `maps.mail.ru` mirror) | ✅ Used as **gap-filler only**: it has the towers finished after BMA's survey (e.g. Emsphere, 2023). overpass-api.de returned 406/at capacity, so it is **not reliable for live use** |
| Special-area ordinances | CPUD `BMAGI_Planing/MapServer/2` | ✅ **Official polygons for 147 areas**, with gazette refs and links. Replaces "hand-trace near the demo site" (08 §4) |
| Planned roads / widening (Plan ข้อ 36 para 2, ข้อ 45) | CPUD `BMAGI_Planing/MapServer/4` (lines), `/5` (areas) | ✅ **Official.** 136 projects, class (ก–ช) + planned ROW |
| Open-space map (ล.1–ล.5, incl. ล.2 roadside, ล.3 waterway) | CPUD `BMAGI_Planing/MapServer/7` (areas), `/8` (lines) | ✅ **Official.** Replaces the "on ล.2 list?" toggle |
| Rail stations (500 m tests, ข้อ 37) | CPUD `BMAGI_Thematic/MapServer/36` | ✅ Station **points** (BTS/MRT/ARL). No platform polygons, so distance is measured from the point (see open question #9) |
| Elevated structures (BTS viaduct, expressways) | `Basemap_2564_Public` layers 7–10 | ✅ For 3D context |
| Land parcels / title deeds | CPUD `BMA_Parcel`, `Taxmap`, `DOL` folders; DOL LandsMaps | ❌ Folders not public; `landsmaps.dol.go.th` blocked. **Plots stay user-drawn** (the brief asks for that anyway) |
| BMA open-data portal | `opendata.bangkok.go.th` → `data.bangkok.go.th` CKAN | ❌ The front end loads, but the API host is blocked |
| Base map tiles | OpenFreeMap, Carto GL styles, Esri World Imagery | ✅ All 200 from here |
| Libraries | jsDelivr (MapLibre GL 4.7.1), unpkg (three.js 0.169) | ✅ |
| Angad's Chrome via Graft | both connected browsers | ❌ SOCKS proxy failure; not needed now |

## 2. Quality checks run

**Road widths in and around ย.10** (road length within 30 m of the zone):

| Sub-zone | Area | Road length with official ROW |
|---|---|---|
| ย.10-4 (Sukhumvit, Asok–Thong Lo north) | 286 ha | 90% |
| ย.10-7 (Sukhumvit south, Soi 20–40) | 114 ha | 90% |
| ย.10-8 (Thong Lo–Ekkamai) | 224 ha | **100%** |
| ย.10-2 (Phaya Thai / Ari) | 152 ha | 71% |
| ย.10-11 (Sathorn/Rama III side) | 208 ha | 71% |
| ย.10-9 | 122 ha | 45% |
| **All ย.10** | 12.7 km² | **78%** (107.5 of 137.1 km) |

Example values:
- Sukhumvit Rd 30–31 m;
- Thong Lo 24 m;
- Ekkamai 19.5 m;
- Phrom Phong (Soi 39) 18.4 m;
- Soi 22 and Soi 24 11 m;
- Soi 26 11.4 m;
- Soi 32 3.8 m.

Some roads have no width, for example Soi Ruamrudee, Sukhumvit 36/47 and many Ari sois.

**Fallback for missing widths:** the road-area polygon width, measured perpendicular to the centreline. Checked against the official ROW:

| Road | Official ROW | Road-area width |
|---|---|---|
| Soi 22 | 11 | 10.4–11.3 |
| Soi 24 | 11 | 10.9–11.9 |
| Soi 33 | 9.5 | 10.7–11.1 |
| Soi 26 | 11.4 | 10.5 |
| Soi Phrom Chai | 9 | **5.0** |

So the measured width is close on most roads but can badly **under**-read the ROW, as on Soi Phrom Chai. → Use it only as a fallback, labelled "measured road surface, not official ROW; confirm".

**Buildings vs imagery** (`sources/gis/cpud/bma_vs_osm_footprints.jpg`; yellow = BMA, red = OSM-only):
- BMA footprints line up with Esri imagery and with the BMA road lines.
- Per 440 m crop, **2–6 buildings** exist only in OSM. These are towers finished after BMA's survey (e.g. Emsphere, opened 2023).
- Rule: **BMA first; add OSM footprints that overlap no BMA footprint by > 30%** (height from OSM `height`, else `building:levels` × 3.2 m, else flagged as estimated).

**Heights are plausible** (tallest in the Asok–Phrom Phong box): Millennium Residence 193 m / 51 floors; Q Sukhumvit 179 m / 42; EmQuartier 179 m; Exchange Tower 161 m. 99% of footprints there have `BL_HEIGHT`; about half have `BL_NSTOREY`.

**FAR attribute errors in other zones:**
- พ.3-16 is tagged FAR 8 (ข้อ 20 says 7);
- one ย.9 polygon (ย.9-4) is tagged FAR 6 (ข้อ 16 says 7).

→ The tool takes FAR/OSR from **our verified clause table**, never from the layer's attributes. The layer is used for **geometry and zone code only**.

## 3. What overlaps ย.10 (official special-area layer)

| Ordinance (layer code) | Where it hits ย.10 | Effect |
|---|---|---|
| 7.1 BMA retail/wholesale ordinance 2548, area 3 | **All 13 sub-zones (100%)** | Already modelled: supermarket/daily-goods FAIL (05) |
| 7.2 Signage ordinance 2549 | Parts of most sub-zones | Signs only; **no effect on building shape** (info row) |
| **3.1 Municipal ordinances 2502 + 2505 (+ ban)**, areas 1, 3, 4 | ย.10-5 (26%, Lumphini side), ย.10-2 (≈66%, Phaya Thai) | **Residential-only areas.** We had read bb02/bb25 (2 areas); the map shows **areas 3 and 4 in Phaya Thai** too. The **2505** text (vol. 80 part 29) is **not yet read** → new open question #33 |
| 2.1 Victory Monument 2522, areas 1 and 2 | ย.10-3 (52% / 37%), ย.10-2 edge | Height caps 16 m / 24 m (08 §4) |
| 2.2 Chitralada 2525/2535, area 2 | ย.10-3 (65%) | Height cap 20 m (08 §4) |
| 2.8 Benjakitti 2547/2557, area 1 | ย.10-5/6 slivers (< 1 ha) | Park land only |
| 6.25 North–South road (Charoen Rat) 2540 | ย.10-11 (3%) | 15 m roadside strip; text **not yet read** |

**Sukhumvit sub-zones (ย.10-4, -7, -8) only get 7.1 and 7.2.** No height caps or use bans, which makes them the clean place to open.

Not in the CPUD layer, and still separate:
- the Don Mueang approach funnel (ends ~13.78°N, so Sukhumvit is clear; 08 §5);
- navaid zones (#31).

**Planned roads (ข้อ 36 para 2) crossing ย.10:**

| Project | Road | Change |
|---|---|---|
| ข54 | Sukhumvit Soi 26 | 11.4 m → 16 m ROW |
| ข37 | Soi 4 / Nana | → 16 m |
| ข49 | Ekkamai 12 | → 16 m |
| ข60 | Soi 40 | → 16 m |
| ข41 | Soi 49/x | → 16 m |
| ข38 | — | → 16 m |
| ค3 | Witthayu / Duang Phithak | → 20 m |
| ข29, ข30 | Ari | → 16 m |

The tool can now apply the planned ROW line **from data**, not from a user toggle.

**ล.2 roadside lines near ย.10:** North–South Rd and Ratchadaphisek only. ล.3 waterway strips: Khlong Saen Saep, Khlong Sam Sen, Khlong Bang Sue.

## 4. Opening site (proposal)

We screened every 50 × 55 m frontage box along official roads with ROW of 10–30 m in ย.10-4/-7/-8. Each box had to:
- lie wholly in ย.10;
- not be crossed by a planned project or another road;
- be ranked by building cover and height in the 2026 building data.

The top candidates were then checked on imagery (`sources/gis/cpud/candidate_sites_A_D_F_z19.jpg`).

| | Site | Road (official ROW) | Nearest BTS | Imagery | Verdict |
|---|---|---|---|---|---|
| **A** | Sukhumvit **Soi 22**, east side, ~13.7266 N 100.5654 E; ย.10-7, 254 m inside the zone edge | **11 m** (≥ 10 passes high-rise access; < 12 fails the hotel/office/commercial road tests) | Phrom Phong ~600 m (> 500 m, so no station exemption) | Open car park + sheds; towers to the south; 5 m sois just west | **Recommended.** The rule contrasts are all within one block |
| D | Sukhumvit **Soi 57**, ~13.7246 N 100.5799 E; ย.10-8, 45 m from the zone edge | 13 m | Thong Lo ~120 m | Overgrown vacant lot | Backup: everything passes, fewer contrasts, close to the zone edge |
| F | Soi 28 wooded lot | 13 m | Phrom Phong ~400 m | Wooded | Rejected: the ย.10 boundary runs close (#29 split-zone risk) |
| B | Soi 22 north | 11 m | | Recent tower missing from BMA data | Rejected (not vacant) |

Why A demonstrates the most:
- **Change the road:** move the plot to the 5 m soi next door → high-rise fails (ROW < 10 m).
- **Change the building type:** condo passes; a hotel > 80 rooms, an office > 10,000 m² or commercial > 5,000 m² fails (Soi 22 is 11 m < 12 m, and Phrom Phong is > 500 m away).
- **Real context:** real towers to the south and the BTS viaduct on Sukhumvit to the north.

A second demo plot on **Soi 26** shows the planned-widening line (ข54).

## 5. How the tool should use this (for the plan)

1. **Pre-bake ("site pack")** for all of ย.10 plus a 300 m buffer:
   - zones, special areas, planned roads, ล lines, stations;
   - roads with ROW, road areas, elevated structures;
   - buildings (BMA + OSM gap-fill).

   Ship it as static files (or vector tiles), so the tool doesn't depend on a Thai government server staying up while the reviewers test it. Rough size: about 30k buildings per 3 km² of Sukhumvit (~17 MB raw GeoJSON). This needs trimming, quantising or tiling.
2. **Live CPUD query as an optional refresh** (CORS works), with the pre-baked pack as the default.
3. **Plot → zone:** point-in-polygon against the 13 official sub-zones. A plot outside ย.10 is refused; a plot straddling a boundary is flagged (#29).
4. **Plot edge → road:** the nearest official centreline within ~ROW/2 + 3 m of the edge. Read its `ROAD_WIDTH`; else use the measured road-area width (flagged); the user can always override.
   - The far edge is drawn as the centreline offset by ROW/2. This **assumes the ROW is centred** on the line; noted in the tool.
5. **Planned project or ล.2 line touching the plot** → apply automatically, showing the source layer.
6. **Paging:** CPUD `resultOffset` paging gave duplicates (32,310 rows, 31,668 unique). Page by `objectIds` or dedupe on `BLDG_ID`.

## 6. Licence / attribution

The CPUD services are public. The ArcGIS item for the zoning map says "published for information purposes only" (เผยแพร่เพื่อจุดประสงค์ในการให้ข้อมูลเท่านั้น). No explicit open licence was found. → Attribute "Data: BMA City Planning and Urban Development Dept. (CPUD)" in the tool and label results as indicative, not a permit decision. OSM: ODbL attribution.

## Files saved (`sources/gis/cpud/`)

- `y10_zones_2556.geojson` (WGS84) and `y10_zones_2556_utm47.json`: official ย.10 polygons
- `roads_L0/L1/L2.geojson`: official roads with ROW, bbox 100.49–100.62 E, 13.69–13.81 N
- `buildings2569_sukhumvit_y10.geojson`: 2026 building layer over the Sukhumvit ย.10 bbox (has paging duplicates)
- `special_areas_bbox.geojson`, `transport_projects_bbox.geojson`, `openspace_areas_bbox.geojson`, `openspace_lines_bbox.geojson`, `rail_stations_bbox.geojson`
- `candidate_sites_A_D_F_z19.jpg`, `bma_vs_osm_footprints.jpg`: imagery checks
- `../osm_buildings_sukhumvit_sample.json`: OSM comparison sample
