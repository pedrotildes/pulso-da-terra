#!/usr/bin/env python3
"""Gera os ficheiros estáticos em data/ a partir de fontes públicas.

Uso:  python3 tools/build_static_data.py [plates|volcanoes|grid|all]

- data/plates.json     : fronteiras de placas (PB2002, Bird 2003) — segmentos + linhas por tipo
- data/volcanoes.json  : vulcões do Holocénico (Smithsonian GVP)
- data/grid.json       : grelha terra 6° + mar 10° + normais mensais de temperatura média
                         1991–2020 de temperatura máx./mín. (NASA POWER) nos pontos de terra
"""
import json
import os
import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data")

PLATES_STEPS = "https://raw.githubusercontent.com/fraxen/tectonicplates/master/GeoJSON/PB2002_steps.json"
PLATES_NAMES = "https://raw.githubusercontent.com/fraxen/tectonicplates/master/GeoJSON/PB2002_plates.json"
GVP = ("https://webservices.volcano.si.edu/geoserver/GVP-VOTW/ows?service=WFS&version=2.0.0"
       "&request=GetFeature&typeName=GVP-VOTW:Smithsonian_VOTW_Holocene_Volcanoes"
       "&outputFormat=application/json")
MARINE = "https://marine-api.open-meteo.com/v1/marine?latitude={la}&longitude={lo}&current=wave_height"
POWER = ("https://power.larc.nasa.gov/api/temporal/monthly/point?parameters=T2M"
         "&community=AG&longitude={lo}&latitude={la}&start=1991&end=2020&format=JSON")

CLASSES = ["SUB", "OCB", "CCB", "OSR", "CRB", "OTF", "CTF"]


def get_json(url, tries=4):
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "fenomenos-naturais-build/1.0"})
            with urllib.request.urlopen(req, timeout=120) as r:
                return json.load(r)
        except Exception as e:  # noqa: BLE001
            if i == tries - 1:
                raise
            time.sleep(2 + 3 * i)
            print("  retry", i + 1, str(e)[:80], file=sys.stderr)


def write(name, obj):
    path = os.path.join(DATA, name)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(obj, f, ensure_ascii=False, separators=(",", ":"))
    print("wrote", path, os.path.getsize(path), "bytes")


def build_plates():
    steps = get_json(PLATES_STEPS)["features"]
    names = {f["properties"]["Code"]: f["properties"]["PlateName"] for f in get_json(PLATES_NAMES)["features"]}
    bounds, bidx = [], {}
    segs = []
    lines = []  # (bound, cls, [coords])
    cur = None
    steps.sort(key=lambda f: f["properties"]["SEQNUM"])
    for f in steps:
        p = f["properties"]
        b = p["PLATEBOUND"]
        if b not in bidx:
            bidx[b] = len(bounds)
            bounds.append(b)
        cls = p["STEPCLASS"]
        a = [round(p["STARTLONG"], 3), round(p["STARTLAT"], 3)]
        z = [round(p["FINALLONG"], 3), round(p["FINALLAT"], 3)]
        vel = round(abs(p.get("VELOCITYLE") or 0), 1)
        segs.append([a[0], a[1], z[0], z[1], CLASSES.index(cls), vel, bidx[b]])
        crosses = abs(z[0] - a[0]) > 180
        if cur and cur["b"] == b and cur["cls"] == cls and cur["coords"][-1] == a and not crosses:
            cur["coords"].append(z)
        else:
            if crosses:
                cur = None
                continue
            cur = {"b": b, "cls": cls, "coords": [a, z]}
            lines.append(cur)
    feats = [{"type": "Feature", "properties": {"cls": l["cls"], "b": l["b"]},
              "geometry": {"type": "LineString", "coordinates": l["coords"]}} for l in lines]
    write("plates.json", {
        "source": "Bird, P. (2003) An updated digital model of plate boundaries (PB2002)",
        "classes": CLASSES, "bounds": bounds, "plateNames": names,
        "segments": segs, "lines": {"type": "FeatureCollection", "features": feats},
    })


