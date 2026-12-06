#!/usr/bin/env node
// Exporte toutes les tuiles de la zone test : rendu brut (IGN et/ou Google) + masque sémantique.
// Prérequis : `npm run dev` lancé (http://127.0.0.1:5174).
// Usage : node export-tuiles.mjs [ign] [google] [masque] [--limite N]
// Google : UNE session navigateur = UNE requête racine facturable (quota plafonné à 30/jour).
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const sources = ['ign', 'google', 'masque'].filter((s) => args.includes(s));
if (!sources.length) sources.push('ign', 'masque');
const limite = args.includes('--limite') ? +args[args.indexOf('--limite') + 1] : Infinity;
const RACINE = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', 'tiles');

const navigateur = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu'] });
const page = await navigateur.newPage({ viewport: { width: 900, height: 700 } });
page.on('console', (m) => m.type() === 'error' && console.error('[page]', m.text()));
await page.goto('http://127.0.0.1:5174/');
await page.waitForFunction(() => window.__tuiles, null, { timeout: 60000 });

if (sources.includes('google')) {
  const ok = await page.evaluate(() => window.__chargerGoogle());
  if (!ok) throw new Error('Pas de clé Google (web/.env.local)');
}
await page.evaluate(() => (window.__exportEnCours = true));
const L = await page.evaluate(() => window.__tuiles.liste());
const tuiles = [];
for (let j = L.j0; j <= L.j1; j++) for (let i = L.i0; i <= L.i1; i++) tuiles.push([i, j]);
console.log(`${tuiles.length} tuiles (${L.i1 - L.i0 + 1} × ${L.j1 - L.j0 + 1}), ${L.tuile}px à ${L.mpp} m/px, az ${L.az}°, élév. ${L.elev}°`);

for (const src of sources) {
  const dossier = path.join(RACINE, src);
  fs.mkdirSync(dossier, { recursive: true });
  let n = 0;
  for (const [i, j] of tuiles.slice(0, limite)) {
    const url = await page.evaluate(([i, j, src]) => window.__tuiles.rendre(i, j, src === 'masque' ? { masque: true } : { source: src }), [i, j, src]);
    fs.writeFileSync(path.join(dossier, `${i}_${j}.png`), Buffer.from(url.split(',')[1], 'base64'));
    if (++n % 10 === 0) process.stdout.write(`${src} ${n}/${Math.min(tuiles.length, limite)}\r`);
  }
  console.log(`${src} : ${n} tuiles → tiles/${src}/`);
}
fs.writeFileSync(path.join(RACINE, 'index.json'), JSON.stringify({ ...L, sources: fs.readdirSync(RACINE).filter((d) => fs.statSync(path.join(RACINE, d)).isDirectory()), date: new Date().toISOString() }, null, 2));
await navigateur.close();
