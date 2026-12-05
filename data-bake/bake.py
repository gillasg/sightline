#!/usr/bin/env python3
"""Bake Sightline's static site-data pack from BMA CPUD open GIS layers.

Outputs (all under public/data/):
  manifest.json, zones.json, roads.json, special-areas.json, stations.json,
  presets.json and tiles/{ix}_{iy}.json for the 250 m grid covering
  Y.10 plus a 300 m buffer.

Coordinate frame: WORLD metres, x = UTM47N E - 668000, y = UTM47N N - 1520800.
All baked coordinates are rounded to 0.1 m.  Geometry is storefront-simple GeoJSON
(no CRS object) so the browser loader stays tiny.

Run:  python3 data-bake/bake.py [--no-osm] [--refresh]
      --no-osm   skip the OpenStreetMap gap-fill (it runs by default)
      --refresh  ignore data-bake/cache and re-query the live CPUD services

OSM data comes from Geofabrik's direct Thailand extract
(https://download.geofabrik.de/asia/thailand-latest.osm.pbf), cached under
data-bake/cache/ and parsed locally with pyosmium.  No Overpass endpoint is
used, so the bake does not depend on a flaky HTTP mirror.
"""

from __future__ import annotations

import argparse
import gzip
import hashlib
import json
import math
import os
import re
import shutil
import subprocess
import sys
import time
import urllib.parse
import urllib.request
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CACHE = Path(__file__).resolve().parent / "cache"
CACHED_GIS = ROOT / "research" / "sources" / "gis" / "cpud"
OUT = ROOT / "public" / "data"
TILES = OUT / "tiles"

ORIGIN_E = 668000.0
ORIGIN_N = 1520800.0
TILE_SIZE = 250.0
BUFFER = 300.0

CPUD = "https://cpudgiapp.bangkok.go.th/arcgis/rest/services"
GEOFABRIK_PBF_URL = "https://download.geofabrik.de/asia/thailand-latest.osm.pbf"
OSM_PBF = CACHE / "thailand-latest.osm.pbf"
OSM_EXTRACT = CACHE / "osm-y10.json"
OSM_EXTRACTOR = ROOT / "data-bake" / "osm_extract.py"

UA = "Sightline-bake/1.0 (static site data)"

# ---------------------------------------------------------------------------
# UTM 47N (Krüger series, identical maths to src/contracts/frame.ts)
# ---------------------------------------------------------------------------

_a = 6378137.0
_f = 1.0 / 298.257223563
_k0 = 0.9996
_n = _f / (2.0 - _f)
_A = (_a / (1.0 + _n)) * (1.0 + _n * _n / 4.0 + _n**4 / 64.0)
_alpha = [
    _n / 2.0 - (2.0 / 3.0) * _n * _n + (5.0 / 16.0) * _n**3,
    (13.0 / 48.0) * _n * _n - (3.0 / 5.0) * _n**3,
    (61.0 / 240.0) * _n**3,
]
_lon0 = math.radians((47 - 1) * 6 - 180 + 3)
_E0 = 500000.0


def lonlat_to_utm(lon: float, lat: float) -> tuple[float, float]:
    phi = math.radians(lat)
    lam = math.radians(lon) - _lon0
    e2n = (2.0 * math.sqrt(_n)) / (1.0 + _n)
    t = math.sinh(math.atanh(math.sin(phi)) - e2n * math.atanh(e2n * math.sin(phi)))
    xi = math.atan2(t, math.cos(lam))
    eta = math.atanh(math.sin(lam) / math.sqrt(1.0 + t * t))
    E = eta
    N = xi
    for j in (1, 2, 3):
        E += _alpha[j - 1] * math.cos(2 * j * xi) * math.sinh(2 * j * eta)
        N += _alpha[j - 1] * math.sin(2 * j * xi) * math.cosh(2 * j * eta)
    return _E0 + _k0 * _A * E, _k0 * _A * N


def world(lon: float, lat: float) -> tuple[float, float]:
    E, N = lonlat_to_utm(lon, lat)
    return E - ORIGIN_E, N - ORIGIN_N


# ---------------------------------------------------------------------------
# Small geometry helpers (float, metres)
# ---------------------------------------------------------------------------


def r1(v: float) -> float:
    v = round(v, 1)
    return 0.0 if v == 0 else v


def ring_area(ring: list[tuple[float, float]]) -> float:
    s = 0.0
    n = len(ring)
    for i in range(n):
        x1, y1 = ring[i]
        x2, y2 = ring[(i + 1) % n]
        s += x1 * y2 - x2 * y1
    return s / 2.0


def ensure_ccw(ring: list[tuple[float, float]]) -> list[tuple[float, float]]:
    return ring if ring_area(ring) >= 0 else list(reversed(ring))


def ensure_cw(ring: list[tuple[float, float]]) -> list[tuple[float, float]]:
    return ring if ring_area(ring) <= 0 else list(reversed(ring))


def clean_ring(ring: list[tuple[float, float]], ccw: bool = True) -> list[tuple[float, float]]:
    out: list[tuple[float, float]] = []
    for x, y in ring:
        p = (r1(x), r1(y))
        if not out or p != out[-1]:
            out.append(p)
    while len(out) > 1 and out[0] == out[-1]:
        out.pop()
    if len(out) < 3:
        return []
    if abs(ring_area(out)) < 0.5:
        return []
    return ensure_ccw(out) if ccw else ensure_cw(out)


def point_in_ring(x: float, y: float, ring: list[tuple[float, float]]) -> bool:
    c = False
    n = len(ring)
    for i in range(n):
        ax, ay = ring[i]
        bx, by = ring[(i + 1) % n]
        if (ay > y) != (by > y):
            xx = (bx - ax) * (y - ay) / (by - ay) + ax
            if x < xx:
                c = not c
    return c


def point_in_poly(x: float, y: float, poly: dict) -> bool:
    if not point_in_ring(x, y, poly["outer"]):
        return False
    for hole in poly.get("holes", []):
        if point_in_ring(x, y, hole):
            return False
    return True


def dist_pt_seg(px, py, ax, ay, bx, by):
    dx, dy = bx - ax, by - ay
    L = dx * dx + dy * dy
    if L == 0:
        return math.hypot(px - ax, py - ay)
    t = max(0.0, min(1.0, ((px - ax) * dx + (py - ay) * dy) / L))
    return math.hypot(px - (ax + t * dx), py - (ay + t * dy))


def orient(a, b, c):
    return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])


def seg_seg_dist(a, b, c, d) -> float:
    d1, d2 = orient(c, d, a), orient(c, d, b)
    d3, d4 = orient(a, b, c), orient(a, b, d)
    if ((d1 > 0) != (d2 > 0)) and ((d3 > 0) != (d4 > 0)):
        return 0.0
    return min(
        dist_pt_seg(a[0], a[1], c[0], c[1], d[0], d[1]),
        dist_pt_seg(b[0], b[1], c[0], c[1], d[0], d[1]),
        dist_pt_seg(c[0], c[1], a[0], a[1], b[0], b[1]),
        dist_pt_seg(d[0], d[1], a[0], a[1], b[0], b[1]),
    )


def dist_ring_ring(a: list[tuple[float, float]], b: list[tuple[float, float]]) -> float:
    best = float("inf")
    for i in range(len(a)):
        p, q = a[i], a[(i + 1) % len(a)]
        for j in range(len(b)):
            r, s = b[j], b[(j + 1) % len(b)]
            best = min(best, seg_seg_dist(p, q, r, s))
            if best == 0:
                return 0.0
    return best


def bbox_of(ring):
    xs = [p[0] for p in ring]
    ys = [p[1] for p in ring]
    return min(xs), min(ys), max(xs), max(ys)


def ring_centroid(ring):
    a = ring_area(ring)
    if abs(a) < 1e-9:
        return (sum(p[0] for p in ring) / len(ring), sum(p[1] for p in ring) / len(ring))
    cx = cy = 0.0
    n = len(ring)
    for i in range(n):
        x1, y1 = ring[i]
        x2, y2 = ring[(i + 1) % n]
        cr = x1 * y2 - x2 * y1
        cx += (x1 + x2) * cr
        cy += (y1 + y2) * cr
    return cx / (6 * a), cy / (6 * a)


def clip_ring_to_rect(ring, xmin, ymin, xmax, ymax):
    """Sutherland–Hodgman clip of one ring against an axis-aligned tile."""
    def clip(points, inside, intersect):
        out = []
        if not points:
            return out
        prev = points[-1]
        prev_in = inside(prev)
        for cur in points:
            cur_in = inside(cur)
            if cur_in:
                if not prev_in:
                    out.append(intersect(prev, cur))
                out.append(cur)
            elif prev_in:
                out.append(intersect(prev, cur))
            prev, prev_in = cur, cur_in
        return out

    def ix_vert(a, b, x):
        t = (x - a[0]) / (b[0] - a[0])
        return (x, a[1] + t * (b[1] - a[1]))

    def ix_horz(a, b, y):
        t = (y - a[1]) / (b[1] - a[1])
        return (a[0] + t * (b[0] - a[0]), y)

    pts = list(ring)
    for inside, inter in (
        (lambda p: p[0] >= xmin, lambda a, b: ix_vert(a, b, xmin)),
        (lambda p: p[0] <= xmax, lambda a, b: ix_vert(a, b, xmax)),
        (lambda p: p[1] >= ymin, lambda a, b: ix_horz(a, b, ymin)),
        (lambda p: p[1] <= ymax, lambda a, b: ix_horz(a, b, ymax)),
    ):
        pts = clip(pts, inside, inter)
        if not pts:
            return []
    return pts


