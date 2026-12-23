/* The passengers: real scanned-and-rigged people (Microsoft Rocketbox, MIT) playing motion-captured
   "sitting at a table" moves. Every move is a list of bone rotations at 15 frames a second. */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const BASE = new URL('../assets/people/', import.meta.url).href;
let index = null, data = null;
const loader = new GLTFLoader();
loader.register(parser => { parser.textureLoader = new THREE.TextureLoader(); return {name: 'plain-images'}; });   // decode textures as ordinary images, which stricter hosts allow

export async function loadMoves(){
  const [j, b] = await Promise.all([fetch(BASE + 'moves.json').then(r => r.json()), fetch(BASE + 'moves.bin').then(r => r.arrayBuffer())]);
  index = j; data = new Int16Array(b);
}

// Long idles are cycled at random; the short ones are one-off gestures. The library's 'relaxed' and 'waiting'
// loops are left out on purpose: they fidget several times as much as these and pull the eye off the cards.
const IDLES = ['neutral', 'breathe', 'neutral2'];
const _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion(), _v = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler();

function sampleQuat(track, f, n, out){
  const [off, cnt] = track;
  if (cnt === 1) return out.set(data[off], data[off + 1], data[off + 2], data[off + 3]).normalize();
  f = Math.min(f, cnt - 1); const i = Math.floor(f), k = Math.min(i + 1, cnt - 1), a = off + i * 4, b = off + k * 4;
  out.set(data[a], data[a + 1], data[a + 2], data[a + 3]).normalize();
  _qb.set(data[b], data[b + 1], data[b + 2], data[b + 3]).normalize();
  return out.slerp(_qb, f - i);
}

export class Person {
  constructor(gltf, sex, seed = 0){
    this.sex = sex; this.root = new THREE.Group(); this.model = gltf.scene; this.root.add(this.model);
    this.bones = {}; this.meshes = [];
    this.model.traverse(o => {
      const nm = o.name.replace(/_/g, ' ');
      if (nm.startsWith('Bip01')) this.bones[nm.slice(5).trim() || 'root'] = o;
      if (o.isMesh){ this.meshes.push(o); o.castShadow = !/opacity|glasses/.test(o.material.name); o.receiveShadow = o.material.name !== 'opacity'; o.frustumCulled = false; }
    });
    this.names = Object.keys(this.bones);
    this.rest = {}; for (const n of this.names) this.rest[n] = this.bones[n].quaternion.clone();
    this.t = seed * 7.3; this.cur = null; this.prev = null; this.mix = 1; this.queue = [];
    this.blink = 1 + Math.random() * 3; this.look = {yaw: 0, pitch: 0, ty: 0, tp: 0};
    this.lean = 0; this.leanT = 0;
    this.start(IDLES[seed % IDLES.length], (seed * 3.7) % 9);
  }
  has(name){ return !!index.clips[this.sex + '_' + name]; }
  start(name, at = 0){
    if (!this.has(name)) name = 'neutral';
    this.prev = this.cur; this.cur = {name, clip: index.clips[this.sex + '_' + name], f: at * index.fps}; this.mix = this.prev ? 0 : 1;
  }
  gesture(name){ if (this.has(name) && this.cur.name !== name) this.start(name); }
  get busy(){ return !IDLES.includes(this.cur.name); }
  lookAt(world){ this.lookTarget = world; }

  update(dt){
    const C = this.cur; C.f += dt * index.fps * (this.busy ? 1 : .93);      // idles play a little slow, for calm
    if (this.prev){ this.prev.f = Math.min(this.prev.f + dt * index.fps, this.prev.clip.n - 1); this.mix = Math.min(1, this.mix + dt / 0.9); if (this.mix === 1) this.prev = null; }
    if (C.f >= C.clip.n - 1 - 0.9 * index.fps && !this.prev){
      const pool = IDLES.filter(n => n !== C.name && this.has(n)); this.start(pool[Math.floor(Math.random() * pool.length)], Math.random() * 3);
    }
    const u = this.mix * this.mix * (3 - 2 * this.mix), A = this.cur, B = this.prev;
    for (const n of this.names){
      const ta = A.clip.b[n]; const bone = this.bones[n];
      if (!ta) continue;
      sampleQuat(ta, A.f, A.clip.n, _qa);
      if (B && B.clip.b[n]){ const q0 = _q; sampleQuat(B.clip.b[n], B.f, B.clip.n, q0); q0.slerp(_qa, u); bone.quaternion.copy(q0); }
      else bone.quaternion.copy(_qa);
    }
    const p = A.clip.b['@p'], rt = this.bones.root;
    if (p && rt){ const at = (c, f) => { const [o, cnt] = c; const i = Math.min(Math.floor(f), cnt - 1) * 3 + o; return _v.set(data[i], data[i + 1], data[i + 2]).multiplyScalar(1 / 8192); };
      rt.position.copy(at(p, A.f)); if (B && B.clip.b['@p']){ _w.copy(rt.position); rt.position.copy(at(B.clip.b['@p'], B.f)).lerp(_w, u); } }
    this.post?.(dt);
  }
}

const _s = new THREE.Vector3(), _el = new THREE.Vector3(), _h = new THREE.Vector3(), _t = new THREE.Vector3(), _d = new THREE.Vector3(), _pq = new THREE.Quaternion(), _x = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
// turn a bone by a rotation given in world space
function turnWorld(bone, q){ bone.parent.getWorldQuaternion(_pq); const inv = _pq.clone().invert(); bone.quaternion.premultiply(inv.multiply(q).multiply(_pq)); }

