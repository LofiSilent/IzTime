// Оружие в руках: изогнутая сабля и составной лук (по миниатюрам альбомов Дица). Строится кодом, без файлов.
// Геометрия общая на всех; цвет частей — в атрибуте вершин (сталь, золото, тёмная кожа, дерево, тетива).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const paint = (g, c) => {
  const col = new THREE.Color(c), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = col.r; a[i * 3 + 1] = col.g; a[i * 3 + 2] = col.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k);
  return g.index ? g.toNonIndexed() : g;
};

let sabre = null, bow = null, mat = null;
export function weaponMaterial() {
  return (mat ||= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.55 }));
}

// Сабля: клинок изогнут к концу (обух сзади), длина клинка ~0,82 м. Рукоять вдоль −Y, клинок вдоль +Y.
export function sabreGeometry() {
  if (sabre) return sabre;
  const s = new THREE.Shape();
  const edge = [], back = [];
  for (let k = 0; k <= 12; k++) {
    const u = k / 12, y = 0.03 + u * 0.8, bend = 0.075 * u * u;          // изгиб к острию
    const w = 0.034 * (1 - 0.35 * u);
    edge.push([bend + w / 2, y]); back.push([bend - w / 2, y]);
  }
  s.moveTo(back[0][0], back[0][1]);
  for (const [x, y] of edge) s.lineTo(x, y);
  s.lineTo(0.075 + 0.006, 0.86);                                           // острие
  for (let k = back.length - 1; k >= 0; k--) s.lineTo(back[k][0], back[k][1]);
  const blade = new THREE.ExtrudeGeometry(s, { depth: 0.005, bevelEnabled: true, bevelThickness: 0.0015, bevelSize: 0.0015, bevelSegments: 1 });
  blade.translate(0, 0, -0.0025);
  const guard = new THREE.BoxGeometry(0.1, 0.014, 0.026); guard.translate(0, 0.022, 0);
  const grip = new THREE.CylinderGeometry(0.0135, 0.0125, 0.12, 10); grip.translate(0, -0.045, 0);
  const pommel = new THREE.SphereGeometry(0.018, 10, 8); pommel.translate(0, -0.11, 0);
  sabre = mergeGeometries([paint(blade, 0xc4c9cf), paint(guard, 0xb08a3a), paint(grip, 0x2a1a10), paint(pommel, 0xb08a3a)]);
  sabre.computeVertexNormals();
  return sabre;
}

// Составной лук в собранном виде: плечи изогнуты, концы («рога») загнуты вперёд; тетива. Рукоять в начале координат,
// лук стоит вдоль Y, спинкой к +Z.
export function bowGeometry() {
  if (bow) return bow;
  const pts = [];
  for (let k = -10; k <= 10; k++) {
    const u = k / 10, y = u * 0.6;
    let z = -0.12 * (1 - u * u);                                            // основная дуга
    if (Math.abs(u) > 0.8) z += 0.2 * (Math.abs(u) - 0.8);                   // загнутые вперёд рога
    pts.push(new THREE.Vector3(0, y, z));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const limb = new THREE.TubeGeometry(curve, 40, 0.012, 6, false);
  const tips = [pts[0], pts[pts.length - 1]];
  const string = new THREE.CylinderGeometry(0.0018, 0.0018, tips[1].distanceTo(tips[0]), 4);
  string.translate(0, (tips[0].y + tips[1].y) / 2, tips[0].z);
  const grip = new THREE.CylinderGeometry(0.017, 0.017, 0.1, 8); grip.translate(0, 0, -0.12);
  bow = mergeGeometries([paint(limb, 0x5a3418), paint(string, 0xd8ccb0), paint(grip, 0x2a1a10)]);
  bow.computeVertexNormals();
  return bow;
}

export function makeSabre() { const m = new THREE.Mesh(sabreGeometry(), weaponMaterial()); m.castShadow = true; m.name = 'drawnSabre'; return m; }
export function makeBow() { const m = new THREE.Mesh(bowGeometry(), weaponMaterial()); m.castShadow = true; m.name = 'heldBow'; return m; }
