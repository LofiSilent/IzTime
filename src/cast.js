// Актёры: персонажи (толпы, палитры, анимации), верблюды и реквизит.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { clone as cloneSkinned, retargetClip } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { makeSabre, makeBow } from './weapons.js';
import { duelState, hitTimes, exchangeEvents } from './melee.js';
import { sfx } from './sfx.js';
import { createBlood } from './blood.js';
import { climbState, createArrows } from './assault.js';

const loader = new GLTFLoader();
// модель города сжата Draco (в ~5 раз меньше); декодер лежит в public/draco
const draco = new DRACOLoader(); draco.setDecoderPath('/draco/'); loader.setDRACOLoader(draco);
// конь, верблюд и анимации сжаты meshopt (tools/optimize_glb.mjs): геометрия и ключевые кадры в 2–3 раза меньше
loader.setMeshoptDecoder(MeshoptDecoder);
const cache = new Map();
// сколько байт каждого файла уже скачано — для честной полосы загрузки
export const loadProgress = new Map(); // url -> { loaded, total, done }
export function loadGLB(url) {
  if (!cache.has(url)) {
    loadProgress.set(url, { loaded: 0, total: 0, done: false });
    cache.set(url, new Promise((resolve, reject) => {
      loader.load(url, (g) => { const p = loadProgress.get(url); p.done = true; p.loaded = p.total = Math.max(p.total, p.loaded, 1); resolve(g); },
        (e) => { const p = loadProgress.get(url); p.loaded = e.loaded; if (e.lengthComputable) p.total = e.total; },
        reject);
    }));
  }
  return cache.get(url);
}
// какие файлы нужны истории — чтобы качать их все сразу и показывать общий процент
// Кто нужен сразу: виден в ближайшие полторы минуты от места старта (и его пара в схватке).
// Остальные персонажи, конь и верблюд догружаются в фоне, пока история уже идёт.
const NOW_AHEAD = 100;
export function nowActors(story, t0 = 0) {
  const all = story.actors || [], now = new Set();
  for (const s of all) if (!s.vis || (s.vis[0] <= t0 + NOW_AHEAD && s.vis[1] >= t0 - 5)) now.add(s);
  const byId = new Map(all.map((s) => [s.id, s]));
  for (const m of story.melees || []) { const a = byId.get(m.a), b = byId.get(m.b); if (a && b && (now.has(a) || now.has(b))) { now.add(a); now.add(b); } }
  return now;
}
export function storyAssets(story, t0 = 0) {
  const urls = new Set(), now = nowActors(story, t0);
  if (story.env) urls.add(story.env);
  urls.add('/models/anim/UAL1_Standard.glb');
  urls.add('/models/anim/UAL2_Standard.glb');
  if (story.props?.length) urls.add('/models/props.glb');
  for (const a of now) if (a.kind === 'character' || a.kind === 'rider') urls.add(`/models/characters/${a.model}.glb`);
  for (const a of now) if (a.kind === 'character' && FAR_LOD.has(a.model)) urls.add(`/models/characters/${a.model}_lod.glb`);
  return [...urls];
}

export function rng(seed) {
  let a = seed >>> 0;
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const pick = (r, arr) => arr[Math.floor(r() * arr.length)];

// Палитры: имя материала в .glb -> варианты цвета. Всё — художественная реконструкция.
export const PAL = {
  citizen: {
    shirt: [0xd8ccb4, 0xc8b89a, 0xb8a888], 
    tunic: [0xeadfc8, 0x6a8a9a, 0x8f9a6a, 0xa8553a, 0x5f7a4f, 0x7a4f6a, 0xc08a3a, 0x4d6a8c],
    trousers: [0x8a7a5c, 0x6b5a3c, 0x7a6a52, 0x5a4a3a], headcloth: [0xb8472f, 0xe9dfc6, 0x3d6a8c, 0x7a8a4a, 0xcdbf9d], turban: [0xe9dfc6, 0xcdbf9d, 0xb8472f, 0x3d6a8c, 0x7a8a4a],
    belt: [0x6b4a2b, 0x8a6a3a], hair: [0x2b1d12, 0x3a2616, 0x1a120c, 0x5a3a20], skin: [0xffffff, 0xf3dcc4, 0xe4c2a2, 0xd2a888],
  },
  citizenF: {
    tunic: [0x2f7a8c, 0x2f5a7a, 0x6a4a8c, 0x3f7a4f, 0x5a6a3a, 0x8c3f55], scarf: [0xd9c9a3, 0xe9dfc6, 0xb8472f, 0x3d6a8c],
    hair: [0x1f140c, 0x2b1d12, 0x4a2c18], belt: [0xc79a42, 0x8a6a3a], skin: [0xffffff, 0xf3dcc4, 0xe4c2a2, 0xd2a888],
  },
  merchant: {
    shirt: [0xe0d6c0, 0xc8b89a], 
    tunic: [0x2d7a5a, 0x7a2d3a, 0x2d5a8a, 0x8a6a2d, 0x5a2d7a], turban: [0xe9dfc6, 0xb8472f, 0x3d6a8c],
    trousers: [0x6b5a3c, 0x4a3a2a], hair: [0x1a120c, 0x2b1d12], skin: [0xffffff, 0xe8c9a8, 0xd2a888, 0xb98c68],
  },
  defender: {
    shirt: [0x8a7a62, 0x6a5a48], 
    tunic: [0x4d6fa8, 0x3d5a8a, 0x5a7aa8, 0x6a7a8a], helmet: [0x8b8f96, 0x7d8189, 0x9a9ea5], shield: [0xb0452f, 0xc79a42, 0x4d6fa8, 0x8a2f2f],
    trousers: [0x3a3d4a, 0x4a4a52], hair: [0x2b1d12, 0x1a120c], skin: [0xffffff, 0xf3dcc4, 0xe4c2a2],
  },
  attacker: {
    shirt: [0x6a5a48, 0x5a4a3a, 0x7a6a52], 
    tunic: [0x8c2f2a, 0x6a2a24, 0x7a3a2a, 0x9a4a2a], hat: [0x8c2f2a, 0x5a3b2a, 0x3b3b44], fur: [0x6b4c32, 0x4a3426, 0x8a6a4a],
    trousers: [0x3b2a22, 0x2b2118], hair: [0x120d0a, 0x1a120c], skin: [0xffffff, 0xe8c9a8, 0xd2a888, 0xb98c68],
  },
  attackerH: {
    shirt: [0x6a5a48, 0x5a4a3a], 
    // по миниатюрам альбомов Дица (приглушённо): пластины — светлая сталь, голубые и розоватые шнуры; халаты розовые, синие, охристые
    tunic: [0xa8645a, 0x5e7390, 0xa8844a, 0x7a7a50, 0x8a5a6a], vest: [0xa4adb8, 0x96a2b2, 0xaea29c, 0xa29a88], helm: [0xd4d8de, 0xc6cbd2], helm_rim: [0xa6aeb8, 0x8f9aa8],
    trousers: [0x2b2118, 0x3b2a22], hair: [0x1a120c, 0x2b1d12], skin: [0xffffff, 0xf3dcc4, 0xd2a888],
  },
  porter: { shirt: [0xb8a888, 0xa89878],  tunic: [0x6f7a5a, 0x7a6a4a, 0x5a6a7a], headcloth: [0xcdbf9d, 0xb8a47a], turban: [0xcdbf9d, 0xb8a47a, 0xe0d4b8], trousers: [0x6b5a3c], skin: [0xffffff, 0xd2a888, 0xb98c68] },
  // --- «Қазақ хандығы»: цвета условные, нужны, чтобы различать фигуры; портретов ханов не сохранилось ---
  nomad: { tunic: [0x7a5a3a, 0x5a6a4a, 0x4a5a7a, 0x8a6a3a, 0x6a3a2a, 0x3f5a52], hat: [0x5a3b2a, 0x3b3b44, 0x6a4a2a], fur: [0x6b4c32, 0x4a3426, 0x8a6a4a] },
  sarbaz: { tunic: [0x4a5a7a, 0x5a4a3a, 0x3f4f5f], helm: [0x7d8189, 0x6b6f76], vest: [0x6b6f76, 0x5a5e66] },
  oirat: { tunic: [0x3a2a3a, 0x2a2a35, 0x4a2a2a], helmet: [0x5a5550, 0x44403c], shield: [0x3a3030, 0x4a2a22] },
  bukhara: { tunic: [0x2d6a5a, 0x2d4a7a, 0x7a6a2d], helmet: [0x9a9aa2], shield: [0x2d5a7a, 0x7a2d3a] },
  moghul: { tunic: [0x2d5a4a], hat: [0x1f3a4a], hair: [0x1a120c], skin: [0xe8c9a8] },
  said: { tunic: [0x5a2d6a], hat: [0x3a1f4a], hair: [0x1a120c], skin: [0xf3dcc4] },
  burunduk: { tunic: [0x4a4a52], hat: [0x2a2a30], hair: [0x8a8a8a], skin: [0xe4c2a2] },
  kerey: { tunic: [0x7a2d3a], hat: [0x3a2a1c], hair: [0x241810], skin: [0xf3dcc4] },
  zhanibek: { tunic: [0x2d4a7a], hat: [0x3a2a1c], hair: [0x1a120c], skin: [0xe8c9a8] },
  kasym: { tunic: [0x1f5a4a], hat: [0x5a1f2a], hair: [0xcfcfcf], skin: [0xe4c2a2] },
  haqnazar: { tunic: [0x6a4a1f], hat: [0x2a2a30], hair: [0x1a120c], skin: [0xe8c9a8] },
  tauekel: { tunic: [0x5a1f2a], hat: [0x1f2f5a], hair: [0x241810], skin: [0xf3dcc4] },
  esim: { tunic: [0x2d6a5a], hat: [0x4a3a1c], hair: [0x1a120c], skin: [0xe8c9a8] },
  zhangir: { tunic: [0x3a3f5a], hat: [0x5a4a2a], hair: [0x241810], skin: [0xf3dcc4] },
  tauke: { tunic: [0x4a2d6a], hat: [0x6a5a2a], hair: [0x9a9a9a], skin: [0xe4c2a2] },
  abylai: { tunic: [0x7a5a1f], hat: [0x7a2d3a], hair: [0x3a2616], skin: [0xf3dcc4] },
  kenesary: { tunic: [0x2a3a2f], hat: [0x3a2a1c], hair: [0x1a120c], skin: [0xe8c9a8] },
  bi: { tunic: [0x5a5a4a, 0x4a4a5a, 0x5a4a3a], headcloth: [0xe9dfc6, 0xd8cfb6], skin: [0xe4c2a2, 0xf3dcc4] },
  noble: { tunic: [0x6a2c5a, 0x2d4a7a, 0x7a2d3a, 0x2d6a5a], hat: [0x7a2d3a, 0x2d4a7a, 0x3a2a5a], hair: [0x241810, 0x3a2616], skin: [0xffffff, 0xf3dcc4] },
  elder: { tunic: [0x3d5a7a, 0x5a3a2a, 0x4a5a3a], headcloth: [0xe9dfc6, 0xcdbf9d], skin: [0xffffff, 0xe4c2a2] },
  // отдельные действующие лица (одежда — реконструкция)
  gayir: { tunic: [0x1f4a3a], hat: [0x5a1f2a], hair: [0x1a120c], skin: [0xf3dcc4] },
  // Карача-хаджиб: придворный халат цвета марены с золотым тиразом, тёмно-красный шарбуш (модель karacha)
  karacha: { tunic: [0x6a1f22], hat: [0x4a1418], fur: [0x5a4232], shirt: [0xd8ccb4], trousers: [0x3a2a2a], hair: [0x1a120c], skin: [0xe4c2a2] },
  karachaT: { tunic: [0x8a3a2a, 0x7a2a2a, 0x9a4a3a], helmet: [0x8b8f96, 0x7d8189], shield: [0x7a2a2a, 0xc79a42], trousers: [0x3a2a2a], hair: [0x1a120c], skin: [0xffffff, 0xe4c2a2] },
  // герои с собственными листами образа (karacha, chagatai, ogedei): цвета заданы в самих моделях, перекраски нет
  hero: {},
  // прежняя общая модель царевичей (prince): доспех с позолотой, позолоченный шлем; халаты — синий и тёмно-красный шёлк
  prince: { cape: [0x1a2a5a, 0x5a1a22], tunic: [0x1f2f5a, 0x4a1f2a], vest: [0xd8c08a, 0xcdb27a], helm: [0xe0c27a, 0xd6b46c], helm_rim: [0xb8a888], trousers: [0x2b2118], hair: [0x120d0a], skin: [0xe8c9a8, 0xd8b896] },
  plunder: { tunic: [0x8c2f2a, 0x6a2a24, 0x5a3b2a], headcloth: [0x3b3b44, 0x5a3b2a], trousers: [0x3b2a22], skin: [0xe8c9a8, 0xd2a888] },
};

const matCache = new Map();
function tinted(m, hex) {
  const key = m.uuid + hex;
  if (!matCache.has(key)) { const c = m.clone(); c.color.setHex(hex); matCache.set(key, c); }
  return matCache.get(key);
}
function recolor(obj, pal, r) {
  if (!pal) return;
  const chosen = {};
  obj.traverse((o) => {
    if (!o.isMesh) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    const out = mats.map((m) => {
      const list = pal[m.name];
      if (!list) return m;
      if (!(m.name in chosen)) chosen[m.name] = pick(r, list);
      return m.name === 'skin' ? tinted(m, chosen.skin) : tinted(m, chosen[m.name]);
    });
    o.material = Array.isArray(o.material) ? out : out[0];
  });
}
function shadows(root) {
  root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
}

// ---------- конь (процедурный; художественная реконструкция) ----------
// Собран по тому же принципу, что и верблюд: суставы ног внутри тела, поэтому походка анимируется тем же кодом.
function makeHorse(r) {
  const base = pick(r, [0x6b4226, 0x3a2a1e, 0x8a5a32, 0xb9a48a, 0x4a3828, 0x9a6a3a, 0x2a221c]);
  const coat = new THREE.MeshStandardMaterial({ color: base, roughness: 0.85 });
  const dark = new THREE.MeshStandardMaterial({ color: new THREE.Color(base).multiplyScalar(0.45), roughness: 0.95 });
  const hoof = new THREE.MeshStandardMaterial({ color: 0x1e1814, roughness: 0.8 });
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const sph = new THREE.SphereGeometry(1, 20, 14);
  const cap = (rad, len) => new THREE.CapsuleGeometry(rad, len, 6, 12);
  const add = (geo, m, x, y, z, sx = 1, sy = 1, sz = 1, parent = body) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.castShadow = true; o.receiveShadow = true; parent.add(o); return o; };
  add(sph, coat, 0, 1.28, 0, 0.36, 0.4, 0.92);                          // корпус
  add(sph, coat, 0, 1.33, 0.62, 0.34, 0.4, 0.42);                       // грудь
  add(sph, coat, 0, 1.36, -0.62, 0.36, 0.41, 0.42);                     // круп
  const neck = add(cap(0.17, 0.62), coat, 0, 1.78, 0.98); neck.rotation.x = 0.72;
  const mane = add(new THREE.BoxGeometry(0.06, 0.66, 0.2), dark, 0, 1.9, 0.86); mane.rotation.x = 0.72;
  const head = new THREE.Group(); head.position.set(0, 2.1, 1.26); body.add(head);
  const skull = add(cap(0.115, 0.34), coat, 0, -0.1, 0.14, 1, 1, 1, head); skull.rotation.x = 1.15;
  add(sph, dark, 0, -0.26, 0.3, 0.085, 0.07, 0.09, head);               // храп
  for (const sx of [-1, 1]) { add(sph, hoof, sx * 0.1, 0, 0.1, 0.022, 0.022, 0.022, head); const ear = add(sph, coat, sx * 0.07, 0.13, -0.02, 0.03, 0.075, 0.025, head); ear.rotation.z = -sx * 0.25; }
  const tail = add(cap(0.05, 0.62), dark, 0, 1.12, -1.02); tail.rotation.x = -0.28;
  const legs = [];
  for (const [sx, sz, ph] of [[-1, 0.6, 0], [1, 0.6, Math.PI], [-1, -0.62, Math.PI], [1, -0.62, 0]]) {
    const hip = new THREE.Group(); hip.position.set(sx * 0.2, 1.16, sz); g.add(hip);
    const front = sz > 0;
    add(cap(front ? 0.095 : 0.12, 0.36), coat, 0, -0.24, 0, 1, 1, 1, hip);
    const knee = new THREE.Group(); knee.position.set(0, -0.52, 0); hip.add(knee);
    add(sph, coat, 0, 0, 0, 0.07, 0.075, 0.07, knee);
    add(cap(0.05, 0.42), dark, 0, -0.28, 0, 1, 1, 1, knee);
    add(new THREE.CylinderGeometry(0.07, 0.085, 0.1, 10), hoof, 0, -0.58, 0.01, 1, 1, 1, knee);
    legs.push({ hip, knee, ph, front });
  }
  return { g, legs, body, head };
}

