#!/usr/bin/env python3
"""Assemble les tuiles d'une source en une image (contrôle des raccords). Usage : mosaique.py <source> [echelle]"""
import json, os, sys
from PIL import Image
R = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "tiles")
src, ech = sys.argv[1], float(sys.argv[2]) if len(sys.argv) > 2 else 0.25
L = json.load(open(os.path.join(R, "index.json"))); T = L["tuile"]
nx, ny = L["i1"] - L["i0"] + 1, L["j1"] - L["j0"] + 1
im = Image.new("RGB", (nx * T, ny * T), "#1d4d5c")
for j in range(L["j0"], L["j1"] + 1):
    for i in range(L["i0"], L["i1"] + 1):
        p = os.path.join(R, src, f"{i}_{j}.png")
        if os.path.exists(p): im.paste(Image.open(p).convert("RGB"), ((i - L["i0"]) * T, (j - L["j0"]) * T))
out = os.path.join(R, f"mosaique-{src}.jpg")
im.resize((int(im.width * ech), int(im.height * ech)), Image.LANCZOS).save(out, quality=88)
print(out, im.size)
