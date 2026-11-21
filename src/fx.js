// Эффекты: дым, огонь, пыль, флаги и свет костров.
import { withLogDepth } from './logdepth.js';
import * as THREE from 'three';

class Particles {
  constructor(scene, max, { additive = false, world, soft = false }) {
    this.max = max; this.i = 0; this.world = world;
    this.pos = new Float32Array(max * 3); this.col = new Float32Array(max * 4); this.siz = new Float32Array(max);
    this.vel = new Float32Array(max * 3); this.age = new Float32Array(max).fill(99); this.life = new Float32Array(max).fill(1);
    this.s0 = new Float32Array(max); this.s1 = new Float32Array(max);
    this.c0 = new Float32Array(max * 3); this.c1 = new Float32Array(max * 3); this.a0 = new Float32Array(max);
    this.drag = new Float32Array(max); this.lift = new Float32Array(max); this.fin = new Float32Array(max).fill(0.125);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aColor', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.siz, 1).setUsage(THREE.DynamicDrawUsage));
    this.mat = withLogDepth(new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, fog: false,
      uniforms: { scale: { value: 500 } },
      vertexShader: `attribute vec4 aColor; attribute float aSize; uniform float scale; varying vec4 vC;
        void main(){ vC = aColor; vec4 mv = modelViewMatrix*vec4(position,1.); gl_PointSize = aSize*scale/max(-mv.z,0.1); gl_Position = projectionMatrix*mv; }`,
      fragmentShader: soft
        // дым: мягкий «гауссов» край — круг с чётким краем вдали читался отдельной точкой
        ? `varying vec4 vC; void main(){ float d = length(gl_PointCoord-0.5); float a = exp(-d*d*14.0) * smoothstep(0.5, 0.35, d); gl_FragColor = vec4(vC.rgb, vC.a*a); }`
        : `varying vec4 vC; void main(){ float d = length(gl_PointCoord-0.5); float a = smoothstep(0.5, 0.05, d); gl_FragColor = vec4(vC.rgb, vC.a*a); }`,
    }));
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    scene.add(this.points);
    this.geo = g;
  }

  emit(x, y, z, o) {
    const i = this.i; this.i = (this.i + 1) % this.max;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = o.vx || 0; this.vel[i * 3 + 1] = o.vy || 0; this.vel[i * 3 + 2] = o.vz || 0;
    this.age[i] = 0; this.life[i] = o.life; this.s0[i] = o.s0; this.s1[i] = o.s1; this.a0[i] = o.a;
    this.drag[i] = o.drag ?? 0; this.lift[i] = o.lift ?? 0; this.fin[i] = o.fadeIn ?? 0.125;
    this.c0.set(o.c0, i * 3); this.c1.set(o.c1, i * 3);
  }

  update(dt, wind) {
    for (let i = 0; i < this.max; i++) {
      let a = this.age[i];
      if (a > this.life[i]) { this.col[i * 4 + 3] = 0; continue; }
      a += dt; this.age[i] = a;
      const k = a / this.life[i];
      const dr = Math.max(0, 1 - this.drag[i] * dt);
      this.vel[i * 3] = this.vel[i * 3] * dr + wind[0] * dt * 0.6;
      this.vel[i * 3 + 1] = this.vel[i * 3 + 1] * dr + this.lift[i] * dt;
      this.vel[i * 3 + 2] = this.vel[i * 3 + 2] * dr + wind[2] * dt * 0.6;
      this.pos[i * 3] += this.vel[i * 3] * dt; this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt; this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      this.siz[i] = this.s0[i] + (this.s1[i] - this.s0[i]) * k;
      for (let c = 0; c < 3; c++) this.col[i * 4 + c] = this.c0[i * 3 + c] + (this.c1[i * 3 + c] - this.c0[i * 3 + c]) * k;
      const fi = Math.min(1, k / this.fin[i]); this.col[i * 4 + 3] = this.a0[i] * fi * fi * (3 - 2 * fi) * (1 - k) * (1 - k * 0.2);
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.aColor.needsUpdate = true;
    this.geo.attributes.aSize.needsUpdate = true;
  }

  clear() { this.age.fill(99); this.col.fill(0); this.geo.attributes.aColor.needsUpdate = true; }
}

const rgb = (h) => [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255];

