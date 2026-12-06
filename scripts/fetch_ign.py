#!/usr/bin/env python3
"""Récupère les données IGN (gratuites, sans clé, licence Etalab 2.0) de la zone test.
Sorties dans web/data/ : buildings.json, dem.f32 + dem.json, ortho.jpg
Usage : python3 scripts/fetch_ign.py [--force]
"""
import json, os, struct, subprocess, sys, urllib.parse

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "web", "data")
ZONE = json.load(open(os.path.join(ROOT, "zone.json")))
X0, Y0, X1, Y1 = ZONE["bbox_l93"]
DEM_RES, ORTHO_RES = ZONE["dem_res_m"], ZONE["ortho_res_m"]
FORCE = "--force" in sys.argv

def get(url, path):
    if os.path.exists(path) and not FORCE:
        print("déjà là :", os.path.relpath(path, ROOT)); return
    print("GET", url[:140])
    # curl plutôt qu'urllib : le Python du Mac bute sur la chaîne de certificats (proxy local)
    subprocess.run(["curl", "-sSf", "--max-time", "180", "-A", "isometric-biarritz/0.1", "-o", path, url], check=True)

def wms(base, layer, fmt, w, h, path):
    q = dict(SERVICE="WMS", VERSION="1.3.0", REQUEST="GetMap", LAYERS=layer, STYLES="",
             CRS="EPSG:2154", BBOX=f"{X0},{Y0},{X1},{Y1}", WIDTH=w, HEIGHT=h, FORMAT=fmt)
    get(base + "?" + urllib.parse.urlencode(q), path)

os.makedirs(OUT, exist_ok=True)
raw = os.path.join(ROOT, "data-raw"); os.makedirs(raw, exist_ok=True)

# 1. Bâtiments BD TOPO
q = dict(SERVICE="WFS", VERSION="2.0.0", REQUEST="GetFeature", TYPENAMES="BDTOPO_V3:batiment",
         BBOX=f"{X0},{Y0},{X1},{Y1},urn:ogc:def:crs:EPSG::2154", SRSNAME="EPSG:2154",
         OUTPUTFORMAT="application/json", COUNT=10000,
         PROPERTYNAME="nature,usage_1,hauteur,altitude_minimale_sol,altitude_minimale_toit,altitude_maximale_toit,nombre_d_etages,construction_legere,geometrie")
get("https://data.geopf.fr/wfs/ows?" + urllib.parse.urlencode(q), os.path.join(raw, "batiment.geojson"))

# 2. MNT RGE ALTI (float32 brut)
dw, dh = int((X1 - X0) / DEM_RES), int((Y1 - Y0) / DEM_RES)
wms("https://data.geopf.fr/wms-r/wms", "ELEVATION.ELEVATIONGRIDCOVERAGE.HIGHRES", "image/x-bil;bits=32", dw, dh, os.path.join(raw, "dem.bil"))

# 3. Orthophoto BD ORTHO
ow, oh = int((X1 - X0) / ORTHO_RES), int((Y1 - Y0) / ORTHO_RES)
wms("https://data.geopf.fr/wms-r/wms", "ORTHOIMAGERY.ORTHOPHOTOS", "image/jpeg", ow, oh, os.path.join(OUT, "ortho.jpg"))

# --- Conversion vers le format web (coordonnées locales, origine = coin SO, mètres) ---
vals = struct.unpack(f"<{dw*dh}f", open(os.path.join(raw, "dem.bil"), "rb").read())
vals = [v if v > -100 else 0.0 for v in vals]  # mer / nodata -> 0
with open(os.path.join(OUT, "dem.f32"), "wb") as f:
    f.write(struct.pack(f"<{len(vals)}f", *vals))
json.dump(dict(w=dw, h=dh, res=DEM_RES, size=[X1 - X0, Y1 - Y0], min=min(vals), max=max(vals)),
          open(os.path.join(OUT, "dem.json"), "w"))

g = json.load(open(os.path.join(raw, "batiment.geojson")))
out = []
for f in g["features"]:
    p, geom = f["properties"], f["geometry"]
    if not geom: continue
    polys = geom["coordinates"] if geom["type"] == "MultiPolygon" else [geom["coordinates"]]
    base = p.get("altitude_minimale_sol")
    h = p.get("hauteur") or 3.0
    for poly in polys:
        xs = [c[0] for c in poly[0]]; ys = [c[1] for c in poly[0]]
        if not (X0 <= min(xs) and max(xs) <= X1 and Y0 <= min(ys) and max(ys) <= Y1):
            continue  # le WFS renvoie aussi les bâtiments à cheval sur l'emprise : on les écarte
        rings = [[[round(x - X0, 2), round(y - Y0, 2)] for x, y, *_ in ring] for ring in poly]
        out.append(dict(r=rings, b=base, h=h, rmin=p.get("altitude_minimale_toit"), rmax=p.get("altitude_maximale_toit"),
                        u=p.get("usage_1"), n=p.get("nature"), l=p.get("construction_legere")))
json.dump(out, open(os.path.join(OUT, "buildings.json"), "w"), separators=(",", ":"))
import shutil; shutil.copy(os.path.join(ROOT, "zone.json"), os.path.join(OUT, "zone.json"))
print(f"{len(out)} polygones bâtis, MNT {dw}x{dh} ({min(vals):.1f}–{max(vals):.1f} m), ortho {ow}x{oh}")
