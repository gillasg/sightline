"""Post-bake: simplify special-area polygons (Douglas-Peucker, 1 m) and round to 0.1 m.
Special areas are planning overlays; 1 m is far below their legal precision.
    python3 data-bake/simplify.py
"""
import json, math, pathlib

TOL = 1.0
P = pathlib.Path(__file__).resolve().parent.parent / "public" / "data" / "special-areas.json"

def seg_dist(p, a, b):
    dx, dy = b[0] - a[0], b[1] - a[1]
    L2 = dx * dx + dy * dy
    if L2 == 0:
        return math.hypot(p[0] - a[0], p[1] - a[1])
    t = max(0.0, min(1.0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2))
    return math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy)

def rdp(pts, tol):
    if len(pts) < 3:
        return pts
    keep = [False] * len(pts)
    keep[0] = keep[-1] = True
    stack = [(0, len(pts) - 1)]
    while stack:
        i, j = stack.pop()
        best, bi = 0.0, -1
        for k in range(i + 1, j):
            d = seg_dist(pts[k], pts[i], pts[j])
            if d > best:
                best, bi = d, k
        if best > tol:
            keep[bi] = True
            stack += [(i, bi), (bi, j)]
    return [p for p, k in zip(pts, keep) if k]

def ring(r):
    # closed ring simplification: split at the farthest point from r[0]
    if len(r) < 8:
        return [[round(x, 1), round(y, 1)] for x, y in r]
    far = max(range(len(r)), key=lambda k: math.hypot(r[k][0] - r[0][0], r[k][1] - r[0][1]))
    a = rdp(r[: far + 1], TOL)
    b = rdp(r[far:] + [r[0]], TOL)
    out = a[:-1] + b[:-1]
    if len(out) < 3:
        out = r
    return [[round(x, 1), round(y, 1)] for x, y in out]

data = json.loads(P.read_text())
before = sum(len(a["polygon"]["outer"]) + sum(len(h) for h in a["polygon"].get("holes", [])) for a in data)
for a in data:
    a["polygon"]["outer"] = ring(a["polygon"]["outer"])
    a["polygon"]["holes"] = [ring(h) for h in a["polygon"].get("holes", []) if len(h) >= 3]
after = sum(len(a["polygon"]["outer"]) + sum(len(h) for h in a["polygon"]["holes"]) for a in data)
P.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")))
print(f"vertices {before} -> {after}; bytes {P.stat().st_size}")