# ---------------------------------------------------------------------------
# HTTP
# ---------------------------------------------------------------------------


def http_json(url: str, data: bytes | None = None, timeout: int = 120):
    req = urllib.request.Request(url, data=data, headers={"User-Agent": UA})
    if data is not None:
        req.add_header("Content-Type", "application/x-www-form-urlencoded")
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        raw = resp.read()
    return json.loads(raw.decode("utf-8"))


def arcgis_query(service: str, layer: int, bbox, out_fields="*", page=1000, where="1=1"):
    """Query one ArcGIS layer for an envelope, returning a GeoJSON FeatureCollection.

    Paging uses resultOffset.  Duplicate rows (the CPUD server is known to
    return them) are removed by the caller.
    """
    xmin, ymin, xmax, ymax = bbox
    # `bbox` is WORLD metres; query in UTM 47N so no inverse projection is needed.
    xmin, ymin, xmax, ymax = xmin + ORIGIN_E, ymin + ORIGIN_N, xmax + ORIGIN_E, ymax + ORIGIN_N
    base = f"{CPUD}/{service}/{layer}/query"
    features = []
    offset = 0
    while True:
        params = {
            "where": where,
            "geometry": f"{xmin:.3f},{ymin:.3f},{xmax:.3f},{ymax:.3f}",
            "geometryType": "esriGeometryEnvelope",
            "inSR": "32647",
            "spatialRel": "esriSpatialRelIntersects",
            "outFields": out_fields,
            "outSR": "4326",
            "returnGeometry": "true",
            "f": "geojson",
            "resultOffset": str(offset),
            "resultRecordCount": str(page),
        }
        url = base + "?" + urllib.parse.urlencode(params)
        obj = http_json(url, timeout=180)
        if "error" in obj:
            raise RuntimeError(f"CPUD error {service}/{layer}: {obj['error']}")
        got = obj.get("features", [])
        features.extend(got)
        if len(got) < page:
            break
        offset += page
        if offset > 2_000_000:
            raise RuntimeError("runaway paging")
    return {"type": "FeatureCollection", "features": features}


def cached_layer(name: str, fetch, refresh: bool = False):
    CACHE.mkdir(parents=True, exist_ok=True)
    path = CACHE / f"{name}.json"
    if path.exists() and not refresh:
        with path.open("r", encoding="utf-8") as fh:
            return json.load(fh)
    obj = fetch()
    with path.open("w", encoding="utf-8") as fh:
        json.dump(obj, fh, ensure_ascii=False)
    return obj


# ---------------------------------------------------------------------------
# GeoJSON → WORLD polygons / lines
# ---------------------------------------------------------------------------


def geom_polygons(geom) -> list[list[list[tuple[float, float]]]]:
    """Return one list of rings (outer first) per polygon part, in WORLD metres."""
    if not geom:
        return []
    t = geom.get("type")
    coords = geom.get("coordinates")
    parts = []
    if t == "Polygon":
        parts = [coords]
    elif t == "MultiPolygon":
        parts = coords
    else:
        return []
    out = []
    for part in parts:
        rings = []
        for idx, ring in enumerate(part):
            w = [world(c[0], c[1]) for c in ring if len(c) >= 2]
            if idx == 0:
                w = clean_ring(w, ccw=True)
            else:
                w = clean_ring(w, ccw=False)
            if w:
                rings.append(w)
        if rings:
            out.append(rings)
    return out


def geom_lines(geom) -> list[list[tuple[float, float]]]:
    if not geom:
        return []
    t = geom.get("type")
    coords = geom.get("coordinates")
    if t == "LineString":
        lines = [coords]
    elif t == "MultiLineString":
        lines = coords
    else:
        return []
    out = []
    for line in lines:
        w = [(r1(x), r1(y)) for x, y in (world(c[0], c[1]) for c in line)]
        clean = []
        for p in w:
            if not clean or p != clean[-1]:
                clean.append(p)
        if len(clean) >= 2:
            out.append(clean)
    return out


def geom_points(geom) -> list[tuple[float, float]]:
    if not geom:
        return []
    t = geom.get("type")
    coords = geom.get("coordinates")
    if t == "Point":
        return [world(coords[0], coords[1])]
    if t == "MultiPoint":
        return [world(c[0], c[1]) for c in coords]
    return []


# ---------------------------------------------------------------------------
# Sources
# ---------------------------------------------------------------------------


def load_zones():
    src = CACHED_GIS / "y10_zones_2556.geojson"
    with src.open("r", encoding="utf-8") as fh:
        fj = json.load(fh)
    zones = []
    thai_digits = str.maketrans("๐๑๒๓๔๕๖๗๘๙", "0123456789")
    for feat in fj["features"]:
        props = feat.get("properties") or {}
        sub = str(props.get("LUP_SUBZON", ""))
        m = re.search(r"ย\.(\d+)-(\d+)", sub.translate(thai_digits))
        if not m:
            continue
        num = int(m.group(2))
        if not (1 <= num <= 13):
            continue
        parts = geom_polygons(feat.get("geometry"))
        if not parts:
            continue
        rings = parts[0]
        zones.append(
            {
                "zoneId": f"Y10-{num}",
                "nameTh": f"ย.10-{num}",
                "polygon": {"outer": [[x, y] for x, y in rings[0]], "holes": [[[x, y] for x, y in h] for h in rings[1:]]},
            }
        )
    zones.sort(key=lambda z: int(z["zoneId"].split("-")[1]))
    assert len(zones) == 13, f"expected 13 Y.10 sub-zones, got {len(zones)}"
    return zones


def zone_bbox(z: dict):
    return bbox_of([(x, y) for x, y in z["polygon"]["outer"]])


def tile_maybe_within(z: dict, ix: int, iy: int) -> bool:
    xmin, ymin = ix * TILE_SIZE, iy * TILE_SIZE
    xmax, ymax = xmin + TILE_SIZE, ymin + TILE_SIZE
    outer = [(x, y) for x, y in z["polygon"]["outer"]]
    # quick bbox reject
    zx0, zy0, zx1, zy1 = bbox_of(outer)
    if zx0 - BUFFER > xmax or zx1 + BUFFER < xmin or zy0 - BUFFER > ymax or zy1 + BUFFER < ymin:
        return False
    # tile corners inside polygon / polygon vertices inside tile
    for p in ((xmin, ymin), (xmax, ymin), (xmax, ymax), (xmin, ymax)):
        if point_in_poly(p[0], p[1], z["polygon"]):
            return True
    for p in outer:
        if xmin <= p[0] <= xmax and ymin <= p[1] <= ymax:
            return True
    rect = [(xmin, ymin), (xmax, ymin), (xmax, ymax), (xmin, ymax)]
    for i in range(len(rect)):
        a, b = rect[i], rect[(i + 1) % 4]
        for j in range(len(outer)):
            c, d = outer[j], outer[(j + 1) % len(outer)]
            if orient(a, b, c) * orient(a, b, d) < 0 and orient(c, d, a) * orient(c, d, b) < 0:
                return True
    # buffer distance
    if dist_ring_ring(rect, outer) <= BUFFER:
        return True
    return False


def build_tiles(zones):
    tiles = set()
    for z in zones:
        x0, y0, x1, y1 = zone_bbox(z)
        for ix in range(math.floor((x0 - BUFFER) / TILE_SIZE), math.floor((x1 + BUFFER) / TILE_SIZE) + 1):
            for iy in range(math.floor((y0 - BUFFER) / TILE_SIZE), math.floor((y1 + BUFFER) / TILE_SIZE) + 1):
                if tile_maybe_within(z, ix, iy):
                    tiles.add((ix, iy))
    if not tiles:
        raise RuntimeError("no tiles selected")
    return tiles


def tile_components(tiles):
    """Connected components of the 4-neighbour tile graph."""
    remaining = set(tiles)
    comps = []
    while remaining:
        seed = next(iter(remaining))
        stack = [seed]
        remaining.discard(seed)
        comp = [seed]
        while stack:
            ix, iy = stack.pop()
            for nb in ((ix + 1, iy), (ix - 1, iy), (ix, iy + 1), (ix, iy - 1)):
                if nb in remaining:
                    remaining.discard(nb)
                    stack.append(nb)
                    comp.append(nb)
        xs = [p[0] for p in comp]
        ys = [p[1] for p in comp]
        comps.append(
            (
                min(xs) * TILE_SIZE,
                min(ys) * TILE_SIZE,
                (max(xs) + 1) * TILE_SIZE,
                (max(ys) + 1) * TILE_SIZE,
            )
        )
    return comps


def zone_dist_to_road(ring, zone_ring):
    return dist_ring_ring(ring, zone_ring)


# ---------------------------------------------------------------------------
# Road names
# ---------------------------------------------------------------------------

THAI_DIGITS = str.maketrans("๐๑๒๓๔๕๖๗๘๙", "0123456789")

