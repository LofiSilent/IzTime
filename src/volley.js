// Залпы стрел и брошенные кирпичи. Положение каждого снаряда вычисляется из времени сцены,
// без накопленного состояния — поэтому перемотка и пауза работают сами собой.
// volleys: [{ t0, t1, from: [x0, x1, y, z], to: [x0, x1, y, z], n, period, flight, arc, kind: 'arrow' | 'brick' }]
import * as THREE from 'three';

const hash = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };

export function createVolleys(group, volleys) {
  const total = (kind) => volleys.filter((v) => (v.kind || 'arrow') === kind).reduce((s, v) => s + v.n, 0);
  const arrowGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.85, 4); arrowGeo.rotateX(Math.PI / 2);
  const meshes = {
    arrow: new THREE.InstancedMesh(arrowGeo, new THREE.MeshStandardMaterial({ color: 0x3a2a1c, roughness: 0.9 }), Math.max(1, total('arrow'))),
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
  function update(t) {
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
