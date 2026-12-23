/* THE NO LIMIT: the overnight train to Pokertown. This file builds the scene, turns the engine's state into
   cards, chips, people and labels, runs the camera, and handles the controls. */
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import * as E from './engine.js';
import { CAST } from './cast.js';
import { stationName, legAt } from './route.js';
import { env, hash } from './util.js';
import { loadTextures, loadRoom, chairGeometry, buildChair, buildLamp } from './room.js';
import { buildTable, tableSize, feltSize, FELT_Y, RAIL_Y } from './table.js';
import { buildCards, buildDeck, loadCourts, cardObjs, cardImage, faceCanvas, STYLES, setCardStyle, CARD_W, CARD_H, CARD_T } from './cards.js';
import { buildChips, layoutChips, resetChips, chipMeshes, chipGeo, breakdown, CHIP_H } from './chips.js';
import { Scenery } from './scenery.js';
import { loadMoves, loadPerson, Person } from './people.js';
import { sfx } from './sound.js';

const EDITION = 7;      // shown on the start screen, so you can tell which version you have loaded
export const $ = id => document.getElementById(id);
export const fmt = n => n.toLocaleString('en-US');
const { G, NUM_SEATS } = E;
// the engine speaks in capitals and the third person; put it in plain words
const plain = s => s.replace(/(<b>)?YOU(<\/b>)? (goes|folds|checks|calls|raises|bets|posts)/g, (m, a, b, v) => `${a || ''}You${b || ''} ${v === 'goes' ? 'go' : v.slice(0, -1)}`).replace(/\bYOU\b/g, 'You').replace(/ALL IN/g, 'all in');
const calm = s => plain(s).replace(/ (WINS|WIN|SPLIT) /g, m => m.toLowerCase()).replace(/(MAIN|SIDE) POT ([\d,]+) WITH ([A-Z ]+)/g, (m, a, n, h) => `the ${a.toLowerCase()} pot, ${n}, with ${/^(HIGH CARD|PAIR|STRAIGHT|FLUSH|FULL|STRAIGHT FLUSH|ROYAL)/.test(h) ? 'a ' : ''}${h.toLowerCase()}`).replace(/with a high card/, 'with a high card');
export function log(html){ html = plain(html); const l = $('log'), d = document.createElement('div'); d.innerHTML = html; l.appendChild(d); while (l.children.length > 150) l.removeChild(l.firstChild); l.scrollTop = l.scrollHeight; }
export function showBanner(html){ const b = $('banner'); b.innerHTML = calm(html); b.classList.add('show'); }     // only built from our own names and numbers
export function hideBanner(){ $('banner').classList.remove('show'); }
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const params = new URLSearchParams(location.search), still = matchMedia('(prefers-reduced-motion:reduce)').matches;

/* =====================================================================  RENDERER  */
const coarse = matchMedia('(pointer:coarse)').matches, canvas = $('gl');
let renderer;
try { renderer = new THREE.WebGLRenderer({canvas, antialias: false, powerPreference: 'high-performance'}); }
catch (e) { $('loadMsg').textContent = 'This game needs WebGL. Turn on hardware acceleration in your browser settings, then reload.'; throw e; }
const quality = {dpr: Math.min(devicePixelRatio, 1.4), level: 0};
renderer.setPixelRatio(quality.dpr); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.12;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; env.aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x050302);
const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, .08, 60);

/* =====================================================================  LIGHT  */
// One wide, even house light from the roof. No falloff, so the middle of the table is no brighter than the edges.
const lampSpot = new THREE.SpotLight(0xffe6c6, 1.35, 0, 1.15, 1, 0);
lampSpot.castShadow = true; lampSpot.shadow.autoUpdate = false; lampSpot.shadow.mapSize.setScalar(coarse ? 1024 : 1536); lampSpot.shadow.bias = -.0004; lampSpot.shadow.normalBias = .012; lampSpot.shadow.radius = 4; lampSpot.shadow.camera.near = .4; lampSpot.shadow.camera.far = 4;
const bounce = new THREE.HemisphereLight(0xa08a72, 0xa8906c, 1.45); scene.add(bounce);                         // lamplight coming back up off the table
const fills = [[-1.9, 1.62, -1.0, 1.5], [1.9, 1.62, -1.0, 1.5], [0, 1.9, 1.9, 1.9]].map(([x, y, z, k]) => { const l = new THREE.PointLight(0xffcc9a, k, 5, 1.6); l.position.set(x, y, z); l.userData.k = k; return l; });
const outside = new THREE.DirectionalLight(0x8fa8e0, .5); const sweep = new THREE.PointLight(0xffa850, 0, 7, 1.4);

