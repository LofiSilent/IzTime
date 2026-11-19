// Кадры для презентации: как выглядит VR-прогулка изнутри (от первого лица) и со стороны (зритель в шлеме внутри мира).
// Только для сервера разработки. Из консоли страницы плеера:
//   const V = await import('/trailer/vrshots.js'); await V.shoot();
// Кадры → trailer/out/<fp|tp>_f0001.png …; GIF собирает docs/presentation/src/tools/gif.py.
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { loadGLB } from '/src/cast.js';

const W = 1280, H = 720;
const iz = () => window.iztime;
const std = (color, rough = 0.6, metal = 0) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
const WHITE = std(0xe9e7e2, 0.45), DARK = std(0x1c1d20, 0.5), GLASS = std(0x0b0c0e, 0.15, 0.4), SKIN = std(0xc58c66, 0.7), STRAP = std(0x55575c, 0.85);
const GLOW = new THREE.MeshBasicMaterial({ color: 0xffc070 });

// контроллер Quest 2: рукоять, кольцо трекинга над кулаком, кнопки
function controller(side) {
  const g = new THREE.Group();
  const grip = new THREE.Mesh(new THREE.CapsuleGeometry(0.019, 0.075, 6, 12), WHITE); grip.rotation.x = 0.35; g.add(grip);
  const head = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.026, 0.03, 18), WHITE); head.position.set(0, 0.06, -0.018); g.add(head);
  const face = new THREE.Mesh(new THREE.CylinderGeometry(0.027, 0.027, 0.004, 18), DARK); face.position.set(0, 0.076, -0.018); g.add(face);
  for (const [bx, bz] of [[0.009, -0.01], [-0.006, -0.026]]) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0055, 0.006, 10), DARK); b.position.set(bx * side, 0.08, bz); g.add(b); }
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.048, 0.007, 8, 32), WHITE); ring.position.set(0, 0.07, -0.03); ring.rotation.set(1.25, 0, 0); g.add(ring);
  return g;
}
// дуга телепорта (светящаяся трубка) и кольцо на земле
function arc(r = 0.01) {
  const g = new THREE.Group(), N = 40, pts = Array.from({ length: N }, () => new THREE.Vector3());
  const tube = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: 0xffc070, transparent: true, opacity: 0.85, depthWrite: false }));
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.26, 0.36, 40), new THREE.MeshBasicMaterial({ color: 0xffc070, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }));
  const disc = new THREE.Mesh(new THREE.CircleGeometry(0.26, 40), new THREE.MeshBasicMaterial({ color: 0xffc070, transparent: true, opacity: 0.25, side: THREE.DoubleSide, depthWrite: false }));
  ring.rotation.x = disc.rotation.x = -Math.PI / 2; g.add(tube, ring, disc);
  g.set = (from, dir, ground, t) => {
    const vel = dir.clone().multiplyScalar(8); let n = N;
    for (let i = 0; i < N; i++) {
      const s = i / (N - 1) * 1.5; pts[i].set(from.x + vel.x * s, from.y + vel.y * s - 4.9 * s * s, from.z + vel.z * s);
      if (i > 0 && pts[i].y < ground(pts[i].x, pts[i].z)) { pts[i].y = ground(pts[i].x, pts[i].z) + 0.02; n = i + 1; break; }
    }
    tube.geometry.dispose(); tube.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.slice(0, n)), 60, r, 6);
    const e = pts[n - 1]; const gy = ground(e.x, e.z) + 0.04;
    ring.position.set(e.x, gy, e.z); disc.position.set(e.x, gy - 0.005, e.z); ring.scale.setScalar(1 + 0.1 * Math.sin(t * 6));
  };
  return g;
}

const save = (cv, name) => new Promise((res) => cv.toBlob(async (b) => { await fetch(`/api/dev-save?name=${name}`, { method: 'POST', body: b }); res(); }, 'image/png'));
const lerp = (a, b, u) => a + (b - a) * u, smooth = (u) => u * u * (3 - 2 * u);

