/* Real pasteboard: linen stock, standard court figures (public domain), jumbo corner indices so they read across the table. */
import * as THREE from 'three';
import { cnv, tex, ASSETS } from './util.js';
export const CARD_W = .063, CARD_H = .088, CARD_T = .0011;          // a poker card, in metres (each spot scales it)
const W = 384, H = 536, RANK = {11: 'J', 12: 'Q', 13: 'K', 14: 'A'}, RED = '#b3151c', INK = '#15130f';

function suitPath(x, s, cx, cy, size, flip){
  const k = size / 100; x.save(); x.translate(cx, cy); x.scale(k, flip ? -k : k); x.beginPath();
  if (s === 1){ x.moveTo(0, 50); x.bezierCurveTo(-18, 22, -50, 2, -50, -24); x.bezierCurveTo(-50, -44, -36, -52, -25, -52); x.bezierCurveTo(-11, -52, -3, -43, 0, -30); x.bezierCurveTo(3, -43, 11, -52, 25, -52); x.bezierCurveTo(36, -52, 50, -44, 50, -24); x.bezierCurveTo(50, 2, 18, 22, 0, 50); }
  else if (s === 2){ x.moveTo(0, -55); x.quadraticCurveTo(16, -24, 40, 0); x.quadraticCurveTo(16, 24, 0, 55); x.quadraticCurveTo(-16, 24, -40, 0); x.quadraticCurveTo(-16, -24, 0, -55); }
  else if (s === 0){ x.moveTo(0, -54); x.bezierCurveTo(12, -26, 50, -8, 50, 18); x.bezierCurveTo(50, 40, 18, 44, 5, 22); x.quadraticCurveTo(7, 42, 20, 52); x.lineTo(-20, 52); x.quadraticCurveTo(-7, 42, -5, 22); x.bezierCurveTo(-18, 44, -50, 40, -50, 18); x.bezierCurveTo(-50, -8, -12, -26, 0, -54); }
  else { x.arc(0, -28, 23, 0, 7); x.moveTo(-3, 10); x.arc(-26, 10, 23, 0, 7); x.moveTo(49, 10); x.arc(26, 10, 23, 0, 7); x.moveTo(-9, -8); x.lineTo(9, -8); x.lineTo(9, 14); x.lineTo(-9, 14); x.closePath(); x.moveTo(-4, 10); x.quadraticCurveTo(-5, 42, -20, 52); x.lineTo(20, 52); x.quadraticCurveTo(5, 42, 4, 10); x.closePath(); }
  x.fill(); x.restore();
}
function rr(x, X, Y, w, h, r){ x.beginPath(); x.roundRect(X, Y, w, h, r); }
let court = null;
export async function loadCourts(){ court = new Image(); court.crossOrigin = 'anonymous'; court.src = ASSETS + 'cards/courts.webp'; await court.decode(); }

