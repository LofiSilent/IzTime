// Актёры: персонажи (толпы, палитры, анимации), верблюды и реквизит.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { clone as cloneSkinned, retargetClip } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const loader = new GLTFLoader();
// модель города сжата Draco (в ~5 раз меньше); декодер лежит в public/draco
const draco = new DRACOLoader(); draco.setDecoderPath('/draco/'); loader.setDRACOLoader(draco);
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
export function storyAssets(story) {
  const urls = new Set();
  if (story.env) urls.add(story.env);
  urls.add('/models/anim/UAL1_Standard.glb');
  if (story.props?.length) urls.add('/models/props.glb');
  for (const a of story.actors || []) if (a.kind === 'character' || a.kind === 'rider') urls.add(`/models/characters/${a.model}.glb`);
  for (const a of story.actors || []) if (a.kind === 'character' && FAR_LOD.has(a.model)) urls.add(`/models/characters/${a.model}_lod.glb`);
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
  // Чагатай и Угэдэй (модель prince): доспех с позолотой, позолоченный шлем; халаты — синий и тёмно-красный шёлк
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

const _hv = new THREE.Vector3();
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
function fixCharMaterials(root) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    for (const m of [].concat(o.material)) {
      if (m.userData.charFixed) continue;
      m.userData.charFixed = true;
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
    const fading = a < 0.999;
    if (m.transparent !== (fading || m.userData.baseTransparent)) { m.transparent = fading || m.userData.baseTransparent; m.needsUpdate = true; }
    m.opacity = a; m.depthWrite = !fading;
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
  q: new THREE.Quaternion(), pq: new THREE.Quaternion(), down: new THREE.Vector3(0, -1, 0) };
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
}

// Детали по расстоянию: глаза, брови, ресницы, бороды, бляхи, стрелы и прочая мелочь вдали не видна,
// а каждая — отдельный вызов отрисовки (и ещё один для тени). Далёкие фигуры рисуем без них и без теней.
const DETAIL = /eye|brow|lash|beard|moustache|fletch|plaque|tassel|boss|tiraz|boot_foot|helmet_rim|low-poly/i;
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

// у базовых персонажей две пары бровей: общая белая с текстурой и цветная (обычная или женская) поверх неё —
// вместе они выглядят как наложенные друг на друга; оставляем только цветную
function dropDoubleBrows(obj) {
  if (!obj.getObjectByName('Eyebrows_Regular') && !obj.getObjectByName('Eyebrows_Female')) return;
  obj.traverse((o) => { if (o.isMesh && o.name === 'Eyebrows') o.visible = false; });
}

// модели, собранные на скелете MPFB (имена костей те же, исходная поза другая)
const RETARGET = new Set(['gayir', 'gayir_war', 'gayir_roof',
  // горожане и воины (tools/blender/build_folk.py)
  'citizen_m', 'citizen_f', 'citizen_f2', 'porter', 'merchant', 'noble', 'elder', 'defender', 'attacker', 'attacker_h',
  // герои: Карача-хаджиб и царевичи Чагатай и Угэдэй
  'karacha', 'prince']);