Object.assign(Person.prototype, {
  /* put a hand out to a spot on the table and bring it back: pushing chips in, sliding cards away */
  reach(target, dur = 1.15, side = 'R'){ this.hand = {target: target.clone(), t: 0, dur, side}; },
  post(dt){
    this.root.updateWorldMatrix(true, false); this.bones.root.updateWorldMatrix(false, true);
    const B = this.bones;
    // eyes and head follow the action
    if (this.lookTarget && B.Head){
      B.Head.getWorldPosition(_s); _d.copy(this.lookTarget).sub(_s); this.root.getWorldQuaternion(_pq); _d.applyQuaternion(_pq.invert());
      const yaw = Math.max(-.8, Math.min(.8, Math.atan2(_d.x, _d.z))), pitch = Math.max(-.35, Math.min(.5, -Math.atan2(_d.y, Math.hypot(_d.x, _d.z)))), L = this.look, k = 1 - Math.exp(-dt * 1.5), w = this.busy ? .3 : .55;
      L.yaw += (yaw * w - L.yaw) * k; L.pitch += ((pitch - .12) * w * .8 - L.pitch) * k;
      this.root.getWorldQuaternion(_pq); const right = _x.set(1, 0, 0).applyQuaternion(_pq).clone();
      for (const [n, f] of [['Neck', .4], ['Head', .6]]){ const b = B[n]; if (!b) continue; turnWorld(b, _q.setFromAxisAngle(UP, L.yaw * f)); turnWorld(b, _q.setFromAxisAngle(right, L.pitch * f)); }
    }
    // blink
    this.blink -= dt; if (this.blink < -.16) this.blink = 1.6 + Math.random() * 4.5;
    const lid = this.blink < 0 ? Math.sin(Math.min(1, -this.blink / .16) * Math.PI) : 0;
    for (const n of ['LEyeBlinkTop', 'REyeBlinkTop']){ const b = B[n]; if (b) b.quaternion.copy(this.rest[n]).multiply(_q.setFromAxisAngle(_x.set(0, 0, 1), LID * lid)); }
    // the reaching arm: two-bone IK laid over the mocap
    if (this.hand){
      const H = this.hand; H.t += dt; const u = H.t / H.dur; if (u >= 1){ this.hand = null; return; }
      const w = u < .42 ? (1 - Math.cos(u / .42 * Math.PI)) / 2 : u < .56 ? 1 : (1 + Math.cos((u - .56) / .44 * Math.PI)) / 2;
      const up = B[H.side + ' UpperArm'], fo = B[H.side + ' Forearm'], ha = B[H.side + ' Hand']; if (!up || !fo || !ha) return;
      up.updateWorldMatrix(true, true); up.getWorldPosition(_s); fo.getWorldPosition(_el); ha.getWorldPosition(_h);
      const l1 = _s.distanceTo(_el), l2 = _el.distanceTo(_h); _t.copy(H.target); _t.y += .055 + .05 * Math.sin(u * Math.PI); _t.lerp(_h, 1 - w);
      _d.copy(_t).sub(_s); let dist = _d.length(); const max = (l1 + l2) * .985; if (dist > max){ _d.multiplyScalar(max / dist); dist = max; } _d.normalize();
      const pole = _el.clone().sub(_s); pole.y -= .05; pole.addScaledVector(_d, -pole.dot(_d)).normalize();
      const c = (l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist), a = l1 * Math.min(1, Math.max(-1, c)), hgt = Math.sqrt(Math.max(0, l1 * l1 - a * a));
      const E2 = _s.clone().addScaledVector(_d, a).addScaledVector(pole, hgt), T2 = _s.clone().addScaledVector(_d, dist);
      ha.getWorldQuaternion(_pq); const hq = _pq.clone();
      turnWorld(up, _q.setFromUnitVectors(_el.clone().sub(_s).normalize(), E2.clone().sub(_s).normalize())); up.updateWorldMatrix(false, true);
      fo.getWorldPosition(_el); ha.getWorldPosition(_h); turnWorld(fo, _q.setFromUnitVectors(_h.clone().sub(_el).normalize(), T2.clone().sub(_el).normalize())); fo.updateWorldMatrix(false, true);
      ha.parent.getWorldQuaternion(_pq); ha.quaternion.copy(_pq.invert().multiply(hq));
    }
  },
});
export const LID = .55;

const cache = new Map();
// hair is drawn on two-sided strips whose winding is mixed, so light them by their own normals, never flipped
const keepNormals = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace(/gl_FrontFacing \? 1\.0 : ?- ?1\.0/, '1.0')); };
/* Dress the model's materials for lamplight. */
function dress(gltf){
  gltf.scene.traverse(o => { if (!o.isMesh) return; const m = o.material; m.envMapIntensity = .75;
    if (m.name === 'opacity'){ m.transparent = false; m.alphaTest = .28; m.alphaToCoverage = true; m.side = THREE.DoubleSide; m.roughness = .7; m.onBeforeCompile = keepNormals; }
    else if (m.name === 'head'){ m.roughness = .56; m.normalScale?.set(.8, .8); }
    else if (/glasses/.test(m.name)){ m.transparent = true; m.depthWrite = false; m.roughness = .08; m.envMapIntensity = 1.6; m.side = THREE.DoubleSide; o.castShadow = false; }
    if (m.map) m.map.anisotropy = 8; });
  return gltf;
}
export function loadPerson(file){ if (!cache.has(file)) cache.set(file, loader.loadAsync(BASE + file + '.glb').then(dress).then(g => { if (file === 'Male_Adult_03') g.scene.traverse(o => { if (o.isMesh && o.material.name === 'opacity') o.visible = false; }); return g; }));      // his painted hair looks better without the loose strands
  return cache.get(file); }