// ---------- верблюд (процедурный, двугорбый; художественная реконструкция) ----------
// Ноги собраны из соединённых капсул с суставами внутри тела; походка — иноходь (правые/левые ноги вместе).
function makeCamel(r) {
  const furC = new THREE.Color().setHSL(0.08 + r() * 0.03, 0.35 + r() * 0.12, 0.38 + r() * 0.1);
  const fur = new THREE.MeshStandardMaterial({ color: furC, roughness: 1 });
  const furD = new THREE.MeshStandardMaterial({ color: furC.clone().multiplyScalar(0.72), roughness: 1 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x2a211a, roughness: 0.9 });
  const cloth = new THREE.MeshStandardMaterial({ color: pick(r, [0x8c3a2a, 0x2e5d4a, 0x2d4a6a, 0xa07a3a, 0x6a2d4a]), roughness: 1 });
  const sack = new THREE.MeshStandardMaterial({ color: pick(r, [0xb99d6a, 0x8e7448, 0xa58a5a]), roughness: 1 });
  const wood = new THREE.MeshStandardMaterial({ color: 0x5a4028, roughness: 0.9 });
  const g = new THREE.Group();
  const sph = new THREE.SphereGeometry(1, 22, 16);
  const cap = (rad, len) => new THREE.CapsuleGeometry(rad, len, 6, 12);
  const add = (geo, mat, x, y, z, sx = 1, sy = 1, sz = 1, parent = g) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz);
    m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
  };
  const body = new THREE.Group(); g.add(body);
  add(sph, fur, 0, 1.58, 0.05, 0.44, 0.45, 1.0, body);              // туловище
  add(sph, fur, 0, 1.55, 0.72, 0.42, 0.47, 0.42, body);             // грудь
  add(sph, fur, 0, 1.52, -0.72, 0.38, 0.40, 0.38, body);            // круп
  add(sph, fur, 0, 2.02, 0.42, 0.25, 0.36, 0.28, body);             // передний горб
  add(sph, fur, 0, 2.0, -0.32, 0.25, 0.33, 0.27, body);             // задний горб
  add(sph, furD, 0, 2.3, 0.44, 0.17, 0.08, 0.17, body);             // шерсть на горбах
  add(sph, furD, 0, 2.26, -0.32, 0.17, 0.08, 0.17, body);
  // шея: цепочка капсул (S-образно вперёд и вверх)
  const neckPts = [[0, 1.75, 0.95], [0, 1.72, 1.25], [0, 1.88, 1.5], [0, 2.18, 1.62], [0, 2.45, 1.62]];
  for (let i = 0; i < neckPts.length - 1; i++) {
    const a = new THREE.Vector3(...neckPts[i]), b = new THREE.Vector3(...neckPts[i + 1]);
    const len = a.distanceTo(b), rad = 0.17 - i * 0.022;
    const m = add(cap(rad, len), fur, 0, 0, 0, 1, 1, 1, body);
    m.position.copy(a).add(b).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  }
  add(sph, furD, 0, 1.62, 1.18, 0.16, 0.22, 0.2, body);             // шерсть под шеей
  // голова
  const head = new THREE.Group(); head.position.set(0, 2.5, 1.66); body.add(head);
  add(sph, fur, 0, 0, 0, 0.13, 0.14, 0.2, head);
  const muzzle = add(cap(0.085, 0.2), fur, 0, -0.04, 0.22, 1, 1, 1, head); muzzle.rotation.x = Math.PI / 2;
  add(sph, furD, 0, -0.09, 0.31, 0.08, 0.05, 0.07, head);           // губы
  for (const sx of [-1, 1]) {
    add(sph, dark, sx * 0.11, 0.04, 0.08, 0.025, 0.025, 0.025, head); // глаза
    const ear = add(sph, furD, sx * 0.1, 0.12, -0.06, 0.03, 0.06, 0.025, head); ear.rotation.z = sx * 0.5;
    add(sph, dark, sx * 0.04, -0.01, 0.34, 0.012, 0.012, 0.012, head); // ноздри
  }
  // хвост
  const tail = add(cap(0.035, 0.45), furD, 0, 1.45, -1.08, 1, 1, 1, body); tail.rotation.x = -0.3;
  // вьюк: попона, деревянная рама, мешки по бокам
  add(sph, cloth, 0, 1.98, 0.06, 0.47, 0.2, 0.56, body);
  for (const z of [0.42, -0.32]) {
    const bar = add(new THREE.BoxGeometry(0.9, 0.06, 0.07), wood, 0, 2.12, z, 1, 1, 1, body);
    bar.rotation.z = 0;
  }
  for (const sx of [-1, 1]) {
    add(sph, sack, sx * 0.5, 1.7, 0.16, 0.17, 0.26, 0.27, body);
    add(sph, sack, sx * 0.5, 1.72, -0.3, 0.15, 0.22, 0.2, body);
    add(new THREE.CylinderGeometry(0.015, 0.015, 0.4, 6), dark, sx * 0.45, 2.0, 0.06, 1, 1, 1, body);
  }
  // ноги: бедро от сустава внутри тела, колено, голень, стопа
  const legs = [];
  for (const [sx, sz, ph] of [[-1, 0.66, 0], [1, 0.66, Math.PI], [-1, -0.62, 0], [1, -0.62, Math.PI]]) {
    const hip = new THREE.Group(); hip.position.set(sx * 0.24, 1.38, sz); g.add(hip);
    const front = sz > 0;
    add(cap(front ? 0.12 : 0.14, 0.42), fur, 0, -0.3, 0, 1, 1, 1, hip);
    const knee = new THREE.Group(); knee.position.set(0, -0.64, 0); hip.add(knee);
    add(sph, furD, 0, 0, 0, 0.085, 0.09, 0.085, knee);                  // мозоль колена
    add(cap(0.072, 0.5), fur, 0, -0.32, 0, 1, 1, 1, knee);
    add(sph, furD, 0, -0.66, 0.05, 0.11, 0.05, 0.15, knee);            // широкая стопа
    legs.push({ hip, knee, ph, front });
  }
  return { g, legs, body, head };
}

// ---------- сэмплирование маршрутов ----------
// «живые» позы: стоящие люди время от времени меняют позу (не все одновременно)
const VARIANTS = {
  Idle_Loop: ['Idle_Loop', 'Idle_Loop', 'Idle_Talking_Loop', 'Interact'],
  Idle_Talking_Loop: ['Idle_Talking_Loop', 'Idle_Talking_Loop', 'Idle_Loop', 'Interact'],
  Sword_Idle: ['Sword_Idle', 'Sword_Idle', 'Sword_Idle', 'Idle_Loop'],
  Crouch_Idle_Loop: ['Crouch_Idle_Loop', 'Crouch_Idle_Loop', 'Fixing_Kneeling'],
  PickUp_Table: ['PickUp_Table', 'PickUp_Table', 'Interact', 'Idle_Loop'],
};
const _up = new THREE.Vector3(0, 1, 0), _ax = new THREE.Vector3(), _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion();
const ONCE = new Set(['Death01', 'Hit_Chest', 'Hit_Head', 'Sitting_Enter', 'Sitting_Exit', 'Jump_Start', 'Spell_Simple_Enter', 'Pistol_Reload']);
const NATURAL = { Walk_Loop: 1.35, Walk_Formal_Loop: 1.2, Jog_Fwd_Loop: 3.3, Sprint_Loop: 5.2, Crouch_Fwd_Loop: 1.0, Push_Loop: 0.9 };
// Походка по скорости. Если отрезок пути помечен позой (ожидание, меч наготове, факел, «поднять со стола»),
// человек раньше ехал по земле в этой позе, не переставляя ног, — «картонный». Теперь в движении всегда шаг,
// а шаг, трусца или бег выбираются по скорости: ноги не скользят.
function gait(c, sp) {
  if ((c === 'Crouch_Fwd_Loop' || c === 'Push_Loop' || c === 'Walk_Formal_Loop') && sp < 2.2) return c;
  if (sp > 4.3) return 'Sprint_Loop';
  if (sp > 2.3) return 'Jog_Fwd_Loop';
  return 'Walk_Loop';
}

const same = (a, b) => a && b && Math.abs(a[1] - b[1]) < 1e-3 && Math.abs(a[2] - b[2]) < 1e-3;

// Положение на отрезке с разгоном/торможением (трапеция скорости) там, где персонаж стоял или остановится.
function trapezoid(k, a0, a1) {
  const v = 1 / (1 - a0 / 2 - a1 / 2);
  if (k < a0) return { p: (v * k * k) / (2 * a0), f: k / a0 };
  if (k > 1 - a1) { const r = 1 - k; return { p: 1 - (v * r * r) / (2 * a1), f: r / a1 }; }
  return { p: v * (a0 / 2 + (k - a0)), f: 1 };
}

function sample(path, tt, defClip, idle) {
  const first = path[0];
  if (path.length === 1 || tt <= first[0]) return { x: first[1], z: first[2], moving: false, clip: first[3] || idle || defClip, before: tt < first[0] };
  for (let i = 1; i < path.length; i++) {
    const [t1, x1, z1] = path[i], [t0, x0, z0, c0] = path[i - 1];
    if (tt <= t1) {
      const dur = t1 - t0, k = (tt - t0) / dur;
      const dx = x1 - x0, dz = z1 - z0, dist = Math.hypot(dx, dz), sp = dist / dur;
      if (sp <= 0.05) return { x: x0, z: z0, moving: false, clip: c0 || idle || defClip };
      const startStop = i === 1 || same(path[i - 2], path[i - 1]);
      const endStop = i === path.length - 1 || same(path[i], path[i + 1]);
      const ramp = Math.min(0.3, 1.2 / dur);
      const tr = trapezoid(k, startStop ? ramp : 0, endStop ? ramp : 0);
      const v = sp / (1 - (startStop ? ramp : 0) / 2 - (endStop ? ramp : 0) / 2);
      const cur = v * tr.f;
      return { x: x0 + dx * tr.p, z: z0 + dz * tr.p, dx: dx / dist, dz: dz / dist, speed: cur, moving: cur > 0.25, clip: cur > 0.25 ? (c0 || defClip) : (idle || c0 || defClip) };
    }
  }
  const last = path[path.length - 1];
  return { x: last[1], z: last[2], moving: false, clip: last[3] || idle || defClip, after: true };
}

const _hv = new THREE.Vector3(), _bp = new THREE.Vector3();
const TURN = 2.4; // рад/с — поворот тела не мгновенный
function turnTo(inst, target, dt) {
  let d = target - inst.curYaw; d = Math.atan2(Math.sin(d), Math.cos(d));
  if (dt <= 0) { inst.curYaw = target; return; }
  const m = TURN * dt; inst.curYaw += Math.max(-m, Math.min(m, d));
}

// индивидуальные материалы — чтобы персонаж мог плавно проявляться и исчезать
// Копия фигуры даёт каждой её части (тело, халат, пояс, сапоги, борода…) свой экземпляр скелета:
// у каждого — своя текстура костей, которая пересчитывается и отправляется в видеокарту каждый кадр.
// Части с одинаковыми костями и одинаковой привязкой переводим на один общий скелет.
// Материалы моделей MakeHuman приходят из файла полупрозрачными — все: тело, одежда, глаза, брови, волосы.
// Полупрозрачное видеокарта сортирует по объектам, а не по пикселям: халат проступал сквозь тело, брови и ресницы
// ложились не туда, картинка перескакивала с ракурсом. Тело и одежда — непрозрачные; волосы, брови, ресницы,
// бороды — резкий срез по прозрачности со сглаживанием краёв (alpha-to-coverage, не зависит от порядка).
const HAIRY = /brow|lash|beard|moustache|hair|ponytail|braid/i;
// Мешок за спиной носильщика: в модели это шар (выглядел как кувшин или яйцо). Вершины того же шара сдвигаются
// в форму мешка: плоское дно, полные бока, сужение к перевязанной горловине и узел сверху. Размер, место и привязка
// к кости остаются как у шара (замена на новую сетку ломала размер — скелет масштабирует сетку по-своему).
function sackR(u) {                         // радиус мешка на высоте u (−1 низ … 1 верх) в долях радиуса шара
  if (u < -0.82) return 0.95 * Math.sqrt(Math.max(0, 1 - ((u + 0.82) / 0.18) ** 2));
  if (u < 0.3) return 0.95 + 0.05 * Math.sin((u + 0.82) / 1.12 * Math.PI);
  if (u < 0.68) return 0.95 - (u - 0.3) / 0.38 * 0.77;               // плечи мешка
  if (u < 0.82) return 0.18;                                          // перевязанная горловина
  return 0.26 * Math.sqrt(Math.max(0, 1 - ((u - 0.82) / 0.18) ** 2)); // узел
}
const sackGeos = new Map();
function sackGeometry(src, bones) {
  if (src.userData.sack) return src;
  if (sackGeos.has(src.uuid)) return sackGeos.get(src.uuid);
  const g = src.clone(); g.userData.sack = true;
  g.computeBoundingBox();
  const bb = g.boundingBox, c = bb.getCenter(new THREE.Vector3()), ry = (bb.max.y - bb.min.y) / 2;
  const back = bb.max.z - 0.004;            // спина носильщика (передняя сторона шара её касалась)
  const lift = 0.05;
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = THREE.MathUtils.clamp((p.getY(i) - c.y) / ry, -1, 1), dx = p.getX(i) - c.x, dz = p.getZ(i) - c.z;
    const k = sackR(u) / Math.max(Math.sqrt(1 - u * u), 0.12) * (1 + 0.04 * Math.sin(Math.atan2(dz, dx) * 3 + u * 6));   // складки ткани
    let y = u < -0.82 ? c.y - 0.82 * ry - (1 + u) * 0.1 * ry : p.getY(i);
    let z = c.z + dz * k;
    if (z > back) z = back + (z - back) * 0.12;   // сторона у спины — плоская, прижата к спине
    p.setXYZ(i, c.x + dx * k, y + lift, z);
  }
  g.computeVertexNormals();
  // Привязка к костям: верх мешка — к лопаткам (spine_03), низ — к пояснице (spine_01), середина — плавно.
  // С одной костью мешок не гнулся вместе со спиной: при ходьбе корпус подаётся вперёд, и низ мешка повисал в воздухе
  if (bones) {
    const si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
    for (let i = 0; i < p.count; i++) {
      const u = THREE.MathUtils.clamp((p.getY(i) - lift - c.y) / ry, -1, 1);
      const lo = THREE.MathUtils.smoothstep(-u, -0.2, 0.75);          // 0 вверху … 1 внизу
      const mid = 1 - Math.abs(lo - 0.5) * 2;                           // середина делится с spine_02
      const wHi = (1 - lo) * (1 - mid * 0.5), wLo = lo * (1 - mid * 0.5), wMid = mid * 0.5, sum = wHi + wLo + wMid;
      si.setXYZW(i, bones.hi, bones.mid, bones.lo, 0);
      sw.setXYZW(i, wHi / sum, wMid / sum, wLo / sum, 0);
    }
    si.needsUpdate = sw.needsUpdate = true;
  }
  // Верёвку через плечо пробовали: она привязана к одной кости спины и при наклоне корпуса уходила от тела петлёй.
  g.userData.sack = true;
  sackGeos.set(src.uuid, g);
  return g;
}

