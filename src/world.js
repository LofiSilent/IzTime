// Мир: рендерер, пост-обработка, небо, звёзды, облака, свет и смена времени суток.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';

export const lerp = (a, b, k) => a + (b - a) * k;
const smooth = (k) => k * k * (3 - 2 * k);

export function createWorld(viewport) {
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  viewport.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, 0.3, 2800);

  // ---------- свет ----------
  const hemi = new THREE.HemisphereLight(0xcfe3ff, 0x6b5638, 0.9);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffe0b0, 3.0);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 1, far: 300 });
  sun.shadow.bias = -0.0003;
  sun.shadow.normalBias = 0.05;
  scene.add(sun);
  scene.add(sun.target);

  // ---------- небо ----------
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      top: { value: new THREE.Color(0x4f86c6) }, bottom: { value: new THREE.Color(0xf0d9b0) },
      sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunCol: { value: new THREE.Color(0xffd9a0) }, glow: { value: 0.5 },
    },
    vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform vec3 top; uniform vec3 bottom; uniform vec3 sunDir; uniform vec3 sunCol; uniform float glow; varying vec3 d;
      void main(){
        float h = clamp(d.y, -0.1, 1.0);
        vec3 c = mix(bottom, top, smoothstep(0.0, 0.55, h));
        float s = max(dot(normalize(d), normalize(sunDir)), 0.0);
        c += sunCol * (pow(s, 6.0) * 0.45 + pow(s, 64.0) * 0.9) * glow;
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1400, 32, 16), skyMat);
  sky.renderOrder = -10;
  sky.frustumCulled = false;
  scene.add(sky);

  // Звёзды. Раньше они стояли сферой радиусом 430 м вокруг начала координат, и при облёте было видно,
  // что это «купол»: камера к ним приближалась, они разъезжались. Теперь небо и звёзды «бесконечно далеко»:
  // сфера каждый кадр переезжает вместе с камерой (параллакса нет), звёзд больше, у них разная яркость,
  // цвет и мерцание, есть полоса Млечного Пути, а у горизонта они гаснут в дымке.
  const starPos = [], starSize = [], starCol = [], starPh = [];
  const tint = [[1, 1, 1], [0.8, 0.88, 1], [1, 0.92, 0.78], [1, 0.82, 0.7], [0.75, 0.82, 1]];
  const pushStar = (dx, dy, dz, big) => {
    const l = Math.hypot(dx, dy, dz) || 1;
    starPos.push((dx / l) * 1300, (dy / l) * 1300, (dz / l) * 1300);
    // распределение яркостей как у настоящего неба: много тусклых, мало ярких
    const m = Math.pow(Math.random(), 5);
    starSize.push(big ? 0.9 + m * 1.6 : 1.0 + m * 3.6);
    const c = tint[Math.floor(Math.random() * tint.length)];
    starCol.push(...c); starPh.push(Math.random() * 100);
  };
  for (let i = 0; i < 5200; i++) {
    const a = Math.random() * Math.PI * 2, y = Math.random() * 1.04 - 0.04;
    const r = Math.sqrt(1 - y * y);
    pushStar(Math.cos(a) * r, y, Math.sin(a) * r, false);
  }
  // Млечный Путь: густая полоса мелких звёзд по большому кругу, наклонённому к горизонту
  const mwN = new THREE.Vector3(0.35, 0.55, 0.76).normalize(), mwU = new THREE.Vector3(1, 0, 0).cross(mwN).normalize(), mwV = mwN.clone().cross(mwU);
  for (let i = 0; i < 6000; i++) {
    const a = Math.random() * Math.PI * 2, off = (Math.random() + Math.random() + Math.random() - 1.5) * 0.11;
    const d = mwU.clone().multiplyScalar(Math.cos(a)).addScaledVector(mwV, Math.sin(a)).addScaledVector(mwN, off);
    if (d.y < -0.03) continue;
    pushStar(d.x, d.y, d.z, true);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3));
  starGeo.setAttribute('size', new THREE.Float32BufferAttribute(starSize, 1));
  starGeo.setAttribute('color', new THREE.Float32BufferAttribute(starCol, 3));
  starGeo.setAttribute('phase', new THREE.Float32BufferAttribute(starPh, 1));
  const starMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending,
    uniforms: { uOpacity: { value: 0 }, uTime: { value: 0 }, uPx: { value: 1 } },
    vertexShader: `attribute float size; attribute float phase; attribute vec3 color; uniform float uTime; uniform float uPx;
      varying vec3 vCol; varying float vA;
      void main(){
        vec3 d = normalize(position);
        float tw = 0.75 + 0.25 * sin(uTime * (1.3 + fract(phase) * 2.2) + phase) * sin(uTime * 0.7 + phase * 3.1);
        vA = smoothstep(-0.02, 0.18, d.y) * tw;          // у горизонта звёзды тонут в дымке
        vCol = color;
        gl_PointSize = size * uPx;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `uniform float uOpacity; varying vec3 vCol; varying float vA;
      void main(){
        vec2 q = gl_PointCoord - 0.5; float r = length(q);
        float core = smoothstep(0.22, 0.0, r) + smoothstep(0.5, 0.0, r) * 0.25;
        gl_FragColor = vec4(vCol * core, core * vA * uOpacity);
      }`,
  });
  const stars = new THREE.Points(starGeo, starMat);
  stars.frustumCulled = false; stars.renderOrder = -9;
  scene.add(stars);
  // Луна (простой светящийся диск) — видна только ночью
  const moon = new THREE.Mesh(new THREE.CircleGeometry(16, 32), new THREE.MeshBasicMaterial({ color: 0xf4efe0, transparent: true, opacity: 0, fog: false, depthWrite: false }));
  moon.renderOrder = -8; moon.frustumCulled = false; scene.add(moon);
  const moonDir = new THREE.Vector3(-0.45, 0.42, -0.79).normalize();
  // небо, звёзды и луна «едут» с камерой: они бесконечно далеко
  const camW = new THREE.Vector3();
  sky.onBeforeRender = () => {
    camera.getWorldPosition(camW);
    sky.position.copy(camW); stars.position.copy(camW);
    moon.position.copy(camW).addScaledVector(moonDir, 1250); moon.lookAt(camW);
  };

  // облака: мягкие спрайты
  const cloudTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d'); const gr = g.createRadialGradient(64, 64, 4, 64, 64, 62);
    gr.addColorStop(0, 'rgba(255,255,255,0.95)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  })();
  const clouds = [];
  for (let i = 0; i < 26; i++) {
    const m = new THREE.SpriteMaterial({ map: cloudTex, transparent: true, depthWrite: false, fog: false, opacity: 0.55 });
    const s = new THREE.Sprite(m);
    const a = Math.random() * Math.PI * 2, d = 120 + Math.random() * 240;
    s.position.set(Math.cos(a) * d, 55 + Math.random() * 70, Math.sin(a) * d);
    const sc = 50 + Math.random() * 80; s.scale.set(sc * 1.8, sc * 0.55, 1);
    s.userData.speed = 0.4 + Math.random() * 0.8;
    clouds.push(s); scene.add(s);
  }

  // ---------- освещение от фотопанорамы неба (HDRI Poly Haven, CC0) ----------
  // Даёт мягкий отражённый свет и блики «как на улице»; яркость зависит от времени суток.
  const pmrem = new THREE.PMREMGenerator(renderer);
  new RGBELoader().load('/env/kloofendal_48d_partly_cloudy_puresky.hdr', (hdr) => {
    scene.environment = pmrem.fromEquirectangular(hdr).texture; hdr.dispose(); pmrem.dispose();
  });
  scene.environmentIntensity = 0.5;

  // ---------- пост-обработка ----------
  const size = new THREE.Vector2(1, 1);
  const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, camera));
  // затенение в углах, щелях и под предметами (ambient occlusion) — сцена перестаёт быть «плоской»
  const gtao = new GTAOPass(scene, camera, 1, 1);
  gtao.updateGtaoMaterial({ radius: 0.6, distanceExponent: 1.5, thickness: 1.2, scale: 1.0, samples: 12 });
  gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 12 });
  gtao.blendIntensity = 0.85;
  // спрайты (облака, огонь, дым) и точки (звёзды, пылинки) для затенения — плоские прямоугольники: на время расчёта прячем
  const gtaoRender = gtao.render.bind(gtao);
  gtao.render = (...a) => {
    const hidden = [];
    scene.traverseVisible((o) => { if (o.isSprite || o.isPoints || o === sky) hidden.push(o); });
    hidden.forEach((o) => { o.visible = false; });
    gtaoRender(...a);
    hidden.forEach((o) => { o.visible = true; });
  };
  composer.addPass(gtao);
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.35, 0.7, 0.88);
  composer.addPass(bloom);
  const grade = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, vig: { value: 0.32 }, tint: { value: new THREE.Color(1, 1, 1) }, sat: { value: 1.05 }, uTime: { value: 0 }, grain: { value: 0.035 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform sampler2D tDiffuse; uniform float vig; uniform vec3 tint; uniform float sat; uniform float uTime; uniform float grain; varying vec2 vUv;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233)) + uTime * 37.0) * 43758.5453); }
      void main(){
        vec4 c = texture2D(tDiffuse, vUv);
        float l = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
        c.rgb = mix(vec3(l), c.rgb, sat) * tint;
        vec2 q = vUv - 0.5; float v = 1.0 - vig * smoothstep(0.25, 0.95, length(q) * 1.25);
        c.rgb *= v;
        c.rgb += (hash(vUv * 731.0) - 0.5) * grain; // плёночное зерно
        gl_FragColor = vec4(c.rgb, c.a);
      }`,
  });
  composer.addPass(grade);
  composer.addPass(new OutputPass());

  function resize() {
    if (renderer.xr.isPresenting) return; // в шлеме размер кадра задаёт устройство
    const w = viewport.clientWidth, h = viewport.clientHeight;
    renderer.setSize(w, h, false);
    composer.setSize(w, h);
    bloom.resolution.set(w, h);
    gtao.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    size.set(w, h);
  }
  window.addEventListener('resize', resize);

  // ---------- время суток ----------
  const C = (h) => new THREE.Color(h);
  const tmpA = new THREE.Color(), tmpB = new THREE.Color();
  let fog = new THREE.Fog(0xdcc9a0, 90, 300);
  scene.fog = fog;
  const state = { night: 0, fireBoost: 0 };

  function sampleKeys(keys, t) {
    if (!keys.length) return null;
    if (t <= keys[0].t) return [keys[0], keys[0], 0];
    for (let i = 1; i < keys.length; i++) {
      if (t <= keys[i].t) return [keys[i - 1], keys[i], smooth((t - keys[i - 1].t) / (keys[i].t - keys[i - 1].t))];
    }
    const l = keys[keys.length - 1];
    return [l, l, 0];
  }

  function setTimeOfDay(keys, t, center = [0, 0, 8]) {
    const s = sampleKeys(keys, t);
    if (!s) return;
    const [a, b, k] = s;
    const L = (f) => lerp(a[f], b[f], k);
    const mixc = (f, out) => out.copy(tmpA.set(a[f])).lerp(tmpB.set(b[f]), k);
    const az = THREE.MathUtils.degToRad(L('az')), el = THREE.MathUtils.degToRad(L('el'));
    const dir = new THREE.Vector3(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az));
    sun.position.set(center[0] + dir.x * 150, center[1] + dir.y * 150, center[2] + dir.z * 150);
    sun.target.position.set(center[0], center[1], center[2]);
    sun.color.copy(tmpA.set(a.sun)).lerp(tmpB.set(b.sun), k);
    sun.intensity = L('sunI');
    hemi.color.copy(tmpA.set(a.hemiSky)).lerp(tmpB.set(b.hemiSky), k);
    hemi.groundColor.copy(tmpA.set(a.hemiGround)).lerp(tmpB.set(b.hemiGround), k);
    hemi.intensity = L('hemiI');
    fog.color.copy(tmpA.set(a.fog)).lerp(tmpB.set(b.fog), k);
    fog.near = L('fogNear'); fog.far = L('fogFar');
    skyMat.uniforms.top.value.copy(tmpA.set(a.skyTop)).lerp(tmpB.set(b.skyTop), k);
    skyMat.uniforms.bottom.value.copy(tmpA.set(a.skyBottom)).lerp(tmpB.set(b.skyBottom), k);
    skyMat.uniforms.sunDir.value.copy(dir);
    skyMat.uniforms.sunCol.value.copy(sun.color);
    skyMat.uniforms.glow.value = L('glow');
    renderer.toneMappingExposure = L('exposure');
    state.night = L('night');
    scene.environmentIntensity = 0.55 * (1 - state.night * 0.85);
    hemi.intensity *= 0.75; // часть рассеянного света теперь даёт панорама неба
    starMat.uniforms.uOpacity.value = Math.max(0, (state.night - 0.35) / 0.65);
    moon.material.opacity = Math.max(0, (state.night - 0.4) / 0.6) * 0.95;
    grade.uniforms.tint.value.copy(tmpA.set(a.grade ?? 0xffffff)).lerp(tmpB.set(b.grade ?? 0xffffff), k);
    bloom.strength = 0.28 + state.night * 0.5;
    // зерно ночью почти убираем: на тёмном небе оно рябит и «пачкает» звёзды
    grade.uniforms.grain.value = 0.03 * (1 - state.night * 0.8);
    const cc = C(0xffffff).lerp(skyMat.uniforms.bottom.value, 0.55 + 0.3 * state.night).multiplyScalar(1 - state.night * 0.7);
    for (const c of clouds) c.material.color.copy(cc);
  }

  function updateClouds(dt) {
    // облака видны снизу; если камера поднялась к ним или выше — они тают (сверху «пятна» на городе выглядят плохо)
    camera.getWorldPosition(camW);
    const up = 1 - Math.min(1, Math.max(0, (camW.y - 30) / 25));
    for (const c of clouds) c.material.opacity = 0.55 * up;
    grade.uniforms.uTime.value = (grade.uniforms.uTime.value + dt) % 100;
    starMat.uniforms.uTime.value += dt;
    starMat.uniforms.uPx.value = renderer.getPixelRatio() * (renderer.xr.isPresenting ? 1.4 : 1);
    for (const c of clouds) {
      c.position.x += c.userData.speed * dt;
      if (c.position.x > 380) c.position.x = -380;
    }
  }

  // лёгкий режим для шлема: без теней от солнца
  const setLite = (on) => { sun.castShadow = !on; renderer.shadowMap.needsUpdate = true; };
  // ПК послабее и шлем: без затенения в углах
  const setAO = (on) => { gtao.enabled = on; };
  return { setAO, setLite, renderer, scene, camera, composer, sun, hemi, resize, setTimeOfDay, updateClouds, state, size };
}
