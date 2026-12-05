#!/usr/bin/env python3
"""Extract building footprints and named highways for Sightline from an OSM PBF.

The Geofabrik Thailand extract is a full-country file; this helper walks it once
with pyosmium, keeps only what falls inside the union bbox of the 13 Y.10
sub-zones plus the 300 m buffer, and writes a compact JSON cache that bake.py
can ingest without re-parsing the 331 MB PBF.

Buildings are OSM areas (closed ways and multipolygon relations) carrying a
``building`` tag. Highways are ways carrying a ``highway`` tag and a name in at
least one language; only the name tags, the id and the geometry are kept.

    uv run --with osmium python3 data-bake/osm_extract.py \
        --pbf data-bake/cache/thailand-latest.osm.pbf \
        --out data-bake/cache/osm-y10.json \
        --bbox 100.5079 13.7027 100.5991 13.8006
"""

from __future__ import annotations

import argparse
import json
import os
import tempfile
import time
from datetime import datetime, timezone
from pathlib import Path

import osmium

# Tags worth carrying into the bake for height inference and road naming.
BUILDING_TAGS = (
    "building",
    "height",
    "building:levels",
    "name",
    "name:en",
    "name:th",
    "addr:housename",
)
ROAD_TAGS = ("highway", "name", "name:en", "name:th", "ref")

SKIP_BUILDING_VALUES = {"no", "construction", "proposed", "roof", "ruins"}


def bbox_overlap(min_lon: float, min_lat: float, max_lon: float, max_lat: float, bbox) -> bool:
    w, s, e, n = bbox
    return not (max_lon < w or min_lon > e or max_lat < s or min_lat > n)


def coords_bbox(points):
    lons = [p[0] for p in points]
    lats = [p[1] for p in points]
    return min(lons), min(lats), max(lons), max(lats)


def r7(v: float) -> float:
    return round(v, 7)


class Handler(osmium.SimpleHandler):
    def __init__(self, bbox):
        super().__init__()
        self.bbox = bbox
        self.buildings = []
        self.roads = []

    def area(self, a):
        tags = a.tags
        building = tags.get("building")
        if not building or building in SKIP_BUILDING_VALUES:
            return
        rings = []
        for ring in a.outer_rings():
            pts = [(r7(n.lon), r7(n.lat)) for n in ring]
            if len(pts) < 3:
                continue
            x0, y0, x1, y1 = coords_bbox(pts)
            if not bbox_overlap(x0, y0, x1, y1, self.bbox):
                continue
            if pts[0] == pts[-1]:
                pts.pop()
            if len(pts) >= 3:
                rings.append(pts)
        if not rings:
            return
        props = {k: tags[k] for k in BUILDING_TAGS if k in tags}
        prefix = "r" if a.is_multipolygon() else "w"
        self.buildings.append({"id": f"osm-{prefix}{a.id}", "tags": props, "rings": rings})

    def way(self, w):
        tags = w.tags
        highway = tags.get("highway")
        if not highway:
            return
        if not (tags.get("name") or tags.get("name:en") or tags.get("name:th")):
            return
        pts = [(r7(n.lon), r7(n.lat)) for n in w.nodes]
        if len(pts) < 2:
            return
        x0, y0, x1, y1 = coords_bbox(pts)
        if not bbox_overlap(x0, y0, x1, y1, self.bbox):
            return
        props = {k: tags[k] for k in ROAD_TAGS if k in tags}
        self.roads.append({"id": f"way/{w.id}", "tags": props, "coords": pts})


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--pbf", required=True)
    ap.add_argument("--out", required=True)
    # west south east north (WGS84 degrees)
    ap.add_argument("--bbox", nargs=4, type=float, required=True, metavar=("W", "S", "E", "N"))
    args = ap.parse_args()

    pbf = Path(args.pbf)
    out = Path(args.out)
    if not pbf.exists():
        raise SystemExit(f"PBF not found: {pbf}")

    t0 = time.time()
    handler = Handler(tuple(args.bbox))
    handler.apply_file(str(pbf), locations=True)

    payload = {
        "bbox": list(args.bbox),
        "extractedAt": datetime.now(timezone.utc).strftime("%Y-%m-%d"),
        "source": "Geofabrik Thailand extract (thailand-latest.osm.pbf)",
        "buildings": handler.buildings,
        "roads": handler.roads,
    }
    out.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=str(out.parent), prefix=out.name, suffix=".tmp")
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as fh:
            json.dump(payload, fh, ensure_ascii=False, separators=(",", ":"))
        os.replace(tmp, out)
    finally:
        if os.path.exists(tmp):
            os.unlink(tmp)

    print(
        f"OSM extract: {len(handler.buildings)} buildings, {len(handler.roads)} named highways, "
        f"{out.stat().st_size / 1024 / 1024:.1f} MB in {time.time() - t0:.0f}s"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
