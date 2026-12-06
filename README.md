# Isometric Pyrénées

**Live demo (IGN open data only): https://bertrandxipi.github.io/isometric-pyrenees/**

![Isometric orthographic render of the Biarritz test zone, built from IGN open data](docs/preview.png)

A pipeline to turn open geodata into an isometric, SimCity-2000-style map, starting at
city scale and aiming at the whole Pyrenees range, from the Atlantic to the Mediterranean.

Inspiration and method come from **[Isometric NYC](https://cannoneyed.com/projects/isometric-nyc)**
by Andy Coenen (cannoneyed): orthographic isometric camera, tiling with infill against
already-styled neighbours, then a per-tile pixel-art pass with a human review loop.
This repository is an independent reimplementation for French open data; no code from
Isometric NYC is used.

## Status

Honest state of the project: the first two steps work on a 1.5 x 1 km **test zone in Biarritz**
(the coastline, beaches and old town). The Pyrenees scope (mountain relief, IGN France north of
the border and CNIG / IGN España south of it) is framed in `PLAN.md` but not built yet.

## What it does

1. **Base render from open data** (`scripts/fetch_ign.py`, `web/`): IGN RGE ALTI 2 m terrain draped
   with BD ORTHO 50 cm aerial imagery, 1,959 BD TOPO buildings extruded at their real height, hipped
   roofs when BD TOPO gives a slope, roofs textured from the ortho. three.js, orthographic camera,
   90-degree rotation steps, 2:1 pixel-art elevation (26.57 degrees) or true isometric.
2. **Tiling** (`web/export-tuiles.mjs`): headless Playwright export of 512 px tiles at 0.25 m/px,
   seamless (same camera, screen-space cut), plus a semantic mask (buildings / water / vegetation / ground).
3. **Deterministic pixel-art baseline** (`scripts/pixelise.py`): shared-palette quantisation over all
   tiles, so seams keep the same colours. It is the free reference any AI styling has to beat.
4. **Viewer and review** (`web/carte.html`, `scripts/pyramide.py`): zoomable Leaflet viewer over a tile
   pyramid, with a review mode (ok / reject / regenerate) stored as JSON.
5. **Style prompts** (`prompts/`): the pixel-art instructions used for the AI styling tests.

The viewer can also load Google Photorealistic 3D Tiles with your own key (`VITE_GOOGLE_MAPS_KEY`
in `web/.env.local`, see `web/.env.local.example`). **No image derived from Google 3D Tiles is published
here**: Google's terms restrict derivative works, so the demo, the screenshot and the bundled data are IGN only.
The AI-styled tiles and the Google-based infill experiment are kept out of this repository for the same reason.

## Run

```bash
python3 scripts/fetch_ign.py            # IGN data for zone.json -> web/data/ (free, no key)
cd web && npm install && npm run dev    # http://127.0.0.1:5174
node export-tuiles.mjs ign masque       # tiles -> tiles/ign, tiles/masque (dev server running)
python3 ../scripts/pixelise.py ign      # deterministic pixel-art baseline
python3 ../scripts/pyramide.py ign      # tile pyramid for carte.html
```

Keys in the viewer: drag to pan, wheel to zoom, Q / E to rotate.

## Stack

three.js, Vite, Leaflet, Playwright (tile export), Python + Pillow (tiling, palette, pyramid),
3d-tiles-renderer (optional Google source).

## Data and licences

- Terrain, orthophoto, buildings: IGN (RGE ALTI, BD ORTHO, BD TOPO) via the Géoplateforme, Licence Ouverte /
  Etalab 2.0. The sample data in `web/data/` covers the Biarritz test zone.
- Code: MIT (see `LICENSE`).

## Human x AI

Bertrand chose the subject, the open-data-first rule (IGN rather than Google for anything published), the
test zone and the review-by-a-human step learned from Isometric NYC. Claude Code agents wrote the fetch
scripts, the three.js renderer, the tile exporter and the viewer, under that framing.
