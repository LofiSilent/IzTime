// Залпы стрел и брошенные кирпичи. Положение каждого снаряда вычисляется из времени сцены,
// без накопленного состояния — поэтому перемотка и пауза работают сами собой.
// volleys: [{ t0, t1, from: [x0, x1, y, z], to: [x0, x1, y, z], n, period, flight, arc, kind: 'arrow' | 'brick' }]
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const hash = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };

export function createVolleys(group, volleys, sound = null) {
  const total = (kind) => volleys.filter((v) => (v.kind || 'arrow') === kind).reduce((s, v) => s + v.n, 0);
  // стрела: древко, железный наконечник и светлое оперение (раньше — голая четырёхгранная палочка, в полёте «треугольники»)
  const part = (g, rgb) => { g = g.index ? g.toNonIndexed() : g; const n = g.attributes.position.count, c = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.set(rgb, i * 3); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.deleteAttribute('uv'); return g; };
  const shaft = new THREE.CylinderGeometry(0.0065, 0.0065, 0.78, 6);
  const head = new THREE.ConeGeometry(0.014, 0.07, 6); head.translate(0, 0.425, 0);
  const fl = [];
  for (let k = 0; k < 3; k++) { const f = new THREE.PlaneGeometry(0.035, 0.12); f.translate(0.02, -0.31, 0); f.rotateY(k * 2.094); fl.push(part(f, [0.86, 0.82, 0.72])); }
  const arrowGeo = mergeGeometries([part(shaft, [0.36, 0.25, 0.15]), part(head, [0.3, 0.3, 0.32]), ...fl]);
  arrowGeo.rotateX(Math.PI / 2);
  const meshes = {
    arrow: new THREE.InstancedMesh(arrowGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide }), Math.max(1, total('arrow'))),
    brick: new THREE.InstancedMesh(new THREE.BoxGeometry(0.26, 0.09, 0.13), new THREE.MeshStandardMaterial({ color: 0xb08a5e, roughness: 1 }), Math.max(1, total('brick'))),
  };
  for (const m of Object.values(meshes)) { m.frustumCulled = false; m.castShadow = false; group.add(m); }
  const o = new THREE.Object3D(), a = new THREE.Vector3(), b = new THREE.Vector3(), p = new THREE.Vector3(), q = new THREE.Vector3();
  const at = (v, k, cyc, u, out) => {
    const r1 = hash(k + 1, cyc * 3 + 1), r2 = hash(k + 7, cyc * 5 + 2), r3 = hash(k + 13, cyc + 9);
    a.set(v.from[0] + (v.from[1] - v.from[0]) * r1, v.from[2], v.from[3] + (r3 - 0.5) * 3);
    b.set(v.to[0] + (v.to[1] - v.to[0]) * (r1 * 0.6 + r2 * 0.4), v.to[2] + (r2 - 0.5) * 1.5, v.to[3] + (r2 - 0.5) * 2);
    out.lerpVectors(a, b, u); out.y += v.arc * 4 * u * (1 - u);
  };
  // звук залпа: на каждый залп — несколько тетив у стреляющих и несколько попаданий у цели (не по звуку на стрелу)
  let lastT = null;
  function sounds(t) {
    const pt = lastT; lastT = t;
    if (!sound || pt === null || t - pt <= 0 || t - pt > 0.5) return;
    for (const v of volleys) {
      if (t < v.t0 || t > v.t1 + v.flight) continue;
      const kind = v.kind || 'arrow';
      for (const [at, off, n] of [['from', 0, kind === 'brick' ? 0 : 3], ['to', v.flight, kind === 'brick' ? 1 : 4]]) {
        const c0 = Math.floor((pt - v.t0 - off) / v.period), c1 = Math.floor((t - v.t0 - off) / v.period);
        if (c1 === c0 || c1 < 0 || v.t0 + c1 * v.period > v.t1) continue;
        const P = v[at];
        for (let k = 0; k < n; k++) {
          const r = hash(c1 + 3, k + 11);
          const x = P[0] + (P[1] - P[0]) * r, y = P[2], z = P[3];
          setTimeout(() => sound(at === 'from' ? 'bow' : kind === 'brick' ? 'hit3' : (k % 2 ? 'arrowhit1' : 'arrowhit2'), x, y, z), (k / Math.max(1, n)) * 600 + r * 250);
        }
      }
    }
  }
  function update(t) {
    sounds(t);
    const idx = { arrow: 0, brick: 0 };
    for (const v of volleys) {
      const kind = v.kind || 'arrow', mesh = meshes[kind];
      const on = t >= v.t0 && t <= v.t1 + v.flight;
      for (let k = 0; k < v.n; k++) {
        const i = idx[kind]++;
        let shown = false;
        if (on) {
          const local = t - v.t0 - (k / v.n) * v.period - hash(k, 3) * 0.6;
          const cyc = Math.floor(local / v.period), ph = local - cyc * v.period;
          if (local >= 0 && ph < v.flight && v.t0 + cyc * v.period <= v.t1) {
            const u = ph / v.flight;
            at(v, k, cyc, u, p); at(v, k, cyc, Math.min(1, u + 0.02), q);
            o.position.copy(p); o.lookAt(q);
            if (kind === 'brick') o.rotateX(u * 9);
            o.scale.setScalar(1); shown = true;
          }
        }
        if (!shown) { o.position.set(0, -50, 0); o.scale.setScalar(0.0001); }
        o.updateMatrix(); mesh.setMatrixAt(i, o.matrix);
      }
    }
    for (const m of Object.values(meshes)) m.instanceMatrix.needsUpdate = true;
  }
  return { update };
}
