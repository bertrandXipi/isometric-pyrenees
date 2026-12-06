// Isometric Biarritz — prototype étape 1 : rendu orthographique isométrique de la zone test.
// Repère local : x = est (m), y = altitude (m), z = -nord (m). Origine = coin SO de zone.json.
import * as THREE from 'three';
import { buildTerrain, buildBuildings } from './ign.js';
import { installerTuiles, TUILE as T_PX, MPP as T_MPP } from './tuiles.js';

const $ = (s) => document.querySelector(s);
const etat = (html) => ($('#etat').innerHTML = html);

const zone = await (await fetch('data/zone.json')).json();
const [X0, Y0, X1, Y1] = zone.bbox_l93;
const W = X1 - X0, H = Y1 - Y0;

// ---------- rendu ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(innerWidth, innerHeight);
renderer.setPixelRatio(devicePixelRatio);
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color('#1d4d5c');
scene.add(new THREE.HemisphereLight('#fffaf0', '#8a9aa3', 2.0));
const soleil = new THREE.DirectionalLight('#fff3dc', 2.0);
soleil.position.set(-500, 600, -150); // lumière d'ouest : façades côté océan éclairées, côté nord en demi-teinte (lecture SimCity)
scene.add(soleil);

// ---------- caméra isométrique ----------
const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, -5000, 5000);
const vue = {
  cible: new THREE.Vector3(W / 2, 20, -H / 2),
  az: 225,          // caméra au nord-ouest : on regarde la ville depuis l'océan
  elev: 26.565,     // atan(1/2) : ratio 2:1 des jeux pixel-art
  mpp: 1.0,         // mètres par pixel écran (zoom)
};
function majCamera() {
  const a = THREE.MathUtils.degToRad(vue.az), e = THREE.MathUtils.degToRad(vue.elev);
  const dir = new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e));
  cam.position.copy(vue.cible).addScaledVector(dir, 2000);
  cam.up.set(0, 1, 0);
  cam.lookAt(vue.cible);
  const w = innerWidth * vue.mpp / 2, h = innerHeight * vue.mpp / 2;
  Object.assign(cam, { left: -w, right: w, top: h, bottom: -h, near: 1, far: 6000 });
  cam.updateProjectionMatrix();
  dessinerGrille();
}

// déplacement à la souris (dans le plan du sol), zoom molette centré sur le curseur
let drag = null;
renderer.domElement.addEventListener('pointerdown', (ev) => { drag = { x: ev.clientX, y: ev.clientY }; renderer.domElement.setPointerCapture(ev.pointerId); });
addEventListener('pointerup', () => (drag = null));
addEventListener('pointermove', (ev) => {
  if (!drag) return;
  deplacerEcran(ev.clientX - drag.x, ev.clientY - drag.y);
  drag = { x: ev.clientX, y: ev.clientY };
});
function deplacerEcran(dx, dy) {
  const a = THREE.MathUtils.degToRad(vue.az), e = THREE.MathUtils.degToRad(vue.elev);
  const droite = new THREE.Vector3(Math.cos(a), 0, -Math.sin(a));
  const avant = new THREE.Vector3(-Math.sin(a), 0, -Math.cos(a)); // vers le haut de l'écran, au sol
  vue.cible.addScaledVector(droite, -dx * vue.mpp).addScaledVector(avant, dy * vue.mpp / Math.sin(e));
  majCamera();
}
renderer.domElement.addEventListener('wheel', (ev) => {
  ev.preventDefault();
  const f = Math.exp(ev.deltaY * 0.0015);
  const nouveau = THREE.MathUtils.clamp(vue.mpp * f, 0.05, 4);
  const cx = ev.clientX - innerWidth / 2, cy = ev.clientY - innerHeight / 2;
  // garder le point sous le curseur fixe
  deplacerEcran(cx * (1 - nouveau / vue.mpp), cy * (1 - nouveau / vue.mpp));
  vue.mpp = nouveau;
  majCamera();
}, { passive: false });
const pivoter = (d) => { vue.az = (vue.az + d + 360) % 360; majCamera(); };
addEventListener('keydown', (ev) => {
  if (ev.key === 'q' || ev.key === 'Q') pivoter(-90);
  if (ev.key === 'e' || ev.key === 'E') pivoter(90);
});
$('#rot-g').onclick = () => pivoter(-90);
$('#rot-d').onclick = () => pivoter(90);
$('#angle').onchange = (ev) => { vue.elev = +ev.target.value; majCamera(); };

// ---------- aperçu pixel (rendu basse résolution agrandi sans lissage) ----------
function majPixel() {
  const on = $('#pix').checked;
  renderer.setPixelRatio(on ? 1 / +$('#pixsize').value : devicePixelRatio);
  renderer.setSize(innerWidth, innerHeight);
  renderer.domElement.classList.toggle('pixel', on);
}
$('#pix').onchange = majPixel;
$('#pixsize').onchange = majPixel;

// ---------- grille de tuiles (écran, échelle de production) ----------
// Tuiles carrées de 512 px rendues à PROD_MPP m/px, ancrées sur l'origine monde.
const PROD_MPP = T_MPP, TUILE_PX = T_PX;
const grille = document.createElement('canvas');
Object.assign(grille.style, { position: 'fixed', inset: 0, pointerEvents: 'none', display: 'none' });
document.body.append(grille);
function dessinerGrille() {
  if (grille.style.display === 'none') return;
  grille.width = innerWidth; grille.height = innerHeight;
  const g = grille.getContext('2d');
  const pas = TUILE_PX * PROD_MPP / vue.mpp;
  const o = new THREE.Vector3(0, 0, 0).project(cam);
  const ox = (o.x + 1) / 2 * innerWidth, oy = (1 - o.y) / 2 * innerHeight;
  g.strokeStyle = 'rgba(242,179,61,.75)'; g.lineWidth = 1;
  g.beginPath();
  for (let x = ((ox % pas) + pas) % pas; x < innerWidth; x += pas) { g.moveTo(x, 0); g.lineTo(x, innerHeight); }
  for (let y = ((oy % pas) + pas) % pas; y < innerHeight; y += pas) { g.moveTo(0, y); g.lineTo(innerWidth, y); }
  g.stroke();
  g.fillStyle = 'rgba(242,179,61,.9)';
  g.fillText(`tuile ${TUILE_PX}px @ ${PROD_MPP} m/px`, 8, innerHeight - 30);
}
$('#grille').onchange = (ev) => { grille.style.display = ev.target.checked ? 'block' : 'none'; dessinerGrille(); };

