// Кровь в схватках: брызги при попадании (крупные капли и морось), капли оставляют пятна на земле,
// раны на телах (пятно с подтёками, прикреплено к кости и движется с телом), лужи под павшими.
// Лужи — функция времени (верны после перемотки); раны после перемотки восстанавливаются по ходу боя (cast.js).
// Отключается адресом с ?blood=0.
import * as THREE from 'three';
import { withLogDepth } from './logdepth.js';

const UP = new THREE.Vector3(0, 1, 0);
export const BLOOD_ON = !/[?&]blood=0/.test(location.search);

// маска пятна: неровный край, к краю бледнеет; drips — подтёки вниз (для ран на одежде)
function blotMask(seed, drips = 0) {
  const n = 128, c = document.createElement('canvas'); c.width = c.height = n;
  const g = c.getContext('2d'), img = g.createImageData(n, n);
  let s = seed * 9301 + 49297; const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  const lobes = Array.from({ length: 7 }, (_, k) => [k * 0.9 + rnd() * 3, 0.05 + rnd() * 0.1, 1 + Math.floor(rnd() * 5)]);
  const dr = Array.from({ length: drips }, () => [(rnd() - 0.5) * 0.9, 0.03 + rnd() * 0.04, 0.35 + rnd() * 0.55]);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const dx = x / n * 2 - 1, dy = y / n * 2 - 1, r = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
    let R = drips ? 0.45 : 0.72; for (const [ph, amp, f] of lobes) R += amp * Math.sin(a * f + ph);
    let v = Math.max(0, Math.min(1, (R - r) / 0.1));
    // подтёки: узкие полосы вниз (вниз по картинке = вниз по одежде), к концу сужаются
    for (const [cx, w, len] of dr) {
      if (dy > 0 && dy < len) { const ww = w * (1 - dy / len); v = Math.max(v, Math.max(0, 1 - Math.abs(dx - cx) / (ww + 1e-3)) * (1 - dy / len)); }
    }
    v *= 0.8 + 0.2 * Math.min(1, (R - r) * 5 + 0.3);
    const i = (y * n + x) * 4; img.data[i] = img.data[i + 1] = img.data[i + 2] = Math.max(0, Math.min(255, v * 255)); img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; return t;
}

