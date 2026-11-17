// Стройка: стены из сырцового кирпича растут по ходу сцены, рядом — штабеля кирпича, яма с глиной, леса и лестница.
// Положение кладки — функция времени истории, поэтому перемотка показывает правильную стадию.
// Технология (сырец на глиняном растворе, деревянные леса) — общая для региона; конкретная стройка — художественная.
import * as THREE from 'three';

export function createWorksites(group, list, groundAt) {
  const sites = [];
  const brickGeo = new THREE.BoxGeometry(0.38, 0.11, 0.19);
  const brickMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 });
  const wood = new THREE.MeshStandardMaterial({ color: 0x6b4a2b, roughness: 0.85 });
  const mud = new THREE.MeshStandardMaterial({ color: 0x5a4632, roughness: 0.35 });
  const straw = new THREE.MeshStandardMaterial({ color: 0xcdb36a, roughness: 1 });
  const col = new THREE.Color(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), sc = new THREE.Vector3(1, 1, 1);
  for (const w of list) {
    const g = new THREE.Group(); group.add(g);
    const [cx, cz] = w.at, rot = w.rot || 0, W = w.size?.[0] || 6, D = w.size?.[1] || 5, H = w.height || 2.6;
    g.position.set(cx, groundAt(cx, cz), cz); g.rotation.y = rot;
    // кладка: периметр с проёмом двери, ряды со сдвигом в полкирпича
    const pos = [];
    const rows = Math.floor(H / 0.125);
    for (let r = 0; r < rows; r++) {
      const y = 0.06 + r * 0.125, off = (r % 2) * 0.2;
      const side = (x0, z0, x1, z1) => {
        const L = Math.hypot(x1 - x0, z1 - z0), n = Math.floor(L / 0.4), ang = Math.atan2(z1 - z0, x1 - x0);
        for (let k = 0; k < n; k++) {
          const s = (k * 0.4 + off + 0.2) / L; if (s > 1) continue;
          const x = x0 + (x1 - x0) * s, z = z0 + (z1 - z0) * s;
          if (Math.abs(z - D / 2) < 0.05 && Math.abs(x) < 0.55 && y < 1.9) continue; // дверной проём
          pos.push([x, y, z, ang]);
        }
      };
      side(-W / 2, -D / 2, W / 2, -D / 2); side(W / 2, -D / 2, W / 2, D / 2); side(W / 2, D / 2, -W / 2, D / 2); side(-W / 2, D / 2, -W / 2, -D / 2);
    }
    const bricks = new THREE.InstancedMesh(brickGeo, brickMat, pos.length);
    pos.forEach(([x, y, z, a], i) => {
      q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, -a); p.set(x, y, z);
      bricks.setMatrixAt(i, m4.compose(p, q, sc));
      bricks.setColorAt(i, col.setHex(0xb08a5e).multiplyScalar(0.82 + Math.random() * 0.3));
    });
    bricks.castShadow = bricks.receiveShadow = true; bricks.count = 0; g.add(bricks);
    // штабеля кирпича, яма с глиной, солома, леса, лестница
    const stack = new THREE.InstancedMesh(brickGeo, brickMat, 240); let n = 0;
    for (const [sx, sz] of [[W / 2 + 1.6, -1.2], [W / 2 + 1.6, 0.6], [-W / 2 - 1.5, 1.4]]) for (let lay = 0; lay < 8; lay++) for (let k = 0; k < 10 && n < 240; k++) {
      p.set(sx + (k % 2) * 0.4 - 0.2, 0.06 + lay * 0.115, sz + Math.floor(k / 2) * 0.2 - 0.4); q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, lay % 2 ? Math.PI / 2 : 0);
      stack.setMatrixAt(n, m4.compose(p, q, sc)); stack.setColorAt(n, col.setHex(0xb08a5e).multiplyScalar(0.8 + Math.random() * 0.3)); n++;
    }
    stack.castShadow = stack.receiveShadow = true; g.add(stack);
    const pit = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.0, 0.12, 18), mud); pit.position.set(-W / 2 - 1.8, 0.02, -1.4); pit.receiveShadow = true; g.add(pit);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.12, 6, 18), new THREE.MeshStandardMaterial({ color: 0x8a6c48, roughness: 1 })); rim.rotation.x = Math.PI / 2; rim.position.copy(pit.position); g.add(rim);
    const hay = new THREE.Mesh(new THREE.SphereGeometry(0.7, 10, 6), straw); hay.scale.set(1, 0.45, 1.2); hay.position.set(-W / 2 - 1.6, 0.25, 0.8); hay.castShadow = true; g.add(hay);
    const poles = new THREE.Group(); g.add(poles);
    const pole = (x, z, h) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, h, 6), wood); o.position.set(x, h / 2, z); o.castShadow = true; poles.add(o); return o; };
    for (const x of [-W / 2 + 0.4, 0, W / 2 - 0.4]) { pole(x, -D / 2 - 0.7, H + 0.8); pole(x, -D / 2 - 0.1, H + 0.8); }
    const plank = new THREE.Mesh(new THREE.BoxGeometry(W, 0.06, 0.5), wood); plank.position.set(0, 1.3, -D / 2 - 0.4); plank.castShadow = true; poles.add(plank);
    const ladder = new THREE.Group(); g.add(ladder);
    for (const sx of [-0.22, 0.22]) { const r = new THREE.Mesh(new THREE.BoxGeometry(0.06, 3, 0.06), wood); r.position.set(sx, 1.4, 0); ladder.add(r); }
    for (let k = 0; k < 9; k++) { const r = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.04, 0.04), wood); r.position.set(0, 0.2 + k * 0.32, 0); ladder.add(r); }
    ladder.position.set(W / 2 - 0.2, 0, -D / 2 - 0.9); ladder.rotation.x = -0.25;
    sites.push({ w, g, bricks, total: pos.length });
  }
  function update(t) {
    for (const s of sites) {
      const [t0, t1] = s.w.build, vis = !s.w.vis || (t >= s.w.vis[0] && t <= s.w.vis[1]);
      s.g.visible = vis;
      if (!vis) continue;
      const k = Math.max(0, Math.min(1, (t - t0) / (t1 - t0)));
      const from = s.w.from ?? 0.25;   // к началу сцены стены уже до колена
      s.bricks.count = Math.floor(s.total * (from + (1 - from) * k));
    }
  }
  return { update, sites };
}