ROAD_WORDS = [
    ("ซอยสุขุมวิท", "Sukhumvit Soi"),
    ("ถนนสุขุมวิท", "Sukhumvit Road"),
    ("สุขุมวิท", "Sukhumvit"),
    ("ซอยสายน้ำทิพย์", "Soi Sai Nam Thip"),
    ("สายน้ำทิพย์", "Sai Nam Thip"),
    ("ซอยอารีย์", "Soi Ari"),
    ("อารีย์", "Ari"),
    ("ถนนพระรามที่ 4", "Rama IV Road"),
    ("ถนนพระราม 4", "Rama IV Road"),
    ("พระรามที่ 4", "Rama IV"),
    ("พระราม 4", "Rama IV"),
    ("ถนนเพชรบุรี", "Phetchaburi Road"),
    ("เพชรบุรี", "Phetchaburi"),
    ("ถนนรัชดาภิเษก", "Ratchadaphisek Road"),
    ("รัชดาภิเษก", "Ratchadaphisek"),
    ("ถนนสาทร", "Sathon Road"),
    ("สาทร", "Sathon"),
    ("ถนนสีลม", "Silom Road"),
    ("สีลม", "Silom"),
    ("ถนนวิทยุ", "Witthayu Road"),
    ("วิทยุ", "Witthayu"),
    ("ถนนเอกมัย", "Ekkamai Road"),
    ("เอกมัย", "Ekkamai"),
    ("ถนนทองหล่อ", "Thong Lo Road"),
    ("ทองหล่อ", "Thong Lo"),
    ("ถนนอโศก", "Asok Road"),
    ("อโศก", "Asok"),
    ("ถนนนานา", "Nana Road"),
    ("นานา", "Nana"),
    ("ถนนอ่อนนุช", "On Nut Road"),
    ("อ่อนนุช", "On Nut"),
    ("ถนนบางนา", "Bang Na Road"),
    ("บางนา", "Bang Na"),
    ("ถนนดินสอ", "Dinso Road"),
    ("ดินสอ", "Dinso"),
    ("ถนนราชดำเนิน", "Ratchadamnoen Road"),
    ("ราชดำเนิน", "Ratchadamnoen"),
    ("ถนนเจริญราษฎร์", "Charoen Rat Road"),
    ("เจริญราษฎร์", "Charoen Rat"),
    ("ถนนจรัญสนิทวงศ์", "Charansanitwong Road"),
    ("จรัญสนิทวงศ์", "Charansanitwong"),
    ("ถนนลาดพร้าว", "Lat Phrao Road"),
    ("ลาดพร้าว", "Lat Phrao"),
    ("ถนนพหลโยธิน", "Phahonyothin Road"),
    ("พหลโยธิน", "Phahonyothin"),
    ("ถนนวิภาวดี", "Vibhavadi Road"),
    ("วิภาวดี", "Vibhavadi"),
    ("ถนนรามอินทรา", "Ram Inthra Road"),
    ("รามอินทรา", "Ram Inthra"),
    ("ถนนศรีนครินทร์", "Srinagarindra Road"),
    ("ศรีนครินทร์", "Srinagarindra"),
    ("ถนนเทพารักษ์", "Thepharak Road"),
    ("เทพารักษ์", "Thepharak"),
    ("ถนนสุขสวัสดิ์", "Suksawat Road"),
    ("สุขสวัสดิ์", "Suksawat"),
    ("ถนนบางขุนเทียน", "Bang Khun Thian Road"),
    ("บางขุนเทียน", "Bang Khun Thian"),
    ("ถนนบางบอน", "Bang Bon Road"),
    ("บางบอน", "Bang Bon"),
    ("ถนนหนองแขม", "Nong Khaem Road"),
    ("หนองแขม", "Nong Khaem"),
    ("ถนนท่าข้าม", "Tha Kham Road"),
    ("ท่าข้าม", "Tha Kham"),
    ("ถนนบางแค", "Bang Khae Road"),
    ("บางแค", "Bang Khae"),
    ("ถนนภาษีเจริญ", "Phasi Charoen Road"),
    ("ภาษีเจริญ", "Phasi Charoen"),
    ("ถนนจอมทอง", "Chom Thong Road"),
    ("จอมทอง", "Chom Thong"),
    ("ถนนราษฎร์บูรณะ", "Rat Burana Road"),
    ("ราษฎร์บูรณะ", "Rat Burana"),
    ("ถนนทุ่งครุ", "Thung Khru Road"),
    ("ทุ่งครุ", "Thung Khru"),
    ("ถนนยานนาวา", "Yan Nawa Road"),
    ("ยานนาวา", "Yan Nawa"),
    ("ถนนบางคอแหลม", "Bang Kho Laem Road"),
    ("บางคอแหลม", "Bang Kho Laem"),
    ("ถนนพระรามที่ 3", "Rama III Road"),
    ("พระรามที่ 3", "Rama III"),
    ("ถนนพระรามที่ 2", "Rama II Road"),
    ("พระรามที่ 2", "Rama II"),
    ("ถนนพระราม 9", "Rama IX Road"),
    ("พระราม 9", "Rama IX"),
    ("ถนนเพลินจิต", "Ploenchit Road"),
    ("เพลินจิต", "Ploenchit"),
    ("ถนนชิดลม", "Chit Lom Road"),
    ("ชิดลม", "Chit Lom"),
    ("ถนนพญาไท", "Phaya Thai Road"),
    ("พญาไท", "Phaya Thai"),
    ("ถนนราชเทวี", "Ratchathewi Road"),
    ("ราชเทวี", "Ratchathewi"),
    ("ถนนดินแดง", "Din Daeng Road"),
    ("ดินแดง", "Din Daeng"),
    ("ถนนห้วยขวาง", "Huai Khwang Road"),
    ("ห้วยขวาง", "Huai Khwang"),
    ("ถนนพระรามที่ 6", "Rama VI Road"),
    ("ถนนอังรีดูนังต์", "Henri Dunant Road"),
    ("อังรีดูนังต์", "Henri Dunant"),
    ("ถนนวิทยุ", "Witthayu Road"),
    ("ถนนสาธร", "Sathon Road"),
    ("ถนนนราธิวาส", "Narathiwat Road"),
    ("นราธิวาส", "Narathiwat"),
    ("ถนนสุนทรโกษา", "Sunthon Kosa Road"),
    ("สุนทรโกษา", "Sunthon Kosa"),
    ("ถนนรัชดาภิเษก", "Ratchadaphisek Road"),
    ("ถนนอาจณรงค์", "At Narong Road"),
    ("อาจณรงค์", "At Narong"),
    ("ถนนพระรามที่ 1", "Rama I Road"),
    ("พระรามที่ 1", "Rama I"),
    ("ถนนพหลโยธิน", "Phahonyothin Road"),
    ("ถนนวิสุทธิกษัตริย์", "Wisut Kasat Road"),
    ("วิสุทธิกษัตริย์", "Wisut Kasat"),
    ("ถนนราชสีมา", "Ratchasima Road"),
    ("ราชสีมา", "Ratchasima"),
    ("ถนนศรีอยุธยา", "Si Ayutthaya Road"),
    ("ศรีอยุธยา", "Si Ayutthaya"),
    ("ถนนลูกหลวง", "Luk Luang Road"),
    ("ลูกหลวง", "Luk Luang"),
    ("ถนนหลานหลวง", "Lan Luang Road"),
    ("หลานหลวง", "Lan Luang"),
    ("ถนนจักรพรรดิพงษ์", "Chakkraphat Phong Road"),
    ("จักรพรรดิพงษ์", "Chakkraphat Phong"),
    ("ถนนบำรุงเมือง", "Bamrung Mueang Road"),
    ("บำรุงเมือง", "Bamrung Mueang"),
    ("ถนนเฟื่องนคร", "Fueang Nakhon Road"),
    ("เฟื่องนคร", "Fueang Nakhon"),
    ("ถนนตะนาว", "Tanao Road"),
    ("ตะนาว", "Tanao"),
    ("ถนนข้าวสาร", "Khao San Road"),
    ("ข้าวสาร", "Khao San"),
    ("ถนนดินสอ", "Dinso Road"),
]
ROAD_WORDS.sort(key=lambda p: len(p[0]), reverse=True)


def romanise(name_th: str | None) -> str:
    if not name_th:
        return "unnamed road"
    s = name_th.translate(THAI_DIGITS).strip()
    for th, en in ROAD_WORDS:
        s = s.replace(th, en)
    s = s.replace("ถนน", "Road ").replace("ซอย", "Soi ")
    s = s.replace("(", " (").replace(")", ")")
    s = re.sub(r"\s+", " ", s).strip()
    # If transliteration failed for the significant words, the Thai original
    # is still a valid label (and always available as nameTh).
    if re.search(r"[ก-๙]", s):
        return name_th
    return s


# ---------------------------------------------------------------------------
# Road width measurement from road-area polygons
# ---------------------------------------------------------------------------


