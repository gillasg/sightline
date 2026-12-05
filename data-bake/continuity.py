"""MR 33 ข้อ 2 road continuity (best effort, from the baked centrelines).

A road is 'yes' when either end reaches (within 20 m + half the other road's ROW)
any segment of a road with ROW >= 10 m — T-junctions meet mid-segment, not at
endpoints. 'no' when its ends reach roads but none is >= 10 m wide; 'unknown'
when no neighbour is found at either end.

    python3 data-bake/continuity.py      # re-apply to public/data/roads.json
"""
import json, math, pathlib


def _seg(p, a, b):
    dx, dy = b[0] - a[0], b[1] - a[1]
    L2 = dx * dx + dy * dy
    t = 0.0 if L2 == 0 else max(0.0, min(1.0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2))
    return math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy)


def _dist(p, line):
    return min(_seg(p, line[i], line[i + 1]) for i in range(len(line) - 1)) if len(line) > 1 else math.inf


def apply(roads):
    boxes = []
    for r in roads:
        xs = [q[0] for q in r["centreline"]]
        ys = [q[1] for q in r["centreline"]]
        boxes.append((min(xs), min(ys), max(xs), max(ys)))
    for i, road in enumerate(roads):
        pts = road["centreline"]
        touched = False
        verdict = None
        for e in (pts[0], pts[-1]):
            for j, other in enumerate(roads):
                if j == i or other.get("name") == road.get("name") and other["rowWidth"] == road["rowWidth"]:
                    continue
                reach = 20 + other["rowWidth"] / 2
                b = boxes[j]
                if e[0] < b[0] - reach or e[0] > b[2] + reach or e[1] < b[1] - reach or e[1] > b[3] + reach:
                    continue
                if _dist(e, other["centreline"]) < reach:
                    touched = True
                    if other["rowWidth"] >= 10:
                        verdict = "yes"
                        break
            if verdict:
                break
        road["continuity10m"] = verdict or ("no" if touched else "unknown")
    return roads


if __name__ == "__main__":
    P = pathlib.Path(__file__).resolve().parent.parent / "public" / "data" / "roads.json"
    roads = json.loads(P.read_text())
    before = {r["id"]: r.get("continuity10m") for r in roads}
    apply(roads)
    changed = sum(1 for r in roads if before[r["id"]] != r["continuity10m"])
    P.write_text(json.dumps(roads, ensure_ascii=False, separators=(",", ":")))
    from collections import Counter
    print("changed", changed, Counter(r["continuity10m"] for r in roads))
