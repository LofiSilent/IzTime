// Штурм по лестницам и стрелы конных лучников.
// Всё — функция времени истории: при перемотке лестница стоит, а штурмующий висит там, где должен быть в этот миг.
//
// В сценарии:
//   ladders: [{ x, base: [z, y], top: [z, y], t0, t1 }]      — лестница поднимается за 2,5 с с t0, стоит до t1
//   актёр с climb: { ladder, t0, gap, speed, fates: ['fall' | 'top' | 'climb', …] } — i-й лезет с t0 + i·gap
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const RAISE = 2.5;

// Точка на лестнице: u = 0 — нижний конец, 1 — верхний
function ladderPoint(L, u, out) {
  return out.set(L.x, L.base[1] + (L.top[1] - L.base[1]) * u, L.base[0] + (L.top[0] - L.base[0]) * u);
}
const ladderLen = (L) => Math.hypot(L.top[0] - L.base[0], L.top[1] - L.base[1]);
const outward = (L) => Math.sign(L.base[0] - L.top[0]) || 1;      // от стены (по z)
// высота склона под стеной: прямая от подошвы (foot) до нижнего конца лестницы
const slopeY = (L, z) => { const f = L.foot || L.base; const k = Math.max(0, Math.min(1, (z - f[0]) / ((L.base[0] - f[0]) || 1))); return f[1] + (L.base[1] - f[1]) * k; };

// Состояние штурмующего: где он, какая поза, лезет ли (climb — фаза для рук и ног)
const _p = new THREE.Vector3();
export function climbState(c, L, i, t) {
  if (!L) return null;
  const fate = c.fates?.[i % c.fates.length] || 'climb';
  const ts = c.t0 + i * c.gap, len = ladderLen(L), out = outward(L);
  const yawWall = out > 0 ? Math.PI : 0;                           // лицом к стене
  if (t < ts) {
    // ждёт у подножия, чуть в стороне и дальше от стены — очередь на лестницу
    const zq = L.base[0] + out * (1.0 + i * 0.9);
    return { x: L.x + (i % 2 ? 0.7 : -0.7), z: zq, y: slopeY(L, zq), yaw: yawWall, clip: 'Sword_Idle', time: Math.max(0, t - c.t0 + 9) };
  }
  const s = (t - ts) * c.speed;
  const stop = fate === 'fall' ? 0.82 : fate === 'top' ? 1 : 0.93 - i * 0.2;   // кто лезет следом — замирает ниже предыдущего
  const tReach = ts + (stop * len) / c.speed;
  if (t < tReach) {
    ladderPoint(L, s / len, _p);
    return { x: _p.x, z: _p.z + out * 0.28, y: _p.y, yaw: yawWall, clip: 'Idle_Loop', time: 0, climb: s / 0.42 * Math.PI };
  }
  ladderPoint(L, stop, _p);
  const top = { x: _p.x, y: _p.y, z: _p.z + out * 0.28 };
  if (fate === 'climb') return { ...top, yaw: yawWall, clip: 'Idle_Loop', time: 0, climb: (stop * len) / 0.42 * Math.PI };
  if (fate === 'fall') {
    // удар сверху: замирает, срывается и падает навзничь к подножию; дальше лежит
    const k = t - tReach;
    if (k < 0.35) return { ...top, yaw: yawWall, clip: 'Hit_Chest', time: k, climb: (stop * len) / 0.42 * Math.PI };
    const f = Math.min(1, (k - 0.35) / 1.1), lz = L.base[0] + out * 1.1, ly = slopeY(L, lz);
    return { x: top.x, z: top.z + (lz - top.z) * f, y: top.y + (ly - top.y) * f * f, yaw: yawWall, clip: 'Death01', time: Math.min(2.39, (k - 0.35) * 1.4 + 0.6),
      dead: tReach + 0.35, landed: f >= 1 };
  }
  // забрался: перешагивает через зубцы и встаёт на стене, рубится
  const k = t - tReach;
  const f = Math.min(1, k / 0.9);
  const wz = L.top[0] - out * 1.4;
  return { x: top.x, z: top.z + (wz - top.z) * f, y: top.y + (L.top[1] + 0.1 - top.y) * f + Math.sin(f * Math.PI) * 0.4, yaw: yawWall,
    clip: f < 1 ? 'Idle_Loop' : 'Sword_Attack', time: k };
}

