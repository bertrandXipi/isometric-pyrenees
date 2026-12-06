# Plan technique — zone test (étape 1)

Emprise : Lambert-93 330350–331850 × 6275150–6276150 (1,5 × 1 km), dans `zone.json`.
Couvre Grande Plage, Casino Barrière, Hôtel du Palais, Rocher de la Vierge, Port des Pêcheurs.

## 1. Rendu de base (fait)
- Deux sources interchangeables dans la même visionneuse (`web/`, three.js + Vite) :
  - **IGN, sans clé, gratuit** : MNT RGE ALTI 2 m drapé de la BD ORTHO 50 cm ; 1 959 bâtiments BD TOPO
    extrudés à leur vraie hauteur, toits à 4 pans quand la BD TOPO indique une pente, toits texturés par l'ortho.
  - **Google Photorealistic 3D Tiles** (clé requise, voir `web/.env.local.example`) : même caméra, même repère.
- Caméra orthographique, azimut par pas de 90°, élévation 26,57° (ratio 2:1 pixel-art) ou 30°/35,26°.
- Aperçu pixel, grille de tuiles (512 px à 0,25 m/px), export PNG.

## 2. Découpage en tuiles (fait, 2026-11-02)
- `web/export-tuiles.mjs [ign] [google] [masque]` (serveur dev lancé) → `tiles/<source>/i_j.png`, 120 tuiles
  15×8 de 512 px à 0,25 m/px, raccords parfaits (même caméra, découpe écran). Google : 1 session = 1 requête racine, ~8 min.
- Masque : rouge bâti, bleu eau (altitude ≤ 0,6 m), vert végétation (indice de vert de l'ortho), gris sol.
  Calé sur Google à ~2 m près, donc réutilisable pour les deux sources.
- `scripts/mosaique.py <source>` : planche de contrôle. `scripts/pixelise.py <source>` : pixelisation sans IA (étalon).
- `tiles/` n'est pas versionné (92 Mo, et rendus Google).

### Ancien cahier des charges de l'étape 2
- Script CLI headless (Playwright) : rend chaque tuile 512×512 à échelle fixe + une marge,
  sortie `tiles/raw/{x}_{y}.png` + masques (bâti / eau / végétation, rendus en couleurs plates).
- Infill : on génère chaque tuile avec les voisines déjà stylisées collées en bordure (masque partiel).

## 3. Style pixel-art
- 5 à 10 tuiles test (plage, port, falaises, toits rouges) avec un modèle généraliste → fixer la palette.
- Si irrégulier : ~40 paires → fine-tuning Qwen Image-Edit (coût et GPU à valider avant).
- Eau et végétation traitées à part dès le début (masques), c'est là que NYC a souffert.

## 4. Revue + visionneuse (fait en version 1, 2026-11-02)
- `scripts/pyramide.py <sources…>` → `web/public/pyramide/` (5 niveaux de zoom, non versionné).
- http://127.0.0.1:5174/carte.html : carte Leaflet, bascule Google / IGN / pixel / masque, calque masque en transparence,
  zoom au-delà du natif en pixels nets, mode revue (clic = ok → rejet → à regénérer), stocké dans `tiles/revue.json`.

### Ancien cahier des charges
- Outil de revue rapide (valider / rejeter / regénérer).
- Visionneuse deep-zoom (OpenSeadragon ou Leaflet CRS simple).

## Choix IGN vs Google
IGN : gratuit, licence Etalab 2.0 (réutilisation et œuvres dérivées autorisées), géométrie propre mais façades
plates. Google : façades et arbres photoréalistes (meilleure matière pour l'IA), mais payant au-delà du
gratuit et conditions d'usage restrictives sur les dérivés. Proposition : prototyper le style sur les deux,
garder IGN si le résultat pixel-art est comparable.
