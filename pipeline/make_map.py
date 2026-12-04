"""Turns the geoBoundaries district GeoJSON into small SVG paths for the app.

Source: https://www.geoboundaries.org/api/current/gbOpen/BGD/ADM2/ (simplified GeoJSON), CC BY 3.0 IGO.
Run: python pipeline/make_map.py <downloaded.geojson> frontend/public/maps/bd-districts.json
"""
import json
import math
import sys

src, out = sys.argv[1], sys.argv[2]
NAMES = {"Barisal": "barishal", "Bogra": "bogura", "Brahamanbaria": "brahmanbaria", "Chittagong": "chattogram", "Comilla": "cumilla",
         "Cox's Bazar": "coxsbazar", "Jessore": "jashore", "Maulvibazar": "moulvibazar", "Nawabganj": "chapainawabganj", "Netrakona": "netrokona"}
W = 400.0
TOL = 0.8  # px
MIN_AREA = 6.0  # px²: drops specks of islands too small to see or tap

d = json.load(open(src, encoding="utf-8"))
pts = [p for f in d["features"] for poly in (f["geometry"]["coordinates"] if f["geometry"]["type"] == "MultiPolygon" else [f["geometry"]["coordinates"]]) for ring in poly for p in ring]
lon0, lon1 = min(p[0] for p in pts), max(p[0] for p in pts)
lat0, lat1 = min(p[1] for p in pts), max(p[1] for p in pts)
k = math.cos(math.radians((lat0 + lat1) / 2))
s = W / ((lon1 - lon0) * k)
H = (lat1 - lat0) * s
proj = lambda p: ((p[0] - lon0) * k * s, (lat1 - p[1]) * s)


def dp(a, tol):
    if len(a) < 3:
        return a
    x0, y0 = a[0]; x1, y1 = a[-1]
    dx, dy = x1 - x0, y1 - y0
    L = math.hypot(dx, dy) or 1e-9
    best, idx = -1, 0
    for i in range(1, len(a) - 1):
        x, y = a[i]
        dist = abs(dy * x - dx * y + x1 * y0 - y1 * x0) / L if math.hypot(dx, dy) > 1e-9 else math.hypot(x - x0, y - y0)
        if dist > best:
            best, idx = dist, i
    if best <= tol:
        return [a[0], a[-1]]
    return dp(a[: idx + 1], tol)[:-1] + dp(a[idx:], tol)


def area(r):
    return abs(sum(r[i][0] * r[i - 1][1] - r[i - 1][0] * r[i][1] for i in range(len(r)))) / 2


res = []
for f in d["features"]:
    name = f["properties"]["shapeName"]
    key = NAMES.get(name, name.lower().replace(" ", "").replace("'", ""))
    polys = f["geometry"]["coordinates"] if f["geometry"]["type"] == "MultiPolygon" else [f["geometry"]["coordinates"]]
    parts, big, cx, cy = [], 0, 0, 0
    for poly in polys:
        for j, ring in enumerate(poly):
            r = [proj(p) for p in ring]
            a = area(r)
            if a < MIN_AREA:
                continue
            if j == 0 and a > big:
                big = a
                cx, cy = sum(p[0] for p in r) / len(r), sum(p[1] for p in r) / len(r)
            # split the closed ring in two halves so Douglas-Peucker keeps its shape
            m = len(r) // 2
            rr = dp(r[: m + 1], TOL)[:-1] + dp(r[m:], TOL)
            if len(rr) < 4:
                continue
            parts.append("M" + "L".join(f"{x:.1f},{y:.1f}" for x, y in rr[:-1]) + "Z")
    res.append({"key": key, "d": "".join(parts).replace(".0,", ",").replace(".0L", "L").replace(".0Z", "Z"), "x": round(cx, 1), "y": round(cy, 1)})

res.sort(key=lambda r: r["key"])
json.dump({"w": round(W), "h": round(H), "source": "geoBoundaries BGD ADM2 (BBS, OCHA ROAP), CC BY 3.0 IGO", "districts": res},
          open(out, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
print(len(res), round(H), sum(len(r["d"]) for r in res))