export function createBlood(group) {
  // ---- брызги: точки с тяжестью; половина — крупные капли, половина — морось
  const N = 700;
  const pos = new Float32Array(N * 3), vel = new Float32Array(N * 3), life = new Float32Array(N), max = new Float32Array(N), size = new Float32Array(N), floor = new Float32Array(N);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('size', new THREE.BufferAttribute(size, 1));
  const mat = withLogDepth(new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uPx: { value: 1 } },
    vertexShader: `attribute float size; uniform float uPx; varying float vA;
      void main(){ vA = step(0.001, size); vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = size * uPx * 220.0 / max(0.5, -mv.z); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying float vA; void main(){ vec2 q = gl_PointCoord - 0.5; float r = length(q); if (r > 0.5) discard;
        gl_FragColor = vec4(vec3(0.30, 0.015, 0.015) * (1.0 - r * 0.5), vA * smoothstep(0.5, 0.15, r) * 0.95); }`,
  }));
  const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; pts.renderOrder = 3; group.add(pts);
  let head = 0;

  // ---- пятна на земле (лужи под павшими и следы упавших капель): плоские диски
  const disc = new THREE.CircleGeometry(1, 24); disc.rotateX(-Math.PI / 2);
  const poolMat = new THREE.MeshStandardMaterial({ color: 0x400606, roughness: 0.22, metalness: 0, transparent: true, opacity: 0.92, depthWrite: false,
    alphaMap: blotMask(3), polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const P = 160;
  const pools = new THREE.InstancedMesh(disc, poolMat, P); pools.count = 0; pools.frustumCulled = false; pools.renderOrder = 1; group.add(pools);
  const splatMat = new THREE.MeshStandardMaterial({ color: 0x3a0505, roughness: 0.5, metalness: 0, transparent: true, opacity: 0.85, depthWrite: false,
    alphaMap: blotMask(7), polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  const S = 500;
  const splats = new THREE.InstancedMesh(disc, splatMat, S); splats.count = 0; splats.frustumCulled = false; splats.renderOrder = 1; group.add(splats);
  let sHead = 0, sCount = 0;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), v = new THREE.Vector3();
  function splat(x, y, z, r) {
    m4.compose(v.set(x, y + 0.02, z), q.setFromAxisAngle(UP, Math.random() * 6.28), s.set(r * (0.7 + Math.random() * 0.6), 1, r));
    splats.setMatrixAt(sHead, m4); sHead = (sHead + 1) % S; sCount = Math.min(S, sCount + 1);
    splats.count = sCount; splats.instanceMatrix.needsUpdate = true;
  }

  // at — откуда, dir — куда летит (от удара), n — сколько, ground — высота земли под ним
  function emit(at, dir, n = 16, ground = at.y - 1.3) {
    if (!BLOOD_ON) return;
    for (let k = 0; k < n * 2; k++) {
      const i = head; head = (head + 1) % N;
      const mist = k >= n;                                            // вторая половина — морось
      pos[i * 3] = at.x + (Math.random() - 0.5) * 0.08; pos[i * 3 + 1] = at.y + (Math.random() - 0.5) * 0.15; pos[i * 3 + 2] = at.z + (Math.random() - 0.5) * 0.08;
      const sp = mist ? 0.6 + Math.random() * 1.2 : 1.4 + Math.random() * 2.6;
      vel[i * 3] = dir.x * sp + (Math.random() - 0.5) * 1.6; vel[i * 3 + 1] = (mist ? 0.2 : 0.5) + Math.random() * 1.9; vel[i * 3 + 2] = dir.z * sp + (Math.random() - 0.5) * 1.6;
      life[i] = 0; max[i] = mist ? 0.25 + Math.random() * 0.25 : 1.4; size[i] = mist ? 0.012 + Math.random() * 0.015 : 0.03 + Math.random() * 0.05;
      floor[i] = mist ? -1e9 : ground;                                // крупная капля, упав, оставляет пятно
    }
  }

  // ---- раны: пятно с подтёками на теле, прикреплено к кости
  const woundMats = [0, 1, 2, 3].map((k) => new THREE.MeshStandardMaterial({ color: 0x700909, roughness: 0.3, metalness: 0, transparent: true, depthWrite: false,
    alphaMap: blotMask(11 + k * 5, 3 + k), polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, side: THREE.DoubleSide }));
  const plane = new THREE.PlaneGeometry(1, 1.4); plane.translate(0, -0.25, 0);    // подтёки уходят вниз, ниже точки удара
  const wounds = [];                                                  // { mesh, born, size, grow, s0 }
  function wound(bone, at, normal, size, t, grow = true) {
    if (!BLOOD_ON || !bone) return;
    const mesh = new THREE.Mesh(plane, woundMats[wounds.length % woundMats.length]);
    mesh.position.copy(at); mesh.up.set(0, 1, 0); mesh.lookAt(v.copy(at).add(normal));     // лицом наружу, «верх» пятна — вверх по миру
    mesh.scale.setScalar(1); mesh.renderOrder = 2; mesh.frustumCulled = false;
    group.add(mesh); bone.attach(mesh);                               // теперь движется вместе с костью
    const s0 = mesh.scale.x;                                          // масштаб кости (модель уменьшена) — учитываем
    mesh.scale.setScalar(s0 * (grow ? 0.001 : size));
    wounds.push({ mesh, born: t, size, grow, s0 });
    if (wounds.length > 220) { const w = wounds.shift(); w.mesh.removeFromParent(); }
  }
  function clearWounds() { for (const w of wounds) w.mesh.removeFromParent(); wounds.length = 0; }

  // pools: [{x, y, z, age, sx, rot, big}] — по одному на павшего
  function update(dt, pixelRatio, poolList, t) {
    mat.uniforms.uPx.value = pixelRatio;
    if (dt > 0) for (let i = 0; i < N; i++) {
      if (size[i] <= 0) continue;
      life[i] += dt;
      vel[i * 3 + 1] -= 9.8 * dt;
      pos[i * 3] += vel[i * 3] * dt; pos[i * 3 + 1] += vel[i * 3 + 1] * dt; pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
      if (pos[i * 3 + 1] <= floor[i]) { splat(pos[i * 3], floor[i], pos[i * 3 + 2], 0.025 + size[i] * 1.2); size[i] = 0; continue; }
      if (life[i] > max[i] || pos[i * 3 + 1] < -50) size[i] = 0;
    }
    geo.attributes.position.needsUpdate = true; geo.attributes.size.needsUpdate = true;
    // раны проступают за ~1,5 с
    for (const w of wounds) if (w.grow) {
      const k = Math.min(1, Math.max(0, (t - w.born) / 1.5));
      w.mesh.scale.setScalar(w.s0 * Math.max(0.001, w.size * Math.sqrt(k)));
      if (k >= 1) w.grow = false;
    }
    let c = 0;
    if (BLOOD_ON) for (const p of poolList) {
      if (c >= P - 3) break;
      // лужа растекается медленно (8 с), под павшим — крупнее; рядом — пара мелких натёков
      const k = Math.min(1, p.age / 8) ** 0.55;
      const r = 0.1 + 0.62 * k * (p.big || 1);
      m4.compose(v.set(p.x, p.y + 0.02, p.z), q.setFromAxisAngle(UP, (p.rot ?? p.x * 7.3 + p.z * 3.1) % 6.283), s.set(r * (p.sx || 1), 1, r));
      pools.setMatrixAt(c++, m4);
      for (let j = 0; j < 2; j++) {
        const a = (p.rot || 0) * (j + 1.7), rr = r * (0.9 + j * 0.25);
        m4.compose(v.set(p.x + Math.cos(a) * rr, p.y + 0.021, p.z + Math.sin(a) * rr), q.setFromAxisAngle(UP, a), s.set(r * 0.22, 1, r * 0.16));
        pools.setMatrixAt(c++, m4);
      }
    }
    pools.count = c; pools.instanceMatrix.needsUpdate = true;
  }
  function clearSplats() { sCount = 0; sHead = 0; splats.count = 0; }
  return { emit, update, wound, clearWounds, clearSplats };
}