export async function buildCast(story, group) {
  const animGltf = await loadGLB('/models/anim/UAL1_Standard.glb');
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
  const horseGltf = (story.actors || []).some((a) => a.kind === 'rider' || a.kind === 'horse') ? await loadGLB(HORSE.url) : null;
  // дальний конь: та же сетка, в несколько раз меньше треугольников (кони — около миллиона треугольников в лагере)
  if (horseGltf && !horseGltf.userData.lodDone) {
    horseGltf.scene.traverse((o) => { if (o.isSkinnedMesh) { const l = clusterLOD(o.geometry, /hair/i.test(o.material.name) ? 18 : 30); if (l) o.geometry.userData.far = l; } });
    horseGltf.userData.lodDone = true;
  }
  const camelGltf = (story.actors || []).some((a) => a.kind === 'camel') ? await loadGLB(CAMEL.url) : null;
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
  for (const spec of story.actors || []) {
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
      const row = Math.floor(i / cols), c = i % cols;
      let ox, oz;
      if (spec.scatter) { const a = r() * 6.283, d = Math.sqrt(r()) * spec.scatter; ox = Math.cos(a) * d; oz = Math.sin(a) * d; }
      else { ox = (c - (cols - 1) / 2) * sp + (r() - 0.5) * (spec.jitter ?? 0.5); oz = (row - (rows - 1) / 2) * sp + (r() - 0.5) * (spec.jitter ?? 0.5); }
      const inst = { idx: i, off: [ox, oz], tOff: i * (spec.stagger || 0) + r() * (spec.lag ?? 0.4), yaw: spec.yaw ?? 0, curYaw: spec.yaw ?? 0, skip: 0 };
      if (spec.kind === 'character') {
        const obj = cloneSkinned(src.scene); dropDoubleBrows(obj); shareSkeletons(obj);
        if (RETARGET.has(spec.model)) { inst.rtModel = spec.model; inst.rtSrcScene = src.scene; obj.traverse((o) => { if (!inst.rtMesh && o.isSkinnedMesh) inst.rtMesh = o; }); }
        recolor(obj, PAL[spec.pal], r);
        inst.mats = ownMaterials(obj);
        setupFace(inst, obj, r);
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
          inst.rider = { thighL: obj.getObjectByName('thigh_l'), thighR: obj.getObjectByName('thigh_r'), calfL: obj.getObjectByName('calf_l'), calfR: obj.getObjectByName('calf_r'), spine: obj.getObjectByName('spine_02') };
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
    actors.push({ spec, instances });
  }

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
            const rc = retargetClip(rtDummy, rtSrcMesh, clip, { hip: 'pelvis', useFirstFramePosition: true, preserveHipPosition: false, fps: 30 });
            // высоту таза берём от самой модели: у старого скелета другие единицы, с ней персонаж проваливался в землю
            rc.tracks = rc.tracks.filter((t) => !t.name.endsWith('.position'));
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
        const tooClose = vis && Math.hypot(p.x + inst.off[0] - camPos.x, p.z + inst.off[1] - camPos.z) < (inst.alpha < 0.5 ? 1.45 : 1.25) && cdy > -0.5 && cdy < 2.6;
        const target = vis && !tooClose ? 1 : 0;
        const fadeT = tooClose ? 0.18 : (spec.fade ?? 0.9);
        const a = dt <= 0 ? target : inst.alpha + Math.sign(target - inst.alpha) * Math.min(Math.abs(target - inst.alpha), dt / fadeT);
        setAlpha(inst, a);
        if (a <= 0.002) continue;
        let x = p.x + inst.off[0], z = p.z + inst.off[1];
        x = onBridge(x, z);
        let gy = story.groundAt ? story.groundAt(x, z) : 0;
        // люди на земле обходят дома, стены, колодец, прилавки (положение — функция времени, поэтому перемотка не ломается)
        if (story.site && !spec.y && spec.collide !== false) {
          const rad = inst.camel || inst.big ? 0.9 : 0.3;
          const q = story.site.push(x, z, gy, rad);
          const q2 = pushProps(q[0], q[1], rad);
          if (q2[0] !== x || q2[1] !== z) { x = q2[0]; z = q2[1]; gy = story.groundAt(x, z); }
          inst.vx = p.moving ? (p.dx || 0) * (p.speed || 0) : 0; inst.vz = p.moving ? (p.dz || 0) * (p.speed || 0) : 0;
          ground.push(inst, rad);
        }
        inst.wrapper.position.set(x, (spec.y || 0) + gy, z);
        if (p.dx !== undefined && (p.moving || p.speed > 0.02)) turnTo(inst, Math.atan2(p.dx, p.dz), dt);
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
          if (H.riderObj && H.back) { const bp = _hv.setFromMatrixPosition(H.back.matrixWorld); const local = bp.y - inst.wrapper.position.y; H.riderObj.position.y = H.seat + HORSE.rider.y + (local - H.rest) * 0.9; H.riderObj.position.z = HORSE.rider.z; }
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
          // стоя на месте, человек иногда меняет позу: переминается, жестикулирует, поправляет что-то
          if (!p.moving && VARIANTS[clipName] && (spec.count || 1) > 1 && spec.mix !== false) {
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
          const act = inst.actions[inst.active];
          if (act) {
            const nat = NATURAL[clipName];
            act.timeScale = nat && p.moving ? Math.min(1.7, Math.max(0.6, (p.speed || nat) / nat)) * (0.96 + (inst.rate - 1) * 0.4) : inst.rate;
          }
          const d2 = camPos.distanceToSquared(inst.wrapper.position);
          detailLOD(inst, d2);
          if (inst.face && d2 < 30 * 30) updateFace(inst, dt);
          inst.skip += dt;
          const every = d2 > 150 * 150 ? 0.2 : d2 > 90 * 90 ? 0.066 : d2 > 50 * 50 ? 0.033 : 0;   // реже 15 кадров/с на средней дистанции движение выглядело как мелкие подёргивания
          if (inst.skip >= every) {
            inst.mixer.update(inst.skip); inst.skip = 0;
            if (inst.rtMesh) adductArms(inst);
            if (inst.rider) {
              const R = inst.rider, gal = Math.min(1, (p.speed || 0) / 4);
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
    if (castQuality.lite) castQuality.radius = Math.max(18, Math.min(70, castQuality.radius * (shownPeople > castQuality.maxPeople ? 0.93 : 1.02)));
  }
  // люди не проходят друг сквозь друга: близкие пары расталкиваются (сетка 2 м), потом снова проверяются стены и реквизит
  let sepDt = 0;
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
          const ka = va > 0.2 || vb <= 0.2 ? 1 : 0.35, kb = vb > 0.2 || va <= 0.2 ? 1 : 0.35;
          IA.tx += (-nx * 0.6 + lax) * m * ka; IA.tz += (-nz * 0.6 + laz) * m * ka;
          IB.tx += (nx * 0.6 + lbx) * m * kb; IB.tz += (nz * 0.6 + lbz) * m * kb;
        }
      }
    }
    const kS = 1 - Math.exp(-Math.max(0, sepDt) * 3.2);
    for (let i = 0; i < ground.length; i += 2) {
      const I = ground[i], P = I.wrapper.position;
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
          A.x -= nx * h; A.z -= nz * h; B.x += nx * h; B.z += nz * h;
        }
      }
    }
    if (!story.site) return;
    for (let i = 0; i < ground.length; i += 2) {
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
  return { actors, update, movers, anchor, prewarm };
}
