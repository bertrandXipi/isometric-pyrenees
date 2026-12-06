// Géométrie à partir des données IGN : MNT drapé de l'orthophoto + bâtiments BD TOPO extrudés.
import * as THREE from 'three';

let orthoTex = null;
function ortho() {
  if (!orthoTex) {
    orthoTex = new THREE.TextureLoader().load('data/ortho.jpg');
    orthoTex.colorSpace = THREE.SRGBColorSpace;
    orthoTex.anisotropy = 8;
  }
  return orthoTex;
}

export async function buildTerrain(zone) {
  const meta = await (await fetch('data/dem.json')).json();
  const dem = new Float32Array(await (await fetch('data/dem.f32')).arrayBuffer());
  const [W, H] = meta.size;
  const g = new THREE.PlaneGeometry(W, H, meta.w - 1, meta.h - 1);
  g.rotateX(-Math.PI / 2);
  g.translate(W / 2, 0, -H / 2);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setY(i, dem[i]); // même ordre : ligne 0 = nord
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: ortho() }));
  // altitude bilinéaire en coordonnées locales (x est, y nord)
  const altitude = (x, y) => {
    const fx = THREE.MathUtils.clamp(x / W * (meta.w - 1), 0, meta.w - 1.001);
    const fy = THREE.MathUtils.clamp((H - y) / H * (meta.h - 1), 0, meta.h - 1.001);
    const i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j;
    const z = (a, b) => dem[b * meta.w + a];
    return (z(i, j) * (1 - u) + z(i + 1, j) * u) * (1 - v) + (z(i, j + 1) * (1 - u) + z(i + 1, j + 1) * u) * v;
  };
  return { mesh, altitude, res: meta.res };
}

// --- outils géométriques ---
function aire(r) { let s = 0; for (let i = 0; i < r.length; i++) { const [a, b] = r[i], [c, d] = r[(i + 1) % r.length]; s += a * d - c * b; } return s / 2; }
function enveloppe(pts) { // Andrew monotone chain
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = [];
  for (const q of p) { while (lo.length >= 2 && cr(lo.at(-2), lo.at(-1), q) <= 0) lo.pop(); lo.push(q); }
  for (const q of p.reverse()) { while (up.length >= 2 && cr(up.at(-2), up.at(-1), q) <= 0) up.pop(); up.push(q); }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}
function rectMin(pts) { // rectangle orienté d'aire minimale
  const h = enveloppe(pts); let best = null;
  for (let i = 0; i < h.length; i++) {
    const [x1, y1] = h[i], [x2, y2] = h[(i + 1) % h.length];
    const t = Math.atan2(y2 - y1, x2 - x1), c = Math.cos(t), s = Math.sin(t);
    let a = Infinity, b = -Infinity, e = Infinity, f = -Infinity;
    for (const [x, y] of h) { const u = x * c + y * s, v = -x * s + y * c; a = Math.min(a, u); b = Math.max(b, u); e = Math.min(e, v); f = Math.max(f, v); }
    const ar = (b - a) * (f - e);
    if (!best || ar < best.ar) best = { ar, c, s, u0: a, u1: b, v0: e, v1: f };
  }
  return best;
}

const TEINTES = { // façades : blancs et crèmes basques, un peu de pierre
  'Résidentiel': ['#efe8da', '#f3eee4', '#e8dcc6', '#ece4d4'],
  'Commercial et services': ['#e6dfd3', '#d9d2c4', '#efe9de'],
  'Religieux': ['#cfc3ad'],
  'Industriel': ['#b9b4aa'],
  'Sportif': ['#d6d1c6'],
};