function fixCharMaterials(root) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    if (o.isSkinnedMesh && [].concat(o.material).some((m) => m.name === 'sack') && o.geometry.attributes.skinIndex) {
      const bi = (n) => o.skeleton?.bones.findIndex((b) => b.name === n);
      const hi = bi('spine_03'), mid = bi('spine_02'), lo = bi('spine_01');
      o.geometry = sackGeometry(o.geometry, hi >= 0 && mid >= 0 && lo >= 0 ? { hi, mid, lo } : null);
    }
    for (const m of [].concat(o.material)) {
      if (m.userData.charFixed) continue;
      m.userData.charFixed = true;
      // мешок носильщика: светлая текстура давала белый шар на спине — мешковина без текстуры
      if (m.name === 'sack') { m.map = null; m.color.setHex(0x9a8459); }
      if (HAIRY.test(m.name) || HAIRY.test(o.name)) {
        m.transparent = false; m.alphaTest = 0.4; m.alphaToCoverage = true; m.depthWrite = true;
      } else {
        m.transparent = false; m.alphaTest = 0; m.depthWrite = true; m.opacity = 1;
      }
      m.needsUpdate = true;
    }
  });
}

function shareSkeletons(root) {
  const shared = [];
  const same = (a, b) => {
    if (a.bones.length !== b.bones.length) return false;
    for (let i = 0; i < a.bones.length; i++) {
      if (a.bones[i].name !== b.bones[i].name) return false;
      const x = a.boneInverses[i].elements, y = b.boneInverses[i].elements;
      for (let k = 0; k < 16; k++) if (Math.abs(x[k] - y[k]) > 1e-4) return false;
    }
    return true;
  };
  root.traverse((o) => {
    if (!o.isSkinnedMesh) return;
    let s = shared.find((x) => same(x, o.skeleton));
    if (!s) { shared.push(o.skeleton); return; }
    // кости общего скелета — те же объекты сцены; привязка меша (bindMatrix) не меняется
    if (s !== o.skeleton) { o.skeleton.dispose?.(); o.skeleton = s; }
  });
  return shared.length;
}

// Дальний вариант сетки без внешних библиотек: близкие вершины склеиваются по решётке, вырожденные треугольники
// выбрасываются. Меняется только список треугольников — кости, веса и развёртка остаются как были.
function clusterLOD(geo, cells = 40) {
  if (!geo.index) return null;
  geo.computeBoundingBox();
  const bb = geo.boundingBox, size = bb.getSize(new THREE.Vector3()), h = Math.max(size.x, size.y, size.z) / cells;
  const pos = geo.attributes.position, map = new Int32Array(pos.count), rep = new Map();
  for (let i = 0; i < pos.count; i++) {
    const k = `${Math.floor((pos.getX(i) - bb.min.x) / h)},${Math.floor((pos.getY(i) - bb.min.y) / h)},${Math.floor((pos.getZ(i) - bb.min.z) / h)}`;
    let r = rep.get(k); if (r === undefined) { r = i; rep.set(k, i); } map[i] = r;
  }
  const src = geo.index.array, out = [], seen = new Set();
  for (let t = 0; t < src.length; t += 3) {
    const a = map[src[t]], b = map[src[t + 1]], c = map[src[t + 2]];
    if (a === b || b === c || a === c) continue;
    const key = a < b ? (a < c ? `${a},${b < c ? b + ',' + c : c + ',' + b}` : `${c},${a},${b}`) : (b < c ? `${b},${a < c ? a + ',' + c : c + ',' + a}` : `${c},${b},${a}`);
    if (seen.has(key)) continue; seen.add(key); out.push(a, b, c);
  }
  const lod = new THREE.BufferGeometry();
  for (const [n, a] of Object.entries(geo.attributes)) lod.setAttribute(n, a);
  lod.setIndex(out); lod.boundingSphere = geo.boundingSphere; lod.boundingBox = geo.boundingBox;
  return lod;
}

// Лицо: у новых моделей есть формы «face_a/b/c» (черты), «blink» и «mouth». Каждой фигуре — своя смесь черт
// (двух одинаковых лиц нет), глаза моргают раз в 2–6 с, говорящий шевелит губами.
function setupFace(inst, obj, r) {
  const ms = [];
  obj.traverse((o) => { if (o.isMesh && o.morphTargetDictionary && 'blink' in o.morphTargetDictionary) ms.push(o); });
  if (!ms.length) return;
  const w = [r(), r(), r()], k = (0.7 + 0.6 * r()) / Math.max(0.4, w[0] + w[1] + w[2]);
  for (const m of ms) {
    const d = m.morphTargetDictionary;
    ['face_a', 'face_b', 'face_c'].forEach((n, i) => { if (n in d) m.morphTargetInfluences[d[n]] = Math.min(1, w[i] * k); });
  }
  inst.face = { ms, blinkT: 0.5 + r() * 4, ph: -1, mt: r() * 10 };
}
function updateFace(inst, dt) {
  const F = inst.face;
  if (!F || dt <= 0) return;
  F.blinkT -= dt;
  if (F.blinkT <= 0) { F.ph = 0; F.blinkT = 2 + Math.random() * 4.5; }
  let b = 0;
  if (F.ph >= 0) { F.ph += dt; const u = F.ph / 0.17; b = u < 1 ? Math.sin(u * Math.PI) : 0; if (u >= 1) F.ph = -1; }
  let mo = 0;
  if (inst.talking > 0) { inst.talking -= dt; F.mt += dt; mo = 0.15 + 0.6 * Math.abs(Math.sin(F.mt * 10.5)) * (0.55 + 0.45 * Math.sin(F.mt * 3.3)); }
  for (const m of F.ms) { const d = m.morphTargetDictionary; m.morphTargetInfluences[d.blink] = b; if ('mouth' in d) m.morphTargetInfluences[d.mouth] = mo; }
}
// Оружие в руке: сабля в правой (видна в боевых позах и у всадников), у части всадников — лук в левой.
const ARMED = new Set(['defender', 'attacker', 'attacker_h', 'prince', 'gayir_war', 'karacha', 'chagatai']);
const GRIP_SABRE = { pos: [0.0, 0.075, 0.0], rot: [-Math.PI / 2, 0, 0] };   // как лежит рукоять в кисти (подобрано по кадрам)
const GRIP_BOW = { pos: [0.0, 0.07, 0.0], rot: [0, 0, -Math.PI / 2] };
// пеший в боевой стойке (анимации Sword_*): клинок вперёд и вверх из кулака — угол вычислен по позе стойки
const GRIP_SABRE_FOOT = { pos: [0.0, 0.07, 0.0], rot: [0.811, -0.456, -0.991] };
// Кулак: пальцы сжаты вокруг рукояти (поза задаётся целиком, а не прибавкой — анимация пальцы не перезаписывает)
const _fe = new THREE.Euler();
function fist(hand, amt = 1) {
  if (!hand) return;
  const side = hand.name.endsWith('_l') ? 'l' : 'r';
  for (const f of ['index', 'middle', 'ring', 'pinky']) for (let k = 1; k <= 3; k++) {
    const b = hand.getObjectByName(`${f}_0${k}_${side}`); if (b) b.quaternion.setFromEuler(_fe.set(FIST_AXIS[0] * amt * (k === 1 ? 1.1 : 1.3), FIST_AXIS[1] * amt, FIST_AXIS[2] * amt * (k === 1 ? 1.1 : 1.3)));
  }
  const t = hand.getObjectByName(`thumb_02_${side}`); if (t) t.quaternion.setFromEuler(_fe.set(0.3 * amt, 0, 0.6 * amt * (side === 'r' ? 1 : -1)));
}
const FIST_AXIS = [0, 0, 1];
function armHand(obj, side, make, grip, inst) {
  const hand = obj.getObjectByName(`hand_${side}`);
  if (!hand) return null;
  const holder = new THREE.Group(); holder.position.fromArray(grip.pos); holder.rotation.fromArray(grip.rot);
  const w = make(); w.material = w.material.clone(); w.material.userData.baseTransparent = false; inst.mats?.push(w.material);
  holder.add(w); hand.add(holder); holder.visible = false;
  return holder;
}
function ownMaterials(obj) {
  const mats = [];
  obj.traverse((o) => {
    if (!o.isMesh) return;
    const one = (m) => { const c = m.clone(); c.userData.baseTransparent = c.transparent; mats.push(c); return c; };
    o.material = Array.isArray(o.material) ? o.material.map(one) : one(o.material);
  });
  return mats;
}
function setAlpha(inst, a) {
  if (inst.alpha === a) return;
  inst.alpha = a;
  for (const m of inst.mats) {
    // появление и исчезновение — растворение мелким растром (alphaHash), а не полупрозрачность:
    // при прозрачности тело «призрачно» просвечивало само сквозь себя (рука сквозь грудь, одежда сквозь тело)
    const fading = a < 0.999;
    if (m.alphaHash !== fading) { m.alphaHash = fading; m.needsUpdate = true; }
    if (m.transparent !== m.userData.baseTransparent) { m.transparent = m.userData.baseTransparent; m.needsUpdate = true; }
    m.opacity = a; m.depthWrite = true;
  }
  inst.wrapper.visible = a > 0.002;
  // скрытый персонаж не пересчитывает матрицы своих ~70 костей каждый кадр (это была главная нагрузка в шлеме)
  inst.wrapper.matrixWorldAutoUpdate = inst.wrapper.visible;
}

// Облегчённый режим для VR-шлемов: большие отряды показываются на треть
// lite: в шлеме радиус показа людей подстраивается так, чтобы на экране было не больше ~24 человек
export const castQuality = { lite: false, radius: 70, maxPeople: 24 };

// настройка моделей животных: масштаб (в модели свои единицы), имена анимаций, кость спины для всадника
export const HORSE = { url: '/models/animals/horse_real.glb', scale: 0.088, back: 'BN_Spine_02_04_04', seatUp: 0.12,
  // посадка всадника: смещение по высоте и вдоль спины, повороты бёдер (вниз, в стороны) и голеней
  rider: { y: -0.42, z: -0.25, out: 0.42, fwd: 0.6, back: 0.32 },
  clips: { Gallop: 'Skeleton|Gallop', Walk: 'Skeleton|Walk', Idle: 'Skeleton|1 Ilde', Idle_2: 'Skeleton|3 Ilde', Eating: 'Skeleton|6 Eat' } };
export const CAMEL = { url: '/models/animals/camel.glb', scale: 1.18, yaw: Math.PI,   // модель смотрит назад — разворот
  walkSpeed: 1.25,
  clips: { Walk: 'Armature|WalkCycle', Idle: 'Armature|Idle_01', Idle_2: 'Armature|Idle_02' } };

// повернуть кость так, чтобы направление на её дочернюю кость совпало с заданным мировым направлением
const _rq = new THREE.Quaternion(), _rv = new THREE.Vector3(), _pq = new THREE.Quaternion(), _ld = new THREE.Vector3(), _wd = new THREE.Vector3();
// Плечи реалистичных моделей (MPFB): анимации библиотеки рассчитаны на фигуру с широкими плечами,
// на реальном теле в широком кафтане те же углы выглядят как руки, разведённые в стороны.
// После анимации приводим плечо к телу — только в боковой плоскости, жесты вперёд не трогаем.
const _ad = { a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3(), o: new THREE.Vector3(), k: new THREE.Vector3(),
  q: new THREE.Quaternion(), pq: new THREE.Quaternion(), down: new THREE.Vector3(0, -1, 0), f: new THREE.Vector3() };
function adductArms(inst) {
  if (!inst.arms) {
    const B = (n) => inst.rtMesh.skeleton.bones.find((b) => b.name === n);
    inst.arms = [['upperarm_l', 'lowerarm_l'], ['upperarm_r', 'lowerarm_r']].map(([u, l]) => [B(u), B(l)]).filter(([u, l]) => u && l);
    inst.armSpine = B('spine_03') || B('spine_02');
  }
  if (!inst.armSpine) return;
  inst.armSpine.updateWorldMatrix(true, false);
  const c = _ad.c.setFromMatrixPosition(inst.armSpine.matrixWorld);
  for (const [ua, la] of inst.arms) {
    ua.updateWorldMatrix(true, false); la.updateWorldMatrix(false, false);
    const a = _ad.a.setFromMatrixPosition(ua.matrixWorld), b = _ad.b.setFromMatrixPosition(la.matrixWorld);
    const d = b.sub(a).normalize();
    const out = _ad.o.copy(a).sub(c); out.y = 0; if (out.lengthSq() < 1e-8) continue; out.normalize();
    const phi = Math.atan2(d.dot(out), -d.y);              // насколько плечо отведено в сторону от вертикали
    if (phi <= 0) continue;
    const delta = Math.min(0.33, phi * 0.45);
    _ad.k.crossVectors(out, _ad.down).normalize();
    _ad.q.setFromAxisAngle(_ad.k, delta);                   // поворот в мире: наружу → вниз
    ua.parent.getWorldQuaternion(_ad.pq);
    // локально: q' = P⁻¹ · R · P · q
    ua.quaternion.premultiply(_ad.pq).premultiply(_ad.q).premultiply(_ad.pq.invert());
  }
  if (inst.swingDamp) {                                     // мах рук вперёд-назад — тише (женщины в платке)
    inst.wrapper.getWorldDirection(_ad.f); _ad.f.y = 0; _ad.f.normalize();
    for (const [ua, la] of inst.arms) {
      ua.updateWorldMatrix(true, false); la.updateWorldMatrix(false, false);
      const a = _ad.a.setFromMatrixPosition(ua.matrixWorld), b = _ad.b.setFromMatrixPosition(la.matrixWorld);
      const d = b.sub(a).normalize();
      const th = Math.atan2(d.dot(_ad.f), -d.y);           // угол маха от вертикали вперёд (+) или назад (−)
      _ad.k.crossVectors(_ad.f, _ad.down).normalize();
      _ad.q.setFromAxisAngle(_ad.k, th * inst.swingDamp);      // поворот вокруг f×вниз на +θ возвращает руку к вертикали
      ua.parent.getWorldQuaternion(_ad.pq);
      ua.quaternion.premultiply(_ad.pq).premultiply(_ad.q).premultiply(_ad.pq.invert());
    }
  }
}