/* =====================================================================  LAYOUT  */
const PORTRAIT = () => innerWidth / innerHeight < .9;
let started = false; const L = {}; let mode = '', tableGroup = null, deck = null;
// where each seat sits on the rail, in degrees round the ellipse (90 = you)
const SEATS = {l: [90, 167, 214, 250, 290, 326, 13], p: [90, 160, 197, 243, 297, 343, 20]};
let seats = [];
function setLayout(){
  const m = PORTRAIT() ? 'p' : 'l'; if (m === mode) return false; mode = m; const p = m === 'p';
  Object.assign(L, p
    ? {textZ: -.31, boardZ: .03, boardS: 2.55, boardGap: .172, pot: V3(0, 0, .285), deck: V3(.15, 0, -.52), muck: V3(-.15, 0, -.52), bet0: V3(0, 0, .52), stack0: V3(.31, 0, .80), btn0: V3(-.31, 0, .82), holeZ: 1.00, holeS: 2.5, holeGap: .172, oppS: 1.75, chipS: 1.5}
    : {textZ: -.385, boardZ: .005, boardS: 2.25, boardGap: .149, pot: V3(0, 0, .20), deck: V3(.60, 0, .16), muck: V3(-.60, 0, .16), bet0: V3(0, 0, .35), stack0: V3(.33, 0, .50), btn0: V3(-.27, 0, .53), holeZ: .665, holeS: 1.95, holeGap: .131, oppS: 1.5, chipS: 1.12});
  const {A, B} = tableSize(p);
  seats = SEATS[m].map(d => { const t = d * Math.PI / 180, c = Math.cos(t), s = Math.sin(t); const P = V3(A * c, 0, B * s), n = V3(-c / A, 0, -s / B).normalize(), ctr = P.clone().negate().normalize(); n.lerp(ctr, .45).normalize(); return {P, n, r: V3(-n.z, 0, n.x), yaw: Math.atan2(-n.x, -n.z)}; });
  if (tableGroup){ scene.remove(tableGroup); tableGroup.traverse(o => o.geometry?.dispose()); }
  tableGroup = buildTable(p, L, T); scene.add(tableGroup);
  car.rotation.y = p ? Math.PI / 2 : 0; car.position.set(0, 0, p ? -.9 : 0); room.parts.S2.visible = p; setRoof(); scenery.sides[1].visible = p;
  outside.position.set(p ? -3 : .6, 1.9, p ? -.6 : -3);
  placeRail();
  if (deck) deck.position.copy(L.deck).setY(FELT_Y);
  chairs.forEach((c, i) => placeSeat(c, i)); people.forEach((q, i) => q && placePerson(q.root, i));
  resetChips(); return true;
}
function setRoof(){ const p = mode === 'p', up = !p || !started; room.parts.roof.visible = up; room.parts.roofNear.visible = p && !started; lamp.traverse(o => { if (o.isMesh) o.visible = up; o.castShadow = false; }); }
const at = (i, inward, side = 0, y = FELT_Y) => { const s = seats[i]; return s.P.clone().addScaledVector(s.n, inward).addScaledVector(s.r, side).setY(y); };
const stackPos = i => i === 0 ? L.stack0.clone() : at(i, .275, mode === 'p' ? .175 : .165);
const betPos = i => i === 0 ? L.bet0.clone() : mode === 'p' ? at(i, .43).add(V3(0, 0, i === 2 || i === 5 ? -.12 : i === 1 || i === 6 ? .10 : 0)) : at(i, .485);      // on a tall screen, bets step aside so they never cover the community cards
const buttonPos = i => i === 0 ? L.btn0.clone() : at(i, .285, mode === 'p' ? -.17 : -.145);
const tilt = () => mode === 'p' ? .5 : .80, boardY = () => FELT_Y + .010 + CARD_H * L.boardS / 2 * Math.sin(tilt());      // how far your cards and the community cards lean back
let rail = null;
function placeRail(){      // a brass lip in front, a walnut rest behind
  if (rail) scene.remove(rail); rail = new THREE.Group(); const w = L.boardGap * 5 + .012, h = CARD_H * L.boardS, a = tilt();
  const lip = new THREE.Mesh(new THREE.BoxGeometry(w, .013, .007), T.brass); lip.position.set(0, FELT_Y + .0065, L.boardZ + h / 2 * Math.cos(a) + .006); const base = new THREE.Mesh(new THREE.BoxGeometry(w, .006, h * .62), T.brass); base.position.set(0, FELT_Y + .003, L.boardZ + h / 2 * Math.cos(a) - h * .29);
  const rest = new THREE.Mesh(new THREE.BoxGeometry(w, .006, h * .80), new THREE.MeshStandardMaterial({map: T.walnut, roughness: .5})); rest.position.set(0, FELT_Y + .010 + h * .40 * Math.sin(a) - .006 * Math.cos(a), L.boardZ + h / 2 * Math.cos(a) - h * .40 * Math.cos(a) - .006 * Math.sin(a)); rest.rotation.x = a;
  for (const m of [lip, base, rest]){ m.castShadow = m.receiveShadow = true; rail.add(m); } scene.add(rail);
}
const holePos = (i, k) => i === 0 ? V3((k - .5) * L.holeGap, FELT_Y + .072 * L.holeS / 1.95, L.holeZ) : at(i, .315, (k - .5) * (CARD_W * L.oppS + .006), FELT_Y + CARD_T);
function placeSeat(c, i){ const s = seats[i + 1]; c.position.copy(s.P).addScaledVector(s.n, -.20); c.rotation.y = Math.atan2(s.n.x, s.n.z); }
function placePerson(o, i){ const s = seats[i], c = CAST[seated[i]]; o.position.y = 0; o.position.copy(s.P).addScaledVector(s.n, -.165).setY(c?.sex === 'm' ? -.034 : -.012); o.rotation.y = Math.atan2(s.n.x, s.n.z); }

