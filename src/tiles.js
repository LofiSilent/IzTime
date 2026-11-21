// Неподвижные посадки (деревья оазиса и дворов, кусты, саксаул, камни, дальняя трава) — тысячи копий в одном
// InstancedMesh на весь оазис. Такой меш виден всегда целиком: видеокарта рисует и то, что за спиной камеры,
// и каждое дерево ещё раз в карту теней, хотя тени считаются только вблизи. Здесь каждый такой меш делится
// на квадраты местности: квадрат вне кадра (и вне области теней) не рисуется. Картинка не меняется —
// те же копии, те же матрицы и цвета, тот же материал.
import * as THREE from 'three';

const GRID = 4;

// mesh.userData.tile — сторона квадрата в метрах (задаётся там, где меш создан)
export function splitTiles(root) {
  const todo = [];
  root.traverse((o) => { if (o.isInstancedMesh && o.userData.tile && o.count > 0) todo.push(o); });
  let made = 0;
  for (const mesh of todo) made += splitOne(mesh, mesh.userData.tile);
  return made;
}

function splitOne(mesh, tile) {
  const parent = mesh.parent; if (!parent) return 0;
  const n = mesh.count, M = mesh.instanceMatrix.array, C = mesh.instanceColor?.array;
  // не мельче сетки GRID×GRID на весь меш: каждый квадрат — отдельный вызов отрисовки, а их много — тоже медленно
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (let i = 0; i < n; i++) { const x = M[i * 16 + 12], z = M[i * 16 + 14]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
  tile = Math.max(tile, (x1 - x0) / GRID, (z1 - z0) / GRID);
  const cells = new Map();
  for (let i = 0; i < n; i++) {
    const k = `${Math.min(GRID - 1, Math.floor((M[i * 16 + 12] - x0) / tile))},${Math.min(GRID - 1, Math.floor((M[i * 16 + 14] - z0) / tile))}`;
    let a = cells.get(k); if (!a) cells.set(k, (a = [])); a.push(i);
  }
  if (cells.size < 2) { mesh.frustumCulled = true; mesh.computeBoundingSphere(); return 0; }
  mesh.updateMatrix();
  for (const idx of cells.values()) {
    const t = new THREE.InstancedMesh(mesh.geometry, mesh.material, idx.length);
    t.castShadow = mesh.castShadow; t.receiveShadow = mesh.receiveShadow; t.renderOrder = mesh.renderOrder;
    t.customDepthMaterial = mesh.customDepthMaterial; t.customDistanceMaterial = mesh.customDistanceMaterial;
    t.layers.mask = mesh.layers.mask; t.visible = mesh.visible; t.name = mesh.name;
    t.matrix.copy(mesh.matrix); t.matrix.decompose(t.position, t.quaternion, t.scale);
    if (C) t.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(idx.length * 3), 3);
    idx.forEach((i, j) => {
      t.instanceMatrix.array.set(M.subarray(i * 16, i * 16 + 16), j * 16);
      if (C) t.instanceColor.array.set(C.subarray(i * 3, i * 3 + 3), j * 3);
    });
    t.frustumCulled = true;
    t.computeBoundingSphere();
    // ветер качает верхушки на десятки сантиметров — небольшой запас, чтобы край квадрата не «мигал»
    t.boundingSphere.radius += 1.5;
    parent.add(t);
  }
  parent.remove(mesh);
  mesh.dispose();   // освобождает только буферы копий; геометрия и материал общие и остаются
  return cells.size;
}