// ---------- export PNG ----------
$('#png').onclick = () => {
  renderer.render(scene, cam);
  const a = document.createElement('a');
  a.download = `biarritz-iso-${vue.az}-${vue.elev}-${Date.now()}.png`;
  a.href = renderer.domElement.toDataURL('image/png');
  a.click();
};

// ---------- source IGN (sans clé) ----------
const groupeIGN = new THREE.Group();
scene.add(groupeIGN);
const [terrain, stats] = await Promise.all([buildTerrain(zone), buildBuildings(zone)]);
groupeIGN.add(terrain.mesh, stats.mesh);
etat(`<b>IGN</b> · ${stats.n} bâtiments · MNT ${terrain.res} m · ortho ${zone.ortho_res_m} m`);

// repères
for (const [nom, [x, y]] of Object.entries(zone.reperes_l93)) {
  const b = document.createElement('button');
  b.textContent = nom;
  b.onclick = () => { vue.cible.set(x - X0, terrain.altitude(x - X0, y - Y0), -(y - Y0)); vue.mpp = 0.35; majCamera(); };
  $('#reperes').append(b);
}

// ---------- source Google Photorealistic 3D Tiles (clé requise) ----------
const CLE = import.meta.env.VITE_GOOGLE_MAPS_KEY;
let tuilesGoogle = null;
async function chargerGoogle() {
  if (!CLE) {
    etat('<b>Google 3D Tiles</b> : pas de clé. Mettre <b>VITE_GOOGLE_MAPS_KEY</b> dans <b>web/.env.local</b> puis relancer <b>npm run dev</b>. Voir web/.env.local.example.');
    return false;
  }
  if (!tuilesGoogle) {
    const { TilesRenderer } = await import('3d-tiles-renderer');
    const { GoogleCloudAuthPlugin, ReorientationPlugin, TileCompressionPlugin } = await import('3d-tiles-renderer/plugins');
    const t = new TilesRenderer();
    t.registerPlugin(new GoogleCloudAuthPlugin({ apiToken: CLE, autoRefreshToken: true }));
    t.registerPlugin(new TileCompressionPlugin());
    const c = zone.centre_wgs84;
    // hauteur ellipsoïdale du niveau de la mer à Biarritz ≈ 51 m (ondulation du géoïde)
    t.registerPlugin(new ReorientationPlugin({ lat: THREE.MathUtils.degToRad(c[0]), lon: THREE.MathUtils.degToRad(c[1]), height: zone.geoide_m, recenter: true }));
    t.errorTarget = 4;
    t.setCamera(cam);
    t.addEventListener('tiles-load-end', () => etat('<b>Google Photorealistic 3D Tiles</b> · chargé (1 requête racine)'));
    t.addEventListener('load-error', (e) => etat(`<b>Google</b> : erreur de chargement (${e.error?.message || 'clé refusée ?'})`));
    // centre de zone dans le repère local
    const [cx, cy] = zone.centre_l93;
    const ancre = new THREE.Group();
    ancre.position.set(cx - X0, 0, -(cy - Y0));
    ancre.rotation.y = Math.PI; // le ReorientationPlugin met le nord en +Z ; notre repère a le nord en -Z
    ancre.add(t.group);
    scene.add(ancre);
    tuilesGoogle = t;
  }
  return true;
}
document.querySelectorAll('[data-src]').forEach((b) => (b.onclick = async () => {
  const src = b.dataset.src;
  if (src === 'google' && !(await chargerGoogle())) return;
  document.querySelectorAll('[data-src]').forEach((x) => x.classList.toggle('on', x === b));
  groupeIGN.visible = src === 'ign';
  $('#credit').textContent = src === 'ign' ? 'Données © IGN (BD TOPO, RGE ALTI, BD ORTHO) — Etalab 2.0' : 'Google · données cartographiques © Google et leurs fournisseurs';
  if (tuilesGoogle) tuilesGoogle.group.parent.visible = src === 'google';
  if (src === 'ign') etat(`<b>IGN</b> · ${stats.n} bâtiments · MNT ${terrain.res} m · ortho ${zone.ortho_res_m} m`);
  else etat('<b>Google Photorealistic 3D Tiles</b> · chargement des tuiles…');
}));

// ---------- boucle ----------
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); majCamera(); });
majCamera();
renderer.setAnimationLoop(() => {
  if (window.__exportEnCours) return; // l'export pilote lui-même caméra et rendu
  if (tuilesGoogle && tuilesGoogle.group.parent.visible) {
    tuilesGoogle.setResolutionFromRenderer(cam, renderer);
    tuilesGoogle.update();
  }
  renderer.render(scene, cam);
});
window.__vue = vue; window.__majCamera = majCamera; // pour les captures scriptées
window.__chargerGoogle = chargerGoogle;
installerTuiles({ renderer, scene, cam, vue, groupeIGN, terrain, batiments: stats.mesh, zone, google: () => tuilesGoogle });
