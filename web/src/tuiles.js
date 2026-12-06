// Découpage en tuiles isométriques à échelle fixe + masques sémantiques.
// Les tuiles sont des carrés ÉCRAN de TUILE px à MPP m/px, ancrés sur l'origine monde (coin SO de la zone) :
// la tuile (i, j) est la colonne i, la ligne j (j vers le bas de l'écran).
import * as THREE from 'three';

export const TUILE = 512, MPP = 0.25;
const COTE = TUILE * MPP; // 128 m de côté écran

export const COULEURS_MASQUE = { eau: '#0000ff', vegetation: '#00ff00', bati: '#ff0000', sol: '#808080' };

// Terrain en mode masque : eau = altitude ≤ 0,6 m, végétation = indice de vert de l'ortho, sinon sol.
function materiauMasqueTerrain(ortho) {
  return new THREE.ShaderMaterial({
    uniforms: { map: { value: ortho } },
    vertexShader: `varying vec2 vUv; varying float vAlt;
      void main(){ vUv = uv; vAlt = position.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform sampler2D map; varying vec2 vUv; varying float vAlt;
      void main(){
        vec3 c = pow(texture2D(map, vUv).rgb, vec3(1.0/2.2)); // retour en sRGB pour l'indice de vert
        float exg = 2.0*c.g - c.r - c.b;
        vec3 o = vec3(0.502);
        if (vAlt <= 0.6) o = vec3(0.0, 0.0, 1.0);
        else if (exg > 0.05 && c.g > c.r) o = vec3(0.0, 1.0, 0.0);
        gl_FragColor = vec4(o, 1.0);
      }`,
  });
}

export function installerTuiles({ renderer, scene, cam, vue, groupeIGN, terrain, batiments, zone, google }) {
  const [X0, Y0, X1, Y1] = zone.bbox_l93;
  const W = X1 - X0, H = Y1 - Y0;
  const masqueBati = new THREE.MeshBasicMaterial({ color: COULEURS_MASQUE.bati, side: THREE.DoubleSide });
  const masqueSol = materiauMasqueTerrain(terrain.mesh.material.map);
  const fondNormal = scene.background.clone();

  const rt = new THREE.WebGLRenderTarget(TUILE, TUILE, { samples: 4 });
  rt.texture.colorSpace = THREE.SRGBColorSpace;
  const rtMasque = new THREE.WebGLRenderTarget(TUILE, TUILE, { samples: 0 }); // pas de conversion : couleurs exactes
  const pixels = new Uint8Array(TUILE * TUILE * 4);
  const canvas = Object.assign(document.createElement('canvas'), { width: TUILE, height: TUILE });
  const ctx = canvas.getContext('2d');

  // base écran de la caméra (droite R, haut U) pour l'azimut / élévation courants
  function base() {
    const a = THREE.MathUtils.degToRad(vue.az), e = THREE.MathUtils.degToRad(vue.elev);
    const dir = new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e));
    const R = new THREE.Vector3(0, 1, 0).cross(dir).normalize();
    const U = dir.clone().cross(R).normalize();
    return { dir, R, U };
  }

  function placer(i, j) {
    const { dir, R, U } = base();
    const cible = R.clone().multiplyScalar((i + 0.5) * COTE).addScaledVector(U, -(j + 0.5) * COTE);
    cam.position.copy(cible).addScaledVector(dir, 3000);
    cam.up.set(0, 1, 0);
    cam.lookAt(cible);
    Object.assign(cam, { left: -COTE / 2, right: COTE / 2, top: COTE / 2, bottom: -COTE / 2, near: 1, far: 8000 });
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
  }

  // toutes les tuiles qui touchent l'emprise (sol à 0 m et toits à 70 m)
  function liste() {
    const { R, U } = base();
    let i0 = Infinity, i1 = -Infinity, j0 = Infinity, j1 = -Infinity;
    for (const x of [0, W]) for (const z of [0, -H]) for (const y of [0, 70]) {
      const p = new THREE.Vector3(x, y, z);
      const sx = p.dot(R) / COTE, sy = -p.dot(U) / COTE;
      i0 = Math.min(i0, Math.floor(sx)); i1 = Math.max(i1, Math.floor(sx));
      j0 = Math.min(j0, Math.floor(sy)); j1 = Math.max(j1, Math.floor(sy));
    }
    return { i0, i1, j0, j1, tuile: TUILE, mpp: MPP, az: vue.az, elev: vue.elev };
  }

  function lire(cible) {
    renderer.readRenderTargetPixels(cible, 0, 0, TUILE, TUILE, pixels);
    const img = ctx.createImageData(TUILE, TUILE);
    for (let y = 0; y < TUILE; y++) img.data.set(pixels.subarray((TUILE - 1 - y) * TUILE * 4, (TUILE - y) * TUILE * 4), y * TUILE * 4);
    ctx.putImageData(img, 0, 0);
    return canvas.toDataURL('image/png');
  }

  async function attendreGoogle() {
    const t = google();
    t.setResolution(cam, TUILE, TUILE);
    let stables = 0;
    for (let k = 0; k < 600 && stables < 8; k++) { // jusqu'à ~10 s par tuile
      t.update();
      renderer.setRenderTarget(rt); renderer.render(scene, cam); renderer.setRenderTarget(null);
      stables = t.loadProgress >= 1 ? stables + 1 : 0;
      await new Promise((r) => requestAnimationFrame(r));
    }
  }

  async function rendre(i, j, { source = 'ign', masque = false } = {}) {
    placer(i, j);
    const g = google && google();
    if (masque) {
      groupeIGN.visible = true; if (g) g.group.parent.visible = false;
      const sauve = [terrain.mesh.material, ...batiments.children.map((m) => m.material)];
      terrain.mesh.material = masqueSol; batiments.children.forEach((m) => (m.material = masqueBati));
      scene.background = new THREE.Color(COULEURS_MASQUE.eau);
      renderer.setRenderTarget(rtMasque); renderer.render(scene, cam); renderer.setRenderTarget(null);
      terrain.mesh.material = sauve[0]; batiments.children.forEach((m, k) => (m.material = sauve[k + 1]));
      scene.background = fondNormal;
      return lire(rtMasque);
    }
    groupeIGN.visible = source === 'ign';
    if (g) g.group.parent.visible = source === 'google';
    if (source === 'google') await attendreGoogle();
    renderer.setRenderTarget(rt); renderer.render(scene, cam); renderer.setRenderTarget(null);
    return lire(rt);
  }

  window.__tuiles = { liste, rendre, TUILE, MPP };
}