class RoadBoundaryIndex:
    """Spatial index of road-area boundary edges for fast perpendicular widths.

    The CPUD road-area layer has a handful of enormous multipolygons (up to ~1 M
    vertices), so testing whole polygons per sample is hopeless.  Edges are
    bucketed into 10 m cells; a ray walks only the cells it crosses and tests the
    edges there.  Width is the distance between the nearest crossing on each side
    of the centreline: the local corridor, not an intersection diagonal.
    """

    def __init__(self, polys, cell: float = 10.0):
        self.cell = cell
        self.grid: dict[tuple[int, int], list[int]] = {}
        self.edges: list[tuple[float, float, float, float]] = []
        for poly in polys:
            for ring in [poly["outer"]] + poly.get("holes", []):
                n = len(ring)
                for i in range(n):
                    a = ring[i]
                    b = ring[(i + 1) % n]
                    self._add_edge(a, b)

    def _add_edge(self, a, b):
        idx = len(self.edges)
        self.edges.append((a[0], a[1], b[0], b[1]))
        cell = self.cell
        x0, x1 = (a[0], b[0]) if a[0] <= b[0] else (b[0], a[0])
        y0, y1 = (a[1], b[1]) if a[1] <= b[1] else (b[1], a[1])
        for ix in range(math.floor(x0 / cell), math.floor(x1 / cell) + 1):
            for iy in range(math.floor(y0 / cell), math.floor(y1 / cell) + 1):
                self.grid.setdefault((ix, iy), []).append(idx)

    def width_at(self, px: float, py: float, nx: float, ny: float, max_len: float = 60.0) -> float | None:
        cell = self.cell
        ts: list[float] = []
        for sign in (1.0, -1.0):
            seen: set[int] = set()
            x, y = px, py
            ddx, ddy = nx * sign, ny * sign
            ix, iy = math.floor(x / cell), math.floor(y / cell)
            travelled = 0.0
            while travelled <= max_len:
                for ei in self.grid.get((ix, iy), ()):  # type: ignore[arg-type]
                    if ei in seen:
                        continue
                    seen.add(ei)
                    ax, ay, bx, by = self.edges[ei]
                    ex, ey = bx - ax, by - ay
                    den = nx * ey - ny * ex
                    if abs(den) < 1e-12:
                        continue
                    t = ((ax - px) * ey - (ay - py) * ex) / den
                    u = ((ax - px) * ny - (ay - py) * nx) / den
                    if -1e-9 <= u <= 1 + 1e-9 and abs(t) <= max_len + 1e-6:
                        if (t > 1e-6) if sign > 0 else (t < -1e-6):
                            ts.append(t)
                if ddx > 0:
                    tx = ((ix + 1) * cell - x) / ddx
                elif ddx < 0:
                    tx = (ix * cell - x) / ddx
                else:
                    tx = math.inf
                if ddy > 0:
                    ty = ((iy + 1) * cell - y) / ddy
                elif ddy < 0:
                    ty = (iy * cell - y) / ddy
                else:
                    ty = math.inf
                step = min(tx, ty)
                if not math.isfinite(step) or step <= 0:
                    break
                x += ddx * (step + 1e-7)
                y += ddy * (step + 1e-7)
                travelled += step
                ix, iy = math.floor(x / cell), math.floor(y / cell)
        pos = [t for t in ts if t > 0]
        neg = [t for t in ts if t < 0]
        if not pos or not neg:
            return None
        width = min(pos) - max(neg)
        return width if 1.5 < width < 90 else None