// Детали по расстоянию: глаза, брови, ресницы, бороды, бляхи, стрелы и прочая мелочь вдали не видна,
// а каждая — отдельный вызов отрисовки (и ещё один для тени). Далёкие фигуры рисуем без них и без теней.
// мелочь, которую на средней дистанции (24–32 м) можно не рисовать. Глаза, брови и бороды НЕ прячем:
// без них лицо пустело — оставались пустые глазницы («нет глаз»)
const DETAIL = /lash|fletch|plaque|tassel|boss|tiraz|boot_foot|helmet_rim/i;
const LOD_NEAR2 = 24 * 24, FAR2 = 32 * 32, SHADOW2 = 40 * 40;
// модели, у которых есть лёгкий вариант *_lod.glb (tools/blender/build_folk.py … lod)
const FAR_LOD = new Set(['citizen_m', 'citizen_f', 'citizen_f2', 'porter', 'merchant', 'noble', 'elder', 'defender', 'attacker', 'attacker_h']);
// Лёгкий вариант двигается тем же скелетом, что и основной: его кости подменяем костями основной модели по именам.
// Материалы берём основные (по имени) — цвет из палитры и прозрачность при появлении совпадают.
// Средний цвет фактуры (вдали фигура рисуется ровными цветами частей: кожа, халат, шапка…)
const avgCache = new WeakMap();
function avgTexColor(tex) {
  const img = tex?.image;
  if (!img) return new THREE.Color(1, 1, 1);
  if (avgCache.has(img)) return avgCache.get(img);
  let c = new THREE.Color(1, 1, 1);
  try {
    const cv = document.createElement('canvas'); cv.width = cv.height = 8;
    const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, 8, 8);
    const d = g.getImageData(0, 0, 8, 8).data; let r = 0, gg = 0, bb = 0;
    for (let i = 0; i < d.length; i += 4) { r += d[i]; gg += d[i + 1]; bb += d[i + 2]; }
    c = new THREE.Color().setRGB(r / 64 / 255, gg / 64 / 255, bb / 64 / 255, THREE.SRGBColorSpace);
  } catch (e) { /* фактура ещё не загружена — белый */ }
  avgCache.set(img, c); return c;
}
// Дальний вариант: все части склеены в одну сетку, номер части — в атрибуте slot; цвет части — из массива uSlot.
// Одна фигура вдали — один вызов отрисовки (раньше 6–12). Геометрия общая для всех фигур одной модели.
const farGeoCache = new WeakMap();
function farGeometry(lodSrc) {
  if (farGeoCache.has(lodSrc)) return farGeoCache.get(lodSrc);
  const parts = [];
  lodSrc.scene.traverse((o) => { if (o.isSkinnedMesh) parts.push(o); });
  const names = [], geos = [];
  for (const p of parts) {
    const g = p.geometry.clone();
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'skinIndex', 'skinWeight'].includes(k)) g.deleteAttribute(k);
    const slot = names.length; names.push(p.material.name);
    g.setAttribute('slot', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(slot), 1));
    geos.push(g);
  }
  const res = geos.length ? { geo: mergeGeometries(geos), names, tex: parts.map((p) => p.material.map), ref: parts[0] } : null;
  farGeoCache.set(lodSrc, res); return res;
}
function farMaterial(colors) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0 });
  m.userData.slots = { value: colors };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uSlot = m.userData.slots;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float slot;\nuniform vec3 uSlot[16];\nvarying vec3 vSlotCol;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSlotCol = uSlot[int(slot + 0.5)];');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSlotCol;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vSlotCol;');
  };
  m.customProgramCacheKey = () => 'far-slots-v1';
  return m;
}
function attachFarLOD(inst, obj, lodSrc) {
  const fg = farGeometry(lodSrc);
  if (!fg) return;
  const bones = new Map(inst.rtMesh.skeleton.bones.map((b) => [b.name, b]));
  const sk = fg.ref.skeleton;
  if (sk.bones.some((b) => !bones.has(b.name))) return;
  // цвет части = цвет основного материала этой фигуры (палитра) × средний цвет фактуры
  const mats = new Map();
  obj.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) if (!mats.has(m.name)) mats.set(m.name, m); });
  const colors = Array.from({ length: 16 }, () => new THREE.Color(1, 1, 1));
  fg.names.forEach((n, i) => {
    const m = mats.get(n);
    const base = m?.color ? m.color.clone() : new THREE.Color(1, 1, 1);
    colors[i] = base.multiply(avgTexColor(m?.map || fg.tex[i]));
  });
  const mat = farMaterial(colors);
  mat.userData.baseTransparent = false; inst.mats.push(mat);      // появление и исчезновение — как у основной модели
  const mesh = new THREE.SkinnedMesh(fg.geo, mat);
  mesh.bind(new THREE.Skeleton(sk.bones.map((b) => bones.get(b.name)), sk.boneInverses), fg.ref.bindMatrix);
  mesh.position.copy(inst.rtMesh.position); mesh.quaternion.copy(inst.rtMesh.quaternion); mesh.scale.copy(inst.rtMesh.scale);
  mesh.visible = false; mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = true;
  inst.rtMesh.parent.add(mesh);
  inst.farMeshes = [mesh];
}
function detailLOD(inst, d2) {
  if (!inst.lod) {
    inst.lod = { detail: [], all: [], near: null, far: null, shadow: null };
    const farSet = new Set(inst.farMeshes || []);
    inst.wrapper.traverse((o) => {
      if (!o.isMesh || farSet.has(o)) return;
      inst.lod.all.push(o);
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      if (DETAIL.test(o.name) || mats.some((m) => DETAIL.test(m.name))) inst.lod.detail.push(o);
    });
  }
  const far = !!inst.farMeshes && d2 > FAR2, near = d2 < LOD_NEAR2, shadow = d2 < SHADOW2;
  if (far !== inst.lod.far) {
    for (const o of inst.lod.all) o.visible = !far;
    for (const o of inst.farMeshes || []) o.visible = far;
    inst.lod.far = far; inst.lod.near = null;
  }
  if (!far && near !== inst.lod.near) { for (const o of inst.lod.detail) o.visible = near; inst.lod.near = near; }
  if (shadow !== inst.lod.shadow) { for (const o of inst.lod.all) o.castShadow = shadow; inst.lod.shadow = shadow; }
}

function aimBone(bone, child, worldDir) {
  if (!bone || !child) return;
  bone.parent.updateWorldMatrix(true, false);
  _pq.copy(bone.parent.getWorldQuaternion(_pq)).invert();
  _wd.copy(worldDir).applyQuaternion(_pq);               // нужное направление в системе родителя
  _ld.copy(child.position).normalize();                   // направление на дочернюю кость в системе самой кости
  bone.quaternion.setFromUnitVectors(_ld, _wd);
  bone.updateMatrixWorld(true);
}

// Лазание по лестнице (готового клипа нет): руки по очереди тянутся к перекладине выше, ноги переступают.
// ph растёт с подъёмом (π — шаг в одну перекладину); направления заданы в системе фигуры: +z — к стене, +x — влево
const _cv = new THREE.Vector3();
function climbPose(inst, ph) {
  const o = inst.wrapper, B = inst.limbs ||= ['upperarm_l', 'lowerarm_l', 'hand_l', 'upperarm_r', 'lowerarm_r', 'hand_r', 'thigh_l', 'calf_l', 'foot_l', 'thigh_r', 'calf_r', 'foot_r']
    .map((n) => o.getObjectByName(n));
  const wq = o.getWorldQuaternion(_rq);
  for (const [k, side] of [[0, 1], [3, -1]]) {               // руки: левая и правая в противофазе
    const r = 0.5 + 0.5 * Math.sin(ph + (side > 0 ? 0 : Math.PI));
    aimBone(B[k], B[k + 1], _cv.set(0.22 * side, 0.35 + 0.55 * r, 0.75 - 0.25 * r).normalize().applyQuaternion(wq));
    aimBone(B[k + 1], B[k + 2], _cv.set(0.05 * side, 0.55 + 0.4 * r, 0.6).normalize().applyQuaternion(wq));
  }
  for (const [k, side] of [[6, 1], [9, -1]]) {               // ноги: колено вверх к стене, голень вниз
    const r = 0.5 + 0.5 * Math.sin(ph + (side > 0 ? Math.PI : 0));
    aimBone(B[k], B[k + 1], _cv.set(0.1 * side, -0.85 + 0.6 * r, 0.25 + 0.55 * r).normalize().applyQuaternion(wq));
    aimBone(B[k + 1], B[k + 2], _cv.set(0.03 * side, -1, -0.25 + 0.15 * r).normalize().applyQuaternion(wq));
  }
}

// у базовых персонажей две пары бровей: общая белая с текстурой и цветная (обычная или женская) поверх неё —
// вместе они выглядят как наложенные друг на друга; оставляем только цветную
function dropDoubleBrows(obj) {
  if (!obj.getObjectByName('Eyebrows_Regular') && !obj.getObjectByName('Eyebrows_Female')) return;
  obj.traverse((o) => { if (o.isMesh && o.name === 'Eyebrows') o.visible = false; });
}

// положение кости относительно родителя в позе привязки скелета (не зависит от того, что сейчас проиграно)
function bindLocal(skel, name) {
  const i = skel.bones.findIndex((b) => b.name === name); if (i < 0) return null;
  const pi = skel.bones.indexOf(skel.bones[i].parent);
  const m = new THREE.Matrix4().copy(skel.boneInverses[i]).invert();
  if (pi >= 0) m.premultiply(skel.boneInverses[pi]);
  return new THREE.Vector3().setFromMatrixPosition(m);
}

// модели, собранные на скелете MPFB (имена костей те же, исходная поза другая)
const RETARGET = new Set(['gayir', 'gayir_war', 'gayir_roof',
  // горожане и воины (tools/blender/build_folk.py)
  'citizen_m', 'citizen_f', 'citizen_f2', 'porter', 'merchant', 'noble', 'elder', 'defender', 'attacker', 'attacker_h',
  // герои: Карача-хаджиб и царевичи Чагатай и Угэдэй
  'karacha', 'prince', 'chagatai', 'ogedei']);

