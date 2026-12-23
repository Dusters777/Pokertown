/* The car. Modelled in Blender, its lamplight (with every bounce) baked into assets/room-light.webp. */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { ASSETS, load, retile } from './util.js';

export async function loadTextures(){
  const [walnut, walnutN, burl, carpet, leatherN, feltN, velvetN, light] = await Promise.all([load('tex/walnut.webp'), load('tex/walnut_n.webp', false), load('tex/burl.webp'), load('tex/carpet.webp'), load('tex/leather_n.webp', false), load('tex/felt_n.webp', false), load('tex/velvet_n.webp', false), load('room-light.webp')]);
  light.flipY = false; light.channel = 1; light.wrapS = light.wrapT = THREE.ClampToEdgeWrapping; light.anisotropy = 1;
  const brass = new THREE.MeshStandardMaterial({color: 0xb58a45, metalness: 1, roughness: .27, envMapIntensity: 1.25});
  return {walnut, walnutN, burl, carpet, leatherN, feltN, velvetN, light, brass};
}
export async function loadRoom(T, K){
  const gltf = await new GLTFLoader().loadAsync(ASSETS + 'room.glb'), g = new THREE.Group(); g.add(gltf.scene);
  const lit = {lightMap: T.light, lightMapIntensity: K}, V = k => new THREE.Vector2(k, k);
  const wood = (map, r, extra = {}) => new THREE.MeshPhysicalMaterial({map, normalMap: T.walnutN, normalScale: V(.22), roughness: r, clearcoat: .4, clearcoatRoughness: .2, envMapIntensity: .45, side: THREE.DoubleSide, ...lit, ...extra});
  const M = {
    walnut: wood(retile(T.walnut, 1.1), .42), walnutH: wood(retile(T.walnut, 1.1), .42), burl: wood(retile(T.burl, 1.35), .34, {normalScale: V(.1)}),
    brass: new THREE.MeshStandardMaterial({color: 0xb58a45, metalness: .92, roughness: .28, envMapIntensity: 1.3, ...lit}),
    gilt: new THREE.MeshStandardMaterial({color: 0xa9813f, metalness: .8, roughness: .42, envMapIntensity: 1.1, ...lit}),
    carpet: new THREE.MeshStandardMaterial({map: retile(T.carpet, 1.25), roughness: 1, envMapIntensity: .2, ...lit}),
    cream: new THREE.MeshStandardMaterial({color: 0xc9b48f, roughness: .85, envMapIntensity: .25, ...lit}),
    velvet: new THREE.MeshPhysicalMaterial({color: 0x1d4a3a, roughness: 1, normalMap: retile(T.velvetN, 6), normalScale: V(.5), sheen: 1, sheenRoughness: .38, sheenColor: new THREE.Color(0x3f7d63), envMapIntensity: .3, ...lit}),
    shade: new THREE.MeshBasicMaterial({color: new THREE.Color(1.0, .66, .34).multiplyScalar(1.75), side: THREE.DoubleSide}),
    opal: new THREE.MeshBasicMaterial({color: new THREE.Color(1.0, .74, .46).multiplyScalar(1.6)}),
    frost: new THREE.MeshPhysicalMaterial({color: 0x8d9a92, roughness: .55, clearcoat: 1, clearcoatRoughness: .4, emissive: 0x33402f, emissiveIntensity: .5}),
  };
  const parts = {};
  gltf.scene.traverse(o => { if (o.isMesh){ o.material = M[o.material.name] || M.walnut; o.receiveShadow = !o.material.isMeshBasicMaterial; o.castShadow = false; } if (['S1', 'S2', 'C'].includes(o.name)) parts[o.name] = o; });
  // split off the roof, so a camera that looks down from above it (tall phone screens) can take it away
  const roof = new THREE.Group(), near = new THREE.Group(); parts.C.updateWorldMatrix(true, true);
  const cut = []; parts.C.traverse(o => { if (o.isMesh) cut.push(o); });
  for (const o of cut){
    const geo = o.geometry, ix = geo.index, ps = geo.attributes.position, up = [], upNear = [], low = [], v = new THREE.Vector3();
    for (let i = 0; i < ix.count; i += 3){ let y = 0, z = 0; for (let k = 0; k < 3; k++) y += v.fromBufferAttribute(ps, ix.getX(i + k)).applyMatrix4(o.matrixWorld).y / 3, z += v.z / 3; (y > 2.055 && Math.abs(v.x) < 4.5 ? (z > .8 ? upNear : up) : low).push(ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)); }
    if (!up.length && !upNear.length) continue; geo.setIndex(low);
    for (const [list, to] of [[up, roof], [upNear, near]]) if (list.length){ const g2 = geo.clone(); g2.setIndex(list); const r = new THREE.Mesh(g2, o.material); r.matrixAutoUpdate = false; r.matrix.copy(o.matrixWorld); to.add(r); }
  }
  g.add(roof, near); parts.roof = roof; parts.roofNear = near;
  return {group: g, parts, M};
}