export async function buildBuildings(zone) {
  const data = await (await fetch('data/buildings.json')).json();
  const W = zone.bbox_l93[2] - zone.bbox_l93[0], H = zone.bbox_l93[3] - zone.bbox_l93[1];
  const murs = { p: [], c: [] }, toits = { p: [], uv: [] };
  const col = new THREE.Color();
  const P = (x, y, z) => [x, z, -y]; // (est, nord, alt) -> three

  const tri = (cible, a, b, c) => {
    cible.p.push(...P(...a), ...P(...b), ...P(...c));
    if (cible.uv) for (const q of [a, b, c]) cible.uv.push(q[0] / W, q[1] / H);
  };
  const quad = (cible, a, b, c, d) => { tri(cible, a, b, c); tri(cible, a, c, d); };

  let n = 0, n2pans = 0;
  for (const bt of data) {
    const rings = bt.r.map((r) => (r.length > 1 && r[0][0] === r.at(-1)[0] && r[0][1] === r.at(-1)[1] ? r.slice(0, -1) : r));
    const ext = rings[0];
    if (ext.length < 3) continue;
    const sol = (bt.b ?? 0) - 2; // on enterre un peu pour masquer les écarts MNT/BD TOPO
    const haut = bt.rmax ?? ((bt.b ?? 0) + (bt.h || 3));
    const egout = bt.rmin ?? haut;
    const pente = haut - egout;
    const ob = rectMin(ext);
    const remplissage = Math.abs(aire(ext)) / ob.ar;
    const longueur = Math.max(ob.u1 - ob.u0, ob.v1 - ob.v0);
    const pans = pente > 0.8 && remplissage > 0.8 && longueur < 45 && !bt.l;
    const hMur = pans ? egout : (pente > 0.8 ? (egout + haut) / 2 : haut);

    // murs
    const pal = TEINTES[bt.u] || TEINTES['Résidentiel'];
    col.set(bt.l ? '#a9a59c' : pal[n % pal.length]);
    for (const r of rings) {
      for (let i = 0; i < r.length; i++) {
        const [x1, y1] = r[i], [x2, y2] = r[(i + 1) % r.length];
        quad(murs, [x1, y1, sol], [x2, y2, sol], [x2, y2, hMur], [x1, y1, hMur]);
        for (let k = 0; k < 6; k++) murs.c.push(col.r, col.g, col.b);
      }
    }

    if (pans) {
      // toit à quatre pans sur le rectangle orienté (léger débord naturel)
      n2pans++;
      const { c, s, u0, u1, v0, v1 } = ob;
      const w = (u, v, z) => [u * c - v * s, u * s + v * c, z];
      const lu = u1 - u0, lv = v1 - v0;
      if (lu >= lv) {
        const vm = (v0 + v1) / 2, d = lv / 2;
        const a = w(u0 + d, vm, haut), b = w(u1 - d, vm, haut);
        quad(toits, w(u0, v0, hMur), w(u1, v0, hMur), b, a);
        quad(toits, w(u1, v1, hMur), w(u0, v1, hMur), a, b);
        tri(toits, w(u0, v1, hMur), w(u0, v0, hMur), a);
        tri(toits, w(u1, v0, hMur), w(u1, v1, hMur), b);
      } else {
        const um = (u0 + u1) / 2, d = lu / 2;
        const a = w(um, v0 + d, haut), b = w(um, v1 - d, haut);
        quad(toits, w(u1, v0, hMur), w(u1, v1, hMur), b, a);
        quad(toits, w(u0, v1, hMur), w(u0, v0, hMur), a, b);
        tri(toits, w(u0, v0, hMur), w(u1, v0, hMur), a);
        tri(toits, w(u1, v1, hMur), w(u0, v1, hMur), b);
      }
    } else {
      // toit plat triangulé (gère les cours intérieures)
      const contour = ext.map(([x, y]) => new THREE.Vector2(x, y));
      const trous = rings.slice(1).map((r) => r.map(([x, y]) => new THREE.Vector2(x, y)));
      const tris = THREE.ShapeUtils.triangulateShape(contour, trous);
      const tous = [...ext, ...rings.slice(1).flat()];
      for (const [i, j, k] of tris) tri(toits, [...tous[i], hMur], [...tous[j], hMur], [...tous[k], hMur]);
    }
    n++;
  }

  const gm = new THREE.BufferGeometry();
  gm.setAttribute('position', new THREE.Float32BufferAttribute(murs.p, 3));
  gm.setAttribute('color', new THREE.Float32BufferAttribute(murs.c, 3));
  gm.computeVertexNormals();
  const gt = new THREE.BufferGeometry();
  gt.setAttribute('position', new THREE.Float32BufferAttribute(toits.p, 3));
  gt.setAttribute('uv', new THREE.Float32BufferAttribute(toits.uv, 2));
  gt.computeVertexNormals();

  const mesh = new THREE.Group();
  mesh.add(
    new THREE.Mesh(gm, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide })),
    new THREE.Mesh(gt, new THREE.MeshLambertMaterial({ map: ortho(), flatShading: true, side: THREE.DoubleSide })),
  );
  console.log(`[ign] ${n} bâtiments, ${n2pans} toits à pans`);
  return { mesh, n };
}
