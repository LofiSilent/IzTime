// Кровь — умеренно, без увечий: брызги при попадании и тёмные пятна на земле под павшими.
// Брызги — короткие частицы с тяжестью; пятна — функция времени (растут после гибели), поэтому верны и после перемотки.
// Отключается адресом с ?blood=0.
import * as THREE from 'three';
import { withLogDepth } from './logdepth.js';

const UP = new THREE.Vector3(0, 1, 0);
export const BLOOD_ON = !/[?&]blood=0/.test(location.search);

// маска пятна: неровный край (кровь растекается по щелям), к краю бледнеет — без ровного «диска»
function poolMask() {
  const n = 128, c = document.createElement('canvas'); c.width = c.height = n;
  const g = c.getContext('2d'), img = g.createImageData(n, n);
  const lobes = Array.from({ length: 7 }, (_, k) => [k * 0.9 + Math.random(), 0.06 + Math.random() * 0.1, 1 + Math.floor(Math.random() * 4)]);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const dx = x / n * 2 - 1, dy = y / n * 2 - 1, r = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
    let R = 0.72; for (const [ph, amp, f] of lobes) R += amp * Math.sin(a * f + ph);
    const v = Math.max(0, Math.min(1, (R - r) / 0.12)) * (0.75 + 0.25 * Math.min(1, (R - r) * 4));
    const i = (y * n + x) * 4; img.data[i] = img.data[i + 1] = img.data[i + 2] = v * 255; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; return t;
}

export function createBlood(group) {
  const N = 400;
  const pos = new Float32Array(N * 3), vel = new Float32Array(N * 3), life = new Float32Array(N), max = new Float32Array(N), size = new Float32Array(N);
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
        gl_FragColor = vec4(vec3(0.32, 0.02, 0.02) * (1.0 - r * 0.6), vA * smoothstep(0.5, 0.2, r) * 0.95); }`,
  }));
  const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; pts.renderOrder = 3; group.add(pts);
  let head = 0;

  // пятна на земле: плоские диски из общего набора
  const P = 120;
  const disc = new THREE.CircleGeometry(1, 20); disc.rotateX(-Math.PI / 2);
  const pmat = new THREE.MeshStandardMaterial({ color: 0x2a0404, roughness: 0.7, metalness: 0, transparent: true, opacity: 0.9, depthWrite: false,
    alphaMap: poolMask(), polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const pools = new THREE.InstancedMesh(disc, pmat, P); pools.count = 0; pools.frustumCulled = false; pools.renderOrder = 1; group.add(pools);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), v = new THREE.Vector3();

  function emit(at, dir, n = 16) {
    if (!BLOOD_ON) return;
    for (let k = 0; k < n; k++) {
      const i = head; head = (head + 1) % N;
      pos[i * 3] = at.x; pos[i * 3 + 1] = at.y; pos[i * 3 + 2] = at.z;
      const sp = 1.2 + Math.random() * 2.2;
      vel[i * 3] = dir.x * sp + (Math.random() - 0.5) * 1.4; vel[i * 3 + 1] = 0.6 + Math.random() * 1.8; vel[i * 3 + 2] = dir.z * sp + (Math.random() - 0.5) * 1.4;
      life[i] = 0; max[i] = 0.45 + Math.random() * 0.4; size[i] = 0.02 + Math.random() * 0.035;
    }
  }
  // pools: [{x, y, z, age}] — по одному на павшего; размер растёт первые 3 с
  function update(dt, pixelRatio, poolList) {
    mat.uniforms.uPx.value = pixelRatio;
    if (dt > 0) for (let i = 0; i < N; i++) {
      if (size[i] <= 0) continue;
      life[i] += dt;
      if (life[i] > max[i] || pos[i * 3 + 1] < -50) { size[i] = 0; continue; }
      vel[i * 3 + 1] -= 9.8 * dt;
      pos[i * 3] += vel[i * 3] * dt; pos[i * 3 + 1] += vel[i * 3 + 1] * dt; pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
    }
    geo.attributes.position.needsUpdate = true; geo.attributes.size.needsUpdate = true;
    let c = 0;
    if (BLOOD_ON) for (const p of poolList) {
      if (c >= P) break;
      const r = 0.12 + 0.5 * Math.min(1, p.age / 3) ** 0.6;
      m4.compose(v.set(p.x, p.y + 0.02, p.z), q.setFromAxisAngle(UP, (p.rot ?? p.x * 7.3 + p.z * 3.1) % 6.283), s.set(r * (p.sx || 1), 1, r));   // у каждого пятна свой поворот — края не повторяются
      pools.setMatrixAt(c++, m4);
    }
    pools.count = c; pools.instanceMatrix.needsUpdate = true;
  }
  return { emit, update };
}