/* A buttoned leather club chair, drawn as one closed skin so the light rolls round it. */
export function chairGeometry(){
  const NU = 120, NV = 54, pos = [], uv = [], idx = [], sp = (v, p) => Math.sign(v) * Math.pow(Math.abs(v), p);
  for (let j = 0; j <= NV; j++){
    const v = j / NV, cap = Math.pow(Math.max(0, 1 - Math.pow(v, 10)), .5);
    for (let i = 0; i <= NU; i++){
      const w = i / NU * Math.PI * 2, hw = .272 + .022 * Math.sin(v * Math.PI * .9); let x = hw * sp(Math.cos(w), .42) * (.86 + .14 * cap), d = .052 * sp(Math.sin(w), .75) * Math.max(cap, .02);
      const y = .40 + v * (.66 - .055 * Math.pow(Math.abs(x) / hw, 3)); if (Math.sin(w) > .02){ const a = (x / .115 + y / .115) * Math.PI / 2, b = (x / .115 - y / .115) * Math.PI / 2; const t = Math.pow(Math.abs(Math.sin(a) * Math.sin(b)), .42); const edge = Math.min(1, (1 - Math.abs(x) / hw) * 5) * cap; d += .030 * t * edge * Math.min(1, v * 6); }
      pos.push(x, y, -.225 + 1.05 * x * x - .13 * v + d); uv.push(x / .24, y / .24);
    }
  }
  const R = NU + 1; for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++){ const k = j * R + i; idx.push(k, k + R, k + 1, k + 1, k + R, k + R + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const n = g.attributes.normal; for (let j = 0; j <= NV; j++){ const a = j * R, b = a + NU; const x = n.getX(a) + n.getX(b), y = n.getY(a) + n.getY(b), z = n.getZ(a) + n.getZ(b), l = Math.hypot(x, y, z) || 1; n.setXYZ(a, x / l, y / l, z / l); n.setXYZ(b, x / l, y / l, z / l); }
  return g;
}
export function buildChair(T, geo){
  const g = new THREE.Group(), leather = buildChair.m || (buildChair.m = new THREE.MeshPhysicalMaterial({color: 0x4d1719, roughness: .46, normalMap: T.leatherN, normalScale: new THREE.Vector2(.4, .4), clearcoat: .25, clearcoatRoughness: .4, envMapIntensity: .9, side: THREE.DoubleSide}));
  const back = new THREE.Mesh(geo, leather); back.castShadow = back.receiveShadow = true; g.add(back);
  const s = buildChair.s || (buildChair.s = new THREE.SphereGeometry(1, 28, 18)), seat = new THREE.Mesh(s, leather); seat.scale.set(.29, .075, .28); seat.position.set(0, .43, .02); seat.castShadow = true; g.add(seat); return g;
}
/* The lamp over the table hangs from the roof on a brass rod and swings with the train. */
export function buildLamp(T, h){
  const g = new THREE.Group(), L = (p, m) => { const o = new THREE.Mesh(new THREE.LatheGeometry(p.map(q => new THREE.Vector2(q[0], q[1])), 64), m); g.add(o); return o; };
  const out = [[.030, .150], [.045, .140], [.085, .118], [.150, .082], [.200, .038], [.222, .0]];
  L(out.slice().reverse(), new THREE.MeshPhysicalMaterial({color: 0x0f3d2e, roughness: .18, clearcoat: 1, clearcoatRoughness: .06, side: THREE.DoubleSide, envMapIntensity: 1.2}));
  L(out.map(([r, y]) => [r * .975, y - .004]), new THREE.MeshBasicMaterial({color: new THREE.Color(1, .86, .64).multiplyScalar(1.5), side: THREE.DoubleSide}));
  L([[.2235, -.004], [.227, 0], [.2235, .005], [.2195, 0], [.2235, -.004]], T.brass); L([[.0, .205], [.012, .20], [.018, .185], [.030, .175], [.034, .155], [.034, .146]].reverse(), T.brass);
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(.0055, .0055, 1, 10), T.brass); rod.scale.y = h - .2; rod.position.y = .2 + (h - .2) / 2; g.add(rod);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(.036, 20, 14), new THREE.MeshBasicMaterial({color: new THREE.Color(1, .88, .68).multiplyScalar(6)})); bulb.position.y = .055; g.add(bulb);
  g.children.forEach(o => { o.position.y -= h; }); const pivot = new THREE.Group(); pivot.add(g); return pivot;
}