/* =====================================================================  WORLD  */
let T, room, car, scenery, lamp; const chairs = [], people = [], seated = [];
async function seatPerson(i, name){
  if (seated[i] === name) return; seated[i] = name; const c = CAST[name] || CAST.Ashworth, gltf = await loadPerson(c.file); if (seated[i] !== name) return;
  const old = people[i]; if (old) scene.remove(old.root);
  const p = new Person(gltf, c.sex, i * 3 + name.length); p.habit = c.gesture; placePerson(p.root, i); p.update(.016); people[i] = p; scene.add(p.root);
}
async function buildWorld(progress){
  let done = 0; const step = p => p.then(r => { progress(++done / 12); return r; });
  const names = G.players.slice(1).map(p => p.name);
  const [, , tx] = await Promise.all([step(loadMoves()), step(loadCourts()), step(loadTextures()), step(Promise.all(['64px "League Gothic"', '500 20px "Libre Franklin"'].map(f => document.fonts.load(f)))), ...names.map(n => step(loadPerson(CAST[n].file)))]);
  T = tx; car = new THREE.Group(); scene.add(car); room = await step(loadRoom(T, 2.2 * Math.PI * 1.6)); car.add(room.group);
  scenery = new Scenery(); car.add(scenery.group);
  const cg = chairGeometry(); for (let i = 1; i < NUM_SEATS; i++){ const c = buildChair(T, cg); chairs.push(c); scene.add(c); }
  lamp = buildLamp(T, .66); lamp.position.set(0, 2.52, -.02); scene.add(lamp);        // the lamp itself; the light comes from the house light so it never makes a hot spot
  lampSpot.position.set(0, 2.9, .25); lampSpot.target.position.set(0, .7, 0); scene.add(lampSpot, lampSpot.target);
  scene.add(...fills, outside, sweep);
  setLayout(); buildCards(scene); buildChips(scene); deck = buildDeck(); deck.position.copy(L.deck).setY(FELT_Y); scene.add(deck); buildButton();
  await Promise.all(names.map((n, i) => seatPerson(i + 1, n)));
  // reflections: photograph the finished room from the middle of the table and use that as the light all round
  setScenery(0); room.parts.S2.visible = room.parts.roof.visible = room.parts.roofNear.visible = true; scenery.sides[1].visible = true; const hidden = [tableGroup, deck, ...chairs, ...people.filter(Boolean).map(p => p.root)]; hidden.forEach(o => { o.visible = false; });
  const rt = new THREE.WebGLCubeRenderTarget(256, {type: THREE.HalfFloatType}), cube = new THREE.CubeCamera(.1, 30, rt); cube.position.set(0, 1.25, .35); const tm = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping; scenery.update(0, camera); cube.update(renderer, scene); renderer.toneMapping = tm;
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromCubemap(rt.texture).texture; scene.environmentIntensity = 1.15; rt.dispose(); pm.dispose(); hidden.forEach(o => { o.visible = true; }); room.parts.S2.visible = scenery.sides[1].visible = mode === 'p'; setRoof();
  progress(1);
}
let journey = 0, journeyT = 0;
function setScenery(p){ const leg = legAt(p); scenery.set(leg); const n = Math.min(1, leg.night), d = Math.max(0, leg.night - 1), g = Math.max(1 - n, d); outside.color.setRGB(.34 + .66 * g, .46 + .02 * g, .85 - .55 * g); outside.intensity = .55 + 1.5 * g; }
let btnD = null;
function buildButton(){ const [c, x] = (() => { const c = document.createElement('canvas'); c.width = c.height = 256; return [c, c.getContext('2d')]; })(); x.fillStyle = '#f3eee0'; x.fillRect(0, 0, 256, 256); x.strokeStyle = '#1b1713'; x.lineWidth = 5; x.beginPath(); x.arc(128, 128, 108, 0, 7); x.stroke(); x.fillStyle = '#1b1713'; x.font = '78px "League Gothic"'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.letterSpacing = '2px'; x.fillText('DEALER', 129, 134);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.MeshPhysicalMaterial({color: 0xcfc8b6, roughness: .5, envMapIntensity: .4}), f = m.clone(); f.map = t; f.color.set(0xd8d8d8); btnD = new THREE.Mesh(new THREE.CylinderGeometry(.030, .030, .008, 48), [m, f, m]); btnD.castShadow = btnD.receiveShadow = true; btnD.visible = false; btnD.userData.t = V3(); scene.add(btnD); }

/* =====================================================================  PICTURE  */
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(innerWidth, innerHeight, {type: THREE.HalfFloatType, samples: 4}));
composer.addPass(new RenderPass(scene, camera)); composer.addPass(new OutputPass());
const film = new ShaderPass({uniforms: {tDiffuse: {value: null}, uT: {value: 0}, uFade: {value: 0}}, vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `varying vec2 v; uniform sampler2D tDiffuse; uniform float uT,uFade; float h(vec2 p){ p=fract(p*vec2(443.897,441.423)); p+=dot(p,p.yx+19.19); return fract((p.x+p.y)*p.x); }
  void main(){ vec3 c=texture2D(tDiffuse,v).rgb; float l=dot(c,vec3(.3,.59,.11)); c=mix(c,c*vec3(.93,1.0,1.06)+vec3(.0,.004,.010),(1.-smoothstep(0.,.35,l))*.6); c=mix(vec3(l),c,1.06); vec2 q=v-.5; c*=1.-dot(q,q)*.62; c+=(h(v+fract(uT))-.5)*.030*(1.-l*.6); gl_FragColor=vec4(c*uFade,1.); }`}); composer.addPass(film);