def build_volcanoes():
    feats = get_json(GVP)["features"]
    out = []
    for f in feats:
        p = f["properties"]
        out.append([p["Volcano_Name"], p.get("Country") or "", round(p["Latitude"], 3), round(p["Longitude"], 3),
                    p.get("Primary_Volcano_Type") or "", p.get("Elevation"), p.get("Last_Eruption_Year"),
                    p.get("Tectonic_Setting") or "", p["Volcano_Number"]])
    write("volcanoes.json", {
        "source": "Global Volcanism Program, Smithsonian Institution — Volcanoes of the World",
        "fields": ["name", "country", "lat", "lon", "type", "elev", "lastEruption", "setting", "vnum"],
        "rows": out,
    })


LAND_110M = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_110m_land.geojson"


def point_in_ring(x, y, ring):
    inside = False
    j = len(ring) - 1
    for i in range(len(ring)):
        xi, yi = ring[i][0], ring[i][1]
        xj, yj = ring[j][0], ring[j][1]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi:
            inside = not inside
        j = i
    return inside


def is_land(lon, lat, polys):
    for poly in polys:
        if point_in_ring(lon, lat, poly[0]) and not any(point_in_ring(lon, lat, h) for h in poly[1:]):
            return True
    return False


def build_grid(land_step=6, ocean_step=10):
    land_geo = get_json(LAND_110M)
    polys = []
    for f in land_geo["features"]:
        g = f["geometry"]
        polys += [g["coordinates"]] if g["type"] == "Polygon" else g["coordinates"]
    land = [(la, lo) for la in range(-54, 75, land_step) for lo in range(-180, 180, land_step) if is_land(lo, la, polys)]
    ocean = [(la, lo) for la in range(-60, 75, ocean_step) for lo in range(-180, 180, ocean_step)
             if not is_land(lo, la, polys)]
    print("land", len(land), "ocean", len(ocean))

    cache_path = os.path.join(ROOT, "tools", ".power_cache_t2m.json")
    cache = json.load(open(cache_path)) if os.path.exists(cache_path) else {}

    def normals(p):
        key = "%s,%s" % p
        if key in cache:
            return cache[key]
        la, lo = p
        d = get_json(POWER.format(la=la, lo=lo), tries=6)
        par = d["properties"]["parameter"]
        coords = d["geometry"]["coordinates"]
        elev = coords[2] if len(coords) > 2 else None
        months = []
        for m in range(1, 13):
            vals = [v for kk, v in par["T2M"].items() if len(kk) == 6 and kk.endswith("%02d" % m) and v > -900]
            months.append(round(sum(vals) / len(vals), 1) if vals else None)
        row = [la, lo, None if elev is None else round(elev), months]
        cache[key] = row
        time.sleep(0.3)
        return row

    out = []
    try:
        with ThreadPoolExecutor(max_workers=2) as ex:
            for i, r in enumerate(ex.map(normals, land)):
                out.append(r)
                if i % 50 == 0:
                    print("  normals", i, "/", len(land), file=sys.stderr)
    finally:
        json.dump(cache, open(cache_path, "w"))
    out = [r for r in out if None not in r[3]]
    write("grid.json", {
        "source": "NASA POWER (MERRA-2) normais mensais 1991-2020; mascara terra Natural Earth 1:110m",
        "landStep": land_step, "oceanStep": ocean_step,
        "landFields": ["lat", "lon", "elev", "tmeanMonthly"],
        "land": out,
        "ocean": [[la, lo] for la, lo in ocean],
    })


if __name__ == "__main__":
    what = sys.argv[1] if len(sys.argv) > 1 else "all"
    os.makedirs(DATA, exist_ok=True)
    if what in ("plates", "all"):
        build_plates()
    if what in ("volcanoes", "all"):
        build_volcanoes()
    if what in ("grid", "all"):
        build_grid()
