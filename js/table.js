/* The card table: padded leather rail, burl racetrack with brass inlay, printed baize. Everything in metres. */
import * as THREE from 'three';
import { cnv, tex, hash, retile, sweepEllipse } from './util.js';
import { STATIONS } from './route.js';

export const FELT_Y = .728, RAIL_Y = .756;
export function tableSize(portrait){ return portrait ? {A: .80, B: 1.30} : {A: 1.44, B: .85}; }     // outer edge of the rail
const RAIL = .125, RING = .07;
export const feltSize = s => ({a: s.A - RAIL - RING, b: s.B - RAIL - RING});

function feltTexture(fa, fb, portrait, L){
  const K = 820, W = Math.round(fa * 2 * K), H = Math.round(fb * 2 * K), [c, x] = cnv(W, H);
  const g = x.createRadialGradient(W / 2, H / 2, 40, W / 2, H / 2, Math.max(W, H) * .56);
  g.addColorStop(0, '#1f5a45'); g.addColorStop(.6, '#1a4c3b'); g.addColorStop(1, '#123829'); x.fillStyle = g; x.fillRect(0, 0, W, H);
  // years of play: soft pale rubs where cards and sleeves go
  x.globalCompositeOperation = 'soft-light';
  for (let k = 0; k < 46; k++){ const X = hash(k) * W, Y = hash(k + 50) * H, R = (60 + hash(k + 90) * 220); const q = x.createRadialGradient(X, Y, 0, X, Y, R); q.addColorStop(0, k % 3 ? 'rgba(255,255,230,.10)' : 'rgba(0,0,0,.14)'); q.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = q; x.fillRect(X - R, Y - R, 2 * R, 2 * R); }
  x.globalCompositeOperation = 'source-over';
  const im = x.getImageData(0, 0, W, H), d = im.data; for (let i = 0; i < d.length; i += 4){ const n = (Math.random() - .5) * 13; d[i] += n; d[i + 1] += n; d[i + 2] += n; } x.putImageData(im, 0, 0);
  x.translate(W / 2, H / 2);
  const gold = a => `rgba(222,184,112,${a})`;
  // the route runs round the table: one stop for each blind level
  const ea = fa * .70 * K, eb = fb * .66 * K;
  x.strokeStyle = gold(.50); x.lineWidth = 3.2; x.beginPath(); x.ellipse(0, 0, ea, eb, 0, 0, 7); x.stroke();
  x.strokeStyle = gold(.22); x.lineWidth = 1.4; x.beginPath(); x.ellipse(0, 0, ea + 11, eb + 11, 0, 0, 7); x.stroke();
  STATIONS.forEach((s, k) => { const t = -Math.PI / 2 + (k + .5) / 14 * Math.PI * 2, X = Math.cos(t) * ea, Y = Math.sin(t) * eb;
    x.fillStyle = '#184737'; x.beginPath(); x.arc(X, Y, 9, 0, 7); x.fill(); x.strokeStyle = gold(.75); x.lineWidth = 3; x.stroke(); if (k === 13){ x.fillStyle = gold(.9); x.beginPath(); x.arc(X, Y, 5, 0, 7); x.fill(); } });
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = gold(.60);
  const ty = L.textZ * K, big = portrait ? 74 : 82; x.font = `${big}px "League Gothic"`; x.letterSpacing = '10px'; x.fillText('THE NO LIMIT', 5, ty);
  x.letterSpacing = '1px'; x.font = `500 ${portrait ? 19 : 20}px "Libre Franklin"`; x.fillStyle = gold(.55); x.fillText('Overnight to Pokertown', 0, ty + big * .62);
  return tex(c);
}

