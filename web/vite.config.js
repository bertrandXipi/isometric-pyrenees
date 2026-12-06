// Serveur de dev : deux pages (prototype 3D, carte zoomable) + petite API locale de revue des tuiles.
import { defineConfig } from 'vite';
import fs from 'node:fs';
import path from 'node:path';

const REVUE = path.resolve(__dirname, '..', 'tiles', 'revue.json');

const apiRevue = {
  name: 'api-revue',
  configureServer(server) {
    // passerelle Gemini : dépôt d'une image générée (corps = PNG brut, ?nom=i_j.png)
    server.middlewares.use('/api/depot', (req, res) => {
      if (req.method === 'OPTIONS') { res.end(); return; }
      const nom = new URL(req.url, 'http://x').searchParams.get('nom') || '';
      if (!/^-?\d+_-?\d+\.png$/.test(nom)) { res.statusCode = 400; res.end('nom invalide'); return; }
      const morceaux = [];
      req.on('data', (c) => morceaux.push(c));
      req.on('end', () => {
        const dossier = path.resolve(__dirname, '..', 'style', 'depot');
        fs.mkdirSync(dossier, { recursive: true });
        fs.writeFileSync(path.join(dossier, nom), Buffer.concat(morceaux));
        res.end('ok ' + nom);
      });
    });
    server.middlewares.use('/api/revue', (req, res) => {
      if (req.method === 'POST') {
        let corps = '';
        req.on('data', (c) => (corps += c));
        req.on('end', () => {
          JSON.parse(corps); // refuse un JSON invalide
          fs.mkdirSync(path.dirname(REVUE), { recursive: true });
          fs.writeFileSync(REVUE, corps);
          res.end('{"ok":true}');
        });
        return;
      }
      res.setHeader('Content-Type', 'application/json');
      res.end(fs.existsSync(REVUE) ? fs.readFileSync(REVUE) : '{}');
    });
  },
};

export default defineConfig({
  plugins: [apiRevue],
  build: { rollupOptions: { input: { index: 'index.html', carte: 'carte.html' } } },
});
