// «Живая» среда: степные кусты и трава на ветру, стаи птиц, пылинки в воздухе.
// Всё рисуется инстансами (одна отрисовка на тип), поэтому почти не нагружает сцену.
// Растительность — условная степная (полынь, кусты типа саксаула/тамариска); точный состав флоры 1219 г. не восстанавливался.
import * as THREE from 'three';
import { treeParts, leafTexture } from './oasis.js';

const rand = (a, b) => a + Math.random() * (b - a);

// ветер: добавляем покачивание верхушек в стандартный материал
function windMaterial(color, strength, uniforms, vertexColors = false) {
  // двусторонний: травинка — одна пластинка (вдвое меньше треугольников); нормаль у обеих сторон смотрит вверх,
  // иначе изнанка освещалась бы «снизу» и чернела
  const m = new THREE.MeshStandardMaterial({ color, roughness: 1, flatShading: !vertexColors, vertexColors, side: vertexColors ? THREE.DoubleSide : THREE.FrontSide });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = uniforms.uTime;
    if (vertexColors) sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n  normal = normalize(vNormal);');
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec3 ip = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
        #else
          vec3 ip = vec3(0.0);
        #endif
        float h = max(position.y, 0.0);
        float w = sin(uTime * 1.7 + ip.x * 0.11 + ip.z * 0.07) * 0.6 + sin(uTime * 3.1 + ip.x * 0.37) * 0.25;
        transformed.x += w * h * h * ${(strength * 1.6).toFixed(3)};
        transformed.z += w * h * h * ${(strength * 0.8).toFixed(3)};`);
  };
  return m;
}

// Изогнутые стебли из нескольких сегментов: каждый — две стороны (нормали вверх, без чёрной изнанки),
// цвет вершины — от тёмного основания к светлому кончику (умножается на цвет куста/кочки).
function bladeGeometry({ blades, segs, hMin, hMax, spread, width, lean, dark = 0.5, light = 1.0, tipCol = null, rx = 1, rz = 1 }) {
  const pos = [], colr = [];
  const push = (p, c) => { pos.push(...p); colr.push(...c); };
  for (let i = 0; i < blades; i++) {
    const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * spread, h = rand(hMin, hMax);
    const bx = Math.cos(a) * r * rx, bz = Math.sin(a) * r * rz;
    const dir = a + rand(-0.5, 0.5), out = rand(0.3, 1) * lean * h;
    const px = Math.cos(dir + 1.57), pz = Math.sin(dir + 1.57);
    let prev = null;
    for (let s = 0; s <= segs; s++) {
      const t = s / segs, wv = width * (1 - t * 0.92);
      const x = bx + Math.cos(dir) * out * t * t, z = bz + Math.sin(dir) * out * t * t, y = h * (t - 0.25 * t * t * lean);
      const k = dark + (light - dark) * t;
      const c = tipCol && t > 0.7 ? tipCol.map((v) => v * (0.85 + 0.15 * t)) : [k, k * 0.98, k * 0.92];
      const L = [x - px * wv, y, z - pz * wv], R = [x + px * wv, y, z + pz * wv];
      if (prev) {
        const [L0, R0, c0] = prev;
        push(L0, c0); push(R0, c0); push(R, c); push(L0, c0); push(R, c); push(L, c);   // одна сторона: материал двусторонний
      }
      prev = [L, R, c];
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colr, 3));
  const nrm = new Float32Array(pos.length); for (let i = 0; i < nrm.length; i += 3) { nrm[i + 1] = 1; }
  g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  return g;
}
// кочка злаков (типчак, мятлик): густые тонкие стебли
const grassGeometry = (near = false) => bladeGeometry({ blades: near ? 16 : 9, segs: near ? 2 : 1, hMin: 0.14, hMax: 0.45, spread: 0.18, width: 0.012, lean: 0.55, dark: 0.45, light: 1.05 });
// полынь: низкая серебристая подушка из коротких веточек
const wormwoodGeometry = () => bladeGeometry({ blades: 34, segs: 2, hMin: 0.18, hMax: 0.42, spread: 0.32, width: 0.02, lean: 0.9, dark: 0.55, light: 1.1 });
// сухой ветвистый кустик (полынь, солянки поздней осенью): тонкие одревесневшие стебли расходятся веером
// и ветвятся; на фото степи Отырарского района таких кустиков — бо́льшая часть покрова
function twigGeometry(seed = 1, lod = 0) {
  let sd = seed * 97 + 13; const rnd = () => ((sd = (sd * 9301 + 49297) % 233280) / 233280);
  const pos = [], colr = [];
  const seg = (a, b, w, c0, c1) => {
    const dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1, px = -dz / l * w, pz = dx / l * w;
    const L0 = [a[0] - px, a[1], a[2] - pz], R0 = [a[0] + px, a[1], a[2] + pz], L1 = [b[0] - px * 0.6, b[1], b[2] - pz * 0.6], R1 = [b[0] + px * 0.6, b[1], b[2] + pz * 0.6];
    for (const [p, c] of [[L0, c0], [R0, c0], [R1, c1], [L0, c0], [R1, c1], [L1, c1]]) { pos.push(...p); colr.push(...c); }   // одна пластинка: материал двусторонний
  };
  const branch = (p, dir, len, w, depth) => {
    const n = lod ? 2 : 3, pts = [p];
    let d = dir.slice();
    for (let k = 1; k <= n; k++) {
      d = [d[0] + (rnd() - 0.5) * 0.5, d[1] - 0.08, d[2] + (rnd() - 0.5) * 0.5];
      const l = Math.hypot(...d); d = d.map((v) => v / l);
      const q = pts[k - 1]; pts.push([q[0] + d[0] * len / n, q[1] + d[1] * len / n, q[2] + d[2] * len / n]);
    }
    for (let k = 0; k < n; k++) {
      const t0 = k / n, t1 = (k + 1) / n, c0 = 0.5 + 0.4 * t0, c1 = 0.5 + 0.4 * t1;
      seg(pts[k], pts[k + 1], w * (1 - t0 * 0.7), [c0, c0 * 0.95, c0 * 0.9], [c1, c1 * 0.95, c1 * 0.9]);
      if (depth > 0 && !lod && rnd() < 0.7) {                           // боковые веточки (у дальних — нет)
        const sideDir = [d[0] + (rnd() - 0.5) * 1.6, 0.5 + rnd() * 0.5, d[2] + (rnd() - 0.5) * 1.6];
        branch(pts[k + 1], sideDir, len * (0.35 + rnd() * 0.25), w * 0.6, depth - 1);
      }
    }
  };
  const stems = lod ? 4 : 5 + Math.floor(rnd() * 3);
  for (let i = 0; i < stems; i++) {
    const a = rnd() * 6.283, spread = 0.25 + rnd() * 0.55;
    branch([Math.cos(a) * 0.03, 0, Math.sin(a) * 0.03], [Math.cos(a) * spread, 1, Math.sin(a) * spread], 0.35 + rnd() * 0.4, 0.008, 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colr, 3));
  const nrm = new Float32Array(pos.length); for (let i = 0; i < nrm.length; i += 3) nrm[i + 1] = 1;
  g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  return g;
}
// ковыль: тонкие стебли с шелковистыми светлыми метёлками на концах
const plumeGeometry = () => bladeGeometry({ blades: 10, segs: 3, hMin: 0.55, hMax: 0.95, spread: 0.12, width: 0.008, lean: 0.8, dark: 0.55, light: 1.0, tipCol: [1.25, 1.22, 1.12] });
// саксаул: корявые ветви и редкая зелень (чешуйчатые побеги) на концах
function saxaulGeometry() {
  const parts = [];
  const bark = (g) => { const n = g.attributes.position.count, c = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.set([0.42, 0.36, 0.3], i * 3); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.deleteAttribute('uv'); return g.toNonIndexed(); };
  const branch = (from, dir, len, r0, depth) => {
    const to = from.clone().addScaledVector(dir, len);
    const g = new THREE.CylinderGeometry(r0 * 0.6, r0, len, 5, 1, true);
    g.translate(0, len / 2, 0);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir));
    g.translate(from.x, from.y, from.z); parts.push(bark(g));
    if (depth > 0) {
      for (let k = 0; k < 2; k++) {
        const d2 = dir.clone().add(new THREE.Vector3(rand(-0.7, 0.7), rand(0.1, 0.5), rand(-0.7, 0.7))).normalize();
        branch(to, d2, len * rand(0.55, 0.75), r0 * 0.6, depth - 1);
      }
    } else {
      const tuft = bladeGeometry({ blades: 10, segs: 1, hMin: 0.15, hMax: 0.35, spread: 0.18, width: 0.02, lean: 1.2, dark: 0.75, light: 1.0 });
      const c = tuft.attributes.color; for (let i = 0; i < c.count; i++) c.setXYZ(i, c.getX(i) * 0.62, c.getY(i) * 0.72, c.getZ(i) * 0.48);
      tuft.translate(to.x, to.y, to.z); parts.push(tuft);
    }
  };
  for (let i = 0; i < 4; i++) {
    const d = new THREE.Vector3(rand(-0.45, 0.45), 1, rand(-0.45, 0.45)).normalize();
    branch(new THREE.Vector3(rand(-0.1, 0.1), 0, rand(-0.1, 0.1)), d, rand(0.45, 0.7), 0.045, 2);
  }
  const g = new THREE.BufferGeometry();
  for (const k of ['position', 'color']) {
    const arr = []; for (const p of parts) arr.push(...p.attributes[k].array);
    g.setAttribute(k, new THREE.Float32BufferAttribute(arr, 3));
  }
  g.computeVertexNormals();
  return g;
}
function mergeGeoms(list) {
  const arr = []; for (const g of list) arr.push(...g.attributes.position.array);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3)); g.computeVertexNormals();
  return g;
}

export function createNature(scene, groundAt, opts = {}) {
  const group = new THREE.Group(); scene.add(group);
  const uniforms = { uTime: { value: 0 } };
  const center = opts.center || [0, -180];
  const keepOut = opts.keepOut || (() => false);
  const ok = (x, z) => {
    const dx = x - center[0], dz = z - center[1];
    const r = Math.hypot(dx, dz);
    return (opts.allow ? opts.allow(x, z, r) : r > (opts.cityRadius || 360)) && !keepOut(x, z);
  };

  // --- кусты: полынь (серебристые подушки) и саксаул (корявые ветви с редкой зеленью) ---
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), pv = new THREE.Vector3();
  const col = new THREE.Color();
  const scatter = (mesh, N, rMin, rMax, pal, sMin, sMax, sink = 0.02) => {
    let c = 0;
    for (let k = 0; k < N * 4 && c < N; k++) {
      const a = Math.random() * Math.PI * 2, r = rMin + Math.pow(Math.random(), 0.8) * (rMax - rMin);
      const x = center[0] + Math.cos(a) * r, z = center[1] + Math.sin(a) * r;
      if (!ok(x, z)) continue;
      const s = rand(sMin, sMax);
      pv.set(x, groundAt(x, z) - sink, z); q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * 6.28); sc.set(s, s * rand(0.8, 1.15), s);
      mesh.setMatrixAt(c, m4.compose(pv, q, sc));
      mesh.setColorAt(c, col.setHex(pal[c % pal.length]).multiplyScalar(rand(0.85, 1.1)));
      c++;
    }
    mesh.count = c; mesh.castShadow = true; mesh.receiveShadow = true; mesh.userData.tile = 200; group.add(mesh);   // на квадраты: src/tiles.js
  };
  const shrubs = new THREE.InstancedMesh(wormwoodGeometry(), windMaterial(0xffffff, 0.05, uniforms, true), 2600);
  scatter(shrubs, 2600, 18, 1100, [0xa8ad8c, 0x9aa085, 0xb4b493, 0x8f9878, 0xa5a27f], 0.7, 1.5);
  const saxaul = new THREE.InstancedMesh(saxaulGeometry(), windMaterial(0xffffff, 0.02, uniforms, true), 520);
  scatter(saxaul, 520, 40, 1300, [0xffffff, 0xece4d6, 0xd9d2c4], 0.9, 1.9, 0.05);

  // --- трава (ближе к дорогам и холму гуще) ---
  const grassN = 12000;
  const zones = opts.grassZones || [];
  const grass = new THREE.InstancedMesh(grassGeometry(false), windMaterial(0xffffff, 0.22, uniforms, true), grassN);
  // злаки поздней осенью (по фото Отырарского района): соломенные, рыжевато-бурые, серые; зелёные — редкие
  const gpal = [0xc8b07c, 0xb89a68, 0xa88a5e, 0xc2a678, 0x9a8a6a, 0xb7a27a, 0xa49470, 0x9da070];
  let n = 0;
  for (let k = 0; k < grassN * 4 && n < grassN; k++) {
    const a = Math.random() * Math.PI * 2, r = Math.pow(Math.random(), 0.7) * 700 + 15;
    if (zones.length && k % 3 !== 2) { const zz = zones[k % zones.length]; const x0 = rand(zz[0], zz[1]), z0 = rand(zz[2], zz[3]); if (ok(x0, z0)) { const s = rand(0.7, 1.5); pv.set(x0, groundAt(x0, z0) - 0.02, z0); q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * 6.28); sc.set(s, s * rand(0.8, 1.3), s); grass.setMatrixAt(n, m4.compose(pv, q, sc)); grass.setColorAt(n, col.setHex(gpal[n % gpal.length]).multiplyScalar(rand(0.85, 1.12))); n++; continue; } }
    const x = center[0] + Math.cos(a) * r, z = center[1] + Math.sin(a) * r;
    if (!ok(x, z)) continue;
    const s = rand(0.7, 1.5);
    pv.set(x, groundAt(x, z) - 0.02, z); q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * 6.28); sc.set(s, s * rand(0.8, 1.3), s);
    grass.setMatrixAt(n, m4.compose(pv, q, sc));
    grass.setColorAt(n, col.setHex(gpal[n % gpal.length]).multiplyScalar(rand(0.85, 1.12)));
    n++;
  }
  grass.count = n; grass.receiveShadow = true; grass.userData.tile = 200;
  group.add(grass);

  // --- камни по степи ---
  const rockGeo = new THREE.DodecahedronGeometry(0.5, 0);
  { const p = rockGeo.attributes.position; for (let k = 0; k < p.count; k++) p.setY(k, p.getY(k) * 0.45); rockGeo.computeVertexNormals(); }
  const rocks = new THREE.InstancedMesh(rockGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true }), 900);
  n = 0;
  for (let k = 0; k < 4000 && n < 900; k++) {
    const a = Math.random() * Math.PI * 2, r = rand(30, 1200);
    const x = center[0] + Math.cos(a) * r, z = center[1] + Math.sin(a) * r;
    if (!ok(x, z)) continue;
    const s = Math.pow(Math.random(), 3) * 2.2 + 0.25;
    pv.set(x, groundAt(x, z) - 0.08 * s, z); q.setFromEuler(new THREE.Euler(rand(-0.3, 0.3), Math.random() * 6.28, rand(-0.3, 0.3))); sc.set(s * rand(0.8, 1.4), s, s * rand(0.8, 1.3));
    rocks.setMatrixAt(n, m4.compose(pv, q, sc)); rocks.setColorAt(n, col.setHex([0xb8ad96, 0xa89f8a, 0xc2b59a, 0x9c9384][n % 4]).multiplyScalar(rand(0.85, 1.1))); n++;
  }
  rocks.count = n; rocks.castShadow = true; rocks.receiveShadow = true; rocks.userData.tile = 200; group.add(rocks);

  // --- горизонт: хребет Каратау на северо-востоке (от Отрара его видно в ясную погоду) и тугаи вдоль реки на западе ---
  // Расстояние и высоты условные: настоящие горы в 60–80 км, здесь — силуэт на краю видимой степи.
  const WHITE = new THREE.Color(1, 1, 1);
  const ridge = (() => {
    const R = 2450, A0 = THREE.MathUtils.degToRad(8), A1 = THREE.MathUtils.degToRad(84), N = 220;
    const pos = [], colr = [], idx = [];
    const hh = (t) => 38 + 70 * Math.pow(Math.sin(t * Math.PI), 0.6) * (0.6 + 0.4 * Math.sin(t * 23.0 + 1.3)) + 18 * Math.sin(t * 61.0) * Math.sin(t * 9.0);
    for (let i = 0; i <= N; i++) {
      const t = i / N, a = A0 + (A1 - A0) * t, dx = Math.sin(a), dz = -Math.cos(a);
      const x = center[0] + dx * R, z = center[1] + dz * R, h = Math.max(6, hh(t));
      pos.push(x, -20, z, x + dx * 40, h * 0.45, z + dz * 40, x + dx * 80, h, z + dz * 80);
      colr.push(0.70, 0.74, 0.80, 0.62, 0.67, 0.76, 0.55, 0.61, 0.72);
    }
    for (let i = 0; i < N; i++) for (let r = 0; r < 2; r++) {
      const p = i * 3 + r, q2 = (i + 1) * 3 + r;
      idx.push(p, q2, p + 1, q2, q2 + 1, p + 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(colr, 3)); g.setIndex(idx);
    const m = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide, transparent: true, opacity: 0.92, depthWrite: false });
    const mesh = new THREE.Mesh(g, m); mesh.renderOrder = -1; mesh.frustumCulled = false; group.add(mesh);
    // далёкие горы принимают цвет воздуха у горизонта: днём голубоватые, ночью — тёмный силуэт на фоне неба
    const night = new THREE.Color();
    mesh.onBeforeRender = (r, scn) => { if (scn.fog) { night.copy(scn.fog.color).multiplyScalar(0.55); m.color.copy(night).lerp(WHITE, m.userData.day ?? 1); } };
    return m;
  })();
  // тугаи: полоса деревьев и кустов по берегу реки (Сырдарья и Арысь текли западнее города)
  const riverPts = [];
  for (let i = 0; i <= 60; i++) { const t = i / 60, a = THREE.MathUtils.degToRad(-150 + 95 * t); riverPts.push([center[0] + Math.sin(a) * (1180 + 120 * Math.sin(t * 7.0)), center[1] - Math.cos(a) * (1180 + 120 * Math.sin(t * 7.0))]); }
  {
    const pos = [], idx = [];
    riverPts.forEach(([x, z], i) => {
      const [x2, z2] = riverPts[Math.min(i + 1, riverPts.length - 1)], [x1, z1] = riverPts[Math.max(i - 1, 0)];
      let nx = -(z2 - z1), nz = x2 - x1; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
      const w = 22 + 8 * Math.sin(i * 0.7), y = groundAt(x, z) + 0.15;
      pos.push(x - nx * w, y, z - nz * w, x + nx * w, y, z + nz * w);
      if (i < riverPts.length - 1) { const p = i * 2; idx.push(p, p + 2, p + 1, p + 1, p + 2, p + 3); }
    });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    const water = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x6f8590, roughness: 0.15, metalness: 0.1 }));
    water.receiveShadow = true; group.add(water);
  }
  {
    // тугай: туранга (тополь пойменный) и лох — те же деревья с кроной из листвы, что в оазисе (src/oasis.js),
    // серо-зеленее садовых. Раньше — гранёные шары
    const N = opts.quality?.lite ? 500 : 1400;
    const bark = new THREE.MeshStandardMaterial({ color: 0x5a4a3a, roughness: 1 });
    const leafM = new THREE.MeshStandardMaterial({ map: leafTexture(), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.9 });
    const P = treeParts('round');
    const wood = new THREE.InstancedMesh(P.wood, bark, N), crown = new THREE.InstancedMesh(P.leaves, leafM, N);
    let c = 0;
    for (let k = 0; k < N; k++) {
      const [x0, z0] = riverPts[Math.floor(Math.random() * riverPts.length)];
      const x = x0 + rand(-80, 80), z = z0 + rand(-80, 80), s = rand(0.9, 1.6);
      pv.set(x, groundAt(x, z) - 0.05, z); q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * 6.28); sc.set(s * rand(0.9, 1.3), s * rand(0.8, 1.15), s * rand(0.9, 1.3));
      m4.compose(pv, q, sc); wood.setMatrixAt(c, m4); crown.setMatrixAt(c, m4);
      crown.setColorAt(c, col.setHex([0xd8e0c8, 0xc8d2b8, 0xe6e8d0, 0xd0d6c0][c % 4]).multiplyScalar(rand(0.85, 1.05))); c++;
    }
    wood.count = crown.count = c;
    for (const m of [wood, crown]) { m.castShadow = false; m.receiveShadow = true; m.userData.tile = 200; group.add(m); }
  }

  // --- трава, ковыль и полынь вокруг зрителя: два пояса ---
  // Растения привязаны к ячейкам мировой сетки (а не к камере): при движении они стоят на месте, слой «дорисовывается».
  // Ближний пояс (до 85 м) — густой, дальше растения редеют постепенно; средний пояс (до 260 м) — редкие пучки и полынь.
  // Раньше густая трава кончалась резким кругом в 42 м, а за ним — голая земля: «прогружалась только часть».
  const NEAR_R = 85, MID_R = 260;
  const L = opts.quality?.lite ? 0.33 : 1;
  // Слой — группа из частей: круг SEC_IN м вокруг точки пересчёта и SEC секторов кольца за ним. Каждая часть —
  // свой InstancedMesh со своей ограничивающей сферой: сектор за спиной камеры видеокарта не рисует
  // (раньше слой был одним мешем на всё кольцо и рисовался целиком, около 3 млн треугольников).
  const SEC = 8, SEC_IN = 15;
  const mk = (geo, mat, n, shadow) => { const m = new THREE.Group(); m.userData = { geo, mat, shadow, max: n, parts: [] }; group.add(m); return m; };
  const nearTuft = mk(grassGeometry(true), windMaterial(0xffffff, 0.26, uniforms, true), Math.floor(30000 * L), false);
  const nearWorm = mk(wormwoodGeometry(), windMaterial(0xffffff, 0.05, uniforms, true), Math.floor(2600 * L), true);
  const nearPlume = mk(plumeGeometry(), windMaterial(0xc9bfa4, 0.42, uniforms, true), Math.floor(2500 * L), false);   // метёлки ковыля к осени облетают — их мало
  const twigMat = windMaterial(0xffffff, 0.03, uniforms, true); twigMat.side = THREE.DoubleSide;
  const nearTwig = [1, 2, 3].map((k) => mk(twigGeometry(k), twigMat, Math.floor(3500 * L), false));
  const midTwig = mk(twigGeometry(4, 1), twigMat, Math.floor(7000 * L), false);
  const midTuft = mk(grassGeometry(false), windMaterial(0xffffff, 0.2, uniforms, true), Math.floor(16000 * L), false);
  const midWorm = mk(bladeGeometry({ blades: 12, segs: 1, hMin: 0.18, hMax: 0.42, spread: 0.32, width: 0.03, lean: 0.9, dark: 0.55, light: 1.1 }), windMaterial(0xffffff, 0.04, uniforms, true), Math.floor(4000 * L), false);   // полынь вдали — проще
  const hash = (i, j, s) => { const v = Math.sin(i * 127.1 + j * 311.7 + s * 74.7) * 43758.5453; return v - Math.floor(v); };
  // пятна густоты: шум в двух масштабах (раньше — синусы, и трава лежала узором, как по линейке)
  const vnz = (x, y) => { const ix = Math.floor(x), iy = Math.floor(y); let fx = x - ix, fy = y - iy; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    const a = hash(ix, iy, 0), b = hash(ix + 1, iy, 0), c = hash(ix, iy + 1, 0), d = hash(ix + 1, iy + 1, 0); return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy; };
  const patch = (x, z) => Math.min(1, Math.max(0, (vnz(x * 0.07, z * 0.07) * 0.65 + vnz(x * 0.31 + 5, z * 0.31 + 9) * 0.35 - 0.3) * 1.7));
  const WORM = [0xa8ad8c, 0x9aa085, 0xb4b493, 0x8f9878, 0x9da38a];
  // сухие кустики: серо-бурые, рыжеватые (солянки краснеют к осени), соломенные
  const TWIG = [0x8a7a66, 0x9a6a4e, 0xa07858, 0x7c6e60, 0xb08a62, 0x8e5e48];
  // Пересчёт растений идёт по частям (несколько миллисекунд за кадр) в запасные буферы, а на экран попадает
  // целиком, когда готов: при движении камеры не бывает ни рывка, ни недорисованных кусков.
  // Растения в кольце [r0, r1] вокруг (cx, cz); вероятность падает к краям кольца — края не видно.
  function* layGen(mesh, cx, cz, r0, r1, fade, cell, seed, pal, sMin, sMax, out) {
    let c = 0, n = 0; const max = mesh.userData.max;
    const r = Math.ceil(r1 / cell), i0 = Math.floor(cx / cell), j0 = Math.floor(cz / cell);
    for (let di = -r; di <= r && c < max; di++) for (let dj = -r; dj <= r && c < max; dj++) {
      if (++n % 1500 === 0) yield;
      const i = i0 + di, j = j0 + dj;
      const x = (i + hash(i, j, seed)) * cell, z = (j + hash(j, i, seed + 1)) * cell;
      const dd = Math.hypot(x - cx, z - cz); if (dd > r1 || dd < r0 - fade) continue;
      const fo = dd > r1 - fade ? (r1 - dd) / fade : 1, fi = r0 > 0 && dd < r0 ? 1 - (r0 - dd) / fade : 1;
      if (hash(i, j, seed + 6) > Math.min(fo, fi)) continue;
      if (hash(i, j, seed + 2) > 0.45 + patch(x, z) * 0.55) continue;   // пятнами, но покров почти сплошной (как на фото): проплешины редки
      if (!ok(x, z)) continue;
      const s = sMin + (sMax - sMin) * hash(i, j, seed + 7);           // размер — свой у каждого места, при пересчёте не прыгает
      pv.set(x, groundAt(x, z) - 0.02, z); q.setFromAxisAngle(yAx, hash(i, j, seed + 3) * 6.28); sc.set(s, s * (0.8 + hash(j, i, seed + 4) * 0.6), s);
      m4.compose(pv, q, sc).toArray(out.mat, c * 16);
      // у отрицательных клеток остаток отрицательный — без поправки цвет пропадал и трава чернела
      col.setHex(pal[(((i * 7 + j) % pal.length) + pal.length) % pal.length]).multiplyScalar(0.85 + hash(i, j, seed + 5) * 0.3).toArray(out.col, c * 3);
      c++;
    }
    out.count = c;
  }
  const staging = new Map();
  const stage = (mesh) => { let o = staging.get(mesh); if (!o) { const N = mesh.userData.max; o = { mat: new Float32Array(N * 16), col: new Float32Array(N * 3), count: 0, part: new Uint8Array(N) }; staging.set(mesh, o); } return o; };
  const sizes = new Int32Array(SEC + 1), fills = new Int32Array(SEC + 1);
  const lo = Array.from({ length: SEC + 1 }, () => new THREE.Vector3()), hi = Array.from({ length: SEC + 1 }, () => new THREE.Vector3());
  // готовые растения раскладываются по частям слоя (круг и секторы вокруг точки пересчёта cx, cz)
  const apply = (mesh, cx, cz) => {
    const o = staging.get(mesh), U = mesh.userData, M = o.mat;
    sizes.fill(0);
    for (let k = 0; k <= SEC; k++) { lo[k].set(Infinity, Infinity, Infinity); hi[k].set(-Infinity, -Infinity, -Infinity); }
    for (let i = 0; i < o.count; i++) {
      const x = M[i * 16 + 12], y = M[i * 16 + 13], z = M[i * 16 + 14], dx = x - cx, dz = z - cz;
      const k = dx * dx + dz * dz < SEC_IN * SEC_IN ? 0 : 1 + (Math.floor((Math.atan2(dz, dx) + Math.PI) / (2 * Math.PI) * SEC) % SEC);
      o.part[i] = k; sizes[k]++;
      const a = lo[k], b = hi[k]; if (x < a.x) a.x = x; if (y < a.y) a.y = y; if (z < a.z) a.z = z; if (x > b.x) b.x = x; if (y > b.y) b.y = y; if (z > b.z) b.z = z;
    }
    for (let k = 0; k <= SEC; k++) {
      let p = U.parts[k];
      if (!p || p.instanceMatrix.count < sizes[k]) {   // мало места — часть пересоздаётся с запасом
        if (p) { mesh.remove(p); p.dispose(); }
        p = U.parts[k] = new THREE.InstancedMesh(U.geo, U.mat, Math.min(U.max, Math.ceil(Math.max(64, sizes[k]) * 1.4)));
        p.receiveShadow = true; p.castShadow = U.shadow; p.setColorAt(0, col.setHex(0xffffff)); mesh.add(p);
      }
      p.count = sizes[k];
      if (sizes[k]) {
        // сфера по растениям части плюс запас на высоту и размах куста
        const c = lo[k].clone().add(hi[k]).multiplyScalar(0.5);
        p.boundingSphere = new THREE.Sphere(c, c.distanceTo(hi[k]) + 2.5);
      }
    }
    fills.fill(0);
    for (let i = 0; i < o.count; i++) {
      const k = o.part[i], p = U.parts[k], j = fills[k]++;
      p.instanceMatrix.array.set(M.subarray(i * 16, i * 16 + 16), j * 16);
      p.instanceColor.array.set(o.col.subarray(i * 3, i * 3 + 3), j * 3);
    }
    for (const p of U.parts) { p.instanceMatrix.needsUpdate = true; p.instanceColor.needsUpdate = true; }
  };
  // задание: все слои пояса считаются по кусочкам и применяются разом
  function* job(layers) {
    for (const l of layers) yield* layGen(...l, stage(l[0]));
    for (const l of layers) apply(l[0], l[1], l[2]);
  }
  let nearAt = null, midAt = null, nearJob = null, midJob = null;
  const nearLayers = (cx, cz) => { const k = Math.sqrt(L); return [
    [nearTuft, cx, cz, 0, 62, 35, 0.56 / k, 11, gpal, 0.6, 1.35],
    [nearWorm, cx, cz, 0, NEAR_R, 40, 1.9 / k, 31, WORM, 0.55, 1.35],
    [nearPlume, cx, cz, 0, NEAR_R, 50, 2.2 / k, 23, [0xffffff], 0.6, 1.05],
    ...nearTwig.map((m, n) => [m, cx, cz, 0, NEAR_R, 45, 1.25 / k, 61 + n * 7, TWIG, 0.7, 1.6])]; };
  const midLayers = (cx, cz) => { const k = Math.sqrt(L); return [
    [midTuft, cx, cz, 45, MID_R, 90, 2.1 / k, 41, gpal, 0.8, 1.6],
    [midWorm, cx, cz, NEAR_R - 20, MID_R, 90, 4.2 / k, 51, WORM, 0.8, 1.6],
    [midTwig, cx, cz, NEAR_R - 20, MID_R, 90, 2.6 / k, 71, TWIG, 0.9, 1.8]]; };
  const runAll = (g) => { while (!g.next().done); };
  function fillNear(cx, cz, now = false) { nearAt = [cx, cz]; nearJob = job(nearLayers(cx, cz)); if (now) { runAll(nearJob); nearJob = null; } }
  function fillMid(cx, cz, now = false) { midAt = [cx, cz]; midJob = job(midLayers(cx, cz)); if (now) { runAll(midJob); midJob = null; } }
  // не больше ~4 мс за кадр
  // после склейки кадра (камера прыгнула) — несколько кадров с бо́льшим бюджетом: трава догоняет почти сразу,
  // а картинка не замирает, как при пересчёте за один раз
  let burst = 0;
  function stepJobs() {
    const t0 = performance.now(), B = burst > 0 ? 14 : 4; if (burst > 0) burst--;
    while (nearJob && performance.now() - t0 < B) if (nearJob.next().done) nearJob = null;
    while (midJob && performance.now() - t0 < B) if (midJob.next().done) midJob = null;
  }
  const yAx = new THREE.Vector3(0, 1, 0);

  // --- птицы: несколько стай кружат над городом и степью ---
  const birdGeo = new THREE.BufferGeometry();
  // тело + два крыла (крылья машут в шейдере по знаку x)
  birdGeo.setAttribute('position', new THREE.Float32BufferAttribute([
    0, 0, 0.35, -0.9, 0, -0.1, 0, 0, -0.15,
    0, 0, 0.35, 0.9, 0, -0.1, 0, 0, -0.15,
  ], 3));
  birdGeo.computeVertexNormals();
  const birdMat = new THREE.MeshBasicMaterial({ color: 0x2a2420, side: THREE.DoubleSide, transparent: true, opacity: 1, fog: true });
  birdMat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = uniforms.uTime;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float ph = instanceMatrix[3][0] * 0.13 + instanceMatrix[3][2] * 0.07;
        transformed.y += abs(position.x) * sin(uTime * 9.0 + ph) * 0.55;`);
  };
  const flocks = [];
  const birdsPer = 14, flockN = 5;
  const birds = new THREE.InstancedMesh(birdGeo, birdMat, birdsPer * flockN);
  birds.frustumCulled = false;
  for (let f = 0; f < flockN; f++) {
    flocks.push({
      cx: center[0] + rand(-500, 500), cz: center[1] + rand(-300, 600), r: rand(90, 260), h: rand(35, 90), sp: rand(0.05, 0.11) * (Math.random() < 0.5 ? -1 : 1), ph: Math.random() * 6.28,
      offs: Array.from({ length: birdsPer }, () => [rand(-14, 14), rand(-4, 4), rand(-14, 14), Math.random() * 6.28]),
    });
  }
  group.add(birds);

  // --- пылинки в лучах солнца вокруг камеры ---
  const moteN = 500;
  const motePos = new Float32Array(moteN * 3);
  for (let i = 0; i < moteN; i++) { motePos[i * 3] = rand(-30, 30); motePos[i * 3 + 1] = rand(0, 14); motePos[i * 3 + 2] = rand(-30, 30); }
  const moteGeo = new THREE.BufferGeometry(); moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const moteMat = new THREE.PointsMaterial({ color: 0xffe2b0, size: 0.06, transparent: true, opacity: 0.0, depthWrite: false });
  const motes = new THREE.Points(moteGeo, moteMat); motes.frustumCulled = false;
  group.add(motes);
  const moteBase = new THREE.Vector3();

  const tmpQ = new THREE.Quaternion(), yAxis = new THREE.Vector3(0, 1, 0);
  function update(dt, tState, camPos) {
    uniforms.uTime.value += dt;
    const time = uniforms.uTime.value;
    // птицы видны днём и в сумерках
    const day = 1 - Math.min(1, (tState?.night || 0) * 1.4);
    birds.visible = day > 0.05;
    ridge.userData.day = day; ridge.opacity = 0.92;
    birdMat.opacity = day;
    let i = 0;
    for (const f of flocks) {
      const a = f.ph + time * f.sp;
      const fx = f.cx + Math.cos(a) * f.r, fz = f.cz + Math.sin(a) * f.r;
      const heading = Math.atan2(-Math.sin(a) * Math.sign(f.sp), Math.cos(a) * Math.sign(f.sp));
      for (const o of f.offs) {
        const bob = Math.sin(time * 0.7 + o[3]) * 1.5;
        pv.set(fx + o[0], f.h + o[1] + bob, fz + o[2]);
        tmpQ.setFromAxisAngle(yAxis, heading);
        sc.setScalar(1.1);
        birds.setMatrixAt(i++, m4.compose(pv, tmpQ, sc));
      }
    }
    birds.instanceMatrix.needsUpdate = true;
    // ближний слой травы: только когда камера у земли (сверху его не видно, а пересчёт не бесплатный)
    if (camPos) {
      const low = camPos.y - groundAt(camPos.x, camPos.z) < 30;
      nearTuft.visible = nearPlume.visible = low;
      // большой скачок камеры (склейка, перемотка) — считаем сразу целиком, иначе — по частям в фоне
      if (low) { const dn = nearAt ? Math.hypot(camPos.x - nearAt[0], camPos.z - nearAt[1]) : 1e9; if (dn > 45) { fillNear(camPos.x, camPos.z); burst = 4; } else if (dn > 4 && !nearJob) fillNear(camPos.x, camPos.z); }   // пока считается прежний — новый не начинаем
      // средний пояс видно и с высоты птичьего полёта; пересчёт реже — он крупнее
      const mid = camPos.y - groundAt(camPos.x, camPos.z) < 90;
      midTuft.visible = midWorm.visible = midTwig.visible = mid;
      if (mid) { const dm = midAt ? Math.hypot(camPos.x - midAt[0], camPos.z - midAt[1]) : 1e9; if (dm > 150) { fillMid(camPos.x, camPos.z); burst = 4; } else if (dm > 14 && !midJob) fillMid(camPos.x, camPos.z); }
      stepJobs();
    }
    // пылинки: следуют за камерой, медленно плывут, видны днём
    moteMat.opacity = 0.55 * day;
    if (camPos) {
      moteBase.set(Math.floor(camPos.x / 60) * 60, 0, Math.floor(camPos.z / 60) * 60);
      motes.position.set(camPos.x, camPos.y - 4, camPos.z);
      const p = moteGeo.attributes.position;
      for (let k = 0; k < moteN; k++) {
        let x = p.getX(k) + Math.sin(time * 0.3 + k) * dt * 0.4 + dt * 0.25;
        let y = p.getY(k) + Math.cos(time * 0.4 + k * 0.7) * dt * 0.2;
        if (x > 30) x -= 60; if (y > 14) y -= 14; if (y < 0) y += 14;
        p.setX(k, x); p.setY(k, y);
      }
      p.needsUpdate = true;
    }
  }
  function refresh() { nearAt = null; midAt = null; }
  function dispose() { scene.remove(group); group.traverse((o) => { o.geometry?.dispose?.(); }); }
  return { update, dispose, group, refresh };
}