/* =====================================================================  CAMERA  */
const shots = {}; let shot = 'title', camPos = V3(0, 1.5, 2), camLook = V3(0, 1, 0), camSpeed = 1.4, mouseX = 0, mouseY = 0, headerBottom = 60; const _f = V3();
/* Find the camera position along `dir` where every listed point just fits the free part of the screen. */
function fit(dir, pts, box, fov, start){
  camera.fov = fov; camera.updateProjectionMatrix(); const w = innerWidth, h = innerHeight, look = start.clone(), cx = (box.l + box.r) / 2, cy = (box.t + box.b) / 2, right = V3(-dir.z, 0, dir.x).normalize().multiplyScalar(-1); let b;
  const place = d => { look.copy(start); for (let k = 0; k < 7; k++){ camera.position.copy(look).addScaledVector(dir, d); camera.lookAt(look); camera.updateMatrixWorld(); b = {l: 1e9, t: 1e9, r: -1e9, b: -1e9}; for (const p of pts){ _f.copy(p).project(camera); const x = (_f.x + 1) / 2 * w, y = (1 - _f.y) / 2 * h; b.l = Math.min(b.l, x); b.r = Math.max(b.r, x); b.t = Math.min(b.t, y); b.b = Math.max(b.b, y); } const px = 2 * d * Math.tan(fov * Math.PI / 360) / h; look.x += ((b.l + b.r) / 2 - cx) * px; look.y -= ((b.t + b.b) / 2 - cy) * px; } return b.r - b.l <= box.r - box.l && b.b - b.t <= box.b - box.t; };
  let lo = .5, hi = 14; for (let n = 0; n < 18; n++){ const m = (lo + hi) / 2; place(m) ? hi = m : lo = m; } place(hi); return {look: look.clone(), pos: look.clone().addScaledVector(dir, hi), fov};
}
function frame(){
  const w = innerWidth, h = innerHeight, a = w / h; camera.aspect = a; renderer.setPixelRatio(quality.dpr); renderer.setSize(w, h, false); composer.setPixelRatio(quality.dpr); composer.setSize(w, h);
  if (setLayout()) render();
  const dock = $('dock').getBoundingClientRect(), short = h < 520 && a > .9; headerBottom = document.querySelector('header').getBoundingClientRect().bottom;
  const {A, B} = tableSize(mode === 'p'), rail = [], heads = []; for (let k = 0; k < 40; k++){ const t = k / 40 * Math.PI * 2; rail.push(V3(A * Math.cos(t), RAIL_Y, B * Math.sin(t))); } for (let i = 1; i < NUM_SEATS; i++) heads.push(seats[i].P.clone().addScaledVector(seats[i].n, -.1).setY(1.46));
  const box = {l: 4, r: w - 4, t: headerBottom + (mode === 'p' ? 56 : short ? 30 : 58), b: dock.top - 4}; if (short){ box.r = dock.left - 4; box.b = h - 4; }
  const dir = (deg, yaw = 0) => { const e = deg * Math.PI / 180, y = yaw * Math.PI / 180; return V3(Math.sin(y) * Math.cos(e), Math.sin(e), Math.cos(y) * Math.cos(e)); };
  if (mode === 'p'){
    const all = [V3(-.66, .75, .35), V3(.66, .75, .35), V3(0, .75, 1.32), V3(-.3, 1.34, -1.42), V3(.3, 1.34, -1.42)];
    shots.wide = fit(dir(47), all, box, 50, V3(0, .8, 0)); shots.you = fit(dir(53), [V3(-.62, .75, .35), V3(.62, .75, .35), V3(0, .75, 1.30), V3(0, 1.30, -1.36)], box, 50, V3(0, .8, .1));
  } else {
    const c = heads.slice(1, 5);
    shots.wide = fit(dir(27), [...rail.filter(p => p.z > -.3 && Math.abs(p.x) < 1.25), ...c, V3(-1.5, 1.2, .05), V3(1.5, 1.2, .05)], box, 40, V3(0, .9, 0));
    shots.you = fit(dir(35), [V3(-1.0, .75, .1), V3(1.0, .75, .1), V3(-.85, .75, -.5), V3(.85, .75, -.5), V3(0, .74, .76), V3(-.5, 1.47, -.86), V3(.5, 1.47, -.86)], box, 40, V3(0, .8, .05));
  }
  shots.title = mode === 'p' ? {pos: V3(.62, 1.62, 1.95), look: V3(-.30, .86, -.9), fov: 60} : {pos: V3(1.55, 1.42, 1.75), look: V3(-.35, 1.10, -.75), fov: 42};
}
addEventListener('resize', frame); addEventListener('pointermove', e => { if (e.pointerType === 'mouse'){ mouseX = e.clientX / innerWidth - .5; mouseY = e.clientY / innerHeight - .5; } });
let fovNow = 42, boardHold = 0;
function pickShot(){ if (!started) return 'title'; if (G.turn === 0 || boardHold > 0 || G.showdown) return 'you'; return 'wide'; }

/* =====================================================================  LOOK CLOSER AT YOUR CARDS  (hover, or tap on a phone) */
let zoom = false, tapZoom = false; const _b3 = new THREE.Box3(), _bv = V3();
function overMyCards(e){
  const me = G.players[0]; if (!me || me.folded || me.hand.length !== 2) return false; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const c of me.hand){ const g = cardObjs.get(c.r + '-' + c.s); if (!g?.visible) return false; _b3.setFromObject(g); for (let k = 0; k < 8; k++){ _bv.set(k & 1 ? _b3.max.x : _b3.min.x, k & 2 ? _b3.max.y : _b3.min.y, k & 4 ? _b3.max.z : _b3.min.z).project(camera); const x = (_bv.x + 1) / 2 * innerWidth, y = (1 - _bv.y) / 2 * innerHeight; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } }
  return e.clientX >= x0 - 6 && e.clientX <= x1 + 6 && e.clientY >= y0 - 6 && e.clientY <= y1 + 6;
}
const setZoom = z => { if (z !== zoom){ zoom = z; render(); } }; let down = null;
canvas.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') setZoom(overMyCards(e)); }); canvas.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') setZoom(false); });
canvas.addEventListener('pointerdown', e => { down = {x: e.clientX, y: e.clientY, t: performance.now()}; });
canvas.addEventListener('pointerup', e => { if (e.pointerType === 'mouse' || !down) return; const ok = Math.hypot(e.clientX - down.x, e.clientY - down.y) < 12 && performance.now() - down.t < 500; down = null; if (ok && overMyCards(e)){ tapZoom = !tapZoom; setZoom(tapZoom); } });

/* =====================================================================  STATE -> TABLE  */
const labelBox = $('labels'), plates = [], betTags = [];
for (let i = 0; i < NUM_SEATS; i++){
  let p; if (i === 0) p = $('me'); else { p = document.createElement('div'); p.className = 'plate'; p.innerHTML = '<div class="rv"><img alt=""><img alt=""></div><div class="act"></div><div class="brass"><div class="nm"></div><div class="ch"></div><div class="hn"></div><div class="turnbar"></div></div><div class="bdgs"><span class="d">D</span><span class="sb">SB</span><span class="bb">BB</span></div>'; labelBox.appendChild(p); }
  plates.push(p); const t = document.createElement('div'); t.className = 'tag'; t.style.display = 'none'; labelBox.appendChild(t); betTags.push(t);
}
const potTag = document.createElement('div'); potTag.className = 'tag pot'; labelBox.appendChild(potTag);
// how bright the cards are, whatever the lamp does; 4 is the default
const SHINE = [{name: 'Dimmest', k: .22}, {name: 'Dim', k: .33}, {name: 'Soft', k: .50}, {name: 'Bright', k: .85}, {name: 'Shiny', k: 2.0}];
let shine = 3; try { const v = parseInt(localStorage.getItem('no-limit-shine')); if (SHINE[v]) shine = v; } catch (e) {}
export const UI = {
  turnTimer(i, ms){ plates[i].style.setProperty('--t', ms + 'ms'); if (i === 0){ sfx.turn(); return; } const p = people[i]; if (p && Math.random() < .2 && !p.busy) p.gesture(p.habit); },
  arrive(){ sfx.horn(); },
};
const qFrom = (pitch, yaw, roll) => new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ'));
const seen = {bets: [], folded: [], winner: [], board: 0, hand: 0}, ACTION = {'FOLD': 'Folds', 'CHECK': 'Checks', 'CALL': 'Calls', 'ALL IN': 'All in', 'YOUR TURN': 'Your turn', 'THINKING…': 'Thinking'};
const actionText = a => ACTION[a] || a.replace('SB ', 'Small blind ').replace('BB ', 'Big blind ').replace('RAISE ', 'Raises to ').replace('BET ', 'Bets ');