// Лестницы: две тетивы и перекладины через 35 см; поднимаются, проходя через отвесное положение
export function createLadders(group, ladders) {
  if (!ladders?.length) return null;
  const wood = new THREE.MeshStandardMaterial({ color: 0x6e5236, roughness: 0.95 });
  const items = ladders.map((L) => {
    const len = ladderLen(L) + 0.6, parts = [];
    for (const sx of [-0.24, 0.24]) { const r = new THREE.BoxGeometry(0.07, len, 0.06); r.translate(sx, len / 2, 0); parts.push(r); }
    for (let y = 0.3; y < len - 0.1; y += 0.35) { const g = new THREE.CylinderGeometry(0.022, 0.022, 0.5, 6); g.rotateZ(Math.PI / 2); g.translate(0, y, 0); parts.push(g); }
    const m = new THREE.Mesh(mergeGeometries(parts), wood); m.castShadow = true; m.receiveShadow = true; m.visible = false;
    group.add(m);
    const out = outward(L), dy = L.top[1] - L.base[1], dz = Math.abs(L.top[0] - L.base[0]);
    return { L, m, out, lean: Math.atan2(dz, dy) };                 // наклон от отвеса к стене
  });
  return {
    update(t) {
      for (const it of items) {
        const { L, m } = it;
        m.visible = t >= L.t0 && t <= L.t1;
        if (!m.visible) continue;
        const k = Math.min(1, (t - L.t0) / RAISE), e = k * k * (3 - 2 * k);
        // от лежащей «от стены» (−80°) через отвес к упору в стену
        const a = -1.4 * (1 - e) + it.lean * e;
        m.position.set(L.x, L.base[1], L.base[0]);
        m.rotation.set(-a * it.out, 0, 0);
      }
    },
  };
}

// Стрелы: общий набор на сцену. Летят по баллистике, втыкаются и торчат несколько секунд.
export function createArrows(group, n = 96, onLand = null) {
  const part = (g, rgb) => { g = g.index ? g.toNonIndexed() : g; const k = g.attributes.position.count, c = new Float32Array(k * 3);
    for (let i = 0; i < k; i++) c.set(rgb, i * 3); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.deleteAttribute('uv'); return g; };
  const shaft = new THREE.CylinderGeometry(0.006, 0.006, 0.78, 5);
  const head = new THREE.ConeGeometry(0.013, 0.07, 5); head.translate(0, 0.425, 0);
  const fl = [];
  for (let k = 0; k < 3; k++) { const f = new THREE.PlaneGeometry(0.035, 0.12); f.translate(0.02, -0.31, 0); f.rotateY(k * 2.094); fl.push(part(f, [0.8, 0.76, 0.66])); }
  const geo = mergeGeometries([part(shaft, [0.36, 0.25, 0.15]), part(head, [0.3, 0.3, 0.32]), ...fl]);
  geo.rotateX(Math.PI / 2);                                           // вдоль +Z
  const mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide }), n);
  mesh.frustumCulled = false; group.add(mesh);
  const A = Array.from({ length: n }, () => ({ on: false, p0: new THREE.Vector3(), v: new THREE.Vector3(), t0: 0, T: 1 }));
  let head0 = 0;
  const o = new THREE.Object3D(), p = new THREE.Vector3(), q = new THREE.Vector3(), G = 9.8;
  const hide = () => { o.position.set(0, -500, 0); o.scale.setScalar(0.0001); };
  return {
    // выстрел из точки from в точку to; время полёта — от расстояния (около 55 м/с)
    shoot(from, to, t) {
      const a = A[head0]; head0 = (head0 + 1) % n;
      const d = from.distanceTo(to), T = Math.max(0.35, d / 55);
      a.on = true; a.t0 = t; a.T = T; a.p0.copy(from); a.landed = false; a.to = to.clone();
      a.v.subVectors(to, from).divideScalar(T); a.v.y += 0.5 * G * T;
    },
    clear() { for (const a of A) a.on = false; },
    update(t) {
      for (let i = 0; i < n; i++) {
        const a = A[i];
        if (!a.on || t < a.t0 || t > a.t0 + a.T + 8) { a.on = false; hide(); }
        else {
          const u = Math.min(t - a.t0, a.T);                        // долетела — торчит там, где воткнулась
          if (u >= a.T && !a.landed) { a.landed = true; onLand?.(a.to); }
          const at = (s, out) => out.set(a.p0.x + a.v.x * s, a.p0.y + a.v.y * s - 0.5 * G * s * s, a.p0.z + a.v.z * s);
          at(u, p); at(u + 0.02, q);
          if (u >= a.T) { at(a.T - 0.02, q); q.subVectors(p, q).add(p); }   // застрявшая: направление последнего мига полёта
          o.position.copy(p); o.lookAt(q); o.scale.setScalar(1);
          if (u >= a.T) o.translateZ(-0.25);                            // наконечник ушёл в глину
        }
        o.updateMatrix(); mesh.setMatrixAt(i, o.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
