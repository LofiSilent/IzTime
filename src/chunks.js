// Город в модели — один меш на материал на всю площадь (1,4 × 1,3 км вместе с рабадом). Такой меш
// видеокарта рисует целиком всегда: и кварталы за спиной камеры, и тысячи кувшинов в километре, и всё это
// ещё раз в карту теней. Здесь меши делятся на участки по местности (по центрам треугольников):
//  • крупные материалы (стены, кровли, дерево) — сеткой GRID_BIG × GRID_BIG, участок вне кадра не рисуется;
//  • мелочь быта (кувшины, мешки, снопы, верёвки) — клетками SMALL_CELL м, и далёкая клетка скрывается.
//    С земли дальние кувшины всё равно закрыты домами (проверено попиксельно: кадр не меняется), а с высоты
//    они видны точками — поэтому порог растёт с высотой камеры над землёй, с размером кадра и при узком угле обзора.
// Вершины, цвета и материалы те же — вблизи картинка не меняется.
import * as THREE from 'three';

const GRID_BIG = 4, SMALL_CELL = 160, MIN_TRIS = 15000, MIN_TRIS_BIG = 40000;
const SMALL = /^(terracotta|pot|sheaf|rope|sackcloth)$/;
// порог у земли при кадре высотой 1080 и угле обзора 50°; выше — на FAR_PER_M метров за каждый метр высоты
const FAR_1080 = 170, FAR_PER_M = 6;

export function chunkCity(root) {
  const todo = [];
  root.traverse((o) => { if (o.isMesh && !o.isSkinnedMesh && !o.isInstancedMesh && o.geometry.index && o.geometry.index.count / 3 >= MIN_TRIS) todo.push(o); });
  const small = [];
  for (const mesh of todo) {
    const isSmall = SMALL.test(mesh.material.name || '');
    if (!isSmall && mesh.geometry.index.count / 3 < MIN_TRIS_BIG) continue;   // лёгкие материалы — одним мешем (меньше вызовов отрисовки)
    const parts = splitMesh(mesh, isSmall ? null : GRID_BIG, isSmall ? SMALL_CELL : null);
    if (isSmall) for (const p of parts) { p.geometry.computeBoundingBox(); small.push({ mesh: p, box: p.geometry.boundingBox.clone().applyMatrix4(p.matrixWorld) }); }
  }
  const _c = new THREE.Vector3();
  // каждый кадр: мелочь дальше порога не рисуется
  function update(camera, heightPx, groundY = 0) {
    if (!small.length) return;
    camera.getWorldPosition(_c);
    const k = (heightPx / 1080) * (Math.tan(THREE.MathUtils.degToRad(25)) / Math.tan(THREE.MathUtils.degToRad((camera.fov || 50) / 2)));
    const far = Math.max(70, (FAR_1080 + Math.max(0, _c.y - groundY - 8) * FAR_PER_M) * k);
    for (const s of small) s.mesh.visible = s.box.distanceToPoint(_c) < far;
  }
  return { update, count: todo.length, small: small.length };
}

// grid — делить на grid × grid по размеру меша; cell — клетками заданного размера в метрах
function splitMesh(mesh, grid, cell) {
  const g = mesh.geometry, idx = g.index.array, pos = g.attributes.position;
  g.computeBoundingBox();
  const bb = g.boundingBox, w = bb.max.x - bb.min.x, d = bb.max.z - bb.min.z;
  const cx = cell || Math.max(1e-3, w / grid), cz = cell || Math.max(1e-3, d / grid);
  const nx = Math.max(1, Math.ceil(w / cx)), nz = Math.max(1, Math.ceil(d / cz));
  const triN = idx.length / 3, key = new Int32Array(triN), cnt = new Int32Array(nx * nz);
  for (let t = 0; t < triN; t++) {
    const a = idx[t * 3], b = idx[t * 3 + 1], c = idx[t * 3 + 2];
    const x = (pos.getX(a) + pos.getX(b) + pos.getX(c)) / 3, z = (pos.getZ(a) + pos.getZ(b) + pos.getZ(c)) / 3;
    const i = Math.min(nx - 1, Math.floor((x - bb.min.x) / cx)), j = Math.min(nz - 1, Math.floor((z - bb.min.z) / cz));
    const k = i * nz + j; key[t] = k; cnt[k]++;
  }
  let used = 0; for (const c of cnt) if (c) used++;
  if (used < 2) return [mesh];
  // треугольники, разложенные по участкам подряд (сортировка подсчётом)
  const start = new Int32Array(nx * nz + 1);
  for (let k = 0; k < nx * nz; k++) start[k + 1] = start[k] + cnt[k];
  const fill = start.slice(0, nx * nz), order = new Uint32Array(triN);
  for (let t = 0; t < triN; t++) order[fill[key[t]]++] = t;
  // атрибуты — обычные массивы (у Draco так и есть); перемежающиеся сначала распаковываются
  const attrs = Object.entries(g.attributes).map(([name, a]) => [name, a.isInterleavedBufferAttribute ? a.clone() : a]);
  const remap = new Int32Array(pos.count).fill(-1);
  const parts = [], parent = mesh.parent;
  for (let k = 0; k < nx * nz; k++) {
    const n = cnt[k]; if (!n) continue;
    const tris = order.subarray(start[k], start[k + 1]);
    // вершины участка: свои номера по порядку
    const verts = []; const newIdx = new Uint32Array(n * 3);
    for (let q = 0; q < n; q++) for (let r = 0; r < 3; r++) {
      const v = idx[tris[q] * 3 + r];
      if (remap[v] < 0) { remap[v] = verts.length; verts.push(v); }
      newIdx[q * 3 + r] = remap[v];
    }
    const ng = new THREE.BufferGeometry();
    for (const [name, a] of attrs) {
      const s = a.itemSize, src = a.array, dst = new src.constructor(verts.length * s);
      for (let q = 0; q < verts.length; q++) for (let c = 0; c < s; c++) dst[q * s + c] = src[verts[q] * s + c];
      ng.setAttribute(name, new THREE.BufferAttribute(dst, s, a.normalized));
    }
    ng.setIndex(new THREE.BufferAttribute(verts.length > 65535 ? newIdx : new Uint16Array(newIdx), 1));
    for (const v of verts) remap[v] = -1;
    ng.computeBoundingSphere();
    const p = new THREE.Mesh(ng, mesh.material);
    p.name = mesh.name; p.castShadow = mesh.castShadow; p.receiveShadow = mesh.receiveShadow; p.renderOrder = mesh.renderOrder;
    p.position.copy(mesh.position); p.quaternion.copy(mesh.quaternion); p.scale.copy(mesh.scale);
    p.userData = { ...mesh.userData }; p.layers.mask = mesh.layers.mask;
    parent.add(p); p.updateMatrixWorld(true);
    parts.push(p);
  }
  parent.remove(mesh);
  g.dispose();
  return parts;
}