export function render(){
  if (!G.players.length || !plates.length) return;
  const winSet = new Set(); if (G.showdown) G.players.forEach(p => { if (p.winner && p.bestCards) p.bestCards.forEach(c => winSet.add(c)); });
  G.players.forEach((p, i) => {
    const pl = plates[i], q = s => pl.querySelector(s), acting = G.turn === i; pl.classList.toggle('turn', acting); pl.classList.toggle('folded', p.folded || !p.inHand); pl.classList.toggle('winner', !!p.winner);
    q('.nm').textContent = p.isHuman ? 'You' : p.name; q('.ch').textContent = p.inHand || p.chips > 0 ? fmt(p.chips) : 'Out';
    const act = q('.act'); act.textContent = actionText(p.lastAction); act.className = 'act' + (p.lastAction ? ' show' : '') + (p.lastAction === 'ALL IN' ? ' allin' : p.lastAction === 'FOLD' ? ' fold' : /RAISE|BET/.test(p.lastAction) ? ' up' : '');
    let hn = ''; if (G.showdown && p.handLabel && !p.folded) hn = p.handLabel; else if (p.isHuman && p.hand.length === 2 && !p.folded) hn = G.board.length ? E.handName(E.bestHand([...p.hand, ...G.board]).score) : p.hand[0].r === p.hand[1].r ? 'Pocket pair' : ''; q('.hn').textContent = hn.charAt(0) + hn.slice(1).toLowerCase();
    const live = G.handNo > 0 && G.dealer >= 0, bd = pl.querySelectorAll('.bdgs span'); bd[0].classList.toggle('on', live && G.dealer === i); bd[1].classList.toggle('on', live && G.sbSeat === i); bd[2].classList.toggle('on', live && G.bbSeat === i);
    const rv = q('.rv'), show = !!rv && (G.showdown || G.revealAll) && p.inHand && !p.folded && p.hand.length === 2; pl.classList.toggle('reveal', show);
    if (show){ const key = G.handNo + ':' + p.hand.map(c => c.r + '-' + c.s).join(','), im = rv.querySelectorAll('img'); if (rv.dataset.k !== key){ rv.dataset.k = key; p.hand.forEach((c, k) => { im[k].src = cardImage(c); im[k].alt = E.cardText(c); }); } p.hand.forEach((c, k) => im[k].classList.toggle('win', winSet.has(c))); rv.classList.toggle('dim', winSet.size > 0); }
    betTags[i].textContent = p.bet > 0 ? fmt(p.bet) : ''; betTags[i].style.display = p.bet > 0 ? '' : 'none';
    // people act out what they do
    const who = people[i]; if (p.bet > (seen.bets[i] || 0)){ sfx.chip(); who?.reach(betPos(i)); } if (p.folded && !seen.folded[i] && who) who.reach(at(i, .43)); if (p.winner && !seen.winner[i] && who) who.gesture(p.name.length % 2 ? 'stretch' : 'shrug2');
    seen.bets[i] = p.bet; seen.folded[i] = p.folded; seen.winner[i] = p.winner; if (i > 0 && started && seated[i] !== p.name) seatPerson(i, p.name);
  });
  const tableBets = G.players.reduce((s, p) => s + p.bet, 0), pile = G.displayPot != null ? G.displayPot : E.potTotal() - tableBets, pot = G.displayPot != null ? G.displayPot : E.potTotal(); potTag.textContent = 'Pot ' + fmt(pot); potTag.style.display = pot > 0 ? '' : 'none';
  if (G.board.length > seen.board){ boardHold = 2.6; } seen.board = G.board.length;
  drawHud(); if (!cardObjs.size) return;
  // cards
  const want = new Map(), key = c => c.r + '-' + c.s; let muck = 0;
  // the community cards stand in a rail, tilted toward you exactly like your own two and drawn at the same brightness
  G.board.forEach((c, k) => { const win = winSet.has(c); want.set(key(c), {pos: V3((k - 2) * L.boardGap, boardY() + (win ? .020 : 0), L.boardZ), q: qFrom(tilt(), 0, 0), dim: winSet.size && !win, sc: L.boardS}); });
  G.players.forEach((p, i) => p.hand.forEach((c, k) => {
    if (p.folded){ want.set(key(c), {pos: L.muck.clone().add(V3((hash(c.r * 7 + c.s) - .5) * .05, FELT_Y + CARD_T * (.6 + muck++ * 1.2), (hash(c.r * 3 + c.s) - .5) * .04)), q: qFrom(0, (hash(c.r + c.s * 13) - .5) * 1.3, Math.PI), sc: L.oppS}); return; }
    const win = winSet.has(c), pos = holePos(i, k); if (p.isHuman){ if (zoom) pos.add(V3((k - .5) * L.holeGap * .42, .105, .02)); want.set(key(c), {pos, q: qFrom(tilt(), (k - .5) * -.07, (k - .5) * -.03), dim: winSet.size && !win, sc: L.holeS * (zoom ? 1.42 : 1)}); return; }
    const up = G.showdown || G.revealAll; if (win) pos.y += .012; want.set(key(c), {pos, q: qFrom(0, seats[i].yaw + (k - .5) * -.10, up ? 0 : Math.PI), dim: winSet.size && !win, sc: L.oppS});
  }));
  cardObjs.forEach((g, k) => { const w = want.get(k), u = g.userData; if (!w){ g.visible = false; return; }
    if (!g.visible || u.handNo !== G.handNo){ g.visible = true; u.handNo = G.handNo; u.base.copy(L.deck).setY(FELT_Y + .03); g.position.copy(u.base); g.quaternion.copy(qFrom(0, .2, Math.PI)); g.scale.setScalar(L.oppS); sfx.card(); }
    u.tPos.copy(w.pos); u.tQuat.copy(w.q); u.tScale = w.sc; u.faceMat.color.setScalar(SHINE[shine].k * (w.dim ? .4 : 1)); });
  // chips
  const stacks = []; G.players.forEach((p, i) => { const s = seats[i]; if (p.chips > 0) stacks.push({id: 's' + i, seed: i + 1, amount: p.chips, pos: stackPos(i), right: s.r, out: s.n, perRow: i === 0 ? 3 : 2, maxH: 11, maxCols: 6, scale: L.chipS}); if (p.bet > 0) stacks.push({id: 'b' + i, seed: i + 40, amount: p.bet, pos: betPos(i), right: s.r, out: s.n, perRow: 3, maxH: 9, maxCols: 4, scale: L.chipS}); });
  if (pile > 0) stacks.push({id: 'pot', seed: 99, amount: pile, pos: L.pot, right: V3(1, 0, 0), out: V3(0, 0, 1), perRow: 5, maxH: 8, maxCols: 9, scale: L.chipS}); layoutChips(stacks, FELT_Y);
  if (G.dealer >= 0 && G.handNo){ const t = buttonPos(G.dealer).setY(FELT_Y + .0045); if (!btnD.visible){ btnD.visible = true; btnD.position.copy(t); } btnD.userData.t.copy(t); }
}
function drawHud(){
  const lvl = Math.floor(Math.max(0, G.handNo - 1) / E.HANDS_PER_LEVEL), into = G.handNo ? (G.handNo - 1) % E.HANDS_PER_LEVEL : 0, left = E.HANDS_PER_LEVEL - into; journeyT = lvl + into / E.HANDS_PER_LEVEL;
  $('hudBlinds').textContent = fmt(E.SMALL_BLIND) + ' / ' + fmt(E.BIG_BLIND); $('hudHand').textContent = G.handNo || 1; $('from').textContent = stationName(lvl); $('to').textContent = stationName(lvl + 1); $('hudNext').textContent = left === 1 ? 'Blinds rise next hand' : `Blinds rise in ${left} hands`; $('train').style.left = into / E.HANDS_PER_LEVEL * 100 + '%'; $('rb').hidden = !G.rebuys; $('hudRebuys').textContent = G.rebuys;
  document.querySelectorAll('.ticket').forEach(t => { t.dataset.no = 'No. ' + String(G.handNo).padStart(4, '0'); });
}

