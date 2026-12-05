# Source log

Everything was downloaded on 2026-12-04. `.txt` files are `pdftotext -layout` extractions (Thai numerals converted to Arabic where noted).

**Rule for this project (Angad, 2026-12-04):** every rule must rest on a **primary text**, meaning the law itself or a faithful copy (mirror) of it. Each mirror must be checked for authenticity. Secondary accounts (articles, summaries, search answers) are never the basis for a rule.

## 1. Authenticity check: the laws we rely on

The Royal Gazette (ratchakitcha.soc.go.th) and every BMA host are geo-blocked from this server (403/timeout), and so is the web-fetch agent. So each law was taken from a mirror and verified in one or both of these ways:
- **Cross-copy:** independent copies from different publishers (different typesetting or lineage), normalised with `tools/thnorm.py` and diffed clause by clause.
- **Gazette scan:** the mirror is an image scan of the Royal Gazette pages. We OCR'd it (tesseract `tha`, model in `tools/tessdata/`) and read every **number** off the page image, because OCR misreads Thai digits.

| Law | Gazette reference | Copy we use | Verification | Status |
|---|---|---|---|---|
| **Bangkok Comprehensive Plan 2556** (zoning, FAR/OSR, ข้อ 17 = ย.10) | vol. 130 part 41 ก, 16 May 2556; errata vol. 130 part 91 ก p. 65, 9 Oct 2556 | `law-2556/mr2556-bma-comprehensive-plan.pdf` (ASA) | Gazette page headers continuous pp. 1–81, errata included, PDF metadata consistent (Distiller, Oct 2013) | ✅ Primary copy |
| **MR 55 (2543)** (setbacks, height plane, open space, openings) | vol. 117 part 75 ก, 7 Aug 2543 | `asa/mr43-55.pdf` (gazette **scan**); consolidation `asa/mr43-55-upd68(bm).pdf` | ข้อ 33, 37–50 read on scan pp. 27–29 (page images `verify/png/view-mr43-55-p12..14`). Consolidation matches the scan | ✅ |
| MR 55 amendments: MR 58 (2546), MR 61 (2550), MR 66 (2559), MR 68 (2563) | 120/13 ก; 124/17 ก; 133/72 ก; 137/98 ก (3 Dec 2563) | `asa/mr46-58.pdf`, `asa/mr50-61.pdf`; MR 66/68 via the ASA consolidation | The ASA consolidation matched the gazette scan on every clause we checked against it. MR 66/68 rest on that consolidation alone | ✅ (MR 68: single source, from a publisher with a good track record) |
| **MR 33 (2535)** as amended by **MR 50 (2540)** (high-rise: 10 m road, **6 m clearance**, FAR 10, 30% open space) | MR 50: vol. 114 part 67 ก pp. 58–59 | `asa/mr40-50.pdf` (gazette **scan**) | ข้อ 2 identical in 4 independent copies (`verify/asa_mr33-upd69`, `verify/asa_fubr_mr33-64`, `verify/ihc_mr33-42-50`, BMC report quote). ข้อ 1 (open-space definition) and ข้อ 3–6 read on the scan (`verify/png/view-mr40-50-p2/p3`). MR 69 (2564) does not touch ข้อ 2–6 | ✅ |
| **BMA Building Control Ordinance 2544** (road setback, height plane, open space, openings, parking) | vol. 118 special part 75 ง, 3 Aug 2544 (signed 31 Jul 2544) | `building-control/bma-building-ordinance-2544.pdf` (ASA) | Diffed against **`verify/bma2544/ckenso_bma2544.pdf`**, a separate lineage (Word → Distiller file made in 2003, labelled as from the Bangkok info centre, carrying the gazette citation). Definitions and ข้อ 49, 50, 52, 53, 54, 55, 83, 85–88 identical; ข้อ 84 differs by one word in an unrelated item (storage buildings). `elec_bma2544.pdf` is the same typesetting as ASA, so it is **not** an independent check. Amendments: none found (ASA lists only special-area ordinances); BMA's own site couldn't be reached to confirm | ✅ |
| **MR 7 (2517)** as amended by MR 64 (2555) (national parking) | vol. 91 part 86, 21 May 2517; vol. 129 part 112 ก, 30 Nov 2555 | `asa/mr17-07-upd64.pdf`; original scan `asa/mr17-07.pdf` | Consolidation read; scan OCR in `verify/ocr/mr17-07.ocr.txt`. Used only to explain where the "≥ 60 m²" figure comes from. The rule we apply is the Ordinance | ✅ (context) |
| **MoNRE EIA notification 2566** (projects needing an EIA) | vol. 141 special part 4 ง, 5 Jan 2567, from p. 240 | `verify/eia/mnre-eia-2566.pdf` | **Downloaded from ONEP (onep.go.th), the regulator itself.** It is the Royal Gazette file. Text layer garbled, so items 27, 30, 31 were read off the page images (`verify/eia/png/view23-23.png`, `view24-24.png`). OCR had misread item 27 as 23. ONEP's list shows nothing newer under this title | ✅ Primary |
| **BMA retail/wholesale ordinance 2548** | vol. 122 special part 36 ง, 30 Apr 2548 | `building-types/bb48-bma_retail-wholesale.pdf` (ASA) | Royal Gazette page headers and continuous pagination (pp. 5–9 + annex). Single copy. ASA lists it as current | ✅ Primary copy |
| **Hotel building MR 2566** | vol. 140 part 52 ก, 30 Aug 2566 | `building-types/mr66-70e_hotel-safety-2566.pdf` (ASA) | Royal Gazette page headers. Single copy | ✅ Primary copy |
| **Building Control Act 2522** (s. 9, 10, 12) | consolidated to amendment no. 5 (2558) | `asa/cba22-upd60.pdf` | ASA consolidation (the same publisher matched every gazette scan we checked) | ✅ |
| **MR 41 (2537)** (parking geometry, car lifts, mechanical parking) | vol. 111 part 37 ก, 31 Aug 2537 | `asa/mr37-41.pdf` (legacy font; OCR'd from page renders `verify/png/mr37-41-*.png`) | Single copy (ASA). Digits are typed Arabic numerals, so OCR is reliable; read against the page image | ✅ |
| **BMA special-area ordinances** (20 near ย.10: bb02, bb05, bb09-08, bb22-02, bb24, bb25, bb26-upd(03), bb28, bb30-03, bb30-05, bb40, bb40-03, bb40-04, bb42-03, bb45, bb47-04, bb57-02, bb63-02; MR 2563 j/k) | Each file's own gazette header (e.g. bb40-04: vol. 114 part 90 ง, 11 Nov 2540) | `special-areas/` (ASA) | Most are gazette **scans**: OCR'd (`special-areas/ocr/`), every number read off the page image. bb42-03 and bb45 are ASA retypes (legacy font), OCR'd from renders. ASA `bb40.pdf` contains bb40-03 text (mislabelled) | ✅ Primary copies (single copy each) |
| **Don Mueang aviation safety zone, MoT 2540** | vol. 114 part 86 ง, 28 Oct 2540 | `aviation/ma40-bkk.pdf` (scan + map) | Read from page images; approach-surface slopes read off the map legend at 300 dpi | ✅ Primary copy; map georeferencing approximate |
| Suvarnabhumi safety zone, MoT 2551 | vol. 125 special part 26 ง | `aviation/ma51-smp.pdf` | Text layer | ✅ (not relevant to ย.10) |
| Excavation and Filling Act 2543 (cons.), MR 2548, BMA notice 2545 | notice: vol. 119 special part 28 ง | `excavation/` | ASA copies | ✅ |
| Accessibility MR 2548 as amended 2564 | — | `accessibility/mr48-58e-upd02.pdf` | ASA consolidation | ✅ |
| Supreme Administrative Court อ.588/2557 (Soi Ruamrudee) | — | Quoted in the BMA Council report | Court ruling, quoted in an official council report. Used only as an illustration, never as a rule | Illustration only |

## 2. Files by folder

### `law-2556/`: Bangkok Comprehensive Plan 2556 (in force)
| File | What | Origin |
|---|---|---|
| `mr2556-bma-comprehensive-plan.pdf` | กฎกระทรวงให้ใช้บังคับผังเมืองรวมกรุงเทพมหานคร พ.ศ. 2556, incl. errata (82 pp.) | https://download.asa.or.th/03media/04law/cpa/mr56-bma.pdf |
| `plan2556.txt`, `plan2556_arabic.txt` | Full text (Arabic-numeral version) | extracted |
| `clause17_y10.txt`, `clause20_p3.txt`, `zones_y8_y10_p3_items.txt` | ข้อ 17 (ย.10), ข้อ 20 (พ.3), zone items | extracted |

### `draft-rev4/`: 4th revision draft (not in force)
Official posting documents from plan4bangkok.com (the BMA City Planning Dept's project site for the revision) → "ปิดประกาศ 90 วัน" (Google Drive): `12_land-use-regulations.pdf`, `13_annex-tables.pdf`, `28_summary-table.pdf`, `04_land-use-map.pdf`, `14_land-use-map-items.pdf`, `01_bma-announcement.pdf` (scan). Official draft documents, used only for an optional comparison.

### `asa/`: copies from the Association of Siamese Architects law library (download.asa.or.th)
`mr43-55.pdf` (MR 55 gazette scan), `mr43-55-upd68(bm).pdf` (MR 55 consolidated to MR 68), `mr46-58.pdf`, `mr50-61.pdf`, `mr35-33.pdf` (MR 33 scan), `mr40-50.pdf` (MR 50 gazette scan), `mr37-41.pdf` (MR 41, legacy font encoding), `mr17-07.pdf` / `mr17-07-upd64.pdf` (MR 7), `mr28-07-upd70.pdf`, `cba22-upd60.pdf` (Building Control Act 2522 consolidated). Each has a `.txt`.

### `building-control/`
| File | What | Note |
|---|---|---|
| `bma-building-ordinance-2544.pdf` / `bma2544.txt` | BMA Ordinance 2544 (ASA, bb44-03) | ✅ verified (see table) |
| `mr55-consolidated-update.pdf` | MR 55 consolidated (yotathai) | ⚠️ **Out of date** (only to MR 61). Superseded by `asa/mr43-55-upd68(bm).pdf` |
| `mr55-original.pdf` | MR 55 (Krisdika consolidation via yotathai) | Kept for cross-checking |
| `bmc-council-2562_highrise-large-building-laws.pdf` | BMA Council committee report (2019) quoting MR 33 and อ.588/2557 | Official report. Now corroboration only |
| `mr68-2563-amend-mr55.pdf` | Actually an MR on fixing hazardous buildings | Not relevant |
| `sarasatr_*.pdf` | Academic article | Secondary, not used for rules |

### `verify/`: authenticity checks
- `asa_mr33-upd69.pdf`, `asa_fubr_mr33-64.pdf`, `ihc_mr33-42-50.pdf` (+ `.txt`): independent MR 33 copies.
- `bma2544/`: `ckenso_bma2544.pdf` (independent 2003 lineage), `elec_bma2544.pdf` (same lineage as ASA), `asa_bma2544.txt`.
- `eia/`: `mnre-eia-2566.pdf` (from ONEP), `png/` page renders, `ocr/` OCR text.
- `png/`, `ocr/`: gazette page renders and OCR for MR 55, MR 50, MR 33, MR 7.

### Official GIS (BMA CPUD ArcGIS server, `cpudgiapp.bangkok.go.th/arcgis/rest/services`), downloaded 2026-12-04, see `09-site-data.md`
| File | Layer | What |
|---|---|---|
| `gis/cpud/y10_zones_2556.geojson` (+ `_utm47.json`) | `GI_Platform/BMAGI_Planing/MapServer/1` | **Official ย.10 polygons**, 13 sub-zones, 12.72 km². FAR/OSR attributes match ข้อ 17 for ย.10 (attribute errors elsewhere: พ.3-16, ย.9-4), so geometry and zone code are used, not attributes |
| `gis/cpud/roads_L0/L1/L2.geojson` | `ROAD/ROAD_BMA/FeatureServer/0–2` | Official roads with **ROW width** (`ROAD_WIDTH`), bbox around ย.10 |
| `gis/cpud/buildings2569_sukhumvit_y10.geojson` | `HID/BUILDING_2569/FeatureServer/0` | Official footprints with measured height, Sukhumvit ย.10 bbox (contains paging duplicates) |
| `gis/cpud/special_areas_bbox.geojson` | `BMAGI_Planing/MapServer/2` | Special-area ordinance polygons with gazette refs |
| `gis/cpud/transport_projects_bbox.geojson` | `BMAGI_Planing/MapServer/5` | Plan transport projects (planned ROW) |
| `gis/cpud/openspace_*_bbox.geojson` | `BMAGI_Planing/MapServer/7, 8` | Open-space map (ล.1–ล.5) |
| `gis/cpud/rail_stations_bbox.geojson` | `BMAGI_Thematic/MapServer/36` | Rail station points |
| `gis/cpud/*.jpg` | Esri World Imagery + the layers above | Imagery checks (alignment, OSM gap-fill, candidate sites) |

Authenticity: the server is BMA's own (bangkok.go.th domain, CPUD in the service metadata and copyright text). The zoning layer's ArcGIS Online item names CPUD BMA as the source. Its ย.10 polygons match the community file's total area (12.7 km²).

### Secondary and reference (never the basis for a rule)
| File | What |
|---|---|
| `far-bonus-condo-bangkok_PMR7652.pdf` | Academic paper on FAR bonus use. Context only |
| `gis/bkk-zoning-2556_knsmap.geojson` | Community GeoJSON of the 2556 zoning map. **Superseded** by the official CPUD layer (`gis/cpud/`, see 09). Reference only |
| `gis/osm_buildings_sukhumvit_sample.json` | OSM buildings (Overpass, maps.mail.ru mirror) for the BMA-vs-OSM footprint check. ODbL |
| `web/asa_bb-zonings.html`, `web/asa_mr-zonings.html` | ASA index of Bangkok special-area ordinances and area MRs (for the site check) |
| `web/*` | Saved index pages (plan4bangkok, yotathai, ASA) |

## 3. Reachability from this server
| Site | Status |
|---|---|
| ratchakitcha.soc.go.th, cpd.bangkok.go.th, bangkok.go.th, webportal.bangkok.go.th, law.go.th, krisdika.go.th, dpt.go.th, landsmaps.dol.go.th, cuir.car.chula.ac.th, web.archive.org (429) | Blocked or timing out |
| **cpudgiapp.bangkok.go.th** (BMA CPUD ArcGIS REST: open, CORS enabled, ~1–2 s) |  OK, the one BMA host that works |
| opendata.bangkok.go.th (front end only; its API host data.bangkok.go.th is blocked), overpass-api.de (406/at capacity) | Partial / unreliable |
| download.asa.or.th, plan4bangkok.com, onep.go.th, bmc.go.th, tci-thaijo.org, data.yotathai.org, ckenso.com (bad TLS chain; fetched with `-k`, content verified by diff) | OK |

⚠️ Most official BMA hosts are unreachable from this server. The CPUD ArcGIS server is the exception (found 2026-12-04, see 09). **The tool ships pre-baked data** and may query CPUD live only as an optional refresh.