/* The card designs you can choose between in the game. inks: spade, heart, diamond, club. */
export const STYLES = [
  {id: 'classic',   name: 'Classic white', paper: '#f6f3ea', inks: [INK, RED, RED, INK], court: true, edge: 0xb9b4a6},
  {id: 'parchment', name: 'Parchment',     paper: '#d8bf8e', inks: ['#1d130a', '#8f0f12', '#8f0f12', '#1d130a'], court: true, edge: 0x9a8455},
  {id: 'midnight',  name: 'Midnight',      paper: '#10161b', inks: ['#fff6df', '#ff7a66', '#ff7a66', '#fff6df'], frame: '#c99f55', edge: 0x2a2620},
  {id: 'bold',      name: 'Four colors',   paper: '#f6f3ea', inks: ['#111111', '#c40f1b', '#0b56b8', '#0b7a3b'], huge: true, edge: 0xb9b4a6},
];
export let style = STYLES[0];
export function faceCanvas(card, st = style){
  const [c, x] = cnv(W, H), col = st.inks[card.s], rank = RANK[card.r] || String(card.r);
  x.fillStyle = st.paper; x.fillRect(0, 0, W, H); x.fillStyle = col;
  x.textAlign = 'center'; x.textBaseline = 'alphabetic';
  const letter = (cx, y, size, squeeze) => { x.font = `${size}px "League Gothic"`; x.save(); x.translate(cx, 0); if (rank === '10'){ x.letterSpacing = `${-size * .03}px`; x.scale(squeeze, 1); } x.fillText(rank, 0, y); x.restore(); };
  if (st.huge){ letter(W / 2, 318, 400, .86); suitPath(x, card.s, W / 2, 432, 170); return c; }      // nothing but a giant rank and its suit
  if (st.court && card.r > 10 && card.r < 14){      // the court figure beside the rank
    x.save(); rr(x, 150, 26, W - 172, H - 52, 10); x.clip(); x.fillStyle = '#fbf9f2'; x.fillRect(0, 0, W, H); const k = (H - 52) / 270; x.drawImage(court, (card.r - 11) * 300 + 70, card.s * 486 + 1, 230, 268, 146, 26, 230 * k * .92, 268 * k);
    if (st.id === 'parchment'){ x.globalCompositeOperation = 'multiply'; x.fillStyle = st.paper; x.fillRect(0, 0, W, H); } x.restore();
    rr(x, 150, 26, W - 172, H - 52, 10); x.strokeStyle = '#2b3f66'; x.lineWidth = 3; x.stroke(); x.fillStyle = col;
  } else suitPath(x, card.s, W - 128, H - 148, 208);
  letter(82, 216, 262, .80); suitPath(x, card.s, 82, 290, 100);
  if (st.frame){ rr(x, 9, 9, W - 18, H - 18, 26); x.strokeStyle = st.frame; x.lineWidth = 7; x.stroke(); }
  return c;
}
export function setCardStyle(id){
  style = STYLES.find(s => s.id === id) || STYLES[0]; imgs.clear(); if (!cardObjs.size) return;
  edgeMat.color.setHex(style.edge);
  cardObjs.forEach((g, key) => { const [r, s] = key.split('-').map(Number), m = g.userData.faceMat.map; m.image.getContext('2d').drawImage(faceCanvas({r, s}), 0, 0); m.needsUpdate = true; });
}
function backCanvas(){
  const [c, x] = cnv(W, H); x.fillStyle = '#f3efe4'; x.fillRect(0, 0, W, H); x.save(); rr(x, 20, 20, W - 40, H - 40, 12); x.clip(); x.fillStyle = '#611a1e'; x.fillRect(0, 0, W, H);
  x.strokeStyle = 'rgba(240,214,160,.55)'; x.lineWidth = 1.5;          // guilloche, like a banknote or a share certificate
  for (let k = 0; k < 44; k++){ x.beginPath(); for (let t = 0; t <= 200; t++){ const a = t / 200 * Math.PI * 2, r = 118 + 62 * Math.sin(6 * a + k / 44 * Math.PI * 2) * Math.cos(k / 44 * Math.PI) + 34 * Math.sin(12 * a); const X = W / 2 + Math.cos(a) * r * .98, Y = H / 2 + Math.sin(a) * r * 1.42; t ? x.lineTo(X, Y) : x.moveTo(X, Y); } x.stroke(); }
  x.fillStyle = '#611a1e'; x.beginPath(); x.ellipse(W / 2, H / 2, 74, 74, 0, 0, 7); x.fill(); x.strokeStyle = '#f0d6a0'; x.lineWidth = 4; x.stroke(); x.lineWidth = 2; x.beginPath(); x.arc(W / 2, H / 2, 64, 0, 7); x.stroke();
  x.fillStyle = '#f0d6a0'; x.font = '88px "League Gothic"'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('NL', W / 2, H / 2 + 6); x.restore();
  rr(x, 28, 28, W - 56, H - 56, 8); x.strokeStyle = '#f0d6a0'; x.lineWidth = 3; x.stroke(); return c;
}
function cardGeometry(){
  const r = .0052, s = new THREE.Shape(), w = CARD_W / 2, h = CARD_H / 2;
  s.moveTo(-w + r, -h); s.lineTo(w - r, -h); s.absarc(w - r, -h + r, r, -Math.PI / 2, 0); s.lineTo(w, h - r); s.absarc(w - r, h - r, r, 0, Math.PI / 2); s.lineTo(-w + r, h); s.absarc(-w + r, h - r, r, Math.PI / 2, Math.PI); s.lineTo(-w, -h + r); s.absarc(-w + r, -h + r, r, Math.PI, 1.5 * Math.PI);
  const g = new THREE.ShapeGeometry(s, 6), uv = g.attributes.uv, p = g.attributes.position; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / CARD_W + .5, p.getY(i) / CARD_H + .5);
  const face = g.clone(); face.rotateX(-Math.PI / 2); face.translate(0, CARD_T / 2, 0);
  const back = g; back.rotateX(Math.PI / 2); back.translate(0, -CARD_T / 2, 0);
  const pts = s.getPoints(6), pos = [], idx = []; pts.forEach((q, i) => { pos.push(q.x, CARD_T / 2, -q.y, q.x, -CARD_T / 2, -q.y); if (i < pts.length - 1){ const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } });
  const edge = new THREE.BufferGeometry(); edge.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); edge.setIndex(idx); edge.computeVertexNormals();
  return {face, back, edge};
}
const imgs = new Map();
export const cardImage = c => { const k = c.r + '-' + c.s; if (!imgs.has(k)) imgs.set(k, faceCanvas(c).toDataURL('image/webp', .85)); return imgs.get(k); };
export const cardObjs = new Map();
let geo, backMat, edgeMat;
export function buildCards(scene){
  geo = cardGeometry();
  const stock = {roughness: .62, clearcoat: .12, clearcoatRoughness: .45, envMapIntensity: .45};
  const bt = tex(backCanvas()); backMat = new THREE.MeshPhysicalMaterial({map: bt, ...stock}); edgeMat = new THREE.MeshStandardMaterial({color: style.edge, roughness: .8, side: THREE.DoubleSide});
  for (let s = 0; s < 4; s++) for (let r = 2; r <= 14; r++){
    // faces ignore the lamp altogether: every card is the same even white, so no light can ever wash out a rank
    const t = tex(faceCanvas({r, s})), faceMat = new THREE.MeshBasicMaterial({map: t}), g = new THREE.Group();
    const f = new THREE.Mesh(geo.face, faceMat), b = new THREE.Mesh(geo.back, backMat), e = new THREE.Mesh(geo.edge, edgeMat); for (const m of [f, b, e]){ m.castShadow = m !== e; m.receiveShadow = true; g.add(m); }
    g.visible = false; g.userData = {faceMat, base: new THREE.Vector3(), tPos: new THREE.Vector3(), tQuat: new THREE.Quaternion(), tScale: 1, handNo: -1}; scene.add(g); cardObjs.set(r + '-' + s, g);
  }
}
export function buildDeck(){
  const g = new THREE.Group(); for (let k = 0; k < 22; k++){ const e = new THREE.Mesh(geo.edge, edgeMat); e.position.y = CARD_T * (k + .5); e.castShadow = true; e.rotation.y = (Math.random() - .5) * .02; g.add(e); }
  const t = new THREE.Mesh(geo.back, backMat); t.rotation.x = Math.PI; t.position.y = CARD_T * 21.6; t.castShadow = t.receiveShadow = true; g.add(t); return g;
}