/* chips slide across to whoever won them */
const flights = new Set();
export function flyChips(w, amount){
  return new Promise(resolve => {
    const i = G.players.indexOf(w), to = stackPos(i).setY(FELT_Y), parts = []; breakdown(amount).forEach(([d, n]) => { for (let k = 0; k < Math.min(n, 6); k++) parts.push(d); }); const n = Math.max(5, Math.min(18, parts.length)), list = [];
    for (let k = 0; k < n; k++){ const m = new THREE.Mesh(chipGeo, chipMeshes[parts[k % parts.length]].material); m.castShadow = true; m.scale.setScalar(L.chipS); const from = L.pot.clone().add(V3((hash(k) - .5) * .20, FELT_Y + CHIP_H * (1 + k % 4), (hash(k + 3) - .5) * .08)); m.position.copy(from); scene.add(m); list.push({m, from, dest: to.clone().add(V3((hash(k + 7) - .5) * .07, .02 + k * .002, (hash(k + 8) - .5) * .07)), delay: k * .045, spin: (hash(k + 11) - .5) * 9}); }
    people[i]?.reach(betPos(i), 1.5); sfx.chips(5);
    flights.add({t: 0, dur: .8 + n * .045, list, done(){ list.forEach(o => scene.remove(o.m)); w.chips += amount; G.displayPot = Math.max(0, (G.displayPot || 0) - amount); render(); sfx.chips(6); if (w.isHuman) sfx.win(); const g = document.createElement('div'); g.className = 'gain'; g.textContent = '+' + fmt(amount); const s = toScreen(to.clone().setY(.95)); g.style.transform = `translate(${s.x}px,${s.y}px) translate(-50%,-50%)`; labelBox.appendChild(g); setTimeout(() => g.remove(), 1900); resolve(); }});
  });
}
function updateFlights(dt){ for (const f of flights){ f.t += dt; for (const o of f.list){ const k = Math.min(1, Math.max(0, (f.t - o.delay) / .7)), e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; o.m.position.lerpVectors(o.from, o.dest, e); o.m.position.y += Math.sin(Math.PI * e) * .11; o.m.rotation.set(o.spin * e * .25, o.spin * e, o.spin * e * .15); } if (f.t >= f.dur){ flights.delete(f); f.done(); } } }