// шлем Quest 2 (без головы — надевается на кость Head персонажа)
function headset() {
  const g = new THREE.Group();
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.105, 0.095), WHITE); box.position.set(0, 0, 0); g.add(box);
  const front = new THREE.Mesh(new THREE.BoxGeometry(0.182, 0.097, 0.006), std(0xf4f2ee, 0.35)); front.position.set(0, 0, 0.049); g.add(front);
  for (const [cx, cy] of [[-0.075, 0.03], [0.075, 0.03], [-0.075, -0.03], [0.075, -0.03]]) { const c = new THREE.Mesh(new THREE.CircleGeometry(0.007, 12), GLASS); c.position.set(cx, cy, 0.0525); g.add(c); }
  const foam = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.09, 0.025), DARK); foam.position.set(0, 0, -0.058); g.add(foam);
  const strap = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.011, 8, 32), STRAP); strap.rotation.x = Math.PI / 2; strap.scale.set(1, 1.15, 1); strap.position.set(0, 0.01, -0.1); g.add(strap);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}
// крепление к кости: держатель гасит масштаб скелета, внутри — метры
function mount(bone, child, pos, rot) {
  const s = new THREE.Vector3(); bone.updateWorldMatrix(true, false); bone.getWorldScale(s);
  const holder = new THREE.Group(); holder.scale.setScalar(1 / s.x); bone.add(holder);
  child.position.set(...pos); child.rotation.set(...rot); holder.add(child); return child;
}
// зритель: настоящий персонаж со скелетом; ноги — от одной анимации, руки — от другой (держит контроллеры перед собой)
export const AV = { head: [0, 0.115, 0.115], headR: [0, 0, 0], cl: [0, 0.09, 0.03], clR: [Math.PI / 2, 0, 0], cr: [0, 0.09, 0.03], crR: [Math.PI / 2, 0, 0], arms: 'Driving_Loop' };
async function person(legs = 'Idle_Loop') {
  const [src, anim] = await Promise.all([loadGLB('/models/characters/citizen_m.glb'), loadGLB('/models/anim/UAL1_Standard.glb')]);
  const obj = cloneSkinned(src.scene);
  const col = { tunic: 0x46576a, lapel: 0x34404d, trim: 0x9a7a4a, trousers: 0x2c3646, boots: 0x2a221c, belt: 0x3b2a1c };
  obj.traverse((o) => {
    if (!o.isMesh) return; o.castShadow = o.receiveShadow = true; o.frustumCulled = false;
    const one = !Array.isArray(o.material), mats = (one ? [o.material] : o.material).map((m) => { m = m.clone(); if (col[m.name]) m.color.setHex(col[m.name]); if (m.name === 'headcloth') m.visible = false; return m; });
    o.material = one ? mats[0] : mats;
  });
  const clip = (n) => anim.animations.find((a) => a.name === n).clone();
  const ARM = /clavicle|upperarm|lowerarm|hand|index|middle|ring|pinky|thumb/;
  const up = clip(AV.arms); up.tracks = up.tracks.filter((t) => ARM.test(t.name));
  const low = clip(legs); low.tracks = low.tracks.filter((t) => !ARM.test(t.name));
  const mixer = new THREE.AnimationMixer(obj); mixer.clipAction(low).play(); mixer.clipAction(up).play();
  const root = new THREE.Group(); root.add(obj); mixer.update(0.01); root.updateMatrixWorld(true);
  const bone = (n) => obj.getObjectByName(n);
  const hs = mount(bone('Head'), headset(), AV.head, AV.headR);
  const L = mount(bone('hand_l'), controller(-1), AV.cl, AV.clR), R = mount(bone('hand_r'), controller(1), AV.cr, AV.crR);
  return { root, obj, mixer, head: bone('Head'), hs, L, R };
}