export function buildTable(portrait, L, T){
  const g = new THREE.Group(), {A, B} = tableSize(portrait), a0 = A - RAIL, b0 = B - RAIL, {a: fa, b: fb} = feltSize({A, B});
  const add = (geo, mat, cast = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = true; g.add(m); return m; };
  // baize
  const shape = new THREE.Shape(); shape.absellipse(0, 0, fa + .004, fb + .004, 0, Math.PI * 2, false, 0); const fg = new THREE.ShapeGeometry(shape, 96);
  { const uv = fg.attributes.uv, p = fg.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) / (2 * fa) + .5, p.getY(i) / (2 * fb) + .5); }
  fg.rotateX(-Math.PI / 2); fg.translate(0, FELT_Y, 0);
  const felt = new THREE.MeshStandardMaterial({map: feltTexture(fa, fb, portrait, L), roughness: 1, normalMap: retile(T.feltN, fa * 7, fb * 7), normalScale: new THREE.Vector2(.55, .55), envMapIntensity: .5});
  add(fg, felt, false);
  // racetrack: burl veneer, two brass lines let into it
  const burl = new THREE.MeshPhysicalMaterial({map: retile(T.burl, 1, 1), color: 0xc08a62, roughness: .34, clearcoat: .6, clearcoatRoughness: .2, envMapIntensity: .7});
  add(sweepEllipse(a0, b0, [[.01, FELT_Y + .010], [-RING + .012, FELT_Y + .010], [-RING + .003, FELT_Y + .007], [-RING, FELT_Y - .004]], {uLen: .55, vLen: .55}), burl);
  const brass = T.brass;
  add(sweepEllipse(a0, b0, [[-RING + .0165, FELT_Y + .0102], [-RING + .0145, FELT_Y + .0112], [-RING + .0125, FELT_Y + .0102]], {}), brass, false);
  add(sweepEllipse(a0, b0, [[-.0095, FELT_Y + .0102], [-.0115, FELT_Y + .0112], [-.0135, FELT_Y + .0102]], {}), brass, false);
  // padded rail
  const prof = []; const n = 18; for (let k = 0; k <= n; k++){ const t = Math.PI * (1.08 - 1.32 * k / n); prof.push([RAIL / 2 + Math.cos(t) * RAIL * .5, RAIL_Y - .030 + Math.sin(t) * .030]); }
  const leather = new THREE.MeshPhysicalMaterial({color: 0x4a1416, roughness: .50, normalMap: retile(T.leatherN, 1, 1), normalScale: new THREE.Vector2(.55, .55), clearcoat: .22, clearcoatRoughness: .42, envMapIntensity: .8});
  add(sweepEllipse(a0, b0, prof.reverse(), {uLen: .22, vLen: .22}), leather);
  // stitched seam, nail heads, apron
  add(sweepEllipse(a0, b0, [[.004, FELT_Y + .0135], [0, FELT_Y + .0165], [-.004, FELT_Y + .0135]], {}), new THREE.MeshStandardMaterial({color: 0x2c0b0c, roughness: .7}), false);
  const nails = Math.round(Math.PI * (A + B) / .032), nm = new THREE.InstancedMesh(new THREE.SphereGeometry(.0072, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), brass, nails), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  for (let k = 0; k < nails; k++){ const t = k / nails * Math.PI * 2, nx = Math.cos(t) / A, nz = Math.sin(t) / B, l = Math.hypot(nx, nz); const N = new THREE.Vector3(nx / l, 0, nz / l); Q.setFromUnitVectors(up, N); M.compose(new THREE.Vector3(a0 * Math.cos(t), RAIL_Y - .052, b0 * Math.sin(t)).addScaledVector(N, RAIL * .985), Q, new THREE.Vector3(1, .6, 1)); nm.setMatrixAt(k, M); } g.add(nm);
  const wood = new THREE.MeshPhysicalMaterial({map: retile(T.walnut, 1, 1), normalMap: T.walnutN, normalScale: new THREE.Vector2(.3, .3), roughness: .38, clearcoat: .5, clearcoatRoughness: .2});
  add(sweepEllipse(a0, b0, [[RAIL * .5, .60], [RAIL * .80, .61], [RAIL * .80, .655], [RAIL * .90, .668], [RAIL * .96, .70]], {uLen: .8, vLen: .8}), wood);
  const under = new THREE.Mesh(new THREE.CircleGeometry(1, 64), new THREE.MeshStandardMaterial({color: 0x0a0503})); under.scale.set(A - .06, B - .06, 1); under.rotation.x = Math.PI / 2; under.position.y = .61; g.add(under);
  for (const s of [-1, 1]){ const col = new THREE.Mesh(new THREE.LatheGeometry([[.30, 0], [.30, .03], [.24, .05], [.10, .09], [.075, .16], [.10, .24], [.12, .34], [.085, .44], [.09, .56], [.18, .61]].map(p => new THREE.Vector2(...p)), 40), wood); col.position.set(portrait ? 0 : s * A * .45, 0, portrait ? s * B * .45 : 0); col.castShadow = true; g.add(col); }
  return g;
}
