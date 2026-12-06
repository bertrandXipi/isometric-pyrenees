// Carte zoomable des tuiles isométriques (Leaflet, repère pixel simple) + outil de revue.
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

const $ = (s) => document.querySelector(s);
const meta = await (await fetch('/pyramide/meta.json')).json();
const SOURCES = { anime: 'Animé 3×3', gemini: 'Pixel (10 tuiles)', google: 'Google', ign: 'IGN', 'google-pix': 'Google pixel', 'ign-pix': 'IGN pixel', masque: 'Masque' };
const PIXEL = new Set(['google-pix', 'ign-pix', 'masque', 'gemini']);

const carte = L.map('carte', { crs: L.CRS.Simple, minZoom: 0, maxZoom: meta.zmax + 2, zoomSnap: 0.5, attributionControl: true, zoomControl: false });
L.control.zoom({ position: 'topright' }).addTo(carte);
const bornes = L.latLngBounds(carte.unproject([0, 0], meta.zmax), carte.unproject([meta.largeur, meta.hauteur], meta.zmax));
carte.fitBounds(bornes);
carte.setMaxBounds(bornes.pad(0.3));

const couche = (src, opts = {}) => L.tileLayer(`/pyramide/${src}/{z}/{x}_{y}.png`, {
  tileSize: meta.tuile, minZoom: 0, maxZoom: meta.zmax + 2, maxNativeZoom: meta.zmax, noWrap: true, bounds: bornes,
  attribution: src.startsWith('google') ? 'Rendu © Google' : 'Données © IGN — Etalab 2.0', ...opts,
});

let actuelle = null, nomActuel = null, fond = null;
function choisir(src) {
  if (actuelle) carte.removeLayer(actuelle);
  if (fond) { carte.removeLayer(fond); fond = null; }
  actuelle = couche(src).addTo(carte);
  actuelle.bringToBack();
  // tuiles Gemini partielles : posées sur le rendu Google pour voir les raccords
  if (src === 'gemini' || src === 'anime') { fond = couche('google').addTo(carte); fond.bringToBack(); }
  nomActuel = src;
  $('#carte').classList.toggle('pixel', PIXEL.has(src));
  document.querySelectorAll('#sources button').forEach((b) => b.classList.toggle('on', b.dataset.src === src));
  dessinerRevue();
  try { localStorage.setItem('carte-source', src); } catch {}
}
for (const [src, nom] of Object.entries(SOURCES)) {
  const b = Object.assign(document.createElement('button'), { textContent: nom });
  b.dataset.src = src; b.onclick = () => choisir(src);
  $('#sources').append(b);
}

const masque = couche('masque', { opacity: 0 }).addTo(carte);
$('#opmasque').oninput = (e) => masque.setOpacity(+e.target.value);

// ---------- revue ----------
let revue = await (await fetch('/api/revue')).json();
const CYCLE = [undefined, 'ok', 'rejet', 'regen'];
const COUL = { ok: '#5fc97a', rejet: '#e5534b', regen: '#f2b33d' };
const calque = L.layerGroup().addTo(carte);
const cle = (x, y) => `${x + meta.i0}_${y + meta.j0}`; // clé = nom du fichier de tuile d'origine
function caseBornes(x, y) {
  const s = meta.tuile;
  return L.latLngBounds(carte.unproject([x * s, y * s], meta.zmax), carte.unproject([(x + 1) * s, (y + 1) * s], meta.zmax));
}
function dessinerRevue() {
  calque.clearLayers();
  const d = revue[nomActuel] || {};
  const n = { ok: 0, rejet: 0, regen: 0 };
  for (const [k, v] of Object.entries(d)) {
    n[v]++;
    const [i, j] = k.split('_').map(Number);
    L.rectangle(caseBornes(i - meta.i0, j - meta.j0), { color: COUL[v], weight: 1.5, fillOpacity: 0.12, interactive: false }).addTo(calque);
  }
  const total = (meta.largeur / meta.tuile) * (meta.hauteur / meta.tuile);
  $('#etat').innerHTML = `${SOURCES[nomActuel]} · ${total} tuiles · ok ${n.ok} · rejet ${n.rejet} · à regénérer ${n.regen}`;
}
carte.on('click', async (e) => {
  if (!$('#revue').checked) return;
  const p = carte.project(e.latlng, meta.zmax);
  const x = Math.floor(p.x / meta.tuile), y = Math.floor(p.y / meta.tuile);
  if (x < 0 || y < 0 || x * meta.tuile >= meta.largeur || y * meta.tuile >= meta.hauteur) return;
  const d = (revue[nomActuel] ||= {});
  const k = cle(x, y);
  const suivant = CYCLE[(CYCLE.indexOf(d[k]) + 1) % CYCLE.length];
  if (suivant) d[k] = suivant; else delete d[k];
  dessinerRevue();
  await fetch('/api/revue', { method: 'POST', body: JSON.stringify(revue) });
});
$('#revue').onchange = (e) => { $('#aide-revue').hidden = !e.target.checked; $('#carte').style.cursor = e.target.checked ? 'crosshair' : ''; };

let initiale = 'google';
try { initiale = localStorage.getItem('carte-source') || initiale; } catch {}
choisir(SOURCES[initiale] ? initiale : 'google');
