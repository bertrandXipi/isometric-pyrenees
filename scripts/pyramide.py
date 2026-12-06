#!/usr/bin/env python3
"""Pyramide deep-zoom pour la visionneuse : web/public/pyramide/<source>/<z>/<x>_<y>.png
z max = tuiles d'origine (512 px à 0,25 m/px) ; chaque niveau inférieur fusionne 2×2.
Usage : pyramide.py <source> [<source>...]"""
import json, math, os, shutil, sys
from PIL import Image
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
T = os.path.join(ROOT, "tiles"); L = json.load(open(os.path.join(T, "index.json"))); S = L["tuile"]
nx, ny = L["i1"] - L["i0"] + 1, L["j1"] - L["j0"] + 1
ZMAX = math.ceil(math.log2(max(nx, ny)))
meta = dict(zmax=ZMAX, tuile=S, largeur=nx * S, hauteur=ny * S, mpp=L["mpp"], i0=L["i0"], j0=L["j0"])
for src in sys.argv[1:]:
    out = os.path.join(ROOT, "web", "public", "pyramide", src); shutil.rmtree(out, ignore_errors=True)
    os.makedirs(os.path.join(out, str(ZMAX)))
    for j in range(ny):
        for i in range(nx):
            p = os.path.join(T, src, f"{i + L['i0']}_{j + L['j0']}.png")
            if os.path.exists(p): shutil.copy(p, os.path.join(out, str(ZMAX), f"{i}_{j}.png"))
    w, h = nx, ny
    for z in range(ZMAX - 1, -1, -1):
        os.makedirs(os.path.join(out, str(z)))
        w, h = math.ceil(w / 2), math.ceil(h / 2)
        for y in range(h):
            for x in range(w):
                im = Image.new("RGBA", (2 * S, 2 * S)); vide = True
                for dy in (0, 1):
                    for dx in (0, 1):
                        p = os.path.join(out, str(z + 1), f"{2 * x + dx}_{2 * y + dy}.png")
                        if os.path.exists(p): im.paste(Image.open(p).convert("RGBA"), (dx * S, dy * S)); vide = False
                if not vide:
                    rs = Image.NEAREST if src == "masque" else Image.LANCZOS
                    im.resize((S, S), rs).save(os.path.join(out, str(z), f"{x}_{y}.png"))
    print(src, "ok")
json.dump(meta, open(os.path.join(ROOT, "web", "public", "pyramide", "meta.json"), "w"))
print(meta)