export async function buildCast(story, group, { startT = 0, onLate } = {}) {
  const animGltf = await loadGLB('/models/anim/UAL1_Standard.glb');
  // вторая библиотека того же автора (Quaternius, CC0, тот же скелет): блок, серии ударов саблей, щит, отбрасывание,
  // подъём на метр (лестницы), бросок — из неё берём то, чего нет в первой
  const anim2 = await loadGLB('/models/anim/UAL2_Standard.glb').catch(() => null);
  if (anim2 && !animGltf.userData?.merged) {
    const have = new Set(animGltf.animations.map((a) => a.name));
    for (const c of anim2.animations) if (!have.has(c.name)) animGltf.animations.push(c);
    (animGltf.userData ||= {}).merged = true;
  }
  // реалистичные персонажи (MPFB): свой скелет с другой исходной позой — анимации библиотеки пересчитываются на него
  const needRT = (story.actors || []).some((a) => RETARGET.has(a.model));
  // источник анимаций — прежняя модель горожанина на скелете библиотеки (её место в characters заняла реалистичная)
  const rtSource = needRT ? (await loadGLB('/models/anim/ual_source.glb')) : null;
  let rtSrcMesh = null;
  if (rtSource) {
    // источник для пересчёта — вся сцена персонажа (в ней и кости, и меш), со ссылкой на его скелет:
    // микшер ищет кости среди потомков корня, а сам скелет нужен для сравнения исходных поз
    rtSrcMesh = cloneSkinned(rtSource.scene);
    rtSrcMesh.traverse((o) => { if (!rtSrcMesh.skeleton && o.isSkinnedMesh) rtSrcMesh.skeleton = o.skeleton; });
    rtSrcMesh.updateMatrixWorld(true);
  }
  const rtCache = new Map();
  let rtDummy = null;   // копия реалистичной модели вне сцены — на ней пересчитываются клипы
  // реалистичный конь (Henry S, Sketchfab, CC BY 4.0) и верблюд (eb78, Sketchfab, CC BY 4.0) — со скелетом и анимациями
  // грузятся, только когда в истории впервые нужен конь или верблюд
  let horseGltf = null, camelGltf = null;
  const ensureHorse = async () => {
    if (horseGltf) return;
    horseGltf = await loadGLB(HORSE.url).catch(() => null);
    // дальний конь: та же сетка, в несколько раз меньше треугольников (кони — около миллиона треугольников в лагере)
    if (horseGltf && !horseGltf.userData.lodDone) {
      horseGltf.scene.traverse((o) => { if (o.isSkinnedMesh) { const l = clusterLOD(o.geometry, /hair/i.test(o.material.name) ? 18 : 30); if (l) o.geometry.userData.far = l; } });
      horseGltf.userData.lodDone = true;
    }
  };
  const ensureCamel = async () => { if (!camelGltf) camelGltf = await loadGLB(CAMEL.url).catch(() => null); };
  // масти: оттенок поверх фотофактуры (гнедая, вороная, рыжая, буланая, серая)
  const HORSE_COATS = [0xffffff, 0x8a6a52, 0x5a4636, 0xc08a5a, 0xd8c09a, 0xb0aaa4, 0x6a5240, 0xe8dcc8];
  const propsGltf = story.props?.length ? await loadGLB('/models/props.glb') : null;
  const actors = [];
  const rand = rng(1234);

  // Люди и кони не возникают «из воздуха»: путь продлевается назад (и вперёд для исчезающих) на десятки метров,
  // поэтому появление и исчезновение происходят далеко, за пределами того, что видно в кадре.
  for (const spec of story.actors || []) {
    if (spec._ext || !spec.path || spec.path.length < 2) continue;
    spec._ext = true;
    const L = spec.kind === 'rider' ? 90 : 45;
    const ext = (a, b, sign) => { const dx = b[1] - a[1], dz = b[2] - a[2], d = Math.hypot(dx, dz), dt = b[0] - a[0]; if (d < 0.5 || dt <= 0) return null; const v = d / dt; return [a[0] - sign * (L / v), a[1] - sign * dx / d * L, a[2] - sign * dz / d * L, a[3]]; };
    if (spec.appear) { const e = ext(spec.path[0], spec.path[1], 1); if (e) { spec.path.unshift(e); if (spec.vis) spec.vis = [Math.min(spec.vis[0], e[0]), spec.vis[1]]; } }
    if (spec.vanish) { const n = spec.path.length, a = spec.path[n - 2], b = spec.path[n - 1]; const e = ext(b, a, 1); if (e) { e[0] = b[0] + (b[0] - e[0]); e[3] = undefined; spec.path.push(e); if (spec.vis) spec.vis = [spec.vis[0], Math.max(spec.vis[1], e[0])]; } }
  }
  // Кто не входит издалека, тот появляется и исчезает только на монтажной склейке: в середине плана
  // человек не возникает на месте и не тает в воздухе (зритель видит уже новый кадр).
  const cuts = (story.camera || []).filter((k) => k.cut).map((k) => k.t).sort((p, q) => p - q);
  if (cuts.length) for (const spec of story.actors || []) {
    if (!spec.vis || spec._snap) continue;
    spec._snap = true;
    if (!spec.appear && spec.vis[0] > 0.5) { const c = cuts.filter((t) => t <= spec.vis[0] + 0.01).pop(); if (c !== undefined && c < spec.vis[0]) spec.vis[0] = c; }
    if (!spec.vanish) { const c = cuts.find((t) => t >= spec.vis[1] - 0.01); if (c !== undefined && c > spec.vis[1]) spec.vis[1] = c; }
    if (spec.fade === undefined && !spec.appear && !spec.vanish) spec.fade = 0.04;   // на склейке — сразу, без «проявления»
  }
  const nowSet = nowActors(story, startT);
  async function buildActor(spec, lazy = false) {
    if (spec.kind === 'rider' || spec.kind === 'horse') await ensureHorse();
    if (spec.kind === 'camel') await ensureCamel();
    const count = spec.count || 1;
    const cols = spec.cols || count;
    const rows = Math.ceil(count / cols);
    const sp = spec.spacing || 1.8;
    const r = rng((spec.seed || 1) * 7919 + count);
    const instances = [];
    let src = null;
    if (spec.kind === 'character' || spec.kind === 'rider') { src = await loadGLB(`/models/characters/${spec.model}.glb`); fixCharMaterials(src.scene); }
    // лёгкий вариант для дальних фигур (горожане и воины)
    const lodSrc = spec.kind === 'character' && FAR_LOD.has(spec.model) ? await loadGLB(`/models/characters/${spec.model}_lod.glb`).catch(() => null) : null;
    for (let i = 0; i < count; i++) {
      if (lazy && i % 3 === 2) await new Promise((res) => setTimeout(res, 0));   // фоновая сборка не задерживает кадры
      const row = Math.floor(i / cols), c = i % cols;
      let ox, oz;
      if (spec.spots?.[i]) { [ox, oz] = spec.spots[i]; }   // заданные места (у прилавка — в ряд, не в кучу)
      else if (spec.scatter) { const a = r() * 6.283, d = Math.sqrt(r()) * spec.scatter; ox = Math.cos(a) * d; oz = Math.sin(a) * d; }
      else { ox = (c - (cols - 1) / 2) * sp + (r() - 0.5) * (spec.jitter ?? 0.5); oz = (row - (rows - 1) / 2) * sp + (r() - 0.5) * (spec.jitter ?? 0.5); }
      const inst = { idx: i, off: [ox, oz], tOff: i * (spec.stagger || 0) + r() * (spec.lag ?? 0.4), yaw: spec.yaw ?? 0, curYaw: spec.yaw ?? 0, skip: 0,
        // женщины в длинном платке идут, не размахивая руками: мах вперёд-назад уменьшаем (иначе рукав выходил из-под платка)
        swingDamp: /^citizen_f/.test(spec.model || '') ? 0.7 : 0 };
      if (spec.kind === 'character') {
        const obj = cloneSkinned(src.scene); dropDoubleBrows(obj); shareSkeletons(obj);
        if (RETARGET.has(spec.model)) { inst.rtModel = spec.model; inst.rtSrcScene = src.scene; obj.traverse((o) => { if (!inst.rtMesh && o.isSkinnedMesh) inst.rtMesh = o; }); }
        recolor(obj, PAL[spec.pal], r);
        inst.mats = ownMaterials(obj);
        setupFace(inst, obj, r);
        if (ARMED.has(spec.model)) inst.sabre = armHand(obj, 'r', makeSabre, GRIP_SABRE_FOOT, inst);
        if (lodSrc && inst.rtMesh) attachFarLOD(inst, obj, lodSrc);
        shadows(obj);
        obj.traverse((o) => { if (o.isMesh) o.frustumCulled = true; });
        const w = new THREE.Group(); w.add(obj);
        // ноша: заплечные носилки с кирпичами (стройка)
        if (spec.carry === 'hod') {
          const hod = new THREE.Group();
          const board = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.04, 0.5), new THREE.MeshStandardMaterial({ color: 0x5a3f28, roughness: 0.9 }));
          hod.add(board);
          const bm = new THREE.MeshStandardMaterial({ color: 0xa98257, roughness: 1 });
          for (let k = 0; k < 6; k++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.09, 0.15), bm); b.position.set(0, 0.07 + Math.floor(k / 3) * 0.095, -0.17 + (k % 3) * 0.17); b.castShadow = true; hod.add(b); }
          hod.position.set(0.16, 1.5, -0.02); hod.rotation.set(0, 0, -0.35); w.add(hod);
        }
        const s = 0.94 + r() * 0.11; w.scale.setScalar(s * (spec.scale || 1));
        group.add(w);
        // пересчитанные клипы адресуют кости через скелет меша — у таких моделей корень микшера — сам меш
        inst.wrapper = w; inst.mixer = new THREE.AnimationMixer(inst.rtMesh || obj); inst.actions = {}; inst.active = null; inst.speedAnim = 1;
        // индивидуальность: темп движений, взгляд, смена поз
        inst.rate = 0.9 + r() * 0.22; inst.head = obj.getObjectByName('Head');
        inst.look = 0; inst.lookTarget = 0; inst.lookTimer = r() * 4; inst.varTimer = 2 + r() * 9; inst.varBase = null; inst.varClip = null;
      } else if (spec.kind === 'rider' || (spec.kind === 'horse' && horseGltf)) {
        // всадник (или конь без седока): анимированный конь + персонаж в посадке (художественная реконструкция)
        const wrap = new THREE.Group(); group.add(wrap);
        const horse = cloneSkinned(horseGltf.scene); horse.scale.setScalar(HORSE.scale * (0.94 + r() * 0.1)); wrap.add(horse);
        const coat = new THREE.Color(pick(r, HORSE_COATS));
        horse.traverse((o) => { if (!o.isMesh) return; o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;
          o.material = o.material.clone();
          if (/^(Horse|Hair)$/.test(o.material.name)) o.material.color.copy(coat); });
        const hm = new THREE.AnimationMixer(horse), hact = {};
        for (const [k, n] of Object.entries(HORSE.clips)) { const c = horseGltf.animations.find((a) => a.name === n); if (c) { hact[k] = hm.clipAction(c); hact[k].time = r() * c.duration; } }
        inst.horse = { mixer: hm, act: hact, cur: null, back: horse.getObjectByName(HORSE.back), seat: 0, rest: 0, meshes: [], far: null };
        horse.traverse((o) => { if (o.isSkinnedMesh && o.geometry.userData.far) inst.horse.meshes.push([o, o.geometry, o.geometry.userData.far]); });
        hact.Idle?.play(); hm.update(0.01); wrap.updateMatrixWorld(true);
        const bp = new THREE.Vector3(); inst.horse.back?.getWorldPosition(bp); inst.horse.rest = bp.y; inst.horse.seat = bp.y + HORSE.seatUp;
        inst.wrapper = wrap; inst.big = true; wrap.scale.setScalar(spec.scale || 1);
        if (spec.kind === 'rider') {
          const obj = cloneSkinned(src.scene); dropDoubleBrows(obj); shareSkeletons(obj);
          recolor(obj, PAL[spec.pal], r); shadows(obj);
          obj.position.set(0, inst.horse.seat + HORSE.rider.y, HORSE.rider.z); obj.scale.setScalar(0.95);
          wrap.add(obj); inst.horse.riderObj = obj;
          if (RETARGET.has(spec.model)) { inst.rtModel = spec.model; inst.rtSrcScene = src.scene; obj.traverse((o) => { if (!inst.rtMesh && o.isSkinnedMesh) inst.rtMesh = o; }); }
          inst.mixer = new THREE.AnimationMixer(inst.rtMesh || obj); inst.actions = {}; inst.active = null; inst.rate = 0.9 + r() * 0.2;
          inst.rider = { thighL: obj.getObjectByName('thigh_l'), thighR: obj.getObjectByName('thigh_r'), calfL: obj.getObjectByName('calf_l'), calfR: obj.getObjectByName('calf_r'), spine: obj.getObjectByName('spine_02'), pelvis: obj.getObjectByName('pelvis') };
          { let sk = null; obj.traverse((o) => { if (!sk && o.isSkinnedMesh) sk = o.skeleton; }); inst.rider.pelvisRest = (sk && bindLocal(sk, 'pelvis')) || inst.rider.pelvis?.position.clone(); }
          // всадник вооружён: монголы на миниатюрах — с саблей наготове или с луком; каждый третий подгоняет коня плетью
          const role = spec.role || ['sabre', 'bow', 'whip'][inst.idx % 3];
          Object.assign(inst.rider, { role,
            uaR: obj.getObjectByName('upperarm_r'), laR: obj.getObjectByName('lowerarm_r'), hR: obj.getObjectByName('hand_r'),
            uaL: obj.getObjectByName('upperarm_l'), laL: obj.getObjectByName('lowerarm_l'), hL: obj.getObjectByName('hand_l') });
          inst.mats = inst.mats || [];
          if (role !== 'bow') { inst.sabre = armHand(obj, 'r', makeSabre, GRIP_SABRE, inst); if (inst.sabre) inst.sabre.visible = true; }
          else { inst.bow = armHand(obj, 'l', makeBow, GRIP_BOW, inst); if (inst.bow) inst.bow.visible = true; }
        }
        inst.phase = 0;
        inst.mats = ownMaterials(wrap);
      } else if (spec.kind === 'camel' && camelGltf) {
        // верблюд: анимированная модель (шаг, две стойки)
        const wrap = new THREE.Group(); group.add(wrap);
        const cm = cloneSkinned(camelGltf.scene); cm.scale.setScalar(CAMEL.scale * (0.95 + r() * 0.1)); cm.rotation.y = CAMEL.yaw; wrap.add(cm);
        cm.traverse((o) => { if (!o.isMesh) return; o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; o.material = o.material.clone(); });
        const mx = new THREE.AnimationMixer(cm), act = {};
        for (const [k, n] of Object.entries(CAMEL.clips)) { const c = camelGltf.animations.find((a) => a.name === n); if (c) { act[k] = mx.clipAction(c); act[k].time = r() * c.duration; } }
        inst.beast = { mixer: mx, act, cur: null };
        inst.wrapper = wrap; inst.big = true; wrap.scale.setScalar(spec.scale || 1);
        inst.mats = ownMaterials(wrap);
      } else if (spec.kind === 'camel' || spec.kind === 'horse') {
        const cam = spec.kind === 'horse' ? makeHorse(r) : makeCamel(r); group.add(cam.g);
        inst.wrapper = cam.g; inst.camel = cam; inst.phase = r() * 6; cam.g.scale.setScalar(spec.scale || 1);
        inst.mats = ownMaterials(cam.g);
      }
      inst.alpha = 1; setAlpha(inst, 0);
      instances.push(inst);
    }
    return { spec, instances };
  }
  for (const spec of story.actors || []) if (nowSet.has(spec)) actors.push(await buildActor(spec));

  // схватки: кто с кем в паре (см. src/melee.js) и кровь
  const actorById = new Map(actors.map((q) => [q.spec.id, q]));
  // остальные — в фоне (main запускает это, когда сцена уже показана), по очереди появления от места старта;
  // сцена другой истории их уже не ждёт
  let lateStarted = false;
  function startLate() {
    if (lateStarted) return; lateStarted = true;
    const order = (s) => { const a = s.vis ? s.vis[0] : 0; return a >= startT ? a - startT : 1e4 + startT - a; };
    const late = (story.actors || []).filter((s) => !nowSet.has(s)).sort((a, b) => order(a) - order(b));
    (async () => {
      for (const spec of late) {
        if (!group.parent) return;
        const a = await buildActor(spec, true);
        actors.push(a); if (spec.id) actorById.set(spec.id, a);
        await onLate?.(a);
      }
    })().catch((e) => console.warn('late cast', e));
  }
  const meleeBy = new Map();
  for (const m of story.melees || []) for (const [side, id, other] of [['a', m.a, m.b], ['b', m.b, m.a]]) {
    if (!meleeBy.has(id)) meleeBy.set(id, []); meleeBy.get(id).push({ m, side, other });
  }
  const hitCache = new Map();
  const blood = createBlood(group);
  const arrows = createArrows(group, 96, (at) => sfx.play(Math.random() < 0.5 ? 'arrowhit1' : 'arrowhit2', at.x, at.y, at.z, 0.7, 1, 3));
  const _tg = new THREE.Vector3(), _hp = new THREE.Vector3(), _lv = new THREE.Vector3();
  const pools = [], _pv = new THREE.Vector3();
  // реквизит
  const propList = [];
  const propObs = [];
  if (propsGltf) {
    for (const p of story.props) {
      const src = propsGltf.scene.getObjectByName(p.name);
      if (!src) { console.warn('нет реквизита', p.name); continue; }
      const o = src.clone(true);
      o.position.set(p.at[0], (p.y || 0) + (story.groundAt ? story.groundAt(p.at[0], p.at[1]) : 0), p.at[1]);
      // сохраняем собственный поворот узла из .glb и добавляем поворот из сценария
      o.quaternion.premultiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(p.rx || 0, p.rot || 0, p.rz || 0, 'YXZ')));
      const s0 = o.scale.clone();
      o.scale.multiplyScalar(p.scale || 1);
      shadows(o);
      group.add(o);
      // реквизит — тоже препятствие: люди обходят кувшины, мешки, ящики, повозки, шатры
      if (!p.y) {
        const bb = new THREE.Box3().setFromObject(o);
        const r = Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z) * 0.45;
        if (r > 0.15) propObs.push({ o, r, x: p.at[0], z: p.at[1], moving: !!p.path, tall: bb.max.y - bb.min.y });
      }
      if (p.vis || p.build || p.path) propList.push({ o, vis: p.vis || (p.build ? [p.build[0], 1e9] : [-1, 1e9]), build: p.build, s0: s0.multiplyScalar(p.scale || 1), path: p.path, y: p.y || 0 });
    }
  }

  const getAction = (inst, name) => {
    if (!inst.actions[name]) {
      let clip = animGltf.animations.find((a) => a.name === name);
      if (!clip) return null;
      if (inst.rtModel) {
        // пересчёт анимации на скелет реалистичной модели. Скелет у всех моделей MPFB один и тот же,
        // поэтому клип считается один раз на всех (раньше — на каждую модель: заметные рывки при показе)
        const key = name;
        if (!rtCache.has(key)) {
          try {
            // пересчёт сам двигает кости меша, на котором считает, — сохраняем позу и возвращаем её после
            // считаем на отдельной копии модели в начале координат: поворот и масштаб фигуры в сцене
            // иначе «впекались» в таз клипа, и у фигур, повёрнутых по-другому, тело выворачивалось
            if (!rtDummy) {
              const d = cloneSkinned(inst.rtSrcScene);
              d.traverse((o) => { if (!rtDummy && o.isSkinnedMesh) rtDummy = o; });
              d.updateMatrixWorld(true);
            }
            const rc = retargetClip(rtDummy, rtSrcMesh, clip, { hip: 'pelvis', useFirstFramePosition: true, preserveHipPosition: false, fps: 30,
              // без этого three r170 внутри retarget() не находит кости источника и клип выходит неподвижным
              getBoneName: (b) => b.name });
            // высоту таза берём от самой модели: у старого скелета другие единицы, с ней персонаж проваливался в землю
            rc.tracks = rc.tracks.filter((t) => !t.name.endsWith('.position'));
            // но таз должен опускаться и смещаться (падение, присед, покачивание при ходьбе): берём смещение таза
            // в исходном клипе от его позы покоя, приводим к росту модели и прибавляем к позе покоя модели
            const raw = clip.tracks.find((t) => t.name === 'pelvis.position');
            // покой — из привязки скелета (boneInverses), а не из костей: исходная сцена модели служит и живой фигурой,
            // и к этому моменту её таз уже мог быть сдвинут анимацией (тогда в клипы впекалась, например, поза смерти)
            const sRest = rtSource?.scene.getObjectByName('pelvis')?.position, dRest = bindLocal(rtDummy.skeleton, 'pelvis');
            if (raw && sRest && dRest && sRest.z > 0.1) {
              const k = dRest.z / sRest.z, v = new Float32Array(raw.values.length);
              for (let j = 0; j < v.length; j += 3) {
                v[j] = dRest.x + (raw.values[j] - sRest.x) * k;
                v[j + 1] = dRest.y + (raw.values[j + 1] - sRest.y) * k;
                v[j + 2] = dRest.z + (raw.values[j + 2] - sRest.z) * k;
              }
              rc.tracks.push(new THREE.VectorKeyframeTrack('.bones[pelvis].position', Array.from(raw.times), Array.from(v)));
            }
            rtCache.set(key, rc);
          } catch (e) { console.warn('retarget', name, e); rtCache.set(key, clip); }
        }
        clip = rtCache.get(key);
      }
      const a = inst.mixer.clipAction(clip);
      if (ONCE.has(name)) { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; } else a.time = Math.random() * clip.duration;
      inst.actions[name] = a;
    }
    return inst.actions[name];
  };

  const movers = [];
  const camPos = new THREE.Vector3();
  // выталкивание из видимого реквизита
  // мост через ров: строй, который шире моста, на мосту сжимается — никто не шагает в ров
  function onBridge(x, z) {
    for (const b of story.bridges || []) {
      if (z > b.z0 && z < b.z1 && x > b.x0 - b.near && x < b.x1 + b.near) return Math.max(b.x0, Math.min(b.x1, x));
    }
    return x;
  }
  function pushProps(x, z, rad) {
    for (const q of propObs) {
      if (q.moving || !q.o.visible) continue;
      const dx = x - q.x, dz = z - q.z, R = q.r + rad;
      if (Math.abs(dx) > R || Math.abs(dz) > R) continue;
      const d = Math.hypot(dx, dz);
      if (d < R) { const k = d > 1e-4 ? R / d : 1; x = q.x + (d > 1e-4 ? dx * k : R); z = q.z + (d > 1e-4 ? dz * k : 0); }
    }
    return [x, z];
  }
  const ground = [];
  const sepGrid = new Map();

  let lastT = null;
  // Рана: тёмное пятно с подтёками на теле в месте удара — грудь, живот, плечо или шея (выбор постоянен для удара).
  // Ставится на поверхность со стороны нападавшего и крепится к кости, поэтому движется вместе с телом.
  const WOUND_BONES = [['spine_03', 0.15], ['spine_02', 0.15], ['spine_01', 0.15], ['clavicle_l', 0.09], ['upperarm_r', 0.07], ['neck_01', 0.07]];
  const _wp = new THREE.Vector3(), _wn = new THREE.Vector3();
  function addWound(D, dirFromAttacker, h, pair, t, grow) {
    const k = Math.floor(Math.abs(Math.sin(h.t * 12.9898 + pair * 78.233)) * 43758.5453) % WOUND_BONES.length;
    const [bn, depth] = WOUND_BONES[h.fatal ? k % 3 : k];
    const bone = D.wrapper.getObjectByName(bn); if (!bone) return;
    bone.getWorldPosition(_wp);
    _wn.copy(dirFromAttacker).multiplyScalar(-1);                    // к нападавшему — там поверхность, куда пришёлся удар
    _wp.addScaledVector(_wn, depth).y += (Math.sin(h.t * 7.1) * 0.04);
    blood.wound(bone, _wp, _wn, (h.fatal ? 0.34 : 0.22) * (0.85 + 0.3 * Math.abs(Math.sin(h.t * 3.3))), h.t, grow);
  }

  // Каждая видимая группа (актёр сценария) звучит из своей середины: так десятки людей — один источник, а не десятки.
  const _sg = { x: 0, y: 0, z: 0 };
  function soundGroups(t, dt, jumped) {
    if (!sfx.ready) return;
    const L = sfx.listener, near = [];
    for (const { spec, instances } of actors) {
      let n = 0, mv = 0, sp = 0, x = 0, y = 0, z = 0, horses = 0, fight = 0;
      for (const i of instances) {
        if (!i.wrapper.visible || i.alpha < 0.3 || i.meleeSt?.dead) continue;
        const P = i.wrapper.position; n++; x += P.x; y += P.y; z += P.z;
        const v = Math.hypot(i.vx || 0, i.vz || 0) || Math.hypot(i.rvx || 0, i.rvz || 0);
        if (v > 0.3) { mv++; sp += v; }
        if (spec.kind === 'rider' || spec.kind === 'horse') horses++;   // у верблюда мягкие ступни — копыт не слышно
        if (i.meleeSt) fight++;
      }
      if (!n) continue;
      x /= n; y /= n; z /= n;
      const d = Math.hypot(x - L.x, y - L.y, z - L.z);
      if (d > 140) continue;
      near.push({ id: spec.id, n, mv, sp: mv ? sp / mv : 0, x, y, z, d, horses, fight, kind: spec.kind, model: spec.model || '', civil: /^(citizen|merchant|porter|elder|noble)/.test(spec.model || '') });
    }
    near.sort((a, b) => a.d - b.d);
    let crowdSlots = 3, stepSlots = 3, hoofSlots = 2, battleSlots = 2;
    const enemyNear = near.some((g) => /^attacker/.test(g.model));   // тревога на стенах — только когда монголы рядом (стража стоит и в мирные дни)
    for (const g of near) {
      const big = Math.min(1.6, Math.sqrt(g.n) / 2.2);
      if (g.horses && g.mv && hoofSlots-- > 0) {
        const gal = g.sp > 4;
        sfx.loop('hoof|' + g.id, gal ? 'gallop' : 'trot', g.x, g.y + 0.5, g.z, 0.55 * Math.min(1.8, Math.sqrt(g.horses) / 1.6), gal ? Math.min(1.3, 0.8 + g.sp / 30) : Math.min(1.3, 0.7 + g.sp / 6), 8);
        if (!jumped && Math.random() < dt / 9) sfx.play(Math.random() < 0.5 ? 'neigh1' : 'neigh2', g.x, g.y + 1.5, g.z, 0.5);
      } else if (!g.horses && g.mv >= 2 && stepSlots-- > 0) {
        sfx.loop('steps|' + g.id, 'steps', g.x, g.y, g.z, 0.32 * Math.min(1.5, Math.sqrt(g.mv) / 1.8), Math.min(1.5, 0.75 + g.sp / 4), 4);
      }
      // голоса боя: гул схватки там, где пары бьются; кличи несущихся в атаку; тревожные выкрики защитников на стене
      if (g.fight >= 2 && battleSlots-- > 0) sfx.loop('battle|' + g.id, 'battle', g.x, g.y + 1.5, g.z, 0.55 * Math.min(1.5, Math.sqrt(g.fight) / 1.6), 1, 7);
      if (!jumped && /^attacker/.test(g.model) && g.mv >= 4 && g.sp > 3.2 && g.d < 110 && Math.random() < dt / 7) sfx.play(Math.random() < 0.5 ? 'warcry1' : 'warcry2', g.x, g.y + 1.5, g.z, 0.75);
      if (!jumped && enemyNear && g.model === 'defender' && g.y > 10 && g.n >= 3 && g.d < 90 && Math.random() < dt / 13) sfx.play('alarm', g.x, g.y + 1.5, g.z, 0.5);
      // стоянка у костра: треск огня из середины круга
      if (/^campFire/.test(g.id) && g.d < 70) sfx.loop('fire|' + g.id, 'fire', g.x, g.y + 0.3, g.z, 0.5, 1, 4);
      if (g.kind === 'character' && g.civil && g.n - g.mv >= 4 && !g.fight && crowdSlots-- > 0) {   // гул разговоров — только у мирных жителей
        sfx.loop('crowd|' + g.id, 'crowd', g.x, g.y + 1.5, g.z, 0.35 * big, 1, 5);
      }
    }
    // рынок: пока стоят торговые ряды — гул базара с площади
    const mk = actorById.get('stallMerchants');
    if (mk && mk.instances.some((i) => i.wrapper.visible && i.alpha > 0.3)) sfx.loop('market', 'market', 0, 5.5, 6, 0.55, 1, 10);
  }

  function update(t, dt, camera) {
    // перемотка: смещения расхождения пересчитываются сразу, а не «доезжают» со старого места
    const jumped = lastT === null || Math.abs(t - lastT - dt) > 0.5; lastT = t;
    movers.length = 0; ground.length = 0;
    let shownPeople = 0;
    camera.getWorldPosition(camPos);
    for (const p of propList) {
      p.o.visible = t >= p.vis[0] && t <= p.vis[1];
      p.o.matrixWorldAutoUpdate = p.o.visible;
      if (p.path && p.o.visible) {
        const q = sample(p.path, t);
        p.o.position.set(q.x, p.y + (story.groundAt ? story.groundAt(q.x, q.z) : 0), q.z);
      }
      if (p.build && p.o.visible) {
        const k = Math.min(1, (t - p.build[0]) / p.build[1]);
        const e = k * k * (3 - 2 * k);
        // «растёт» по вертикали мира: масштабируем в системе узла через локальную ось вверх
        const up = new THREE.Vector3(0, 1, 0).applyQuaternion(p.o.quaternion.clone().invert());
        const ax = up.toArray().map((v) => Math.abs(v));
        const k3 = ax.map((v) => (v > 0.7 ? Math.max(0.03, e) : 0.85 + 0.15 * e));
        p.o.scale.set(p.s0.x * k3[0], p.s0.y * k3[1], p.s0.z * k3[2]);
      }
    }
    for (const { spec, instances } of actors) {
      const dustRate = spec.dust || 0;
      for (const inst of instances) {
        const tt = t - inst.tOff;
        const p = sample(spec.path, tt, spec.clip, spec.idle);
        let vis = true;
        if (spec.appear && p.before) vis = false;
        if (spec.vanish && p.after) vis = false;
        if (spec.vis && (t < spec.vis[0] || t > spec.vis[1])) vis = false;
        if (castQuality.lite && instances.length > 6 && inst.idx % 3 !== 0) vis = false; // VR: меньше фигур
        // VR: дальние люди не рисуются (в шлеме их всё равно не разглядеть, а каждый — тысячи треугольников)
        if (castQuality.lite && vis && !inst.camel && !inst.big) { const dx = p.x - camPos.x, dz = p.z - camPos.z; if (dx * dx + dz * dz > castQuality.radius * castQuality.radius) vis = false; else shownPeople++; }
        // человек вплотную к камере закрывает кадр и «разрезается» ближней плоскостью — плавно прячем его
        const cdy = camPos.y - inst.wrapper.position.y;
        const tooClose = vis && Math.hypot(p.x + inst.off[0] - camPos.x, p.z + inst.off[1] - camPos.z) < (inst.alpha < 0.5 ? 0.9 : 0.75) && cdy > -0.5 && cdy < 2.6;   // ближняя плоскость камеры 0,3 м: режет фигуру лишь ближе ~0,7 м (было 1,25 — люди таяли без нужды)
        const target = vis && !tooClose ? 1 : 0;
        const fadeT = tooClose ? 0.18 : (spec.fade ?? 0.9);
        const a = dt <= 0 ? target : inst.alpha + Math.sign(target - inst.alpha) * Math.min(Math.abs(target - inst.alpha), dt / fadeT);
        setAlpha(inst, a);
        if (a <= 0.002) continue;
        let x = p.x + inst.off[0], z = p.z + inst.off[1];
        // схватка: пара сходится на длину клинка и разворачивается друг к другу; павший остаётся лежать там, где упал
        inst.meleeSt = null;
        const rx0 = x, rz0 = z;
        const ml = meleeBy.get(spec.id);
        if (ml) for (const e of ml) {
          // пары: a[i] — b[i + off] (off — сдвиг, когда в отряде b больше людей, чем пар)
          const off = e.m.off || 0, pair = e.side === 'a' ? inst.idx : inst.idx - off;
          const other = actorById.get(e.other);
          if (!other || pair < 0 || pair >= Math.min(actorById.get(e.m.a)?.instances.length || 0, (actorById.get(e.m.b)?.instances.length || 0) - off)) continue;
          const st = duelState(e.m, pair, e.side, t); if (!st) continue;
          const pi = other.instances[e.side === 'a' ? pair + off : pair];
          if (pi && pi.rawX !== undefined) {
            const w = Math.min(1, Math.max(0, (t - e.m.t0) / 1.2)) * (st.dead ? 1 : Math.min(1, Math.max(0, (e.m.t1 + 1.5 - t) / 1.5)));
            const mx = (x + pi.rawX) / 2, mz = (z + pi.rawZ) / 2; let dx = x - mx, dz = z - mz; const dd = Math.hypot(dx, dz) || 1; dx /= dd; dz /= dd;
            const tx = mx + dx * 0.68, tz = mz + dz * 0.68;
            if (st.dead) { if (inst.deadAt !== st.dead) { inst.deadAt = st.dead; inst.deadPos = [x + (tx - x) * w, z + (tz - z) * w]; } x = inst.deadPos[0]; z = inst.deadPos[1]; }   // падает там, где стоял — без скачка
            else { x += (tx - x) * w; z += (tz - z) * w; }
            inst.faceYaw = Math.atan2(pi.rawX - x, pi.rawZ - z);
          }
          inst.meleeSt = st; break;
        }
        // штурм по лестнице: положение и поза — из времени (assault.js)
        inst.climbSt = null;
        if (spec.climb) {
          const cs = climbState(spec.climb, story.ladders?.[spec.climb.ladder], inst.idx, t);
          if (cs) {
            inst.climbSt = cs; x = cs.x; z = cs.z; inst.faceYaw = cs.yaw;
            inst.meleeSt = { clip: cs.clip, time: cs.time, dead: cs.landed ? cs.dead : undefined };
            if (cs.landed) { inst.deadAt = cs.dead; inst.deadPos = [x, z]; }
            // сорвался — крик, удар о склон
            if (cs.clip === 'Death01') {
              if (!inst.fallSnd && !jumped) sfx.play('pain', x, cs.y + 1.2, z, 0.8, 0.85);
              if (cs.landed && !inst.landSnd && !jumped) sfx.play('hit3', x, cs.y, z, 0.9, 0.8);
              inst.fallSnd = true; inst.landSnd = !!cs.landed;
            } else { inst.fallSnd = false; inst.landSnd = false; }
            // лезет — дерево поскрипывает под ногой на каждой перекладине
            if (cs.climb !== undefined && !jumped) {
              const step = Math.floor(cs.climb / Math.PI);
              if (inst.rung !== undefined && step !== inst.rung && Math.random() < 0.5) sfx.play('hit4', x, cs.y, z, 0.18, 1.6, 2);
              inst.rung = step;
            }
          }
        }
        inst.rawX = rx0; inst.rawZ = rz0;
        if (!inst.meleeSt) inst.deadAt = undefined;
        x = onBridge(x, z);
        let gy = story.groundAt ? story.groundAt(x, z) : 0;
        // люди на земле обходят дома, стены, колодец, прилавки (положение — функция времени, поэтому перемотка не ломается)
        if (story.site && !spec.y && spec.collide !== false && !inst.meleeSt?.dead) {
          const rad = inst.camel || inst.big ? 0.9 : 0.3;
          // купец стоит за своим прилавком: прилавок его не выталкивает (но с людьми он расходится)
          inst.noSite = !!spec.inStall;
          const q = inst.noSite ? [x, z] : story.site.push(x, z, gy, rad);
          const q2 = inst.noSite ? q : pushProps(q[0], q[1], rad);
          if (q2[0] !== x || q2[1] !== z) { x = q2[0]; z = q2[1]; gy = story.groundAt(x, z); }
          inst.vx = p.moving ? (p.dx || 0) * (p.speed || 0) : 0; inst.vz = p.moving ? (p.dz || 0) * (p.speed || 0) : 0;
          ground.push(inst, rad);
          if (inst.big && !inst.camel) {
            // конь длиннее круга в середине: голова и круп — отдельные неподвижные круги, пешие уступают им дорогу
            const fx = Math.sin(inst.curYaw || 0), fz = Math.cos(inst.curYaw || 0);
            inst.hullF ??= { wrapper: { position: new THREE.Vector3() }, vx: 0, vz: 0, pinned: true };
            inst.hullB ??= { wrapper: { position: new THREE.Vector3() }, vx: 0, vz: 0, pinned: true };
            inst.hullF.wrapper.position.set(x + fx * 0.85, gy, z + fz * 0.85); inst.hullB.wrapper.position.set(x - fx * 0.85, gy, z - fz * 0.85);
            inst.hullF.sx = inst.hullF.sz = inst.hullB.sx = inst.hullB.sz = 0;
            ground.push(inst.hullF, 0.55, inst.hullB, 0.55);
          }
          inst.heavy = !!inst.big || inst.noSite;   // конь и купец за прилавком не уступают — обходят их
        } else if (spec.y && spec.collide !== false && !inst.meleeSt?.dead) {
          // на стене и на крыше тоже расходятся, но не дальше 0,7 м от своего места — чтобы не шагнуть с края
          inst.vx = p.moving ? (p.dx || 0) * (p.speed || 0) : 0; inst.vz = p.moving ? (p.dz || 0) * (p.speed || 0) : 0;
          (inst.lane ||= {}).x = x; inst.lane.z = z; inst.lane.y = (spec.y || 0) + gy;
          ground.push(inst, 0.3);
        } else if (inst.meleeSt?.dead && !spec.y) {
          // павший — неподвижная помеха: живые обходят тело, а не шагают сквозь него. Круг — посередине между
          // ступнями и грудью лежащего
          const pr = inst.deadProxy ??= { wrapper: { position: new THREE.Vector3() }, vx: 0, vz: 0, pinned: true, dead: true };
          const cb = inst.chestBone, ch = cb && inst.wrapper.visible ? cb.getWorldPosition(_pv) : null;
          pr.wrapper.position.set(ch ? (x + ch.x) / 2 : x, (spec.y || 0) + gy, ch ? (z + ch.z) / 2 : z);
          pr.sx = pr.sz = 0;
          ground.push(pr, 0.55);
        }
        inst.wrapper.position.set(x, inst.climbSt?.y != null ? inst.climbSt.y : (spec.y || 0) + gy, z);
        if (inst.meleeSt?.dead && !inst.climbSt) {
          // лужа — под грудью лежащего (кость позвоночника), а если её нет — на шаг за спиной
          const sb = inst.chestBone ??= inst.wrapper.getObjectByName('spine_03') || null;
          let px = x - Math.sin(inst.curYaw) * 0.75, pz = z - Math.cos(inst.curYaw) * 0.75;
          if (sb && inst.wrapper.visible) { sb.getWorldPosition(_pv); px = _pv.x; pz = _pv.z; }
          // выше подошв: мостовая лежит на 11 см выше расчётной земли, и лужа пряталась под камнями
          pools.push({ x: px, y: inst.wrapper.position.y + 0.13, z: pz, age: t - inst.meleeSt.dead, sx: 1.3, big: 1.25, rot: inst.deadPos ? inst.deadPos[0] * 7.3 + inst.deadPos[1] * 3.1 : 0 });
        }
        if (inst.meleeSt && inst.faceYaw !== undefined) turnTo(inst, inst.faceYaw, dt);
        else if (p.dx !== undefined && (p.moving || p.speed > 0.02)) {
          // лицом туда, куда человек на самом деле идёт (с учётом обхода), а не строго по маршруту —
          // иначе, огибая соседа или прилавок, он смещался вбок «крабом». Не больше 60° от маршрута.
          let yaw = Math.atan2(p.dx, p.dz);
          const rs = Math.hypot(inst.rvx || 0, inst.rvz || 0);
          if (rs > 0.4 && !inst.big) {
            let dv = Math.atan2(inst.rvx, inst.rvz) - yaw; dv = Math.atan2(Math.sin(dv), Math.cos(dv));
            yaw += Math.max(-1.05, Math.min(1.05, dv));
          }
          turnTo(inst, yaw, dt);
        }
        else if (spec.faceTo) turnTo(inst, Math.atan2(spec.faceTo[0] - x, spec.faceTo[1] - z), dt);
        else if (spec.yaw !== undefined) turnTo(inst, inst.yaw, dt);
        inst.wrapper.rotation.y = inst.curYaw;

        if (inst.horse) {
          const H = inst.horse, sp = p.moving ? (p.speed || 0) : 0;
          const want = sp > 4 ? 'Gallop' : sp > 0.3 ? 'Walk' : (inst.idx % 2 ? 'Idle_2' : 'Idle');   // с всадником конь не пасётся: опущенная голова выглядела как падение на колени
          const next = H.act[want] || H.act.Idle;
          if (H.cur !== next) { next.reset().play(); if (H.cur) H.cur.crossFadeTo(next, 0.4, false); H.cur = next; }
          next.timeScale = want === 'Gallop' ? Math.max(0.7, Math.min(1.4, sp / 9)) : want === 'Walk' ? Math.max(0.6, Math.min(1.6, sp / 1.6)) : 1;
          const d2h = camPos.distanceToSquared(inst.wrapper.position);
          H.skip = (H.skip || 0) + dt;
          if (H.skip >= (d2h > 120 * 120 ? 0.15 : d2h > 60 * 60 ? 0.05 : 0)) { H.mixer.update(H.skip); H.skip = 0; }
          const hfar = d2h > 35 * 35;
          if (hfar !== H.far) { for (const [m, g0, g1] of H.meshes) { m.geometry = hfar ? g1 : g0; m.castShadow = !hfar; } H.far = hfar; }
          // всадник качается вместе со спиной коня
          // матрица кости — свежая: иначе после перемотки всадник на кадр проваливался в коня
          if (H.riderObj && H.back) { H.back.updateWorldMatrix(true, false); const bp = _hv.setFromMatrixPosition(H.back.matrixWorld); const local = bp.y - inst.wrapper.position.y; H.riderObj.position.y = H.seat + HORSE.rider.y + (local - H.rest) * 0.9; H.riderObj.position.z = HORSE.rider.z; }
        }
        if (inst.beast) {
          const B = inst.beast, sp = p.moving ? (p.speed || 0) : 0;
          const want = sp > 0.3 ? 'Walk' : (inst.idx % 2 ? 'Idle_2' : 'Idle');
          const next = B.act[want] || B.act.Idle;
          if (B.cur !== next) { next.reset().play(); if (B.cur) B.cur.crossFadeTo(next, 0.5, false); B.cur = next; }
          next.timeScale = want === 'Walk' ? Math.max(0.6, Math.min(1.8, sp / CAMEL.walkSpeed)) : 1;
          const d2 = camPos.distanceToSquared(inst.wrapper.position);
          B.skip = (B.skip || 0) + dt;
          if (B.skip >= (d2 > 120 * 120 ? 0.15 : d2 > 60 * 60 ? 0.05 : 0)) { B.mixer.update(B.skip); B.skip = 0; }
        }
        if (inst.camel) {
          const mv = p.moving ? Math.min(1, (p.speed || 1) / 1.5) : 0;
          inst.phase += dt * Math.min(p.speed || 0, 7) * (p.speed > 4 ? 1.6 : 2.8);
          for (const l of inst.camel.legs) {
            const sw = Math.sin(inst.phase + l.ph);
            l.hip.rotation.x = sw * 0.34 * mv;
            const lift = Math.max(0, Math.cos(inst.phase + l.ph));      // нога в воздухе
            l.knee.rotation.x = (l.front ? 1 : 0.8) * lift * 0.75 * mv;
          }
          inst.camel.body.position.y = -Math.abs(Math.cos(inst.phase)) * 0.035 * mv;
          inst.camel.body.rotation.z = Math.sin(inst.phase) * 0.035 * mv;   // раскачка иноходца
          inst.camel.head.rotation.x = Math.sin(inst.phase * 2) * 0.06 * mv;
        }
        if (inst.mixer) {
          let clipName = inst.rider ? 'Sitting_Idle_Loop' : p.clip;
          if (!inst.rider && p.moving && (p.speed || 0) > 0.3) clipName = gait(clipName, p.speed);
          if (inst.meleeSt) clipName = inst.meleeSt.clip;
          // стоя на месте, человек иногда меняет позу: переминается, жестикулирует, поправляет что-то
          if (!p.moving && !inst.meleeSt && VARIANTS[clipName] && (spec.count || 1) > 1 && spec.mix !== false) {   // в бою и на лестнице поза — точная, без подмен
            if (inst.varBase !== clipName) { inst.varBase = clipName; inst.varClip = clipName; }
            inst.varTimer -= dt;
            if (inst.varTimer <= 0) {
              const pool = VARIANTS[clipName];
              inst.varClip = pool[Math.floor(Math.random() * pool.length)];
              inst.varTimer = 4 + Math.random() * 9;
            }
            clipName = inst.varClip;
          } else inst.varBase = null;
          if (clipName && inst.active !== clipName) {
            const next = getAction(inst, clipName);
            if (next) {
              const prev = inst.active && inst.actions[inst.active];
              next.reset(); next.play();
              inst.mixer.update(0.001);
              if (prev) prev.crossFadeTo(next, inst.varBase ? 0.8 : 0.35, false);
              inst.active = clipName;
            }
          }
          if (inst.sabre && !inst.rider) inst.sabre.visible = (/Sword/.test(inst.active || '') || !!inst.meleeSt) && inst.climbSt?.climb === undefined;   // на лестнице руки заняты   // в бою — сабля в руке, иначе в ножнах
          const act = inst.actions[inst.active];
          if (act) {
            const nat = NATURAL[clipName];
            act.timeScale = nat && p.moving ? Math.min(1.7, Math.max(0.6, (p.speed || nat) / nat)) * (0.96 + (inst.rate - 1) * 0.4) : inst.rate;
            // в схватке поза задаётся точным временем внутри клипа (верно и после перемотки)
            if (inst.meleeSt && inst.active === inst.meleeSt.clip) {
              const d = act.getClip().duration;
              if (/Death|Hit|Regular|Block/.test(inst.active)) { act.setLoop(THREE.LoopOnce, 1); act.clampWhenFinished = true; act.enabled = true; act.paused = false; }
              act.time = /Death|Hit|Regular|Block/.test(inst.active) ? Math.min(inst.meleeSt.time, d - 0.01) : inst.meleeSt.time % d; act.timeScale = 0; act.weight = 1;
            }
          }
          const d2 = camPos.distanceToSquared(inst.wrapper.position);
          detailLOD(inst, d2);
          if (inst.face && d2 < 30 * 30) updateFace(inst, dt);
          inst.skip += dt;
          const every = d2 > 150 * 150 ? 0.2 : d2 > 90 * 90 ? 0.066 : d2 > 50 * 50 ? 0.033 : 0;   // реже 15 кадров/с на средней дистанции движение выглядело как мелкие подёргивания
          if (inst.skip >= every) {
            inst.mixer.update(inst.skip); inst.skip = 0;
            if (inst.rtMesh) adductArms(inst);
            if (inst.climbSt?.climb !== undefined) climbPose(inst, inst.climbSt.climb);
            if (inst.sabre?.visible) fist(inst.sabre.parent);
            if (inst.bow?.visible) fist(inst.bow.parent);
            if (inst.rider) {
              const R = inst.rider, gal = Math.min(1, (p.speed || 0) / 4);
              // посадка подобрана под таз в позе покоя: опускание таза из клипа «сидя на стуле» утопило бы всадника в коня
              if (R.pelvis && R.pelvisRest) R.pelvis.position.copy(R.pelvisRest);
              // из позы «сидя на стуле» — в посадку верхом: бёдра вниз и в стороны, голени отвесно
              // ноги задаём направлением в пространстве коня: бедро — вниз, вперёд и в сторону (обхватывает бок),
              // голень — почти отвесно. Так посадка не зависит от того, как повёрнуты оси костей в модели.
              const P = HORSE.rider, wq = inst.wrapper.getWorldQuaternion(_rq);
              for (const side of [1, -1]) {
                const th = side > 0 ? R.thighL : R.thighR, cf = side > 0 ? R.calfL : R.calfR;
                aimBone(th, cf, _rv.set(P.out * side, -1, P.fwd).normalize().applyQuaternion(wq));
                aimBone(cf, cf?.children.find((c) => c.isBone), _rv.set(P.out * 0.35 * side, -1, -P.back).normalize().applyQuaternion(wq));
              }
              // на скаку — наклон вперёд. Поворот задаётся от позы анимации, а не прибавляется: анимация сидения
              // у новых моделей позвоночник каждый кадр не перезаписывает, и прибавка копилась — тело кувыркалось.
              // руки: правая — сабля (на скаку вперёд-вверх, шагом — у плеча), левая — повод, лук или плеть
              if (R.uaR) {
                const sw = Math.sin(inst.phase * 2.2);
                const S = spec.shoot;
                let shooting = false;
                if (R.role === 'bow' && S && t >= S.t[0] && t <= S.t[1]) {
                  // конный лучник бьёт по стене влево от себя: левая с луком — на цель, правая тянет тетиву к уху,
                  // отпускает — стрела уходит по дуге. Цикл ~3,2 с, у каждого свой сдвиг
                  const wp = inst.wrapper.position, PER = 3.2, sh = t + inst.idx * 1.37;
                  const cyc = Math.floor(sh / PER), tc = sh - cyc * PER;
                  const rx = Math.sin(cyc * 12.9898 + inst.idx * 78.233) * 43758.5453; const rnd = rx - Math.floor(rx);
                  const gx = wp.x + (S.lead || 0) + (rnd - 0.5) * (S.spread || 8);
                  _tg.set(S.clamp ? Math.max(-S.clamp, Math.min(S.clamp, gx)) : gx, S.at[0] - rnd * 2.4, S.at[1]);   // в грань стены, ниже кромки
                  _hp.set(wp.x, wp.y + 2.4, wp.z);
                  const T = _rv.subVectors(_tg, _hp).normalize();
                  _lv.set(1, 0, 0).applyQuaternion(wq);
                  if (T.x * _lv.x + T.z * _lv.z > 0.25) {
                    shooting = true;
                    T.y += 0.22; T.normalize();
                    const dT = _cv.copy(T);
                    aimBone(R.uaL, R.laL, dT); aimBone(R.laL, R.hL, dT);
                    const d = tc < 0.5 ? 0 : tc < 1.6 ? ((tc - 0.5) / 1.1) ** 0.8 : tc < 1.75 ? 1 : Math.max(0, 1 - (tc - 1.75) / 0.25);
                    const up = _hv.set(0, 1, 0);
                    const ua = new THREE.Vector3().copy(dT).multiplyScalar(0.7 - 1.55 * d).addScaledVector(up, -0.5 + 0.75 * d).normalize();
                    const la = new THREE.Vector3().copy(dT).addScaledVector(up, 0.08 * d).normalize();
                    aimBone(R.uaR, R.laR, ua); aimBone(R.laR, R.hR, la);
                    if (tc >= 1.75 && inst.shotCyc !== cyc) {
                      if (!jumped && tc < 2.2 && R.hL) { const hp = R.hL.getWorldPosition(_bp); arrows.shoot(hp, _tg, t); sfx.play('bow', hp.x, hp.y, hp.z, 0.6); }
                      inst.shotCyc = cyc;
                    }
                  }
                }
                if (shooting) { /* поза задана выше */ }
                else if (R.role === 'bow') {          // лучник: лук в вытянутой левой, правая у груди — натягивает тетиву
                  aimBone(R.uaL, R.laL, _rv.set(0.55, 0.15, 0.85).normalize().applyQuaternion(wq));
                  aimBone(R.laL, R.hL, _rv.set(0.45, 0.2, 0.9).normalize().applyQuaternion(wq));
                  aimBone(R.uaR, R.laR, _rv.set(-0.35, -0.05, 0.6).normalize().applyQuaternion(wq));
                  aimBone(R.laR, R.hR, _rv.set(0.7, 0.05, -0.2).normalize().applyQuaternion(wq));
                } else {
                  const up = gal > 0.5 ? 0.55 + 0.15 * sw : 0.15;
                  aimBone(R.uaR, R.laR, _rv.set(-0.3, up, gal > 0.5 ? 0.75 : 0.25).normalize().applyQuaternion(wq));
                  aimBone(R.laR, R.hR, _rv.set(-0.1, gal > 0.5 ? 0.8 : 0.95, gal > 0.5 ? 0.6 : -0.2).normalize().applyQuaternion(wq));
                  if (R.role === 'whip' && gal > 0.5) {   // плеть: замах назад и удар по крупу
                    const w2 = Math.max(0, Math.sin(inst.phase * 1.1));
                    aimBone(R.uaL, R.laL, _rv.set(0.45, -0.2 + 0.6 * w2, -0.3 + 0.2 * w2).normalize().applyQuaternion(wq));
                    aimBone(R.laL, R.hL, _rv.set(0.3, -0.6 + 1.1 * w2, -0.7).normalize().applyQuaternion(wq));
                  } else {                          // повод: рука вперёд и вниз, к шее коня
                    aimBone(R.uaL, R.laL, _rv.set(0.15, -0.55, 0.8).normalize().applyQuaternion(wq));
                    aimBone(R.laL, R.hL, _rv.set(-0.15, -0.15, 1).normalize().applyQuaternion(wq));
                  }
                }
              }
              if (R.spine) {
                const sq = R.spine.quaternion;
                if (!R.spineBase || (R.spineOut && !sq.equals(R.spineOut))) R.spineBase = sq.clone();
                sq.copy(R.spineBase); R.spine.rotateX(0.18 * gal + Math.sin(inst.phase * 2) * 0.05 * gal);
                (R.spineOut ||= new THREE.Quaternion()).copy(sq);
              }
            }
            // взгляд: голова поворачивается то в одну, то в другую сторону (только у близких к камере)
            if (inst.head && every === 0 && !/Crouch|Kneel|Death/.test(inst.active || '')) {
              inst.lookTimer -= dt;
              if (inst.lookTimer <= 0) { inst.lookTarget = (Math.random() - 0.5) * (p.moving ? 0.5 : 1.2); inst.lookTimer = 1.2 + Math.random() * 4; }
              inst.look += (inst.lookTarget - inst.look) * Math.min(1, dt * 2.2);
              // Анимация перезаписывает голову не каждый кадр (на паузе и в неподвижной позе — нет).
              // Если с прошлого кадра голова осталась такой, какой мы её оставили, сначала возвращаем позу анимации,
              // иначе поворот накапливался бы и голова крутилась без остановки.
              const hq = inst.head.quaternion;
              if (inst.headOut && hq.equals(inst.headOut)) hq.copy(inst.headBase);
              else (inst.headBase ||= new THREE.Quaternion()).copy(hq);
              inst.head.parent.getWorldQuaternion(_qa).multiply(inst.head.quaternion).invert();
              _ax.copy(_up).applyQuaternion(_qa).normalize();
              inst.head.quaternion.multiply(_qb.setFromAxisAngle(_ax, inst.look));
              (inst.headOut ||= new THREE.Quaternion()).copy(inst.head.quaternion);
            }
          }
        }
        if (dustRate && p.moving) movers.push({ x, y: gy, z, dx: p.dx * (p.speed || 1), dz: p.dz * (p.speed || 1), rate: dustRate });
      }
    }
    sepDt = jumped ? 99 : dt; separate();
    // брызги крови в момент попадания (только при обычном воспроизведении, не при перемотке)
    // после перемотки раны строятся заново: все попадания до текущего мига — сразу проступившими
    if (jumped) {
      blood.clearWounds(); blood.clearSplats();
      for (const m of story.melees || []) {
        if (t < m.t0) continue;
        const A = actorById.get(m.a), B = actorById.get(m.b); if (!A || !B) continue;
        const off = m.off || 0, n = Math.min(A.instances.length, B.instances.length - off);
        for (let i = 0; i < n; i++) {
          const key = m.a + '|' + i; if (!hitCache.has(key)) hitCache.set(key, hitTimes(m, i));
          for (const h of hitCache.get(key)) {
            if (h.t > t) continue;
            const D = h.side === 'a' ? A.instances[i] : B.instances[i + off], S = h.side === 'a' ? B.instances[i + off] : A.instances[i];
            if (!D?.wrapper.visible || !S) continue;
            _hv.subVectors(D.wrapper.position, S.wrapper.position).setY(0).normalize();
            addWound(D, _hv, h, i, t, false);
          }
        }
      }
    }
    if (!jumped && dt > 0 && dt < 0.5) for (const m of story.melees || []) {
      if (t < m.t0 || t > m.t1 + 1) continue;
      const A = actorById.get(m.a), B = actorById.get(m.b); if (!A || !B) continue;
      const off = m.off || 0, n = Math.min(A.instances.length, B.instances.length - off);
      for (let i = 0; i < n; i++) {
        const key = m.a + '|' + i; if (!hitCache.has(key)) hitCache.set(key, hitTimes(m, i));
        for (const h of hitCache.get(key)) {
          if (h.t <= t - dt || h.t > t) continue;
          const D = h.side === 'a' ? A.instances[i] : B.instances[i + off], S = h.side === 'a' ? B.instances[i + off] : A.instances[i];
          if (!D.wrapper.visible) continue;
          _hv.subVectors(D.wrapper.position, S.wrapper.position).setY(0).normalize();
          blood.emit(_bp.copy(D.wrapper.position).setY(D.wrapper.position.y + 1.3), _hv, h.fatal ? 26 : 14, D.wrapper.position.y + 0.13);
          addWound(D, _hv, h, i, t, true);
        }
      }
    }
    // звук схваток: свист замаха, звон при блоке, глухой удар при попадании, у павшего — крик
    if (!jumped && dt > 0 && dt < 0.5) for (const m of story.melees || []) {
      if (t < m.t0 || t > m.t1 + 1) continue;
      const A = actorById.get(m.a), B = actorById.get(m.b); if (!A || !B) continue;
      const off = m.off || 0, n = Math.min(A.instances.length, B.instances.length - off);
      for (let i = 0; i < n; i++) {
        const key = 'ev|' + m.a + '|' + m.b + '|' + i; if (!hitCache.has(key)) hitCache.set(key, exchangeEvents(m, i));
        const D0 = A.instances[i], D1 = B.instances[i + off]; if (!D0?.wrapper.visible) continue;
        for (const h of hitCache.get(key)) {
          const D = h.side === 'a' ? D0 : D1, P = D.wrapper.position, y = P.y + 1.3;
          if (h.swing > t - dt && h.swing <= t) sfx.play(Math.random() < 0.5 ? 'swish' : 'whoosh', P.x, y, P.z, 0.35);
          if (h.t <= t - dt || h.t > t) continue;
          if (h.kind === 'block') sfx.play(Math.random() < 0.6 ? 'clash1' : 'clash2', P.x, y, P.z, 0.9);
          else {
            sfx.play(['hit1', 'hit2', 'hit3', 'hit4'][(i + Math.floor(h.t)) % 4], P.x, y, P.z, 0.8);
            if (h.fatal || Math.random() < 0.3) sfx.play('pain', P.x, y + 0.3, P.z, h.fatal ? 0.75 : 0.45, h.fatal ? 0.9 : 1.05);
          }
        }
      }
    }
    // фоны от групп: шаги идущей толпы, гул стоящей, копыта (рысь или галоп), фырканье коней
    soundGroups(t, dt, jumped);
    blood.update(dt, Math.min(devicePixelRatio, 1.5), pools, t); pools.length = 0;
    if (jumped) arrows.clear();
    arrows.update(t);
    if (castQuality.lite) castQuality.radius = Math.max(18, Math.min(70, castQuality.radius * (shownPeople > castQuality.maxPeople ? 0.93 : 1.02)));
  }
  // люди не проходят друг сквозь друга: близкие пары расталкиваются (сетка 2 м), потом снова проверяются стены и реквизит
  let sepDt = 0;
  // настоящая скорость фигуры (по смещению между кадрами) — для поворота корпуса
  function trackVel() {
    for (let i = 0; i < ground.length; i += 2) {
      const I = ground[i]; if (I.pinned) continue;
      const P = I.wrapper.position;
      if (I.lpx === undefined || sepDt > 0.5 || sepDt <= 0) { I.rvx = I.vx || 0; I.rvz = I.vz || 0; }
      else {
        const k = 1 - Math.exp(-sepDt * 6);
        I.rvx += ((P.x - I.lpx) / sepDt - I.rvx) * k; I.rvz += ((P.z - I.lpz) / sepDt - I.rvz) * k;
      }
      I.lpx = P.x; I.lpz = P.z;
    }
  }
  function separate() {
    sepGrid.clear();
    const key = (x, z) => Math.floor(x / 2) * 73856093 ^ Math.floor(z / 2) * 19349663;
    for (let i = 0; i < ground.length; i += 2) {
      const w = ground[i].wrapper.position, k = key(w.x, w.z);
      if (!sepGrid.has(k)) sepGrid.set(k, []); sepGrid.get(k).push(i);
    }
    // Расхождение. Раньше пары расталкивались мгновенно каждый кадр, без памяти: на встречных курсах люди
    // рывком отскакивали вбок или «протекали» друг сквозь друга и дрожали. Теперь каждый видит соседа
    // на ~0,8 с вперёд и заранее уходит в сторону (встречные — каждый вправо от себя); смещение копится
    // и спадает плавно. Жёсткое расталкивание осталось только как страховка при настоящем наложении.
    for (let i = 0; i < ground.length; i += 2) { const I = ground[i]; I.tx = 0; I.tz = 0; I.sx ??= 0; I.sz ??= 0; }
    const LOOK = 0.8;
    for (let i = 0; i < ground.length; i += 2) {
      const IA = ground[i], A = IA.wrapper.position, ra = ground[i + 1];
      const cx = Math.floor(A.x / 2), cz = Math.floor(A.z / 2);
      for (let gx = cx - 1; gx <= cx + 1; gx++) for (let gz = cz - 1; gz <= cz + 1; gz++) {
        const list = sepGrid.get((gx * 73856093) ^ (gz * 19349663)); if (!list) continue;
        for (const j of list) {
          if (j <= i) continue;
          const IB = ground[j], B = IB.wrapper.position;
          if (Math.abs(B.y - A.y) > 1.5) continue;
          const R = ra + ground[j + 1], soft = R * 1.7;
          const ax = A.x + IA.sx, az = A.z + IA.sz, bx = B.x + IB.sx, bz = B.z + IB.sz;
          const dx = bx - ax, dz = bz - az, d = Math.hypot(dx, dz);
          const pdx = dx + (IB.vx - IA.vx) * LOOK, pdz = dz + (IB.vz - IA.vz) * LOOK, pd = Math.hypot(pdx, pdz);
          const dm = Math.min(d, pd);
          if (dm >= soft) continue;
          const w = (soft - dm) / soft;                                   // 0…1: насколько близко
          let nx = d > 1e-3 ? dx / d : 1, nz = d > 1e-3 ? dz / d : 0;
          const va = Math.hypot(IA.vx, IA.vz), vb = Math.hypot(IB.vx, IB.vz);
          let lax = 0, laz = 0, lbx = 0, lbz = 0;
          if (va > 0.2 && vb > 0.2 && (IA.vx * IB.vx + IA.vz * IB.vz) < -0.2 * va * vb) {
            // встречные: каждый уходит вправо от своего направления
            lax = -IA.vz / va; laz = IA.vx / va; lbx = -IB.vz / vb; lbz = IB.vx / vb;
          } else if (va > 0.2 && vb <= 0.2) { lax = -IA.vz / va; laz = IA.vx / va; if (lax * nx + laz * nz > 0) { lax = -lax; laz = -laz; } }
          else if (vb > 0.2 && va <= 0.2) { lbx = -IB.vz / vb; lbz = IB.vx / vb; if (lbx * nx + lbz * nz < 0) { lbx = -lbx; lbz = -lbz; } }
          const m = w * R * 0.9;
          // стоящий уступает меньше, идущий обходит сам
          let ka = va > 0.2 || vb <= 0.2 ? 1 : 0.35, kb = vb > 0.2 || va <= 0.2 ? 1 : 0.35;
          if (IA.pinned || (IA.heavy && !IB.heavy && !IB.pinned)) { ka = 0; kb = 1.6; }
          if (IB.pinned || (IB.heavy && !IA.heavy && !IA.pinned)) { kb = 0; ka = 1.6; }
          if (IA.pinned && IB.heavy || IB.pinned && IA.heavy) continue;   // свой же круп/голова коня — не помеха
          IA.tx += (-nx * 0.6 + lax) * m * ka; IA.tz += (-nz * 0.6 + laz) * m * ka;
          IB.tx += (nx * 0.6 + lbx) * m * kb; IB.tz += (nz * 0.6 + lbz) * m * kb;
        }
      }
    }
    // препятствия видны заранее: идущий «смотрит» на 0,9 с вперёд и, если там дом или прилавок,
    // начинает огибать его сейчас — плавно, а не упирается и не скользит по краю
    if (story.site) for (let i = 0; i < ground.length; i += 2) {
      const I = ground[i]; if (I.pinned || I.lane || I.noSite) continue;
      const v = Math.hypot(I.vx || 0, I.vz || 0); if (v < 0.3) continue;
      const P = I.wrapper.position, rad = ground[i + 1];
      const ax = P.x + I.vx * 0.9, az = P.z + I.vz * 0.9;
      const q = story.site.push(ax, az, P.y, rad), q2 = pushProps(q[0], q[1], rad);
      let px = q2[0] - ax, pz = q2[1] - az; if (px * px + pz * pz < 1e-4) continue;
      const ux = I.vx / v, uz = I.vz / v, along = px * ux + pz * uz;
      px -= along * ux; pz -= along * uz;                                // только в сторону, вперёд-назад не толкает
      I.tx += px * 1.3; I.tz += pz * 1.3;
    }
    const kS = 1 - Math.exp(-Math.max(0, sepDt) * 3.2);
    for (let i = 0; i < ground.length; i += 2) {
      const I = ground[i], P = I.wrapper.position;
      if (I.pinned) continue;
      let tl = Math.hypot(I.tx, I.tz); if (tl > 1.4) { I.tx *= 1.4 / tl; I.tz *= 1.4 / tl; }
      I.sx += (I.tx - I.sx) * (sepDt > 1 ? 1 : kS); I.sz += (I.tz - I.sz) * (sepDt > 1 ? 1 : kS);
      P.x += I.sx; P.z += I.sz;
    }
    // страховка: если двое всё же наложились — мягко раздвигаем ровно на перекрытие
    for (let i = 0; i < ground.length; i += 2) {
      const A = ground[i].wrapper.position, ra = ground[i + 1];
      const cx = Math.floor(A.x / 2), cz = Math.floor(A.z / 2);
      for (let gx = cx - 1; gx <= cx + 1; gx++) for (let gz = cz - 1; gz <= cz + 1; gz++) {
        const list = sepGrid.get((gx * 73856093) ^ (gz * 19349663)); if (!list) continue;
        for (const j of list) {
          if (j <= i) continue;
          const B = ground[j].wrapper.position, R = (ra + ground[j + 1]) * 0.85;
          const dx = B.x - A.x, dz = B.z - A.z, d = Math.hypot(dx, dz);
          if (d >= R || Math.abs(B.y - A.y) > 1.5) continue;
          const nx = d > 1e-4 ? dx / d : 1, nz = d > 1e-4 ? dz / d : 0, h = (R - d) / 2;
          const GA = ground[i], GB = ground[j];
          if (GA.pinned && GB.heavy || GB.pinned && GA.heavy) continue;
          // лежащее тело отодвигает соседа только плавным расхождением: жёсткий толчок давал скачок в миг падения
          if (GA.dead || GB.dead) continue;
          const pa = GA.pinned || (GA.heavy && !GB.heavy && !GB.pinned), pb = GB.pinned || (GB.heavy && !GA.heavy && !GA.pinned); if (pa && pb) continue;
          const ha = pa ? 0 : pb ? 2 * h : h, hb = pb ? 0 : pa ? 2 * h : h;
          A.x -= nx * ha; A.z -= nz * ha; B.x += nx * hb; B.z += nz * hb;
        }
      }
    }
    for (let i = 0; i < ground.length; i += 2) {
      const L = ground[i].lane; if (!L) continue;
      const P = ground[i].wrapper.position, dx = P.x - L.x, dz = P.z - L.z, d = Math.hypot(dx, dz);
      if (d > 0.7) { P.x = L.x + dx * 0.7 / d; P.z = L.z + dz * 0.7 / d; }
      P.y = L.y;
    }
    trackVel();
    if (!story.site) return;
    for (let i = 0; i < ground.length; i += 2) {
      if (ground[i].pinned || ground[i].lane || ground[i].noSite) continue;
      const P = ground[i].wrapper.position, rad = ground[i + 1];
      const q = story.site.push(P.x, P.z, P.y, rad), q2 = pushProps(q[0], q[1], rad);
      P.x = onBridge(q2[0], q2[1]); P.z = q2[1]; P.y = story.groundAt(P.x, P.z);
    }
  }

  function anchor(actorId, out, idx) {
    const a = actors.find((q) => q.spec.id === actorId);
    if (!a) return null;
    const i = (idx != null && a.instances[idx]) || a.instances.find((q) => q.wrapper.visible) || a.instances[0];
    if (!i.wrapper.visible) return null;
    return out.copy(i.wrapper.position);
  }

  // Все анимации, которые понадобятся реалистичным моделям, считаем заранее — на экране загрузки,
  // а не в момент, когда персонаж впервые появляется (иначе картинка замирала на 0,3–1,7 с).
  async function prewarm(onProgress) {
    const rt = actors.flatMap((a) => a.instances).find((i) => i.rtModel && i.rtMesh);
    if (!rt) return;
    const names = new Set(['Idle_Loop', 'Walk_Loop']);
    for (const spec of story.actors || []) {
      if (!RETARGET.has(spec.model)) continue;
      for (const n of [spec.clip, spec.idle, ...(spec.path || []).map((p) => p[3])]) if (typeof n === 'string') names.add(n);
    }
    for (const n of [...names]) for (const v of VARIANTS[n] || []) names.add(v);
    let k = 0;
    for (const n of names) {
      if (!rtCache.has(n)) { getAction(rt, n); }
      if (++k % 3 === 0) { onProgress?.(k / names.size); await new Promise((r) => setTimeout(r, 0)); }
    }
  }
  return { actors, update, movers, anchor, prewarm, startLate };
}