// Один и тот же проход по улице снимаем сразу двумя камерами: каждый кадр рисуется дважды —
// fp: глазами зрителя (свои руки с контроллерами), tp: со стороны (тот же человек в шлеме, те же движения).
// Поэтому две GIF показывают одно и то же мгновение с двух точек.
export async function shoot({ frames = 72, fps = 12, t0 = 96 } = {}) {
  const I = iz();
  const camera = I.scene.getObjectByProperty('isPerspectiveCamera', true);
  const ground = (x, z) => I.story.groundAt ? I.story.groundAt(x, z) : 0;
  const near0 = camera.near;
  const P = await person('Walk_Loop');
  I.offline.begin(W, H); I.offline.seek(t0);
  const A = arc(0.01); I.scene.add(P.root, A);
  const dt = 1 / fps, eye = new THREE.Vector3(), from = new THREE.Vector3();
  for (let f = 0; f < frames; f++) {
    const u = frames > 1 ? f / (frames - 1) : 0, t = f * dt;
    P.mixer.update(dt);
    // идём по улице от площади вглубь города с постоянной скоростью шага, поглядывая по сторонам
    const px = lerp(0.4, 0.0, u), pz = lerp(10.2, 3.6, u), face = 0.3 * Math.sin(u * Math.PI * 1.4 + 0.3), gy = ground(px, pz);
    P.root.position.set(px, gy, pz); P.root.rotation.y = face + Math.PI;
    const fx = -Math.sin(face), fz = -Math.cos(face), rx = Math.cos(face), rz = -Math.sin(face);
    for (const view of ['fp', 'tp']) {
      const first = view === 'fp';
      P.head.scale.setScalar(first ? 0.001 : 1); P.hs.visible = !first;
      P.root.updateMatrixWorld(true);
      P.R.getWorldPosition(from); A.set(from, new THREE.Vector3(fx, 0.55, fz).normalize(), ground, t);
      if (first) {
        camera.near = 0.05; camera.updateProjectionMatrix();
        P.head.getWorldPosition(eye); eye.y += 0.08; eye.x += fx * 0.09; eye.z += fz * 0.09;
        I.offline.manual(eye.toArray(), [eye.x + fx * 10, eye.y - 5.6, eye.z + fz * 10], 76);
      } else {
        camera.near = near0; camera.updateProjectionMatrix();
        // камера из-за плеча: тот же взгляд вперёд, что и у зрителя, плюс он сам — в шлеме и с контроллерами
        I.offline.manual([px - fx * 2.3 + rx * 1.25, gy + 2.05, pz - fz * 2.3 + rz * 1.25], [px + fx * 3 + rx * 0.2, gy + 1.25, pz + fz * 3 + rz * 0.2], 52);
      }
      const cv = first ? I.offline.frame(dt) : I.offline.frame(0, 0);   // второй снимок — то же мгновение
      await save(cv, `${view}_f${String(f + 1).padStart(4, '0')}.png`);
    }
  }
  I.scene.remove(P.root, A); camera.near = near0; camera.updateProjectionMatrix();
  I.offline.end();
  return frames;
}
// крупный план зрителя для подгонки шлема и контроллеров
export async function close(view = 'front', legs = 'Idle_Loop') {
  const I = iz(); const ground = (x, z) => I.story.groundAt(x, z);
  const P = await person(legs); I.offline.begin(W, H); I.offline.seek(96); I.scene.add(P.root);
  const px = 1.0, pz = 5.8, gy = ground(px, pz); P.root.position.set(px, gy, pz); P.root.rotation.y = 0; P.mixer.update(0.5);
  const cam = { front: [px, gy + 1.5, pz + 1.6], side: [px + 1.6, gy + 1.5, pz], top: [px + 0.6, gy + 2.4, pz + 1.0] }[view];
  I.offline.manual(cam, [px, gy + 1.3, pz], 40); const cv = I.offline.frame(0.001);
  await save(cv, `close_${view}.png`); I.scene.remove(P.root); I.offline.end();
}
