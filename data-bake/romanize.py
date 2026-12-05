"""Post-process baked roads: English transliteration of Thai road names.

Reuses the same curated Thai → English dictionary as the frontend
(src/data/roadNames.json, consumed by src/data/roadNames.ts) so the two sides
never diverge. Only `name` fields that still contain Thai script are touched;
when a romanisation exists the English goes into `name` and the Thai is kept in
`nameTh`. Unknown base names are left alone (Thai is acceptable in the UI).

    python3 data-bake/romanize.py        # re-apply to public/data/roads.json
"""
from __future__ import annotations

import json
import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parents[1]
DICT_PATH = ROOT / "src" / "data" / "roadNames.json"
ROADS_PATH = ROOT / "public" / "data" / "roads.json"

THAI = re.compile(r"[\u0e00-\u0e7f]")
THAI_DIGITS = str.maketrans("๐๑๒๓๔๕๖๗๘๙", "0123456789")

ALIAS = re.compile(r"^(.*?)\(([^()]*)\)$")
BRANCH = re.compile(r"^(.*?)\s*แยก\s*(\d+(?:/\d+)?)$")
NUMBER = re.compile(r"^(.*?)\s*(\d+(?:/\d+)?)$")


def _normalize(s: str) -> str:
    s = s.translate(THAI_DIGITS)
    return re.sub(r"\s+", " ", s).strip()


def _romanize_body(body: str, table: dict) -> str | None:
    s = _normalize(body)
    if not s:
        return None
    m = NUMBER.match(s)
    base = _normalize(m.group(1)) if m else s
    en = table.get(base)
    if en is None:
        return None
    return f"{en} {m.group(2)}" if m else en


def romanize(name_th: str, table: dict) -> str | None:
    """Return the English name, or None when the base name is unknown."""
    s = _normalize(name_th)
    if not s:
        return None

    suffixes: list[tuple[str, str]] = []  # (kind, text) in strip order
    while True:
        m = ALIAS.match(s)
        if m:
            inner = romanize(m.group(2), table)
            if inner is None:
                return None
            inner = re.sub(r" Road$", "", inner)
            suffixes.append(("alias", inner))
            s = _normalize(m.group(1))
            continue
        m = BRANCH.match(s)
        if m:
            suffixes.append(("branch", f"Yaek {m.group(2)}"))
            s = _normalize(m.group(1))
            continue
        break

    if s.startswith("แยกซอย"):
        body = _romanize_body(s[len("แยกซอย"):], table)
        core = None if body is None else f"Yaek Soi {body}"
    elif s.startswith("ถนน"):
        body = _romanize_body(s[len("ถนน"):], table)
        core = None if body is None else f"{body} Road"
    elif s.startswith("ซอย"):
        body = _romanize_body(s[len("ซอย"):], table)
        core = None if body is None else f"Soi {body}"
    elif s.startswith("ตรอก"):
        body = _romanize_body(s[len("ตรอก"):], table)
        core = None if body is None else f"Trok {body}"
    elif s.startswith("แยก"):
        body = _romanize_body(s[len("แยก"):], table)
        core = None if body is None else f"Yaek {body}"
    else:
        core = _romanize_body(s, table)
    if core is None:
        return None

    for kind, text in reversed(suffixes):
        core += f" ({text})" if kind == "alias" else f" {text}"
    return core


def load_table() -> dict:
    return json.loads(DICT_PATH.read_text(encoding="utf-8"))


def apply(roads: list[dict], table: dict | None = None) -> list[dict]:
    """Romanise in place; returns the roads for convenience."""
    table = table if table is not None else load_table()
    for road in roads:
        name = road.get("name") or ""
        if not THAI.search(name):
            continue
        en = romanize(name, table)
        if en is None:
            continue
        road["nameTh"] = name  # keep the Thai alongside the English
        road["name"] = en
    return roads


if __name__ == "__main__":
    roads = json.loads(ROADS_PATH.read_text(encoding="utf-8"))
    before = sum(1 for r in roads if THAI.search(r.get("name") or ""))
    apply(roads)
    after = sum(1 for r in roads if THAI.search(r.get("name") or ""))
    ROADS_PATH.write_text(json.dumps(roads, ensure_ascii=False, separators=(",", ":")))
    print(f"romanized: {before} Thai names before, {after} Thai names after ({before - after} changed)")