def measure_road_width(road_pts, edge_index: "RoadBoundaryIndex", fallback: float | None) -> float | None:
    """Median road width from cross-sections along the interior of the centreline.

    Intersections are the enemy of a single perpendicular measurement: the line
    crosses the main road and reads its full diagonal as "flare".  We sample a
    bounded set of cross-sections spread along the middle of the centreline
    (away from junction ends), take the local corridor width at each, then take
    the median across the whole road and trim residual flare outliers around
    that median.  Narrow unnamed residential alleys are clamped to a sensible
    public-road range instead of collapsing to a sliver.
    """
    total = 0.0
    seg_lens = []
    for i in range(len(road_pts) - 1):
        seg = math.hypot(road_pts[i + 1][0] - road_pts[i][0], road_pts[i + 1][1] - road_pts[i][1])
        seg_lens.append(seg)
        total += seg
    if total <= 0:
        return fallback

    # Sample 12–88% of the centreline: the first/last 12% sits in junction
    # flares.  Cap the count so a 160-point arterial stays cheap; 28 sections
    # is plenty for a median.
    n = max(3, min(28, int(total / 12.0) + 3))
    samples = []
    acc = 0.0
    t_at = [total * (0.12 + 0.76 * (k + 0.5) / n) for k in range(n)]
    ti = 0
    for i, seg in enumerate(seg_lens):
        while ti < n and t_at[ti] <= acc + seg:
            if seg > 0:
                ux, uy = (road_pts[i + 1][0] - road_pts[i][0]) / seg, (road_pts[i + 1][1] - road_pts[i][1]) / seg
                samples.append((road_pts[i][0] + ux * (t_at[ti] - acc), road_pts[i][1] + uy * (t_at[ti] - acc), -uy, ux))
            ti += 1
        acc += seg
    if not samples:
        return fallback

    widths = []
    for px, py, nx, ny in samples:
        w = edge_index.width_at(px, py, nx, ny)
        if w is not None:
            widths.append(w)
    if not widths:
        return fallback

    widths.sort()
    median = widths[len(widths) // 2]
    # Drop intersection flares that survived the local-corridor measurement,
    # then re-measure.  A genuine road cannot be more than ~1.8× its median.
    trimmed = [w for w in widths if 0.5 * median <= w <= 1.8 * median] or widths
    median = trimmed[len(trimmed) // 2]
    # Sanity bounds: a public soi is at least 2 m and a measured ROW beyond
    # 60 m is an intersection artefact, not a road.
    return max(2.0, min(40.0, median))


# ---------------------------------------------------------------------------
# OSM (Geofabrik Thailand extract, parsed locally with pyosmium)
# ---------------------------------------------------------------------------

THAI_RE = re.compile(r"[\u0e00-\u0e7f]")


def y10_lonlat_bbox() -> tuple[float, float, float, float]:
    """Union bounding box of all Y.10 sub-zones plus the 300 m buffer, in WGS84."""
    src = CACHED_GIS / "y10_zones_2556.geojson"
    with src.open("r", encoding="utf-8") as fh:
        fj = json.load(fh)
    xs: list[float] = []
    ys: list[float] = []

    def walk(c):
        if isinstance(c[0], (int, float)):
            xs.append(float(c[0]))
            ys.append(float(c[1]))
        else:
            for q in c:
                walk(q)

    for feat in fj["features"]:
        geom = feat.get("geometry")
        if geom and geom.get("coordinates"):
            walk(geom["coordinates"])
    if not xs:
        raise RuntimeError("no Y.10 zone coordinates for the OSM bbox")
    cy = (min(ys) + max(ys)) / 2
    pad_ns = BUFFER / 110574.0
    pad_ew = BUFFER / (111320.0 * math.cos(math.radians(cy)))
    return (min(xs) - pad_ew, min(ys) - pad_ns, max(xs) + pad_ew, max(ys) + pad_ns)


def find_uv() -> str | None:
    uv = shutil.which("uv")
    if uv:
        return uv
    local = Path.home() / ".local" / "bin" / "uv"
    return str(local) if local.exists() else None


def download_osm_pbf() -> None:
    """Fetch the Geofabrik Thailand extract once, atomically, with curl if present."""
    CACHE.mkdir(parents=True, exist_ok=True)
    part = OSM_PBF.with_name(OSM_PBF.name + ".part")
    if part.exists():
        part.unlink()
    print(f"  downloading {GEOFABRIK_PBF_URL}")
    curl = shutil.which("curl")
    if curl:
        subprocess.run(
            [curl, "-fL", "--retry", "3", "--connect-timeout", "30", "-o", str(part), GEOFABRIK_PBF_URL],
            check=True,
        )
    else:  # pragma: no cover - curl is present in the bake environment
        urllib.request.urlretrieve(GEOFABRIK_PBF_URL, part)
    if part.stat().st_size < 100_000_000:
        raise RuntimeError(f"OSM PBF download looks truncated ({part.stat().st_size} bytes)")
    os.replace(part, OSM_PBF)


def ensure_osm_extract(refresh: bool = False) -> dict:
    """Return the cached pyosmium extract, building it from the PBF when needed."""
    if OSM_EXTRACT.exists() and not refresh:
        with OSM_EXTRACT.open("r", encoding="utf-8") as fh:
            return json.load(fh)
    if not OSM_PBF.exists() or OSM_PBF.stat().st_size < 100_000_000:
        download_osm_pbf()
    uv = find_uv()
    if not uv:
        raise RuntimeError("uv not found: cannot run the pyosmium extractor")
    w, s, e, n = y10_lonlat_bbox()
    cmd = [
        uv, "run", "--with", "osmium", "python3", str(OSM_EXTRACTOR),
        "--pbf", str(OSM_PBF), "--out", str(OSM_EXTRACT),
        "--bbox", f"{w:.6f}", f"{s:.6f}", f"{e:.6f}", f"{n:.6f}",
    ]
    print(f"  pyosmium extract: {OSM_PBF.name} → {OSM_EXTRACT.name}")
    subprocess.run(cmd, check=True)
    with OSM_EXTRACT.open("r", encoding="utf-8") as fh:
        return json.load(fh)


def best_covering_building(ring, building_grid, cell=50):
    """Best OSM building covering `ring`: (record, covered fraction)."""
    x0, y0, x1, y1 = bbox_of(ring)
    cands = []
    seen = set()
    for ix in range(math.floor(x0 / cell), math.floor(x1 / cell) + 1):
        for iy in range(math.floor(y0 / cell), math.floor(y1 / cell) + 1):
            for b in building_grid.get((ix, iy), []):
                if id(b) in seen:
                    continue
                seen.add(id(b))
                cands.append(b)
    if not cands:
        return None, 0.0
    pts = []
    for ix in range(5):
        for iy in range(5):
            px = x0 + (ix + 0.5) / 5 * (x1 - x0)
            py = y0 + (iy + 0.5) / 5 * (y1 - y0)
            if point_in_ring(px, py, ring):
                pts.append((px, py))
    if not pts:
        return None, 0.0
    best = None
    best_frac = 0.0
    for b in cands:
        cov = sum(1 for p in pts if point_in_ring(p[0], p[1], b["footprint"]))
        frac = cov / len(pts)
        if frac > best_frac:
            best = b
            best_frac = frac
    return best, best_frac


def osm_building_gapfill(zones, bma_buildings, tiles, refresh=False):
    """Add post-survey OSM buildings and backfill missing BMA heights.

    Returns (osm_buildings, bma_heights_backfilled, osm_roads).
    """
    data = ensure_osm_extract(refresh)
    bma_grid = make_building_grid(bma_buildings)
    out = []
    seen = set()
    index = []
    for el in data.get("buildings", []):
        tags = el.get("tags") or {}
        h_raw = parse_height(tags.get("height"))
        levels = parse_height(tags.get("building:levels"))
        estimated = True
        if h_raw is not None and h_raw > 0:
            h = h_raw
            estimated = False
        elif levels is not None and levels > 0:
            h = levels * 3.2
        else:
            h = 6.0
        known_height = (h_raw is not None and h_raw > 0) or (levels is not None and levels > 0)
        rings = el.get("rings") or []
        for ri, ring_ll in enumerate(rings):
            ring = [(r1(x), r1(y)) for x, y in (world(lon, lat) for lon, lat in ring_ll)]
            ring = clean_ring(ring, ccw=True)
            if not ring:
                continue
            cx, cy = ring_centroid(ring)
            if (math.floor(cx / TILE_SIZE), math.floor(cy / TILE_SIZE)) not in tiles:
                continue
            key = el.get("id") or f"osm-{ri}"
            if len(rings) > 1:
                key = f"{key}-{ri}"
            if key in seen:
                continue
            seen.add(key)
            overlap = overlaps_existing(ring, bma_grid)
            if known_height:
                index.append(
                    {"footprint": ring, "height": h, "levels": levels, "estimated": estimated}
                )
            if overlap > 0.30:
                continue  # already represented in the official BMA survey
            rec = {
                "id": key,
                "footprint": [[x, y] for x, y in ring],
                "height": r1(h),
                "source": "osm",
                "estimated": estimated,
            }
            if levels is not None and levels > 0:
                rec["storeys"] = int(levels)
            name = tags.get("name") or tags.get("name:en") or tags.get("name:th")
            if name:
                rec["name"] = name
            out.append(rec)

    backfilled = 0
    if index:
        osm_grid = make_building_grid(index)
        for b in bma_buildings:
            # Only fill a genuine gap: no official height and no storey count.
            if not b.get("estimated") or "storeys" in b:
                continue
            ring = [(p[0], p[1]) for p in b["footprint"]]
            cand, frac = best_covering_building(ring, osm_grid)
            if cand is None or frac < 0.5:
                continue
            b["height"] = r1(cand["height"])
            b["estimated"] = bool(cand["estimated"])
            if cand["levels"] is not None and cand["levels"] > 0:
                b["storeys"] = int(cand["levels"])
            backfilled += 1
    return out, backfilled, data.get("roads", [])


def _point_polyline_dist(p, line):
    best = float("inf")
    for i in range(len(line) - 1):
        best = min(best, dist_pt_seg(p[0], p[1], line[i][0], line[i][1], line[i + 1][0], line[i + 1][1]))
        if best == 0:
            break
    return best


def apply_osm_road_names(roads, osm_roads) -> int:
    """Backfill missing/Thai-only English names from OSM ``name:en``.

    Curated RTGS names (already English) are never overwritten.  An exact Thai
    name match is preferred; otherwise a nearby parallel OSM way supplies the
    English name only when its geometry really follows the baked centreline.
    """
    if not osm_roads:
        return 0
    name_map = {}
    spatial = []
    for way in osm_roads:
        tags = way.get("tags") or {}
        en = (tags.get("name:en") or "").strip()
        if not en:
            nm = (tags.get("name") or "").strip()
            en = nm if nm and not THAI_RE.search(nm) else ""
        if not en:
            continue
        coords = [(r1(x), r1(y)) for x, y in (world(lon, lat) for lon, lat in (way.get("coords") or []))]
        if len(coords) < 2:
            continue
        for key in (tags.get("name"), tags.get("name:th")):
            if key:
                name_map.setdefault(key.strip(), en)
        x0, y0, x1, y1 = bbox_of(coords)
        spatial.append((x0, y0, x1, y1, coords, en))
    if not name_map and not spatial:
        return 0

    cell = 100.0
    grid = defaultdict(list)
    for item in spatial:
        x0, y0, x1, y1 = item[:4]
        for ix in range(math.floor(x0 / cell), math.floor(x1 / cell) + 1):
            for iy in range(math.floor(y0 / cell), math.floor(y1 / cell) + 1):
                grid[(ix, iy)].append(item)

    def spatial_name(road):
        pts = [(p[0], p[1]) for p in road["centreline"]]
        if len(pts) < 2:
            return None
        # Sample the interior, not the junction ends.
        samples = []
        for frac in (0.2, 0.35, 0.5, 0.65, 0.8):
            target = frac * (len(pts) - 1)
            i = min(len(pts) - 2, int(target))
            t = target - i
            samples.append((pts[i][0] + t * (pts[i + 1][0] - pts[i][0]),
                            pts[i][1] + t * (pts[i + 1][1] - pts[i][1])))
        mi = max(0, min(len(pts) - 2, len(pts) // 2 - 1))
        rdir = (pts[mi + 1][0] - pts[mi][0], pts[mi + 1][1] - pts[mi][1])
        rlen = math.hypot(*rdir) or 1
        rdir = (rdir[0] / rlen, rdir[1] / rlen)
        road_len = sum(
            math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1])
            for i in range(len(pts) - 1)
        )
        limit = 8.0
        best = None
        best_score = float("inf")
        seen = set()
        for sx, sy in samples:
            ix, iy = math.floor(sx / cell), math.floor(sy / cell)
            for item in grid.get((ix, iy), []):
                if id(item) in seen:
                    continue
                seen.add(id(item))
                x0, y0, x1, y1, coords, en = item
                if sx < x0 - limit or sx > x1 + limit or sy < y0 - limit or sy > y1 + limit:
                    continue
                # The whole unnamed road must follow this OSM way: every sample
                # close, similar bearing, and comparable length.  A short nearby
                # soi must not name a long parallel road.
                clen = sum(
                    math.hypot(coords[j + 1][0] - coords[j][0], coords[j + 1][1] - coords[j][1])
                    for j in range(len(coords) - 1)
                )
                if clen < 0.45 * road_len:
                    continue
                worst = 0.0
                ok = True
                for px, py in samples:
                    bd = float("inf")
                    bdir = None
                    for j in range(len(coords) - 1):
                        d = dist_pt_seg(px, py, coords[j][0], coords[j][1], coords[j + 1][0], coords[j + 1][1])
                        if d < bd:
                            bd = d
                            ex, ey = coords[j + 1][0] - coords[j][0], coords[j + 1][1] - coords[j][1]
                            L = math.hypot(ex, ey) or 1
                            bdir = (ex / L, ey / L)
                    if bd > limit or bdir is None or abs(rdir[0] * bdir[0] + rdir[1] * bdir[1]) < 0.5:
                        ok = False
                        break
                    worst = max(worst, bd)
                if not ok:
                    continue
                if worst < best_score:
                    best_score = worst
                    best = en
        return best

    changed = 0
    for road in roads:
        name = road.get("name") or ""
        name_th = road.get("nameTh")
        if not (not name or name == "unnamed road" or THAI_RE.search(name)):
            continue  # curated/OSM English already; leave the override alone
        en = name_map.get((name_th or "").strip()) or name_map.get(name.strip())
        if not en and (not name or name == "unnamed road"):
            # Only a genuinely unnamed road may take a spatially matched name;
            # a Thai-only name with no exact OSM match is left in Thai.
            en = spatial_name(road)
        if not en:
            continue
        if not name_th and name and name != "unnamed road":
            road["nameTh"] = name
        road["name"] = en
        changed += 1
    return changed


# ---------------------------------------------------------------------------
# Main bake
# ---------------------------------------------------------------------------


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--osm", dest="osm", action="store_true", default=True, help="OSM gap-fill from the Geofabrik PBF (default: on)")
    ap.add_argument("--no-osm", dest="osm", action="store_false", help="skip the OSM gap-fill")
    ap.add_argument("--refresh", action="store_true", help="ignore HTTP cache")
    args = ap.parse_args()

    t0 = time.time()
    OUT.mkdir(parents=True, exist_ok=True)
    TILES.mkdir(parents=True, exist_ok=True)
    CACHE.mkdir(parents=True, exist_ok=True)

    print("• zones")
    zones = load_zones()
    tiles = build_tiles(zones)
    comps = tile_components(tiles)
    print(f"  {len(zones)} sub-zones, {len(tiles)} tiles, {len(comps)} fetch clusters")

    # ---- fetch context layers per cluster ---------------------------------
    print("• road areas / water / buildings / special areas / projects / stations")
    road_area_polys = []
    water_polys = []
    bma_buildings = []
    seen_area = set()
    seen_water = set()
    seen_bldg = set()

    def add_polys(geojson, target, seen):
        for feat in geojson.get("features", []):
            for rings in geom_polygons(feat.get("geometry")):
                key = (len(rings[0]), round(rings[0][0][0], 1), round(rings[0][0][1], 1))
                if key in seen:
                    continue
                seen.add(key)
                target.append(
                    {"outer": [[x, y] for x, y in rings[0]], "holes": [[[x, y] for x, y in h] for h in rings[1:]]}
                )

    for ci, bbox in enumerate(comps):
        name = f"comp{ci}_roadarea"
        try:
            gj = cached_layer(name, lambda b=bbox: arcgis_query("EXTERNAL/Basemap_2564_Public/MapServer", 15, b, out_fields="OBJECTID"), args.refresh)
            add_polys(gj, road_area_polys, seen_area)
        except Exception as exc:  # noqa: BLE001
            print(f"  ! road areas cluster {ci}: {exc}")

        name = f"comp{ci}_water"
        try:
            gj = cached_layer(name, lambda b=bbox: arcgis_query("EXTERNAL/Basemap_2564_Public/MapServer", 18, b, out_fields="OBJECTID"), args.refresh)
            add_polys(gj, water_polys, seen_water)
        except Exception as exc:  # noqa: BLE001
            print(f"  ! water cluster {ci}: {exc}")

        name = f"comp{ci}_bldg"
        try:
            gj = cached_layer(
                name,
                lambda b=bbox: arcgis_query(
                    "HID/BUILDING_2569/FeatureServer",
                    0,
                    b,
                    out_fields="OBJECTID,BLDG_ID,BL_HEIGHT,BL_NSTOREY,BL_NAME_T,BL_USE",
                    page=1000,
                ),
                args.refresh,
            )
            got = 0
            for feat in gj.get("features", []):
                props = feat.get("properties") or {}
                geom = feat.get("geometry")
                if not geom:
                    continue
                parts = geom_polygons(geom)
                if not parts:
                    continue
                rings = parts[0]
                outer = rings[0]
                cx, cy = ring_centroid(outer)
                ix, iy = math.floor(cx / TILE_SIZE), math.floor(cy / TILE_SIZE)
                if (ix, iy) not in tiles:
                    continue
                bldg_id = props.get("BLDG_ID")
                if bldg_id:
                    key = f"b:{bldg_id}"
                else:
                    key = "g:" + hashlib.md5(
                        json.dumps(outer, separators=(",", ":")).encode()
                    ).hexdigest()
                if key in seen_bldg:
                    continue
                seen_bldg.add(key)
                h = props.get("BL_HEIGHT")
                storeys = props.get("BL_NSTOREY")
                try:
                    h = float(h) if h is not None else 0.0
                except (TypeError, ValueError):
                    h = 0.0
                try:
                    storeys = int(float(storeys)) if storeys not in (None, "") else None
                except (TypeError, ValueError):
                    storeys = None
                estimated = not (h and h > 0)
                if estimated:
                    h = storeys * 3.2 if storeys else 6.0
                name_th = props.get("BL_NAME_T")
                rec = {
                    "id": f"bma-{bldg_id}" if bldg_id else f"bma-{key[2:10]}",
                    "footprint": [[x, y] for x, y in outer],
                    "height": r1(h),
                    "source": "bma",
                    "estimated": estimated,
                }
                if storeys:
                    rec["storeys"] = storeys
                if name_th:
                    rec["name"] = name_th
                bma_buildings.append(rec)
                got += 1
            print(f"  cluster {ci}: buildings +{got}")
        except Exception as exc:  # noqa: BLE001
            print(f"  ! buildings cluster {ci}: {exc}")

    # Fallback for the Sukhumvit cluster from the checked-in cache when the
    # live service is unreachable.
    if not bma_buildings:
        cache_path = CACHED_GIS / "buildings2569_sukhumvit_y10.geojson"
        if cache_path.exists():
            print("  · using cached Sukhumvit buildings fallback")
            with cache_path.open("r", encoding="utf-8") as fh:
                fj = json.load(fh)
            for feat in fj.get("features", []):
                parts = geom_polygons(feat.get("geometry"))
                if not parts:
                    continue
                outer = parts[0][0]
                cx, cy = ring_centroid(outer)
                if (math.floor(cx / TILE_SIZE), math.floor(cy / TILE_SIZE)) not in tiles:
                    continue
                key = "g:" + hashlib.md5(json.dumps(outer, separators=(",", ":")).encode()).hexdigest()
                if key in seen_bldg:
                    continue
                seen_bldg.add(key)
                props = feat.get("properties") or {}
                h = props.get("BL_HEIGHT") or 0
                try:
                    h = float(h)
                except (TypeError, ValueError):
                    h = 0.0
                storeys = props.get("BL_NSTOREY")
                try:
                    storeys = int(float(storeys)) if storeys not in (None, "", "NU") else None
                except (TypeError, ValueError):
                    storeys = None
                estimated = not h
                if estimated:
                    h = (storeys * 3.2) if storeys else 6.0
                rec = {
                    "id": f"bma-{key[2:10]}",
                    "footprint": [[x, y] for x, y in outer],
                    "height": r1(h),
                    "source": "bma",
                    "estimated": estimated,
                }
                if storeys:
                    rec["storeys"] = int(storeys)
                bma_buildings.append(rec)

    # ---- OSM gap-fill ------------------------------------------------------
    osm_status = "not requested"
    osm_buildings = []
    osm_roads = []
    osm_backfilled = 0
    if args.osm:
        print("• OSM gap-fill (Geofabrik Thailand PBF, pyosmium)")
        osm_status = "unavailable"
        try:
            osm_buildings, osm_backfilled, osm_roads = osm_building_gapfill(
                zones, bma_buildings, tiles, args.refresh
            )
            osm_status = f"complete (Geofabrik Thailand PBF, ODbL)"
            print(
                f"  OSM: {len(osm_buildings)} gap-fill buildings, "
                f"{osm_backfilled} BMA heights backfilled, {len(osm_roads)} named highways"
            )
        except Exception as exc:  # noqa: BLE001
            osm_status = f"unavailable ({exc})"
            print(f"  ! OSM: {osm_status}")

    # ---- roads -------------------------------------------------------------
    print("• roads")
    road_edge_index = RoadBoundaryIndex(road_area_polys)
    print(f"  {len(road_area_polys)} road-area polygons indexed ({len(road_edge_index.edges)} edges)")
    roads_raw = []
    for fname in ("roads_L0.geojson", "roads_L1.geojson", "roads_L2.geojson"):
        path = CACHED_GIS / fname
        if not path.exists():
            continue
        with path.open("r", encoding="utf-8") as fh:
            fj = json.load(fh)
        for feat in fj.get("features", []):
            roads_raw.append((fname, feat))

    zone_rings = [z["polygon"]["outer"] for z in zones]
    zone_boxes = [bbox_of([(x, y) for x, y in zr]) for zr in zone_rings]
    roads = []
    for fname, feat in roads_raw:
        props = feat.get("properties") or {}
        lines = geom_lines(feat.get("geometry"))
        for li, line in enumerate(lines):
            if len(roads) % 250 == 0 and len(roads):
                print(f"  roads processed {len(roads)}", flush=True)
            # keep roads within 300 m of any Y.10 sub-zone (bbox prefilter first)
            lx0, ly0, lx1, ly1 = bbox_of(line)
            cand = []
            for zr, zb in zip(zone_rings, zone_boxes):
                if lx1 < zb[0] - BUFFER or lx0 > zb[2] + BUFFER or ly1 < zb[1] - BUFFER or ly0 > zb[3] + BUFFER:
                    continue
                cand.append((zr, zb))
            if not cand:
                continue
            if min(
                dist_ring_ring(line, zr)
                if not (lx1 < zb[0] - BUFFER or lx0 > zb[2] + BUFFER or ly1 < zb[1] - BUFFER or ly0 > zb[3] + BUFFER)
                else BUFFER + 1
                for zr, zb in cand
            ) > BUFFER:
                continue
            name_th = props.get("ROAD_NAME")
            try:
                row = float(props.get("ROAD_WIDTH")) if props.get("ROAD_WIDTH") not in (None, "") else 0.0
            except (TypeError, ValueError):
                row = 0.0
            try:
                surface = float(props.get("SURFACE_WIDTH")) if props.get("SURFACE_WIDTH") not in (None, "") else None
            except (TypeError, ValueError):
                surface = None
            row_source = "official" if row > 0 else "measured"
            if row <= 0:
                row = measure_road_width(line, road_edge_index, None)
                if row is None:
                    pl = props.get("PAVEMENT_LEFT") or 0
                    pr = props.get("PAVEMENT_RIGHT") or 0
                    if surface:
                        try:
                            row = surface + float(pl) + float(pr)
                        except (TypeError, ValueError):
                            row = surface
                    else:
                        row = 6.0
                row_source = "measured"
            oid = props.get("OBJECTID", li)
            rid = f"r-{fname[6:8]}-{oid}-{li}"
            rec = {
                "id": rid,
                "name": romanise(name_th),
                "centreline": [[x, y] for x, y in line],
                "rowWidth": r1(row),
                "rowSource": row_source,
                "publicAccess": True,
                "continuity10m": "unknown",
                "_source": fname,
            }
            if name_th:
                rec["nameTh"] = name_th
            if surface:
                rec["surfaceWidth"] = r1(surface)
            roads.append(rec)

    # planned projects from the checked-in CPUD transport-projects layer
    projects = []
    proj_path = CACHED_GIS / "transport_projects_bbox.geojson"
    if proj_path.exists():
        with proj_path.open("r", encoding="utf-8") as fh:
            fj = json.load(fh)
        for feat in fj.get("features", []):
            props = feat.get("properties") or {}
            for rings in geom_polygons(feat.get("geometry")):
                code = str(props.get("TPP_NAME") or "").translate(THAI_DIGITS)
                if not code:
                    continue
                try:
                    width = float(props.get("TPP_WIDTH") or 0)
                except (TypeError, ValueError):
                    width = 0.0
                projects.append(
                    {
                        "code": code,
                        "width": width,
                        "poly": {"outer": [[x, y] for x, y in rings[0]], "holes": [[[x, y] for x, y in h] for h in rings[1:]]},
                    }
                )

    def project_for_road(road):
        pts = road["centreline"]
        best = None
        for pr in projects:
            if pr["width"] <= road["rowWidth"] + 0.4:
                continue
            px0, py0, px1, py1 = bbox_of([(x, y) for x, y in pr["poly"]["outer"]])
            rx0 = min(p[0] for p in pts)
            rx1 = max(p[0] for p in pts)
            ry0 = min(p[1] for p in pts)
            ry1 = max(p[1] for p in pts)
            if px1 < rx0 - 20 or px0 > rx1 + 20 or py1 < ry0 - 20 or py0 > ry1 + 20:
                continue
            inside = 0
            total = 0
            for i in range(0, max(1, len(pts) - 1), max(1, (len(pts) - 1) // 12)):
                a = pts[i]
                b = pts[min(i + 1, len(pts) - 1)]
                m = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
                total += 1
                if point_in_poly(m[0], m[1], pr["poly"]) or dist_pt_seg(
                    m[0], m[1], px0, py0, px1, py1
                ) < 12:
                    # distance to the polygon proper
                    if point_in_poly(m[0], m[1], pr["poly"]) or any(
                        dist_pt_seg(m[0], m[1], pr["poly"]["outer"][j][0], pr["poly"]["outer"][j][1],
                                    pr["poly"]["outer"][(j + 1) % len(pr["poly"]["outer"])][0],
                                    pr["poly"]["outer"][(j + 1) % len(pr["poly"]["outer"])][1]) < 10
                        for j in range(len(pr["poly"]["outer"]))
                    ):
                        inside += 1
            if total and inside / total >= 0.45:
                score = inside / total
                if best is None or score > best[0]:
                    best = (score, pr)
        if best:
            pr = best[1]
            road["planned"] = {"width": r1(pr["width"]), "projectCode": pr["code"], "clause": "plan-36-2"}
        return road

    for road in roads:
        project_for_road(road)

    # continuity (MR 33 ข้อ 2): ends matched against any segment, see continuity.py
    import continuity
    continuity.apply(roads)
    # English transliteration for Thai road names (see romanize.py; shares its
    # dictionary with src/data/roadNames.ts).
    import romanize
    romanize.apply(roads)
    # OSM name:en backfills what the curated RTGS table does not cover; it never
    # replaces an existing English/curated name.
    osm_names = apply_osm_road_names(roads, osm_roads) if osm_roads else 0
    if osm_names:
        print(f"  OSM: {osm_names} English road names backfilled")
    for road in roads:
        road.pop("_source", None)

    # ---- special areas / stations -----------------------------------------
    print("• special areas / stations")
    special_areas = []
    sa_path = CACHED_GIS / "special_areas_bbox.geojson"
    if sa_path.exists():
        with sa_path.open("r", encoding="utf-8") as fh:
            fj = json.load(fh)
        for feat in fj.get("features", []):
            props = feat.get("properties") or {}
            code = str(props.get("BD_CODE") or "")
            if not code:
                continue
            for rings in geom_polygons(feat.get("geometry")):
                outer = rings[0]
                ox0, oy0, ox1, oy1 = bbox_of(outer)
                if not any(
                    not (ox1 < zb[0] - BUFFER - 200 or ox0 > zb[2] + BUFFER + 200 or oy1 < zb[1] - BUFFER - 200 or oy0 > zb[3] + BUFFER + 200)
                    for zb in zone_boxes
                ):
                    continue
                kind, cap = special_kind(code, props)
                rec = {
                    "code": code,
                    "name": str(props.get("BD_SHORTNAME") or props.get("BD_SITE") or code),
                    "nameTh": str(props.get("BD_SHORTNAME") or ""),
                    "kind": kind,
                    "polygon": {"outer": [[x, y] for x, y in outer], "holes": [[[x, y] for x, y in h] for h in rings[1:]]},
                }
                if cap is not None:
                    rec["capM"] = cap
                gaz = props.get("BD_DETAIL")
                if gaz:
                    rec["gazette"] = str(gaz)
                special_areas.append(rec)

    stations = []
    st_path = CACHED_GIS / "rail_stations_bbox.geojson"
    if st_path.exists():
        with st_path.open("r", encoding="utf-8") as fh:
            fj = json.load(fh)
        for feat in fj.get("features", []):
            props = feat.get("properties") or {}
            pts = geom_points(feat.get("geometry"))
            if not pts:
                continue
            pos = pts[0]
            name_th = str(props.get("MS_NAME") or "").strip()
            route = str(props.get("MS_ROUTE") or "")
            stations.append(
                {
                    "id": f"st-{props.get('OBJECTID')}",
                    "name": romanise(name_th) if name_th else "unnamed station",
                    "line": station_line(route),
                    "pos": [r1(pos[0]), r1(pos[1])],
                }
            )

    # ---- tiles -------------------------------------------------------------
    print("• tiles")
    tile_buildings = defaultdict(list)
    for b in bma_buildings + osm_buildings:
        cx, cy = ring_centroid([(p[0], p[1]) for p in b["footprint"]])
        key = (math.floor(cx / TILE_SIZE), math.floor(cy / TILE_SIZE))
        if key in tiles:
            tile_buildings[key].append(b)

    tile_areas = defaultdict(list)
    for poly in road_area_polys:
        assign_poly_to_tiles(poly, tiles, tile_areas)
    tile_water = defaultdict(list)
    for poly in water_polys:
        assign_poly_to_tiles(poly, tiles, tile_water)

    for (ix, iy) in sorted(tiles):
        key = f"{ix}_{iy}"
        rec = {
            "key": key,
            "bbox": {
                "minX": r1(ix * TILE_SIZE),
                "minY": r1(iy * TILE_SIZE),
                "maxX": r1((ix + 1) * TILE_SIZE),
                "maxY": r1((iy + 1) * TILE_SIZE),
            },
            "buildings": sorted(tile_buildings.get((ix, iy), []), key=lambda b: b["id"]),
            "roadAreas": tile_areas.get((ix, iy), []),
            "water": tile_water.get((ix, iy), []),
        }
        write_json(TILES / f"{key}.json", rec, compact=True)

    # ---- zones / roads / special areas / stations / presets ---------------
    print("• writing top-level files")
    write_json(OUT / "zones.json", zones)
    # stable road order: id
    roads.sort(key=lambda r: r["id"])
    write_json(OUT / "roads.json", roads)
    special_areas.sort(key=lambda a: (a["code"], a["name"]))
    write_json(OUT / "special-areas.json", special_areas)
    stations.sort(key=lambda s: s["id"])
    write_json(OUT / "stations.json", stations)
    presets = build_presets(roads)
    write_json(OUT / "presets.json", presets)

    baked_at = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    sources = [
        {
            "name": "BMA CPUD land-use plan B.E. 2556 (Y.10 sub-zones)",
            "url": f"{CPUD}/GI_Platform/BMAGI_Planing/MapServer/1",
            "surveyed": "2556 plan (2013); layer snapshot 2026-12-04",
            "licence": "BMA CPUD public service (published for information only)",
        },
        {
            "name": "BMA CPUD road right-of-way (ROAD_BMA layers 0–2)",
            "url": f"{CPUD}/ROAD/ROAD_BMA/FeatureServer",
            "surveyed": "2026-12-04",
            "licence": "BMA CPUD public service",
        },
        {
            "name": "BMA CPUD Basemap 2564 public (road areas, water)",
            "url": f"{CPUD}/EXTERNAL/Basemap_2564_Public/MapServer",
            "surveyed": "2564 basemap (2021)",
            "licence": "BMA CPUD public service",
        },
        {
            "name": "BMA CPUD buildings B.E. 2569 (survey years 2564–2568)",
            "url": f"{CPUD}/HID/BUILDING_2569/FeatureServer/0",
            "surveyed": "2564–2568 (2021–2025)",
            "licence": "BMA CPUD public service",
        },
        {
            "name": "BMA CPUD special-area ordinances",
            "url": f"{CPUD}/GI_Platform/BMAGI_Planing/MapServer/2",
            "surveyed": "2026-12-04",
            "licence": "BMA CPUD public service",
        },
        {
            "name": "BMA CPUD 2556 transport projects (planned widenings)",
            "url": f"{CPUD}/GI_Platform/BMAGI_Planing/MapServer/4",
            "surveyed": "2556 plan (2013)",
            "licence": "BMA CPUD public service",
        },
        {
            "name": "BMA CPUD rail stations",
            "url": f"{CPUD}/GI_Platform/BMAGI_Thematic/MapServer/36",
            "surveyed": "2564 (2021)",
            "licence": "BMA CPUD public service",
        },
    ]
    if args.osm and osm_status.startswith("complete"):
        sources.append(
            {
                "name": "OpenStreetMap Thailand extract (Geofabrik) — building gap-fill and English road names",
                "url": GEOFABRIK_PBF_URL,
                "surveyed": baked_at,
                "licence": "© OpenStreetMap contributors, ODbL 1.0",
            }
        )
    manifest = {
        "version": "1",
        "bakedAt": baked_at,
        "origin": {"E": ORIGIN_E, "N": ORIGIN_N},
        "tileSize": TILE_SIZE,
        "tiles": sorted(f"{ix}_{iy}" for ix, iy in tiles),
        "sources": sources,
        "counts": {
            "zones": len(zones),
            "roads": len(roads),
            "buildingsBma": len(bma_buildings),
            "buildingsOsm": len(osm_buildings),
            "bmaHeightsBackfilled": osm_backfilled,
            "roadAreas": len(road_area_polys),
            "water": len(water_polys),
            "specialAreas": len(special_areas),
            "stations": len(stations),
            "tiles": len(tiles),
        },
        "osmGapFill": osm_status,
        "presets": [p["id"] for p in presets],
    }
    write_json(OUT / "manifest.json", manifest)

    # ---- size report -------------------------------------------------------
    total_raw = total_gz = 0
    by_file = []
    for p in sorted(OUT.rglob("*.json")):
        raw = p.read_bytes()
        gz = gzip.compress(raw, 9)
        total_raw += len(raw)
        total_gz += len(gz)
        if p.parent.name != "tiles":
            by_file.append((str(p.relative_to(OUT)), len(raw), len(gz)))
    print("\n  top-level files:")
    for name, raw, gz in by_file:
        print(f"    {name:28s} {raw/1024:9.1f} kB  gzip {gz/1024:8.1f} kB")
    print(f"  tiles: {len(tiles)} files")
    print(f"  TOTAL raw {total_raw/1024/1024:.2f} MB · gzip {total_gz/1024/1024:.2f} MB")
    print(f"  done in {time.time() - t0:.1f}s")


# ---------------------------------------------------------------------------
# Helpers used by main
# ---------------------------------------------------------------------------


def parse_height(v):
    if v is None:
        return None
    if isinstance(v, (int, float)):
        return float(v)
    s = str(v).strip().lower().replace("m", "").split(";")[0].replace(",", ".")
    m = re.search(r"\d+(?:\.\d+)?", s)
    return float(m.group(0)) if m else None


def make_building_grid(bma_buildings, cell=50):
    grid = defaultdict(list)
    for b in bma_buildings:
        x0, y0, x1, y1 = bbox_of([(p[0], p[1]) for p in b["footprint"]])
        for ix in range(math.floor(x0 / cell), math.floor(x1 / cell) + 1):
            for iy in range(math.floor(y0 / cell), math.floor(y1 / cell) + 1):
                grid[(ix, iy)].append(b)
    return grid


def overlaps_existing(ring, building_grid, cell=50) -> float:
    """Approximate fraction of `ring` covered by any BMA footprint."""
    x0, y0, x1, y1 = bbox_of(ring)
    cands = []
    seen = set()
    for ix in range(math.floor(x0 / cell), math.floor(x1 / cell) + 1):
        for iy in range(math.floor(y0 / cell), math.floor(y1 / cell) + 1):
            for b in building_grid.get((ix, iy), []):
                if id(b) in seen:
                    continue
                seen.add(id(b))
                cands.append(b)
    if not cands:
        return 0.0
    # deterministic 5×5 sample grid inside the OSM bbox; a point counts as
    # covered when it sits inside any candidate BMA footprint.
    covered = 0
    total = 0
    for ix in range(5):
        for iy in range(5):
            px = x0 + (ix + 0.5) / 5 * (x1 - x0)
            py = y0 + (iy + 0.5) / 5 * (y1 - y0)
            if not point_in_ring(px, py, ring):
                continue
            total += 1
            for b in cands:
                if point_in_ring(px, py, [(p[0], p[1]) for p in b["footprint"]]):
                    covered += 1
                    break
    return covered / total if total else 0.0


def special_kind(code: str, props: dict):
    prefix = code.split(".")[0]
    site = str(props.get("BD_SITE") or "")
    if code.startswith("2.1"):
        return "heightCap", 24 if "2" in site else 16
    if code.startswith("2.2"):
        return "heightCap", 20
    if code.startswith("3.1"):
        return "useBan", None
    if code.startswith("6.25"):
        return "roadsideStrip", None
    if code.startswith("7.1"):
        return "useBan", None
    if code.startswith("7.2"):
        return "info", None
    if code.startswith("2.8"):
        return "useBan", None
    return "info", None


def station_line(route: str) -> str:
    r = route or ""
    if "สีเขียว" in r:
        return "BTS Green Line"
    if "สีน้ำเงิน" in r:
        return "MRT Blue Line"
    if "สีม่วง" in r:
        return "MRT Purple Line"
    if "แอร์พอร์ต" in r or "สีแดง" in r:
        return "Airport Rail Link / SRT Red"
    if "สีเหลือง" in r:
        return "MRT Yellow Line"
    if "สีชมพู" in r:
        return "MRT Pink Line"
    return r.strip() or "rail"


def assign_poly_to_tiles(poly, tiles, target):
    outer = [(x, y) for x, y in poly["outer"]]
    x0, y0, x1, y1 = bbox_of(outer)
    for ix in range(math.floor(x0 / TILE_SIZE), math.floor(x1 / TILE_SIZE) + 1):
        for iy in range(math.floor(y0 / TILE_SIZE), math.floor(y1 / TILE_SIZE) + 1):
            if (ix, iy) not in tiles:
                continue
            tx0, ty0 = ix * TILE_SIZE, iy * TILE_SIZE
            tx1, ty1 = tx0 + TILE_SIZE, ty0 + TILE_SIZE
            clipped = clip_ring_to_rect(outer, tx0, ty0, tx1, ty1)
            clipped = clean_ring(clipped, ccw=True) if clipped else []
            if not clipped:
                continue
            holes = []
            for h in poly.get("holes", []):
                ch = clip_ring_to_rect(h, tx0, ty0, tx1, ty1)
                ch = clean_ring(ch, ccw=False) if ch else []
                if ch:
                    holes.append([[x, y] for x, y in ch])
            target[(ix, iy)].append({"outer": [[x, y] for x, y in clipped], "holes": holes})


def write_json(path: Path, obj, compact: bool = False):
    path.parent.mkdir(parents=True, exist_ok=True)
    text = json.dumps(obj, ensure_ascii=False, separators=(",", ":") if compact else None)
    path.write_text(text, encoding="utf-8")


# ---------------------------------------------------------------------------
# Presets (exact rings validated against the baked road right-of-way)
# ---------------------------------------------------------------------------

PRESET_RINGS = {
    "soi22": [
        # rear corners squared off (were 4 m chamfers): one clean handle per corner
        [1290.9, -2790.2], [1294.0, -2735.3], [1244.0, -2732.6], [1241.0, -2787.5],
    ],
    "narrow-soi": [
        [1174.0, -2845.8], [1176.3, -2807.9], [1142.4, -2805.9], [1140.1, -2843.8],
    ],
    "corner-l": [
        [1227.6, -2799.8], [1231.2, -2745.9], [1191.3, -2743.2],
        [1189.6, -2769.1], [1182.9, -2768.4], [1179.9, -2794.2],
    ],
    "soi26": [
        [1853.8, -2636.6], [1875.2, -2587.0], [1829.3, -2567.2], [1807.9, -2616.8],
    ],
}

PRESET_META = {
    "soi22": {
        "name": "Sukhumvit Soi 22 car park",
        "shows": "ROW 11 m: high-rise allowed; hotel > 80 rooms / office > 10,000 m² / commercial > 5,000 m² fail (road < 12 m, BTS > 500 m).",
    },
    "narrow-soi": {
        "name": "Narrow soi plot — Soi Sai Nam Thip 3",
        "shows": "5 m ROW: high-rise not allowed; the 'Under 23 m' envelope wins.",
    },
    "corner-l": {
        "name": "L-shaped corner plot — Soi 22 × Soi Sai Nam Thip 2",
        "shows": "Two frontages; by default each edge's height plane is measured from its own road (Ord. 49); the wider-road reading (MR 55 ข้อ 45–46) is a switch.",
    },
    "soi26": {
        "name": "Sukhumvit Soi 26 widening plot",
        "shows": "Planned widening ข54 (11.4 → 16 m): setbacks and height plane measured from the planned ROW line.",
    },
}


def build_presets(roads):
    # sanity: rings are CCW, valid, and clear of every current road ROW
    out = []
    for pid, ring in PRESET_RINGS.items():
        pts = [(r1(x), r1(y)) for x, y in ring]
        assert len(pts) >= 3
        assert pts[0] != pts[-1]
        assert ring_area(pts) > 0, f"{pid} is not CCW"
        for road in roads:
            hw = road["rowWidth"] / 2 - 0.15
            cl = [(p[0], p[1]) for p in road["centreline"]]
            if min(
                seg_seg_dist(pts[i], pts[(i + 1) % len(pts)], cl[j], cl[j + 1])
                for i in range(len(pts))
                for j in range(len(cl) - 1)
            ) < hw:
                raise AssertionError(f"preset {pid} overlaps {road['id']} ({road['name']})")
        cx, cy = ring_centroid(pts)
        meta = PRESET_META[pid]
        out.append(
            {
                "id": pid,
                "name": meta["name"],
                "shows": meta["shows"],
                "plot": [[x, y] for x, y in pts],
                "focus": [r1(cx), r1(cy)],
                "hypothetical": True,
            }
        )
    return out


if __name__ == "__main__":
    main()
