# Sightline data bake

`bake.py` turns the BMA CPUD open GIS layers into the static pack shipped in
`public/data/`.

```bash
python3 data-bake/bake.py            # use the HTTP cache when present
python3 data-bake/bake.py --refresh  # re-query every live CPUD layer
python3 data-bake/bake.py --osm      # attempt the optional OSM gap-fill
```

Requirements: Python 3.12, standard library only (`urllib`). Responses are cached
under `data-bake/cache/` (git-ignored) so a rerun does not hammer the public
services.

## Outputs

- `manifest.json` — `DataManifest` plus `osmGapFill` and preset ids.
- `zones.json` — the 13 official Y.10 sub-zone polygons (`Y10-1 … Y10-13`).
- `roads.json` — `Road[]` with official ROW widths, measured fallbacks,
  planned widenings (e.g. `ข54` on Soi 26) and best-effort continuity.
- `special-areas.json`, `stations.json`, `presets.json`.
- `tiles/{ix}_{iy}.json` — one 250 m `ContextTile` per square covering Y.10 +
  300 m. Buildings are assigned by centroid; road areas and water are clipped
  to the tile.

All coordinates are WORLD metres (`x = UTM47N E − 668000`,
`y = UTM47N N − 1520800`) rounded to 0.1 m, as frozen in `src/contracts/frame.ts`.

## Notes

- The CPUD paging duplicates rows; the bake de-duplicates buildings by
  `BLDG_ID` (else a geometry hash) and polygons by their first vertex.
- The optional OSM pass uses the `maps.mail.ru` Overpass mirror and adds only
  buildings that overlap a BMA footprint by ≤ 30 %. On 2026-12-05 the mirror
  returned HTTP 504, so the shipped manifest records
  `"osmGapFill": "unavailable (HTTP Error 504: Gateway Timeout)"`.
- Preset 4’s ring sits about 400 m north of the research anchor
  (1770, −2970): that literal point is outside the official Y.10-7 polygon.
  The ring stays on the same Soi 26 and keeps the planned-ข54 demonstration.
