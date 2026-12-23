/* Clay chips. Every chip each player owns is on the table, one tower per colour. */
import * as THREE from 'three';
import { cnv, tex, hash } from './util.js';
export const DENOMS = [{v: 1000, col: '#c99a2c', spot: '#2a1a10', ink: '#3a2408'}, {v: 500, col: '#4d2a66', spot: '#e9ddc4', ink: '#4d2a66'}, {v: 100, col: '#1b1c1d', spot: '#c9a45a', ink: '#1b1c1d'}, {v: 50, col: '#a83420', spot: '#efe6d2', ink: '#a83420'}, {v: 10, col: '#2d5b86', spot: '#efe6d2', ink: '#2d5b86'}];
export const CHIP_R = .0265, CHIP_H = .0046; const CAP = 900;
export const chipGeo = new THREE.CylinderGeometry(CHIP_R, CHIP_R, CHIP_H, 40, 1);
{ // round the edge a touch so towers catch the light on every chip
  const p = chipGeo.attributes.normal; for (let i = 0; i < 82; i++){ const y = chipGeo.attributes.position.getY(i) > 0 ? .55 : -.55, x = p.getX(i), z = p.getZ(i), l = Math.hypot(x, y, z); p.setXYZ(i, x / l, y / l, z / l); } }
export const chipMeshes = [];
export function buildChips(scene){
  for (const d of DENOMS){
    const [c, x] = cnv(256, 256), arc = (r, a = 0, b = 7) => { x.beginPath(); x.arc(128, 128, r, a, b); };
    x.fillStyle = d.col; x.fillRect(0, 0, 256, 256); x.fillStyle = d.spot; for (let k = 0; k < 6; k++){ const a = k / 6 * Math.PI * 2; x.beginPath(); x.arc(128, 128, 130, a - .17, a + .17); x.arc(128, 128, 96, a + .17, a - .17, true); x.fill(); }
    x.strokeStyle = 'rgba(0,0,0,.35)'; x.lineWidth = 2; arc(94); x.stroke(); arc(82); x.fillStyle = '#efe7d3'; x.fill(); x.strokeStyle = d.ink; x.lineWidth = 3; arc(76); x.stroke(); x.lineWidth = 1.5; arc(70); x.stroke();
    x.fillStyle = d.ink; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `${d.v >= 1000 ? 66 : 74}px "League Gothic"`; x.fillText(d.v >= 1000 ? '1,000' : d.v, 128, 134);
    const [s, y] = cnv(512, 32); y.fillStyle = d.col; y.fillRect(0, 0, 512, 32); y.fillStyle = d.spot; for (let k = 0; k < 6; k++) y.fillRect(((k + .25) / 6 * 512 - 14 + 512) % 512, 0, 28, 32); y.fillStyle = 'rgba(0,0,0,.42)'; y.fillRect(0, 0, 512, 4); y.fillRect(0, 28, 512, 4);
    const mk = t => new THREE.MeshStandardMaterial({map: t, roughness: .52, envMapIntensity: .7}), top = mk(tex(c)), m = new THREE.InstancedMesh(chipGeo, [mk(tex(s)), top, top], CAP);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.count = 0; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; scene.add(m); chipMeshes.push(m);
  }
}
export function breakdown(amount){ const out = []; DENOMS.forEach((d, k) => { const n = Math.floor(amount / d.v); if (n){ out.push([k, n]); amount -= n * d.v; } }); if (amount > 0) out.push([DENOMS.length - 1, 1]); return out; }
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1), UP = new THREE.Vector3(0, 1, 0); let sig = '';
export const resetChips = () => { sig = ''; };
export function layoutChips(stacks, floorY){
  const s2 = stacks.map(s => s.id + ':' + s.amount).join('|'); if (s2 === sig) return; sig = s2;
  const counts = chipMeshes.map(() => 0);
  for (const st of stacks){
    if (st.amount <= 0) continue;
    const maxCols = st.maxCols || 6, parts = breakdown(st.amount), groups = parts.slice(0, maxCols - 1).map(x => [x]); if (parts.length >= maxCols) groups.push(parts.slice(maxCols - 1));
    const gN = g => g.reduce((s, [, n]) => s + n, 0); let maxH = st.maxH || 13;
    while (groups.reduce((s, g) => s + (g.length > 1 ? 1 : Math.ceil(gN(g) / maxH)), 0) > maxCols && maxH < 2000) maxH++;
    const cols = []; for (const g of groups){ if (g.length > 1){ cols.push(g); continue; } const [d, n] = g[0], t = Math.ceil(n / maxH); for (let q = 0; q < t; q++) cols.push([[d, Math.floor(n / t) + (q < n % t ? 1 : 0)]]); }
    const perRow = st.perRow || 3, k0 = st.scale || 1, sp = CHIP_R * 2.12 * k0;
    cols.forEach((segs, j) => {
      const row = Math.floor(j / perRow), col = j % perRow, inRow = Math.min(perRow, cols.length - row * perRow), off = (col - (inRow - 1) / 2 + (row % 2 ? .5 : 0)) * sp;
      const bx = st.pos.x + st.right.x * off + st.out.x * row * sp * .9, bz = st.pos.z + st.right.z * off + st.out.z * row * sp * .9; let k = 0;
      for (const [d, h] of segs) for (let e = 0; e < h; e++, k++){ const seed = st.seed * 131 + j * 17 + k; P.set(bx + (hash(seed) - .5) * .0026, floorY + (CHIP_H / 2 + k * CHIP_H) * k0 + .0005, bz + (hash(seed + 5) - .5) * .0026); Q.setFromAxisAngle(UP, hash(seed + 9) * 6.28); S.setScalar(k0); M.compose(P, Q, S); if (counts[d] < CAP) chipMeshes[d].setMatrixAt(counts[d]++, M); }
    });
  }
  chipMeshes.forEach((m, d) => { m.count = counts[d]; m.instanceMatrix.needsUpdate = true; });
}
