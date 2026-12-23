import * as THREE from 'three';
export const hash = n => { n = Math.sin(n * 127.1 + 311.7) * 43758.5453; return n - Math.floor(n); };
export function cnv(w, h){ const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
export const env = {aniso: 4};
export function tex(c, srgb = true){ const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = env.aniso; return t; }
const TL = new THREE.TextureLoader();
export const ASSETS = new URL('../assets/', import.meta.url).href;
export function load(file, srgb = true, rep = 1){
  return TL.loadAsync(ASSETS + file).then(t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = env.aniso; return t; });
}
export const retile = (t, u, v = u) => { const c = t.clone(); c.repeat.set(u, v); c.needsUpdate = true; return c; };

/* Sweep a cross-section round an ellipse. profile: [[outward offset, height], ...] */
export function sweepEllipse(a, b, profile, {seg = 200, uLen = 1, vLen = 1} = {}){
  const pos = [], uv = [], idx = [], P = profile.length; let run = 0; const vs = [0];
  for (let j = 1; j < P; j++) vs.push(vs[j - 1] + Math.hypot(profile[j][0] - profile[j - 1][0], profile[j][1] - profile[j - 1][1]));
  let px = a, pz = 0;
  for (let i = 0; i <= seg; i++){
    const t = i / seg * Math.PI * 2, c = Math.cos(t), s = Math.sin(t); let nx = c / a, nz = s / b; const L = Math.hypot(nx, nz); nx /= L; nz /= L;
    run += Math.hypot(a * c - px, b * s - pz); px = a * c; pz = b * s;
    for (let j = 0; j < P; j++){ pos.push(a * c + nx * profile[j][0], profile[j][1], b * s + nz * profile[j][0]); uv.push(run / uLen, vs[j] / vLen); }
  }
  for (let i = 0; i < seg; i++) for (let j = 0; j < P - 1; j++){ const k = i * P + j; idx.push(k, k + 1, k + P, k + 1, k + P + 1, k + P); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  // close the seam
  const n = g.attributes.normal; for (let j = 0; j < P; j++){ const k = seg * P + j; const x = n.getX(j) + n.getX(k), y = n.getY(j) + n.getY(k), z = n.getZ(j) + n.getZ(k), l = Math.hypot(x, y, z) || 1; n.setXYZ(j, x / l, y / l, z / l); n.setXYZ(k, x / l, y / l, z / l); }
  return g;
}
