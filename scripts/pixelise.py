#!/usr/bin/env python3
"""Pixelisation déterministe (référence gratuite, sans IA) : réduction x4, palette limitée, tramage nul.
Sert d'étalon pour juger ce qu'apportera un modèle d'image. Usage : pixelise.py <source> [facteur] [couleurs]"""
import os, sys, glob
from PIL import Image
R = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "tiles")
src = sys.argv[1]; f = int(sys.argv[2]) if len(sys.argv) > 2 else 4; nc = int(sys.argv[3]) if len(sys.argv) > 3 else 48
fichiers = sorted(glob.glob(os.path.join(R, src, "*.png")))
# palette commune à toutes les tuiles (sinon les raccords changent de teinte)
ech = Image.new("RGB", (64 * 32, 64 * ((len(fichiers) + 31) // 32)))
for k, p in enumerate(fichiers):
    ech.paste(Image.open(p).convert("RGB").resize((64, 64), Image.BOX), ((k % 32) * 64, (k // 32) * 64))
pal = ech.quantize(colors=nc, method=Image.Quantize.MEDIANCUT)
out = os.path.join(R, f"{src}-pix"); os.makedirs(out, exist_ok=True)
for p in fichiers:
    im = Image.open(p).convert("RGB")
    petit = im.resize((im.width // f, im.height // f), Image.BOX)
    q = petit.quantize(palette=pal, dither=Image.Dither.NONE).convert("RGB")
    q.resize(im.size, Image.NEAREST).save(os.path.join(out, os.path.basename(p)))
print(f"{len(fichiers)} tuiles -> tiles/{src}-pix/ (x{f}, {nc} couleurs)")
