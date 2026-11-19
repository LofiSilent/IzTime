// Ночные огни города: свет в окнах, факелы у дверей и на улицах, жаровни у ворот.
// Где стоят огни, выгружает скрипт сборки города (otrar_meta.json → lights: [x, y, z, вид]).
// Настоящих источников света немного (их дорого считать): они каждый кадр переезжают к огням, ближайшим к камере.
// Остальные огни видны как пламя и мягкий ореол — издалека город мерцает огоньками.
import { withLogDepth } from './logdepth.js';
import * as THREE from 'three';

const POOL = 4;   // каждый источник считается в каждом пикселе — больше не нужно

export function createNightLights(parent, envRoot, lights = []) {
  const winMats = [], flames = [];
  envRoot.traverse((o) => {
    if (!o.isMesh) return;
    const m = o.material;
    if (m.name === 'glow_win') {
      m.emissive = new THREE.Color(0xff9a48); m.emissiveIntensity = 0; m.userData.glow = true; winMats.push(m);
    } else if (m.name === 'flame') {
      // пламя не освещается сценой, а светится само; тени не отбрасывает
      o.material = new THREE.MeshBasicMaterial({ color: 0xffb050, toneMapped: false });
      o.castShadow = false; o.receiveShadow = false; flames.push(o);
    }
  });

  // ореолы: точки с мягким пятном, размер в метрах (не в пикселях)
  const n = lights.length;
  const pos = new Float32Array(n * 3), seed = new Float32Array(n), big = new Float32Array(n);
  lights.forEach(([x, y, z, k], i) => { pos.set([x, y, z], i * 3); seed[i] = Math.random() * 100; big[i] = k === 'b' ? 1.8 : 1; });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
  g.setAttribute('big', new THREE.BufferAttribute(big, 1));
  const haloMat = withLogDepth(new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    uniforms: { uNight: { value: 0 }, uTime: { value: 0 }, uScale: { value: 600 } },
    vertexShader: `attribute float seed; attribute float big; uniform float uTime; uniform float uScale; varying float vF;
      void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vF = 0.82 + 0.18 * sin(uTime * 11.0 + seed) * sin(uTime * 7.3 + seed * 1.7);
        gl_PointSize = big * 2.4 * uScale / -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uNight; varying float vF;
      void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; float a = exp(-d * d * 5.0) * (1.0 - smoothstep(0.85, 1.0, d));
        gl_FragColor = vec4(vec3(1.0, 0.62, 0.28) * a * uNight * vF * 0.9, 1.0); }`,
  }));
  const halos = new THREE.Points(g, haloMat); halos.frustumCulled = false; halos.renderOrder = 5;
  parent.add(halos);

  const pool = [];
  for (let k = 0; k < POOL; k++) {
    const l = new THREE.PointLight(0xff9a50, 0, 11, 1.6); l.castShadow = false; parent.add(l); pool.push(l);
  }
  const order = new Int32Array(n), dist = new Float32Array(n);

  function update(night, cam, time, renderer) {
    const on = Math.max(0, Math.min(1, (night - 0.25) / 0.5));       // в сумерках огни разгораются
    for (const m of winMats) m.emissiveIntensity = 3.2 * on;
    for (const f of flames) {
      f.visible = on > 0.02;
      if (f.visible) f.scale.y = 0.85 + 0.25 * Math.sin(time * 13 + f.id) * Math.sin(time * 5.1 + f.id * 0.7);
    }
    haloMat.uniforms.uNight.value = on; haloMat.uniforms.uTime.value = time;
    if (renderer) haloMat.uniforms.uScale.value = renderer.domElement.height * 0.5;
    halos.visible = on > 0.02;
    if (on <= 0.02 || !n) { for (const l of pool) l.intensity = 0; return; }
    for (let i = 0; i < n; i++) {
      const dx = pos[i * 3] - cam.x, dy = pos[i * 3 + 1] - cam.y, dz = pos[i * 3 + 2] - cam.z;
      dist[i] = dx * dx + dy * dy + dz * dz; order[i] = i;
    }
    // частичная сортировка: нужны только POOL ближайших
    for (let k = 0; k < Math.min(POOL, n); k++) {
      let best = k;
      for (let i = k + 1; i < n; i++) if (dist[order[i]] < dist[order[best]]) best = i;
      const tmp = order[k]; order[k] = order[best]; order[best] = tmp;
    }
    pool.forEach((l, k) => {
      if (k >= n || dist[order[k]] > 70 * 70) { l.intensity = 0; return; }
      const i = order[k];
      l.position.set(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
      const flick = 0.85 + 0.15 * Math.sin(time * 12 + seed[i]) * Math.sin(time * 6.7 + seed[i] * 2.1);
      l.intensity = (big[i] > 1 ? 9 : 5) * on * flick;
    });
  }
  return { update };
}