export function createFX(scene, renderer) {
  const smoke = new Particles(scene, 5000, { additive: false, soft: true });
  const fire = new Particles(scene, 2500, { additive: true });
  const dust = new Particles(scene, 4500, { additive: false });
  const wind = [1.4, 0, 0.5];
  const emitters = [];
  const flags = [];
  const lights = [];
  for (let i = 0; i < 8; i++) {
    const l = new THREE.PointLight(0xff9a40, 0, 22, 1.6);
    scene.add(l); lights.push(l);
  }
  let flickerT = 0;

  const fireCols = { c0: rgb(0xffd060), c1: rgb(0xd0300a) };
  const smokeGrey = { c0: rgb(0x6d6a66), c1: rgb(0x2f2d2b) };
  const smokeLight = { c0: rgb(0xb7b1a6), c1: rgb(0x8c867c) };

  function setEmitters(list) { emitters.length = 0; for (const e of list || []) emitters.push({ ...e, acc: 0 }); }

  function setFlags(list) {
    for (const f of flags) { scene.remove(f.mesh); f.mesh.geometry.dispose(); }
    flags.length = 0;
    for (const s of list || []) {
      const [w, h] = s.size || [1.6, 1];
      const g = new THREE.PlaneGeometry(w, h, 12, 6);
      g.translate(w / 2, 0, 0);
      const m = new THREE.MeshStandardMaterial({ color: s.color, roughness: 0.9, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(g, m);
      mesh.position.set(...s.at);
      mesh.rotation.y = s.rotY || 0;
      mesh.castShadow = true;
      scene.add(mesh);
      flags.push({ mesh, base: g.attributes.position.array.slice(), w, phase: Math.random() * 6 });
    }
  }

  function emitFire(e, n) {
    const [x, y, z] = e.at;
    for (let k = 0; k < n; k++) {
      const r = (e.r ?? 0.35);
      fire.emit(x + (Math.random() - 0.5) * r, y, z + (Math.random() - 0.5) * r, {
        vx: (Math.random() - 0.5) * 0.4, vy: 1.2 + Math.random() * 1.2, vz: (Math.random() - 0.5) * 0.4,
        life: 0.45 + Math.random() * 0.45, s0: (e.size ?? 0.7) * 0.55, s1: (e.size ?? 0.7) * 0.12, a: 0.5, ...fireCols, lift: 1.2,
      });
    }
  }
  function emitSmoke(e, n) {
    const [x, y, z] = e.at;
    const pal = e.light ? smokeLight : smokeGrey;
    for (let k = 0; k < n; k++) {
      smoke.emit(x + (Math.random() - 0.5) * 0.6, y, z + (Math.random() - 0.5) * 0.6, {
        vx: (Math.random() - 0.5) * 0.5, vy: (e.rise ?? 1.6) + Math.random() * 0.8, vz: (Math.random() - 0.5) * 0.5,
        life: e.life ?? (4 + Math.random() * 3), s0: (e.size ?? 1.0) * 1.6, s1: (e.size ?? 1.0) * (e.grow ?? 5), a: (e.alpha ?? 0.4) * 1.15, ...pal, drag: 0.15,
        fadeIn: 0.35,   // молодой дым проявляется медленно, пока разрастается: иначе мелкие частицы читались цепочкой точек
      });
    }
  }

  function update(dt, t, cameraPos, movers, tState) {
    smoke.mat.uniforms.scale.value = fire.mat.uniforms.scale.value = dust.mat.uniforms.scale.value = renderer.domElement.height * 0.6;
    flickerT += dt;
    // эмиттеры по времени
    const active = [];
    for (const e of emitters) {
      if (t < e.t0 || t > e.t1) continue;
      const fade = Math.min(1, (t - e.t0) / 3, (e.t1 - t) / 3);
      if (e.kind === 'fire' || e.kind === 'camp') {
        e.acc += dt * 22 * fade;
        let n = Math.floor(e.acc); e.acc -= n; emitFire(e, n);
        e.accS = (e.accS || 0) + dt * 5 * fade; n = Math.floor(e.accS); e.accS -= n; emitSmoke({ ...e, size: 0.5, grow: 4, alpha: 0.18, light: true, rise: 1.6 }, n);
        active.push(e);
      } else if (e.kind === 'smoke') {
        e.acc += dt * (e.rate ?? 16) * fade; const n = Math.floor(e.acc); e.acc -= n; emitSmoke(e, n);
      }
    }
    // пыль от идущих
    for (const m of movers) {
      if (Math.random() < dt * m.rate) {
        dust.emit(m.x, (m.y || 0) + 0.15, m.z, {
          vx: (Math.random() - 0.5) * 0.8 - m.dx * 0.1, vy: 0.3 + Math.random() * 0.5, vz: (Math.random() - 0.5) * 0.8 - m.dz * 0.1,
          life: 1.4 + Math.random() * 1.4, s0: 0.7, s1: 2.8, a: 0.2, c0: rgb(0xc8b184), c1: rgb(0xb59d70), drag: 0.8,
        });
      }
    }
    smoke.update(dt, wind); fire.update(dt, wind); dust.update(dt, wind);

    // свет костров: ближайшие к камере
    active.sort((a, b) => cameraPos.distanceToSquared(new THREE.Vector3(...a.at)) - cameraPos.distanceToSquared(new THREE.Vector3(...b.at)));
    lights.forEach((l, i) => {
      const e = active[i];
      if (!e) { l.intensity = 0; return; }
      const fade = Math.min(1, (t - e.t0) / 3, (e.t1 - t) / 3);
      l.position.set(e.at[0], e.at[1] + 1.0, e.at[2]);
      const f = 0.8 + 0.25 * Math.sin(flickerT * 13 + i * 3) + 0.15 * Math.sin(flickerT * 31 + i);
      l.intensity = (e.power ?? 28) * f * fade * (0.35 + 0.65 * tState.night);
    });

    // флаги
    for (const f of flags) {
      const p = f.mesh.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const bx = f.base[i * 3], by = f.base[i * 3 + 1];
        const u = bx / f.w;
        p.setZ(i, Math.sin(flickerT * 4.2 - bx * 3.2 + f.phase) * 0.22 * u + Math.sin(flickerT * 2.1 - bx * 1.6) * 0.1 * u);
        p.setY(i, by - u * u * 0.08 * Math.sin(flickerT * 3 + f.phase));
      }
      p.needsUpdate = true;
      f.mesh.geometry.computeVertexNormals();
    }
  }

  function reset() { smoke.clear(); fire.clear(); dust.clear(); }
  // прогрев: имитируем несколько секунд до момента t, чтобы при перемотке сразу были дым и огонь
  function prewarm(t, cameraPos, tState, seconds = 9) {
    reset();
    const step = 0.12;
    for (let s = -seconds; s < 0; s += step) update(step, t + s, cameraPos, [], tState);
  }
  return { update, setEmitters, setFlags, reset, prewarm, wind };
}