/* =====================================================================  LABELS  */
const _v = V3(); function toScreen(v){ _v.copy(v).project(camera); return {x: (_v.x + 1) / 2 * innerWidth, y: (1 - _v.y) / 2 * innerHeight}; }
function placeLabels(){
  const boxes = [], sizes = placeLabels.sizes || (placeLabels.sizes = []); const fresh = (placeLabels.n = (placeLabels.n || 0) + 1) % 12 === 1;
  for (let i = 1; i < NUM_SEATS; i++){ const h = people[i]?.bones.Head; if (!h) continue; const pl = plates[i], rv = pl.classList.contains('reveal'); if (fresh || sizes[i]?.rv !== rv) sizes[i] = {w: Math.max(pl.offsetWidth, pl.querySelector('.act').offsetWidth), h: pl.offsetHeight + (rv ? pl.firstChild.offsetHeight + 6 : 0), ph: pl.offsetHeight, rv}; const z = sizes[i]; if (mode === 'p' && i !== 3 && i !== 4) _v.copy(seats[i].P).setY(.93); else { h.getWorldPosition(_v); _v.y += .24; } const s = toScreen(_v), hw = z.w / 2 + (mode === 'p' ? 5 : 14); boxes.push({pl, w: z.w, h: z.h, x: Math.min(innerWidth - hw, Math.max(hw, s.x)), y: Math.max(headerBottom + z.h + 2, s.y)}); }
  boxes.sort((a, b) => a.y - b.y); for (let j = 1; j < boxes.length; j++){ const b = boxes[j]; for (let k = 0; k < j; k++){ const o = boxes[k]; if (Math.abs(b.x - o.x) < (b.w + o.w) / 2 + 3 && b.y - b.h < o.y + 3 && b.y > o.y - o.h) b.y = o.y + b.h + 3; } }
  for (const b of boxes) b.pl.style.transform = `translate(${b.x.toFixed(1)}px,${b.y.toFixed(1)}px) translate(-50%,-100%)`;
  for (let i = 0; i < NUM_SEATS; i++) if (betTags[i].style.display !== 'none'){ const p = betPos(i); const s = toScreen(p.setY(FELT_Y).add(V3(0, 0, mode === 'p' ? .10 : .058))); betTags[i].style.transform = `translate(${s.x.toFixed(1)}px,${s.y.toFixed(1)}px) translate(-50%,-50%)`; }
  const s = toScreen(L.pot.clone().add(mode === 'p' ? V3(0, FELT_Y, .125) : V3(0, FELT_Y, .088))); potTag.style.transform = `translate(${s.x.toFixed(1)}px,${s.y.toFixed(1)}px) translate(-50%,-50%)`;
}

/* =====================================================================  LOOP  */
let time = 0, speed = 0, tickNo = 0; const clock = new THREE.Clock(), eye = V3(), lookC = V3();
function step(dt, draw = true){
  time += dt; const t = time;
  // the train: gathering speed, swaying, the lamp following a beat behind
  speed += ((started ? 24 : 15) - speed) * (1 - Math.exp(-dt * .5)); scenery.speed = speed; const sway = still ? 0 : 1;
  const roll = sway * (Math.sin(t * .9) * .5 + Math.sin(t * 1.7 + 1) * .3 + Math.sin(t * 4.3) * .08); lamp.rotation.set(roll * .012 + sway * Math.sin(t * 2.05 + .8) * .010, 0, sway * (Math.sin(t * 1.93) * .020 + Math.sin(t * .61) * .012));
  journey += (journeyT - journey) * (1 - Math.exp(-dt * .35)); setScenery(journey); boardHold = Math.max(0, boardHold - dt);
  // camera
  const s = shots[pickShot()]; if (pickShot() !== shot){ shot = pickShot(); camSpeed = 0; } camSpeed += ((still ? 6 : 1.9) - camSpeed) * (1 - Math.exp(-dt * 1.6)); const k = 1 - Math.exp(-dt * camSpeed); camPos.lerp(s.pos, k); camLook.lerp(s.look, k); fovNow += (s.fov - fovNow) * k;
  eye.copy(camPos).add(V3(mouseX * .10 + sway * (Math.sin(t * .23) * .012 + roll * .003), -mouseY * .06 + sway * Math.sin(t * 5.1) * .0008 * Math.min(1, speed / 20), 0)); if (shot === 'title') eye.x += Math.sin(t * .11) * .14 * sway;
  camera.position.copy(eye); camera.lookAt(lookC.copy(camLook)); if (Math.abs(camera.fov - fovNow) > .01){ camera.fov = fovNow; } camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  scenery.update(dt, camera); if (scenery.sweep){ sweep.userData.x = 3.4; scenery.sweep = 0; } if (sweep.userData.x > -4){ sweep.userData.x -= dt * 13; const x = sweep.userData.x; mode === 'p' ? sweep.position.set(-1.55, 1.7, x) : sweep.position.set(x, 1.7, -1.55); sweep.intensity = 3.4 * Math.max(0, 1 - Math.abs(x) / 3.4) * sway; }
  // cards glide, lifting as they travel
  const a = 1 - Math.exp(-dt * 7.5), b = 1 - Math.exp(-dt * 7); cardObjs.forEach(g => { if (!g.visible) return; const u = g.userData; u.base.lerp(u.tPos, a); g.position.copy(u.base); g.position.y += Math.min(.10, u.base.distanceTo(u.tPos) * .24); g.quaternion.slerp(u.tQuat, b); g.scale.setScalar(g.scale.x + (u.tScale - g.scale.x) * a); }); if (btnD) btnD.position.lerp(btnD.userData.t, 1 - Math.exp(-dt * 4));
  // people watch whoever is acting; the one acting looks at the board and their cards
  for (let i = 1; i < NUM_SEATS; i++){ const p = people[i]; if (!p) continue; const tgt = p.tgt || (p.tgt = V3()); if (G.turn === i) tgt.set(0, FELT_Y, 0).lerp(holePos(i, 0), .5 + .5 * Math.sin(t * .8 + i)); else if (G.turn === 0) tgt.copy(eye); else if (G.turn > 0 && people[G.turn]) people[G.turn].bones.Head.getWorldPosition(tgt); else if (boardHold > 0 || G.showdown) tgt.set(0, FELT_Y, 0); else tgt.set(Math.sin(t * .13 + i * 2) * 1.2, 1.1, Math.cos(t * .17 + i) * .8); p.lookAt(tgt); p.update(dt); }
  updateFlights(dt); film.uniforms.uT.value = t % 10; film.uniforms.uFade.value = Math.min(1, film.uniforms.uFade.value + dt * .9); if (draw){ placeLabels(); lampSpot.shadow.needsUpdate = (tickNo++ & 1) === 0; composer.render(dt); }
}
/* If the machine can't hold a smooth picture, trade sharpness first, then shadows and glow. */
let slow = 0, frames = 0;
function watch(dt){ if (!started || document.hidden || frames++ < 60) return; slow += (dt > 1 / 40 ? 1 : -1.5); slow = Math.max(0, slow); if (slow > 45 && quality.level < 3){ slow = 0; frames = 0; quality.level++; if (quality.level === 1) quality.dpr = Math.min(quality.dpr, 1.15); if (quality.level === 2) quality.dpr = Math.min(quality.dpr, 1); if (quality.level === 3){ lampSpot.shadow.mapSize.setScalar(1024); lampSpot.shadow.map?.dispose(); lampSpot.shadow.map = null; } frame(); } }
function loop(){ const d = clock.getDelta(); step(Math.min(.05, d)); watch(d); requestAnimationFrame(loop); }

/* =====================================================================  CONTROLS  */
const punch = el => { sfx.punch(); el.classList.remove('punched'); void el.offsetWidth; el.classList.add('punched'); setTimeout(() => el.classList.remove('punched'), 700); };
$('btnFold').onclick = e => { punch(e.currentTarget); E.humanAct('fold'); };
$('btnCheck').onclick = e => { punch(e.currentTarget); E.humanAct(G.currentBet > E.human().bet ? 'call' : 'check'); };
$('btnRaise').onclick = () => { punch(document.querySelector('.raise')); E.humanAct('raise', E.clampRaise($('raiseInput').value)); };
$('btnAllIn').onclick = e => { punch(e.currentTarget); E.humanAct('allin'); };
$('raiseSlider').oninput = e => { $('raiseInput').value = e.target.value; }; $('raiseInput').onchange = e => E.setRaise(e.target.value);
$('btnHalf').onclick = () => { const p = E.human(), c = G.currentBet - p.bet; E.setRaise(G.currentBet + Math.round((E.potTotal() + c) / 2 / 10) * 10); };
$('btnPot').onclick = () => { const p = E.human(), c = G.currentBet - p.bet; E.setRaise(G.currentBet + E.potTotal() + c); };
document.addEventListener('keydown', e => { if (e.target.tagName === 'INPUT' || e.metaKey || e.ctrlKey || e.altKey || !E.isWaitingForYou()) return; const k = e.key.toLowerCase(); if (k === 'f') $('btnFold').click(); if (k === 'c' || k === 'k') $('btnCheck').click(); if (k === 'r' || k === 'b') $('btnRaise').click(); });
$('btnSound').onclick = () => { sfx.init(); if (started) sfx.train(); $('btnSound').textContent = sfx.toggle() ? 'Sound off' : 'Sound on'; };
/* pick a card design; the choice is remembered on this device */
let cardStyle = STYLES[0].id; try { cardStyle = localStorage.getItem('no-limit-cards') || cardStyle; } catch (e) {}
function chooseCards(id){
  cardStyle = id; setCardStyle(id); try { localStorage.setItem('no-limit-cards', id); } catch (e) {}
  document.querySelectorAll('#cardList button').forEach(b => b.setAttribute('aria-pressed', b.dataset.id === id)); plates.forEach(p => { const rv = p.querySelector('.rv'); if (rv) delete rv.dataset.k; }); render();
}
function buildCardPicker(){
  for (const st of STYLES){ const b = document.createElement('button'), row = document.createElement('div'); b.dataset.id = st.id; for (const c of [{r: 13, s: 1}, {r: 10, s: 0}, {r: 7, s: 2}, {r: 14, s: 3}]) row.appendChild(faceCanvas(c, st)); b.append(row, st.name); b.onclick = () => chooseCards(st.id); $('cardList').appendChild(b); }
  SHINE.forEach((s, i) => { const b = document.createElement('button'); b.textContent = `${i + 1} ${s.name}`; b.onclick = () => { shine = i; try { localStorage.setItem('no-limit-shine', i); } catch (e) {} mark(); render(); }; $('shineList').appendChild(b); });
  const mark = () => [...$('shineList').children].forEach((b, i) => b.setAttribute('aria-pressed', i === shine)); mark(); chooseCards(cardStyle);
}
$('btnCards').onclick = () => { $('cardPicker').hidden = !$('cardPicker').hidden; }; $('btnCardsDone').onclick = () => { $('cardPicker').hidden = true; };
$('btnStart').onclick = e => { sfx.init(); punch(e.currentTarget.closest('.bigticket')); sfx.train(); setTimeout(() => sfx.horn(), 500); setTimeout(() => { $('startOverlay').classList.remove('show'); document.body.classList.add('playing'); started = true; setRoof(); frame(); E.gameLoop(); }, 480); };

/* =====================================================================  ALL ABOARD  */
E.initPlayers(); drawHud();
try {
  await buildWorld(p => { $('bar').style.width = p * 100 + '%'; }); frame(); camPos.copy(shots.title.pos); camLook.copy(shots.title.look); fovNow = shots.title.fov; buildCardPicker(); render();
  log('Welcome aboard.'); $('edition').textContent = 'Edition ' + EDITION; window.__gridReady = true; $('loadMsg').hidden = true; $('edition').hidden = false; $('btnStart').disabled = false; $('btnStart').textContent = 'Board the train';
  if (params.has('still')){ window.__step = step; window.__set = f => f(); window.ready = 1; } else loop();
} catch (e) { console.error(e); $('loadMsg').textContent = 'The train could not load. Check your connection and reload the page.'; }
// exposed for tinkering in the browser console, as before
window.__poker = {G, eval5: E.eval5, bestHand: E.bestHand, handName: E.handName, shuffle: E.shuffle, freshShuffledDeck: E.freshShuffledDeck, secureRandomInt: E.secureRandomInt, estimateEquity: E.estimateEquity};
if (params.has('still')) Object.assign(window.__poker, {quality, people, camera, scene, shots, renderer, render, frame, T, room, lampSpot, fills, bounce, THREE, setJourney(j){ journey = journeyT = j; }, begin(){ started = true; setRoof(); $('startOverlay').classList.remove('show'); document.body.classList.add('playing'); frame(); }, cut(n){ camPos.copy(shots[n].pos); camLook.copy(shots[n].look); fovNow = shots[n].fov; }});
