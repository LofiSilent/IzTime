import * as THREE from 'three';
import { createWorld } from './world.js';
import { createFX } from './fx.js';
import { buildCast, loadGLB, loadProgress, storyAssets, castQuality } from './cast.js';
import { createVRHud } from './vrhud.js';
import { Director } from './director.js';
import { createNature } from './nature.js';
import { createAmbience } from './ambience.js';
import { sfx } from './sfx.js';
import { createVolleys } from './volley.js';
import { createLadders } from './assault.js';
import { createSite, buildTerrain } from './terrain.js';
import { createOasis, plantCityTrees } from './oasis.js';
import { splitTiles } from './tiles.js';
import { chunkCity } from './chunks.js';
// обожжённая неглазурованная глина (хумы Отрара — красно-бурые), солома, мешковина, дыни
const RECOLOR = { terracotta: 0x9a5c3c, pot: 0x9a5c3c, sheaf: 0xb08f4a, sackcloth: 0x9f8960, melon: 0xbfa95a };
import { createChatter } from './chatter.js';
import { createWorksites } from './worksite.js';
import { applyPBR } from './pbr.js';
import { createNightLights } from './nightlights.js';
import { mountDebugPanel } from './debugpanel.js';
import { playIn, stopIn, hasGesture } from './audiopool.js';
import { createChecks } from './checks.js';
import { createFind } from './find.js';
import { createVRInput } from './vrinput.js';
import { createQuizGame, createQuizDOM, createQuizVR } from './quiz.js';
import { createSiege, HITS } from './siege.js';
import { stories } from './stories.js';
import { LANGS, tr, getLang, setLang, onLang, applyStatic, storyText, STORY_I18N, getTheme, setTheme } from './i18n.js';

const $ = (id) => document.getElementById(id);
const viewport = $('viewport');
const markersEl = $('markers');
const card = $('card');

const world = createWorld(viewport);
const { scene, camera, renderer, composer } = world;
const fx = createFX(scene, renderer);
const ambience = createAmbience();
let drumT = 0;   // отсчёт до следующего удара боевого барабана
['pointerdown', 'keydown'].forEach((ev) => window.addEventListener(ev, () => { ambience.start(); sfx.start(); }, { passive: true }));

const camWorld = new THREE.Vector3();
// камера живёт внутри «оснастки»: в обычном режиме она стоит в нуле, в VR переносит зрителя в точку съёмки
const rig = new THREE.Group(); scene.add(rig); rig.add(camera);
const inVR = () => renderer.xr.isPresenting;
const vrHud = createVRHud(scene);
// ---------- состояние ----------
let current = null; // { story, group, cast, director, markers }
let t = 0;
let playing = true;
let speed = 1;
let camMode = 'director'; // 'director' | 'free' (прогулка/полёт) | 'orbit' (облёт для ролика) | 'manual'
let lastChapter = -1;
let bannerTimer = 0;
let clockTime = 0;
const manual = { pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: 30 };
const orbit = { theta: 0, phi: 0.4, radius: 40, target: new THREE.Vector3() };

const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

function resize() { world.resize(); }
resize();

// ---------- камера ----------
function setCamUI() {
  const b = $('cam-btn'); const k = camMode === 'director' ? 'camDirector' : 'camFree';
  b.title = tr(k); b.setAttribute('aria-label', tr(k)); b.classList.toggle('on', camMode !== 'director');
}
// ---------- свободная камера: «прогулка» и «полёт» ----------
// Вне VR камера всегда летает: у земли скорость как у пешехода, с высотой растёт.
// ПК: мышь (зажать и вести) — осмотреться, WASD или стрелки — лететь, Shift — быстрее, E/Q — вверх/вниз,
// колесо — вперёд/назад. Телефон: джойстик слева, вести пальцем по сцене — осмотреться.
// VR: левый стик — идти, правый — поворот рывком, держать боковую кнопку — бегом.
const fp = { pos: new THREE.Vector3(), yaw: 0, pitch: 0, fly: false, vy: 0 };
const EYE = 1.65;
const keys = new Set();
const joy = { x: 0, y: 0, up: 0 };
function enterFree() {
  fp.pos.copy(camera.position);
  const d = new THREE.Vector3(); camera.getWorldDirection(d);
  fp.yaw = Math.atan2(-d.x, -d.z); fp.pitch = Math.asin(THREE.MathUtils.clamp(d.y, -0.99, 0.99));
  const g = current.story.groundAt ? current.story.groundAt(fp.pos.x, fp.pos.z) : 0;
  fp.fly = true;
  setWalkUI();
}
function setWalkUI() {
  $('joy')?.classList.toggle('hidden', camMode !== 'free' || !matchMedia('(pointer: coarse)').matches);
  $('fly-pad')?.classList.toggle('hidden', camMode !== 'free' || !fp.fly || !matchMedia('(pointer: coarse)').matches);
}
function setCamMode(m) {
  if (camMode !== m && m === 'free') toast(tr(matchMedia('(pointer: coarse)').matches ? 'hintFreeTouch' : 'hintFree'), { ms: 5200, once: 'free-keys' });
  if (camMode !== m && m === 'director') toast(tr('hintDirector'), { ms: 1800 });
  const was = camMode;
  camMode = m;
  if (m === 'free' && was !== 'free') enterFree();
  setCamUI(); setWalkUI();
}
$('cam-btn').addEventListener('click', () => current && setCamMode(camMode === 'director' ? 'free' : 'director'));

let vrShot = -2, vrSnap = false;
let drag = null;
renderer.domElement.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, moved: false, id: e.pointerId }; });
window.addEventListener('pointerup', (e) => {
  // щелчок без перетаскивания в игре «Найди в сцене» — попытка указать место
  if (drag?.id === e.pointerId && !drag.moved && findGame?.active && e.target === renderer.domElement) findGame.click(e.clientX, e.clientY, renderer.domElement.getBoundingClientRect());
  if (drag?.id === e.pointerId) drag = null;
});
window.addEventListener('pointermove', (e) => {
  if (!drag || !current || drag.id !== e.pointerId) return;
  if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 5) return;
  if (camMode !== 'free') setCamMode('free');
  drag.moved = true;
  const k = e.pointerType === 'touch' ? 0.005 : 0.0035;
  fp.yaw -= (e.clientX - drag.x) * k;
  fp.pitch = THREE.MathUtils.clamp(fp.pitch - (e.clientY - drag.y) * k, -1.45, 1.45);
  drag.x = e.clientX; drag.y = e.clientY;
});
renderer.domElement.addEventListener('wheel', (e) => {
  e.preventDefault();
  if (!current) return;
  if (camMode !== 'free') setCamMode('free');
  const f = new THREE.Vector3(); camera.getWorldDirection(f);
  if (!fp.fly) { f.y = 0; f.normalize(); }
  moveFree(f.multiplyScalar(-e.deltaY * (fp.fly ? 0.012 + 0.038 * lowK() : 0.012)));
}, { passive: false });
const MOVE_KEYS = { KeyW: 1, KeyA: 1, KeyS: 1, KeyD: 1, ArrowUp: 1, ArrowDown: 1, KeyE: 1, KeyQ: 1, ShiftLeft: 1, ShiftRight: 1 };
window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('blur', () => keys.clear());

// перемещение с учётом препятствий и земли
function moveFree(delta) {
  const st = current.story;
  fp.pos.add(delta);
  const g = st.groundAt ? st.groundAt(fp.pos.x, fp.pos.z) : 0;
  if (st.site && fp.pos.y - g < EYE + 4) {
    const q = st.site.push(fp.pos.x, fp.pos.z, fp.pos.y - EYE, 0.35);
    fp.pos.x = q[0]; fp.pos.z = q[1];
  }
  const g2 = st.groundAt ? st.groundAt(fp.pos.x, fp.pos.z) : 0;
  if (!fp.fly) fp.pos.y = g2 + EYE;
  else fp.pos.y = Math.max(g2 + 0.6, Math.min(600, fp.pos.y));
  // не уходим за край мира
  const r = Math.hypot(fp.pos.x, fp.pos.z + 190); if (r > 1900) { fp.pos.x *= 1900 / r; fp.pos.z = -190 + (fp.pos.z + 190) * (1900 / r); }
}
const _f = new THREE.Vector3(), _r = new THREE.Vector3(), _mv = new THREE.Vector3();
// 0 у самой земли … 1 на высоте ~25 м: внизу летим медленно, как идём, сверху — быстро
function lowK() {
  const g = current?.story.groundAt ? current.story.groundAt(fp.pos.x, fp.pos.z) : 0;
  return THREE.MathUtils.clamp((fp.pos.y - g - 2.5) / 25, 0, 1);
}
function updateFree(dt) {
  if (camMode !== 'free' || !current) return;
  const run = keys.has('ShiftLeft') || keys.has('ShiftRight');
  let fx = 0, fz = 0, fy = 0;
  if (keys.has('KeyW') || keys.has('ArrowUp')) fz += 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) fz -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) fx += 1;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) fx -= 1;
  if (keys.has('KeyE')) fy += 1;
  if (keys.has('KeyQ')) fy -= 1;
  fx += joy.x; fz += joy.y; fy += joy.up;
  if (fy && !fp.fly) { fp.fly = true; setWalkUI(); }
  if (!fx && !fz && !fy) { if (!fp.fly) moveFree(_mv.set(0, 0, 0)); return; }
  const sp = (fp.fly ? 3.6 + 10.4 * lowK() : 3.6) * (run ? 3 : 1);
  _f.set(-Math.sin(fp.yaw), 0, -Math.cos(fp.yaw));
  _r.set(Math.cos(fp.yaw), 0, -Math.sin(fp.yaw));
  if (fp.fly) _f.set(-Math.sin(fp.yaw) * Math.cos(fp.pitch), Math.sin(fp.pitch), -Math.cos(fp.yaw) * Math.cos(fp.pitch));
  _mv.set(0, 0, 0).addScaledVector(_f, fz).addScaledVector(_r, fx);
  if (_mv.lengthSq() > 1) _mv.normalize();
  _mv.multiplyScalar(sp * dt); _mv.y += fy * sp * 0.7 * dt;
  moveFree(_mv);
}

// джойстик на сенсорных экранах
(function setupJoystick() {
  const pad = $('joy'); if (!pad) return;
  const knob = pad.querySelector('i'); let id = null, cx = 0, cy = 0;
  pad.addEventListener('pointerdown', (e) => { e.stopPropagation(); id = e.pointerId; pad.setPointerCapture(id); const r = pad.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2; mv(e); });
  const mv = (e) => {
    if (e.pointerId !== id) return;
    let dx = e.clientX - cx, dy = e.clientY - cy; const R = 46, d = Math.hypot(dx, dy); if (d > R) { dx *= R / d; dy *= R / d; }
    knob.style.transform = `translate(${dx}px, ${dy}px)`; joy.x = dx / R; joy.y = -dy / R;
  };
  pad.addEventListener('pointermove', mv);
  const end = (e) => { if (e.pointerId !== id) return; id = null; joy.x = joy.y = 0; knob.style.transform = ''; };
  pad.addEventListener('pointerup', end); pad.addEventListener('pointercancel', end);
  for (const [sel, v] of [['#fly-up', 1], ['#fly-down', -1]]) {
    const b = document.querySelector(sel); if (!b) continue;
    b.addEventListener('pointerdown', (e) => { e.stopPropagation(); joy.up = v; });
    for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(ev, () => { joy.up = 0; });
  }
})();

function applyCamera(time) {
  if (inVR() && camMode === 'free') {
    // свободная прогулка в шлеме: «оснастка» стоит на земле, голова двигается сама
    rig.position.set(fp.pos.x, fp.pos.y - EYE, fp.pos.z);
    rig.rotation.set(0, fp.yaw, 0);
    return;
  }
  if (inVR() && siege.active) return;   // викторина-осада: зритель стоит на мосту у ворот
  if (inVR()) {
    // в шлеме головой управляет зритель; мы только ставим его в точку съёмки и разворачиваем к цели.
    // Позиция меняется на склейках, внутри кадра стоим на месте — так меньше укачивает.
    current.director.update(t, time);
    const d = current.director;
    if (vrShot !== d.shotIndex || vrShot === -2) {
      vrShot = d.shotIndex ?? -1; vrSnap = true; // после склейки панель сразу встаёт перед взглядом
      rig.position.set(d.pos.x, Math.max(0, d.pos.y - 1.6), d.pos.z);
      rig.rotation.set(0, Math.atan2(d.pos.x - d.look.x, d.pos.z - d.look.z), 0);
    }
    return;
  }
  if (camMode === 'director') {
    current.director.update(t, time);
    camera.position.copy(current.director.pos);
    // дрожь камеры в напряжённые моменты (задаётся в истории: shake: [[t0, t1, сила]])
    for (const [a, b, amp] of current.story.shake || []) {
      if (t > a && t < b) {
        const env = Math.min(1, (t - a) / 1.5, (b - t) / 1.5) * amp;
        camera.position.x += (Math.sin(time * 23.1) * 0.6 + Math.sin(time * 41.7) * 0.4) * env;
        camera.position.y += (Math.sin(time * 29.3) * 0.6 + Math.sin(time * 53.9) * 0.4) * env;
      }
    }
    camera.lookAt(current.director.look);
    if (Math.abs(camera.fov - current.director.fov) > 0.01) { camera.fov = current.director.fov; camera.updateProjectionMatrix(); }
  } else if (camMode === 'manual') {
    camera.position.copy(manual.pos); camera.lookAt(manual.look);
    if (camera.fov !== manual.fov) { camera.fov = manual.fov; camera.updateProjectionMatrix(); }
  } else if (camMode === 'free') {
    camera.position.copy(fp.pos);
    camera.rotation.set(fp.pitch, fp.yaw, 0, 'YXZ');
    if (camera.fov !== 55) { camera.fov = 55; camera.updateProjectionMatrix(); }
  } else {
    const { theta, phi, radius, target } = orbit;
    camera.position.set(
      target.x + radius * Math.sin(theta) * Math.cos(phi),
      Math.max(0.6, target.y + radius * Math.sin(phi)),
      target.z + radius * Math.cos(theta) * Math.cos(phi),
    );
    camera.lookAt(target);
    if (camera.fov !== 42) { camera.fov = 42; camera.updateProjectionMatrix(); }
  }
}

// ---------- загрузка истории ----------
// ---------- экран загрузки: честный процент по скачанным байтам, этапы, факты ----------
let cancelLoading = null;
function startLoading(story, at = 0) {
  cancelLoading?.();
  const el = $('loading'); el.classList.remove('hidden');
  const urls = storyAssets(story, at);
  urls.forEach((u) => loadGLB(u).catch(() => {}));
  const facts = tr('facts');
  let fi = Math.floor(Math.random() * facts.length);
  const showFact = () => { const f = $('ld-fact'); f.textContent = tr('facts')[fi % tr('facts').length]; f.classList.remove('swap'); void f.offsetWidth; f.classList.add('swap'); fi++; };
  showFact();
  const factTimer = setInterval(showFact, 5500);
  const t0 = performance.now();
  let shown = 0, built = false;
  const set = (p, stage) => {
    shown = Math.max(shown, p);
    $('ld-num').textContent = Math.round(shown * 100);
    $('ld-fill').style.width = `${shown * 100}%`;
    $('ld-clip-rect').setAttribute('y', String(140 - shown * 122));
    if (stage) $('loading-sub').textContent = stage;
  };
  set(0, tr('ldWalls'));
  cancelLoading = () => { clearInterval(timer); clearInterval(factTimer); };
  const timer = setInterval(() => {
    let loaded = 0, total = 0, unknown = 0;
    for (const u of urls) {
      const p = loadProgress.get(u);
      if (!p) continue;
      if (p.total) { loaded += Math.min(p.loaded, p.total); total += p.total; } else if (!p.done) unknown++;
    }
    const frac = total ? (loaded / total) * (unknown ? 0.85 : 1) : 0;
    const p = built ? 1 : Math.min(0.92, frac * 0.92);
    set(p, built ? tr('ldReady') : p < 0.45 ? tr('ldWalls') : p < 0.75 ? tr('ldPeople') : p < 0.9 ? tr('ldMotion') : tr('ldBuild'));
  }, 120);
  return {
    async finish() {
      built = true;
      set(1, tr('ldReady'));
      // короткая пауза, чтобы экран не мигал, если всё уже было скачано заранее
      const wait = Math.max(500, 1100 - (performance.now() - t0));
      await new Promise((r) => setTimeout(r, wait));
      clearInterval(timer); clearInterval(factTimer);
      el.classList.add('hidden');
    },
  };
}

async function loadStory(id, at = 0) {
  const token = (loadStory.token = (loadStory.token || 0) + 1);
  if (current) { scene.remove(current.group); markersEl.innerHTML = ''; current.nature?.dispose(); current.chatter?.reset(); }
  current = null;
  fx.reset();
  const story = stories.find((s) => s.id === id);
  document.querySelectorAll('#story-tabs button').forEach((b) => b.classList.toggle('active', b.dataset.id === id));
  updateContentNote();
  $('draft-note').textContent = storyText(story.id, 'draft') || story.draftNote || '';
  const loader = startLoading(story, at);
  closeCard();
  setPlaying(false);

  // Если загрузка запускается снова до конца предыдущей (ссылка и кнопка почти одновременно), прежняя
  // останавливается — но её город уже был в сцене и оставался там: две копии города одна в другой
  // давали мерцание «наложенных текстур». Теперь недогруженная сцена убирается.
  if (loadStory.pending) { scene.remove(loadStory.pending); loadStory.pending = null; }
  const group = new THREE.Group();
  scene.add(group);
  loadStory.pending = group;
  const sub = (s) => { $('loading-sub').textContent = s; };

  if (story.env) {
    const env = await loadGLB(story.env);
    if (token !== loadStory.token) return;
    const e = env.scene.clone(true);
    applyPBR(e, renderer); // фототекстуры CC0 вместо процедурных
    let groundMat = null;
    e.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = true; o.receiveShadow = true;
      const m = o.material;
      if (m.name === 'ground') groundMat = m;
      // однотонные материалы быта: Blender пишет их цвет без перевода в линейное пространство — на экране они выходили
      // бледными, почти белыми (хумы «розовые яйца», снопы белые). Здесь — точный цвет по образцам
      const rc = RECOLOR[m.name]; if (rc && !m.userData.recolored) { m.color.setHex(rc); m.userData.recolored = true; }
      // мелкий рельеф кладки и штукатурки по той же текстуре (швы, неровности) — без лишних файлов
      if (m.map && !m.userData.pbr && !m.userData.bumped && !/awn|cloth/.test(m.name)) { m.bumpMap = m.map; m.bumpScale = /brick|adobe|cobble/.test(m.name) ? 1.6 : 0.8; m.userData.bumped = true; m.needsUpdate = true; }
    });
    group.add(e); story.cityRoot = e;   // город — для щелчков в игре «Найди в сцене»
    // степь, точная высота земли по контуру холма и препятствия для людей и свободной камеры
    let terrainMesh = null;
    if (story.meta) {
      const meta = await fetch(story.meta).then((r) => (r.ok ? r.json() : null)).catch(() => null);
      if (token !== loadStory.token) return;
      if (meta) {
        const site = createSite(meta);
        story.site = site; story.groundAt = site.groundAt;
        terrainMesh = buildTerrain(site, groundMat); group.add(terrainMesh);
        if (token !== loadStory.token) return;
        story.nightLights = createNightLights(group, e, meta.lights || []);   // свет в окнах, факелы, жаровни
        if (meta.trees?.length) plantCityTrees(group, meta.trees, { lite: castQuality.lite });   // деревья дворов — листвой, как в оазисе
      }
    }
  } else if (story.buildEnv) {
    story.buildEnv(group); // местность, собранная кодом (без файла модели)
  } else {
    const g = new THREE.Mesh(new THREE.CircleGeometry(200, 64), new THREE.MeshStandardMaterial({ color: story.ground, roughness: 1 }));
    g.rotation.x = -Math.PI / 2; g.receiveShadow = true; group.add(g);
  }

  // город — участками: вне кадра не рисуется, мелочь вдали скрывается (src/chunks.js)
  const cityChunks = story.cityRoot ? chunkCity(story.cityRoot) : null;
  // персонажи, нужные позже, догружаются в фоне: их шейдеры и текстуры готовим так же, как при загрузке
  const warmLate = async (a) => {
    if (token !== loadStory.token) return;
    const hidden = [], texs = new Set();
    for (const i of a.instances) i.wrapper.traverse((o) => {
      if (!o.visible) { hidden.push(o); o.visible = true; }
      if (o.isMesh) for (const m of [].concat(o.material)) for (const k of ['map', 'normalMap', 'roughnessMap', 'bumpMap', 'emissiveMap', 'aoMap', 'alphaMap']) if (m?.[k]) texs.add(m[k]);
    });
    const holder = new THREE.Group(); holder.children = a.instances.map((i) => i.wrapper);   // без смены родителя
    const prevRT = renderer.getRenderTarget();
    renderer.setRenderTarget(world.composer.readBuffer);
    let p = null; try { p = renderer.compileAsync(holder, camera, scene); } catch (e) { /* досчитается при показе */ }
    renderer.setRenderTarget(prevRT);
    for (const i of a.instances) i.wrapper.traverse((o) => { if (o.isSkinnedMesh && !o.skeleton.boneTexture) o.skeleton.computeBoneTexture(); });
    for (const o of hidden) o.visible = false;
    await p?.catch(() => {});
    for (const tx of texs) { renderer.initTexture(tx); await new Promise((r) => setTimeout(r, 0)); }
  };
  const cast = await buildCast(story, group, { startT: at, onLate: warmLate });
  if (token !== loadStory.token) return;
  // анимации и шейдеры готовим заранее — иначе при появлении новых персонажей картинка замирала
  sub(tr('loadingPrep') || '…');
  await cast.prewarm?.();
  if (token !== loadStory.token) return;
  {
    // всё, что появится по ходу истории, сейчас скрыто — на время компиляции шейдеров включаем всё,
    // и заранее отправляем в видеокарту все текстуры (иначе первая загрузка каждой — рывок при показе)
    const hidden = [], texs = new Set();
    group.traverse((o) => {
      if (!o.visible) { hidden.push(o); o.visible = true; }
      if (o.isMesh) for (const m of [].concat(o.material)) for (const k of ['map', 'normalMap', 'roughnessMap', 'bumpMap', 'emissiveMap', 'aoMap', 'alphaMap']) if (m?.[k]) texs.add(m[k]);
    });
    // сцена рисуется не на экран, а в буфер постобработки — шейдеры для него другие, компилируем именно их
    const prevRT = renderer.getRenderTarget();
    renderer.setRenderTarget(world.composer.readBuffer);
    try { await renderer.compileAsync(scene, camera); } catch (e) { /* не страшно: досчитается при показе */ }
    renderer.setRenderTarget(prevRT);
    group.traverse((o) => { if (o.isSkinnedMesh && !o.skeleton.boneTexture) o.skeleton.computeBoneTexture(); });
    for (const o of hidden) o.visible = false;
    let n = 0;
    for (const tx of texs) { renderer.initTexture(tx); if (++n % 8 === 0) await new Promise((r) => setTimeout(r, 0)); }
    if (token !== loadStory.token) return;
  }

  fx.setEmitters(story.emitters);
  fx.setFlags(story.flags);

  // реквизит с окнами видимости
  const markers = (story.hotspots || []).map((h, i) => {
    const el = document.createElement('button');
    el.className = `marker ${h.badge}${h.kind === 'person' ? ' person' : ''}`;
    h._label = h.label;
    el.innerHTML = h.kind === 'person'
      ? `<span class="core"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8.5" r="4"/><path d="M4.5 20c1.2-4 4.2-6 7.5-6s6.3 2 7.5 6"/></svg></span><span class="tip"><i class="cat ${h.badge}"></i><b></b></span>`
      : `<span class="core"></span><span class="tip"><i class="cat ${h.badge}"></i><b></b></span>`;
    el.querySelector('.tip b').textContent = story.hotspotI18n?.[h.id]?.[getLang()]?.label || h.label;
    el.setAttribute('aria-label', h.label);
    el.dataset.id = h.id;
    el.addEventListener('click', () => openCard(h, el));
    markersEl.appendChild(el);
    return { hotspot: h, el };
  });

  // главы и метки на таймлайне
  const chap = $('chapters'); chap.innerHTML = '';
  story.chapters.forEach((c, i) => {
    const b = document.createElement('button');
    b.innerHTML = `<span class="ct"></span><span class="cm">${fmt(c.t)}</span>`; b.dataset.i = i;
    b.addEventListener('click', () => { seek(c.t); setPlaying(true); closePanels(); });
    chap.appendChild(b);
  });
  $('ticks').innerHTML = story.chapters.slice(1).map((c) => `<i style="left:${(c.t / story.duration) * 100}%"></i>`).join('');

  // оазис (поля, каналы, деревья) — до природы: на полях степная трава не растёт
  const oasis = story.oasis && story.groundAt ? createOasis(group, story.groundAt, { lite: castQuality.lite }) : null;
  const natOpts = story.nature ? { ...story.nature, quality: castQuality } : null;
  if (natOpts && oasis) { const ko = natOpts.keepOut || (() => false); natOpts.keepOut = (x, z) => ko(x, z) || oasis.noGrass(x, z); }
  const nature = natOpts && story.groundAt ? createNature(group, story.groundAt, natOpts) : null;
  // неподвижные посадки — квадратами местности: вне кадра и вне области теней не рисуются (src/tiles.js)
  splitTiles(group);
  loadStory.pending = null;   // загрузка завершена: эта сцена — текущая
  current = { story, group, cast, cityChunks, director: new Director(story.camera), markers, nature, volley: story.volleys ? createVolleys(group, story.volleys, (n, x, y, z) => sfx.play(n, x, y, z, n === 'bow' ? 0.5 : 0.8, 1, 6)) : null, ladders: createLadders(group, story.ladders),
    chatter: story.chatter ? createChatter(story, cast, $('bubbles'), camera, viewport, scene) : null,
    works: story.worksites ? createWorksites(group, story.worksites, story.groundAt) : null, terrain: group.getObjectByName('steppe') };
  current.checks = createChecks(story, { stage: $('stage'), lang: getLang, pause: () => setPlaying(false), resume: () => setPlaying(true),
    enabled: () => checksOn && camMode !== 'free' && !inVR(), toast: (m) => toast(m, { ms: 4200, icon: '✓' }),
    onScore: (r, n) => store(`iztime.checksScore.${story.id}`, `${r}/${n}`) });   // счёт проверок — в итог викторины
  t = 0; lastChapter = -1; camMode = 'director'; setCamUI(); setWalkUI();
  $('story-title').textContent = storyText(story.id, 'title') || story.title;
  tick(0, true);
  await loader.finish();
  if (token !== loadStory.token) return;
  setPlaying(true);
  setTimeout(() => { if (token === loadStory.token) cast.startLate?.(); }, 1200);   // остальные персонажи — уже во время показа
}

let seeking = false;
function seek(sec) {
  seeking = true;
  t = Math.max(0, Math.min(current.story.duration, sec));
  tick(0, true);
  camera.getWorldPosition(camWorld);
  fx.prewarm(t, camWorld, world.state);
  seeking = false;
  if (current) { updateSubs(true, true); current.chatter?.reset(); }
}

// ---------- карточка ----------
// текст метки на текущем языке (переводы — в story.hotspotI18n; русский — в самой метке)
function hsText(h, f) { return current?.story.hotspotI18n?.[h.id]?.[getLang()]?.[f] || h[f]; }
onLang(() => { current?.markers.forEach((m) => { const b = m.el.querySelector('.tip b'); if (b) b.textContent = hsText(m.hotspot, 'label'); m.el.setAttribute('aria-label', hsText(m.hotspot, 'label')); }); });
function openCard(h, el) {
  setPlaying(false); closePanels();
  $('card-badge').textContent = tr('badges')[h.badge];
  $('card-badge').className = `badge ${h.badge}`;
  $('card-title').textContent = hsText(h, 'title');
  $('card-text').textContent = hsText(h, 'text');
  $('card-sources').textContent = h.sources.join('; ');
  cardHotspot = h;
  $('ask-answer').classList.add('hidden'); $('ask-input').value = '';
  showExamples();
  card.classList.remove('hidden');
  current.markers.forEach((m) => m.el.classList.toggle('selected', m.el === el));
}
// ---------- ИИ-ассистент ----------
let cardHotspot = null;
function chapterNow() {
  const cs = current.story.chapters; let c = cs[0];
  for (const x of cs) if (t >= x.t) c = x;
  return c;
}
function showExamples() {
  const box = $('ask-examples'); box.innerHTML = '';
  for (const q of storyText(current.story.id, 'examples') || []) {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = q;
    b.addEventListener('click', () => { $('ask-input').value = q; askAI(); });
    box.appendChild(b);
  }
}
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
async function askAI() {
  const q = $('ask-input').value.trim();
  if (!q || !current) return;
  const out = $('ask-answer');
  out.classList.remove('hidden');
  out.innerHTML = `<div class="who">${tr('aiName')}</div>${tr('aiSearching')}`;
  $('ask-btn').disabled = true;
  try {
    const ch = chapterNow();
    const r = await fetch('/api/ask', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ story: current.story.id, lang: getLang(), question: q, context: `глава «${ch.title}»${cardHotspot ? `; объект «${cardHotspot.title}»` : ''}`, hint: `${ch.title} ${cardHotspot?.label || ''}` }),
    });
    const d = await r.json();
    let html = `<div class="who">${tr('aiName')}${d.model ? ' · ' + esc(d.model) : ''}</div>`;
    if (!r.ok) html += `<div class="warn">${esc(d.error || 'Error')}</div>`;
    else if (d.mode === 'offline') html += `<div class="warn">${tr('aiOffline')}</div>`;
    else if (d.mode === 'error') html += `<div class="warn">${tr('aiError', esc(d.error))}</div>`;
    else {
      const ids = (d.citations || []).map((c) => c.id);
      html += `<div>${esc(d.answer).replace(/\[([a-z0-9-]+)\]/gi, (m, id) => (ids.includes(id) ? `<sup>[${ids.indexOf(id) + 1}]</sup>` : ''))}</div>`;
      if (d.insufficient) html += `<div class="warn">${tr('aiInsufficient')}</div>`;
      if (d.trimmed) html += `<div class="warn">${tr('aiTrimmed')}</div>`;
    }
    (d.citations || []).forEach((c, i) => {
      html += `<div class="cite ${c.kind}"><b>[${i + 1}] ${tr('kind')[c.kind] || c.kind}:</b> ${esc(c.text)}<br><i>${esc(c.source)}</i></div>`;
    });
    if (d.mode === 'offline' && !(d.citations || []).length) html += `<div>${tr('aiNothing')}</div>`;
    out.innerHTML = html;
  } catch (e) {
    out.innerHTML = `<div class="who">${tr('aiName')}</div><div class="warn">${tr('aiNoNet')}</div>`;
  } finally { $('ask-btn').disabled = false; }
}
$('ask-form').addEventListener('submit', (e) => { e.preventDefault(); askAI(); });
$('ai-btn').addEventListener('click', () => {
  if (!current) return;
  setPlaying(false); closePanels();
  const ch = chapterNow();
  cardHotspot = null;
  $('card-badge').textContent = tr('aiName'); $('card-badge').className = 'badge version';
  $('card-title').textContent = tr('aiAboutChapter', chTitle(current.story.chapters.indexOf(ch)));
  const cue = (current.story.subtitles || []).find((c) => c[0] >= ch.t - 1);
  $('card-text').textContent = cue ? (cue[LANG_COL[getLang()]] || cue[2]) : ch.caption;
  $('card-sources').textContent = tr('aiSourcesSee');
  $('ask-answer').classList.add('hidden'); $('ask-input').value = '';
  showExamples();
  card.classList.remove('hidden');
  $('ask-input').focus();
});

function closeCard() {
  card.classList.add('hidden');
  current?.markers.forEach((m) => m.el.classList.remove('selected'));
}
$('card-close').addEventListener('click', closeCard);

// ---------- всплывающие уведомления ----------
const shown = new Set();
function toast(text, { ms = 2600, once = '', icon = '' } = {}) {
  if (!text) return;
  if (once) { if (shown.has(once) || store(`iztime.hint.${once}`)) return; shown.add(once); store(`iztime.hint.${once}`, '1'); }
  const box = $('toasts');
  while (box.children.length > 2) box.firstChild.remove();
  const el = document.createElement('div'); el.className = 'toast';
  el.innerHTML = `${icon ? `<b>${icon}</b>` : ''}<span></span>`; el.querySelector('span').textContent = text;
  box.appendChild(el);
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 400); }, ms);
}

// ---------- плеер ----------
function setPlaying(v) {
  playing = v; const b = $('play-btn');
  if (voice?.audio) { if (playing) voice.audio.play().catch(() => {}); else voice.audio.pause(); }
  b.classList.toggle('paused', !playing); b.title = tr(playing ? 'pause' : 'play'); b.setAttribute('aria-label', b.title);
  $('stage').classList.toggle('is-paused', !playing);
}
$('play-btn').addEventListener('click', () => {
  if (!current) return;
  if (!playing && t >= current.story.duration) seek(0);
  setPlaying(!playing);
});
function chapterIndex() { const cs = current.story.chapters; let i = 0; for (let k = 0; k < cs.length; k++) if (t >= cs[k].t) i = k; return i; }
function jumpChapter(d) {
  if (!current) return;
  const cs = current.story.chapters; let i = chapterIndex();
  // «назад» в первые секунды главы ведёт к предыдущей, иначе — к началу текущей
  if (d < 0) i = t - cs[i].t > 3 ? i : Math.max(0, i - 1); else i = Math.min(cs.length - 1, i + 1);
  seek(cs[i].t); setPlaying(true);
}
$('prev-btn').addEventListener('click', () => jumpChapter(-1));
$('next-btn').addEventListener('click', () => jumpChapter(1));
$('shot-btn').addEventListener('click', () => {
  if (!current) return;
  composer.render();
  renderer.domElement.toBlob((b) => {
    if (!b) return;
    const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `iztime-${current.story.id}-${fmt(t).replace(':', '-')}.jpg`;
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); toast(tr('shotSaved'), { icon: '✓' });
  }, 'image/jpeg', 0.9);
});
$('share-btn').addEventListener('click', async () => {
  if (!current) return;
  const url = `${location.origin}${location.pathname}#/${current.story.id}?t=${Math.floor(t)}`;
  try { await navigator.clipboard.writeText(url); toast(tr('linkCopied'), { icon: '✓' }); } catch { toast(url, { ms: 7000 }); }
});
// двойной щелчок по сцене — полный экран
renderer.domElement.addEventListener('dblclick', () => toggleFullscreen());
$('timeline').addEventListener('input', (e) => { if (current) seek((Number(e.target.value) / 1000) * current.story.duration); });
const SPEEDS = [0.5, 1, 1.5, 2];
$('speed').addEventListener('click', () => { speed = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]; $('speed').textContent = `${speed}×`; toast(`${tr('speed')}: ${speed}×`, { ms: 1200 }); if (voice.audio) voice.audio.playbackRate = speed * (voice.rate || 1); });
window.addEventListener('keydown', (e) => {
  if (!inPlayer() || document.activeElement?.tagName === 'INPUT') return;
  if (quizOpen()) { if (e.code === 'Escape') closeQuiz(); return; }
  if (current && MOVE_KEYS[e.code] && !quizOpen()) {
    e.preventDefault(); keys.add(e.code);
    if (camMode !== 'free' && !/Shift/.test(e.code)) setCamMode('free');
  } else if (current && camMode === 'free' && (e.code === 'ArrowLeft' || e.code === 'ArrowRight')) { e.preventDefault(); keys.add(e.code); }
  if (e.code === 'Space') { e.preventDefault(); $('play-btn').click(); }
  else if (e.code === 'KeyV' && current) $('cam-btn').click();
  else if (e.code === 'ArrowRight' && current && camMode !== 'free') seek(t + 5);
  else if (e.code === 'ArrowLeft' && current && camMode !== 'free') seek(t - 5);
  else if (e.code === 'KeyF') toggleFullscreen();
  else if (e.code === 'KeyC') $('subs-btn').click();
  else if (e.code === 'KeyM') $('voice-toggle').click();
  else if (e.code === 'BracketLeft') jumpChapter(-1);
  else if (e.code === 'BracketRight') jumpChapter(1);
  else if (e.code === 'Escape') { closePanels(); closeCard(); closeQuiz(); }
  wake();
});


// ---------- викторина «Проверь себя» ----------
let quizGame = null, quizDOM = null, quizVR = null, quizFor = null;
const quizOpen = () => !$('quiz').classList.contains('hidden') || !!quizVR?.open_;
function ensureQuiz() {
  if (!current?.story.quiz) return false;
  if (quizFor !== current.story.id) {
    quizFor = current.story.id;
    quizGame = createQuizGame(current.story.quiz);
    // рекорд очков сохраняется, когда игра закончена (окно показывает его до перезаписи)
    const bestOf = () => Number(store(`iztime.quizBest.${quizFor}`)) || 0;
    const done = (score, n, pts = 0) => { store(`iztime.quiz.${quizFor}`, `${score}/${n}`); if (pts > bestOf()) setTimeout(() => store(`iztime.quizBest.${quizFor}`, String(pts)), 0); };
    quizDOM = createQuizDOM($('quiz'), quizGame, { lang: getLang, onClose: closeQuiz, onWatch: () => { closeQuiz(); seek(0); setPlaying(true); }, onFinish: done, bestOf,
      gateHits: () => Math.min(HITS, quizGame.s.score), gateNeed: HITS,
      bonus: () => { const [r, n] = String(store(`iztime.checksScore.${quizFor}`) || '0/0').split('/').map(Number); return { r: r || 0, n: n || 0 }; } });
    quizVR = createQuizVR(scene, renderer, quizGame, { lang: getLang, onFinish: done });
    // осада: верный ответ — удар тарана, ошибка — стрелы по навесу
    quizGame.on.answer = (ok) => (ok ? siege.hit() : siege.miss());
    quizGame.on.start = () => siege.reset();
  }
  return true;
}
// игра идёт у главных ворот днём, в разгар осады; камера стоит на мосту (в шлеме зритель — там же)
const SIEGE_T = 322;   // ясный день, войско уже у города
const siege = createSiege(scene);
let camBeforeQuiz = null;
function startSiegeScene() {
  siege.setVolume(voice.on ? voice.vol : 0);
  siege.setActive(true);
  seek(SIEGE_T); setPlaying(false);
  if (camBeforeQuiz == null) camBeforeQuiz = camMode;
  manual.pos.copy(siege.cam.pos); manual.look.copy(siege.cam.look); manual.fov = siege.cam.fov; camMode = 'manual';
  if (inVR()) { rig.position.set(-2.5, 4.0, 29); rig.rotation.set(0, Math.atan2(-2.5 - 0, 29 - 16), 0); }
  // уже сыгранные удары (если окно закрыли и открыли снова) показываем сразу
  for (let k = 0; k < Math.min(HITS, quizGame.s.score); k++) siege.hit(true);
}
function openQuiz() {
  if (!ensureQuiz()) return;
  setPlaying(false); closePanels(); closeCard();
  if (quizGame.s.done || !quizGame.s.qs.length) quizGame.start();
  startSiegeScene();
  if (inVR()) { quizVR.open(camera); return; }
  $('quiz').classList.remove('hidden'); stage.classList.add('panel-open');
  quizDOM.render();
}
function closeQuiz() {
  $('quiz').classList.add('hidden'); stage.classList.remove('panel-open'); quizVR?.close();
  siege.setActive(false);
  if (camBeforeQuiz != null) { camMode = camBeforeQuiz === 'manual' ? 'director' : camBeforeQuiz; camBeforeQuiz = null; setCamUI(); }
}
$('quiz-btn').addEventListener('click', () => (quizOpen() ? closeQuiz() : openQuiz()));

// ---------- игра «Найди в сцене» ----------
const FIND_T = 250;   // ясный день, город мирный
let findBefore = null;
const findGame = createFind({ stage: $('stage'), scene, camera, lang: getLang,
  pickables: () => [current?.story.cityRoot, current?.terrain].filter(Boolean),
  toast: (m, ms) => toast(m, { ms: ms || 1600 }), store: (k, v) => store(k, v), touch: () => matchMedia('(pointer: coarse)').matches,
  onStart: () => {
    findBefore = { t, playing };
    if (quizOpen()) closeQuiz();
    closePanels(); closeCard(); current?.checks?.hide();
    seek(FIND_T); setPlaying(false);
    setCamMode('free');
    fp.pos.set(0, 60, 125); fp.yaw = 0; fp.pitch = -0.32; fp.fly = true; setWalkUI();   // над воротами, лицом к городу
  },
  onEnd: () => { setCamMode('director'); if (findBefore) { seek(findBefore.t); setPlaying(findBefore.playing); findBefore = null; } } });
$('find-btn')?.addEventListener('click', () => { if (!current || inVR()) return; findGame.active ? findGame.stop() : findGame.start(); });
// выбор ответа курком в шлеме: если панель открыта — это ответ, а не пауза
function vrQuizSelect(e) {
  if (!quizVR?.open_) return false;
  return quizVR.select(e.inputSource);
}
function updateVRQuiz() { quizVR?.update(); }
onLang(() => { if (quizOpen()) { quizDOM?.render(); quizVR?.draw(); } });

// ---------- панели, полный экран, автоскрытие ----------
const stage = $('stage');
function closePanels() { document.querySelectorAll('.panel').forEach((p) => p.classList.add('hidden')); stage.classList.remove('panel-open'); }
function togglePanel(id) {
  const p = $(id); const open = p.classList.contains('hidden');
  closePanels(); if (open) { p.classList.remove('hidden'); stage.classList.add('panel-open'); }
}
$('chapters-btn').addEventListener('click', () => togglePanel('chapter-panel'));
$('info-btn').addEventListener('click', () => togglePanel('info-panel'));
document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', closePanels));
function toggleFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen?.();
  else (stage.requestFullscreen || stage.webkitRequestFullscreen)?.call(stage);
}
$('fs-btn').addEventListener('click', toggleFullscreen);
// ---------- VR (WebXR): кнопка видна только там, где браузер умеет immersive-vr ----------
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType('local-floor');
navigator.xr?.isSessionSupported?.('immersive-vr').then((ok) => { if (ok) $('vr-btn').classList.remove('hidden'); }).catch(() => {});
// Лёгкий режим на время сеанса: автономный шлем (Quest 2) слабее компьютера, а кадр рисуется дважды
function setVRLite(on) {
  castQuality.lite = on; world.setLite(on);
  current?.nature?.group.traverse((m) => { if (m.isInstancedMesh && m.frustumCulled !== false) { m.userData.full ??= m.count; m.count = on ? Math.floor(m.userData.full * 0.3) : m.userData.full; } });
  current?.nature?.refresh?.();
  // степь: в шлеме — облегчённая сетка
  if (current?.terrain) {
    current.terrain.visible = !on;
    if (on && !current.terrainLite) { current.terrainLite = buildTerrain(current.story.site, current.terrain.material, true); current.group.add(current.terrainLite); }
    if (current.terrainLite) current.terrainLite.visible = on;
  }
}
let vrHint = 0, vrStick = 0;
const vrBtn = {};
$('vr-btn').addEventListener('click', async () => {
  if (!current) return;
  const active = renderer.xr.getSession();
  if (active) { active.end(); return; }
  try {
    const session = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking'] });
    vrShot = -2;
    renderer.xr.setFoveation(1);               // меньше деталей по краям зрения — заметно быстрее
    renderer.xr.setFramebufferScaleFactor(0.8);
    setVRLite(true);
    await renderer.xr.setSession(session);
    session.updateTargetFrameRate?.(72).catch?.(() => {}); // 72 Гц: больше времени на кадр, чем при 90
    $('vr-btn').classList.add('on'); closeCard(); closePanels(); setPlaying(true);
    vrHud.setVisible(true); vrHint = 9;
    // курок — пауза/продолжение (или выбор ответа в викторине); A/X — следующая/предыдущая глава,
    // B — режиссёр/прогулка, Y — викторина; левый стик — идти, правый — поворот рывком
    // курок или щипок: ответ в викторине → кнопка меню на запястье → прицел телепорта (отпустить — перенестись)
    vrIn.setActive(true);
    session.addEventListener('selectstart', (e) => { if (vrQuizSelect(e)) return; vrIn.selectStart(e.inputSource, { explore: true, quizBusy: !!quizVR?.open_ }); });
    session.addEventListener('selectend', (e) => vrIn.selectEnd(e.inputSource));
    session.addEventListener('end', () => {
      vrIn.setActive(false);
      $('vr-btn').classList.remove('on'); vrHud.setVisible(false); setVRLite(false);
      rig.position.set(0, 0, 0); rig.rotation.set(0, 0, 0); world.resize();
    });
  } catch { toast(tr('vrNo')); }
});
// ---------- управление в шлеме: контроллеры, руки, телепорт, меню на запястье ----------
const vrIn = createVRInput({
  renderer, rig, scene, camera,
  groundAt: (x, z) => (current?.story.groundAt ? current.story.groundAt(x, z) : 0),
  onTeleport(pt) {
    if (camMode !== 'free') { setCamMode('free'); fp.yaw = rig.rotation.y; }
    fp.fly = false;
    // голова встаёт ровно в точку: учитываем, на сколько зритель отошёл от центра своей комнаты
    const hx = camera.position.x, hz = camera.position.z, c = Math.cos(fp.yaw), s = Math.sin(fp.yaw);
    fp.pos.set(pt.x - (hx * c + hz * s), 0, pt.z - (-hx * s + hz * c));
    moveFree(_mv.set(0, 0, 0));
  },
  menuItems: () => [
    { icon: '⏮', label: tr('prevCh'), act: () => jumpChapter(-1) },
    { icon: playing ? '⏸' : '▶', label: tr(playing ? 'pause' : 'play'), act: () => setPlaying(!playing) },
    { icon: '⏭', label: tr('nextCh'), act: () => jumpChapter(1) },
    { icon: camMode === 'free' ? '🎬' : '🚶', label: tr(camMode === 'free' ? 'camDirector' : 'modeWalk').replace(/\s*\(.*\)/, ''), act: () => { setCamMode(camMode === 'free' ? 'director' : 'free'); if (camMode === 'free') { fp.fly = false; fp.pos.copy(rig.position).y += EYE; fp.yaw = rig.rotation.y; } vrShot = -2; } },
    { icon: '★', label: tr('quizTag'), act: () => openQuiz() },
    { icon: 'CC', label: tr('subsOn').split(' ')[0], on: subsOn, act: () => $('subs-btn').click() },
  ],
  drawStatus: () => ({ top: current ? chTitle(chapterIndex()) : '', sub: current ? `${fmt(t)} / ${fmt(current.story.duration)}` : '' }),
});
function updateVR(dt) {
  vrStick -= dt;
  vrIn.update(dt, { explore: true, quizBusy: !!quizVR?.open_ });
  let mx = 0, mz = 0, my = 0, run = false;
  for (const src of renderer.xr.getSession()?.inputSources || []) {
    const gp = src.gamepad; if (!gp) continue;
    const ax = gp.axes, sx = ax[2] ?? ax[0] ?? 0, sy = ax[3] ?? ax[1] ?? 0;
    const btn = (i) => !!gp.buttons[i]?.pressed;
    const id = src.handedness;
    // кнопки срабатывают по нажатию (запоминаем прошлое состояние)
    const prev = vrBtn[id] || []; const now = [btn(4), btn(5)]; vrBtn[id] = now;
    const down = (i) => now[i] && !prev[i];
    if (id === 'right') {
      if (down(0)) jumpChapter(1);
      if (down(1)) { setCamMode(camMode === 'free' ? 'director' : 'free'); if (camMode === 'free') { fp.fly = false; fp.pos.copy(rig.position).y += EYE; fp.yaw = rig.rotation.y; } vrShot = -2; }
      // поворот рывком на 30°: в шлеме это меньше укачивает, чем плавный
      // правый стик вверх/вниз — полёт (как E/Q на компьютере)
      if (Math.abs(sy) > 0.35 && Math.abs(sy) > Math.abs(sx)) my = -sy;
      if (Math.abs(sx) > 0.7 && Math.abs(sx) >= Math.abs(sy) && vrStick <= 0) { fp.yaw -= Math.sign(sx) * Math.PI / 6; vrStick = 0.35; if (camMode !== 'free') rig.rotation.y -= Math.sign(sx) * Math.PI / 6; }
      if (btn(1)) run = true;
    } else {
      if (down(0)) jumpChapter(-1);
      if (down(1)) openQuiz();
      if (Math.abs(sx) > 0.15 || Math.abs(sy) > 0.15) { mx = sx; mz = -sy; }
      if (btn(1)) run = true;
    }
  }
  // идти по земле туда, куда смотрит голова
  if (my) {
    if (camMode !== 'free') { setCamMode('free'); fp.pos.copy(rig.position).y += EYE; fp.yaw = rig.rotation.y; }
    fp.fly = true; fp.pos.y += my * (run ? 12 : 4) * dt; moveFree(_mv.set(0, 0, 0));
  }
  if ((mx || mz) && camMode !== 'free') { setCamMode('free'); fp.fly = false; fp.pos.copy(rig.position).y += EYE; fp.yaw = rig.rotation.y; }
  if ((mx || mz) && camMode === 'free') {
    const d = new THREE.Vector3(); camera.getWorldDirection(d); d.y = 0; d.normalize();
    const r = new THREE.Vector3(-d.z, 0, d.x);
    const v = d.multiplyScalar(mz).addScaledVector(r, mx).multiplyScalar((run ? 6 : 2.2) * dt);
    moveFree(v);
  }
  updateVRQuiz(dt);
  const snap = vrSnap; vrSnap = false;
  vrHud.update(camera, dt, snap);
  vrHint -= dt;
  const list = current.story.subtitles || []; const times = cueTimes();
  const ci = times.findIndex((c) => t >= c[0] && t < c[1]);
  const text = ci >= 0 ? (list[ci][LANG_COL[getLang()]] || list[ci][2]) : '';
  if (vrHint > 0) vrHud.draw(tr('vrControls'), text);
  else if (!playing) vrHud.draw(tr('vrPaused'), text);
  else vrHud.draw(bannerTimer > 0 ? chTitle(chapterIndex()) : '', subsOn ? text : '');
}
document.addEventListener('fullscreenchange', () => {
  stage.classList.toggle('is-fs', !!document.fullscreenElement);
  const k = document.fullscreenElement ? 'exitFs' : 'fullscreen'; $('fs-btn').title = tr('fullscreen');
  setTimeout(() => world.resize(), 60);
});
let idleTimer = 0;
function wake() {
  app.classList.remove('idle'); clearTimeout(idleTimer);
  idleTimer = setTimeout(() => { if (playing && card.classList.contains('hidden') && !stage.classList.contains('panel-open')) app.classList.add('idle'); }, 2600);
}
['pointermove', 'pointerdown', 'touchstart'].forEach((ev) => window.addEventListener(ev, wake, { passive: true }));
// подсказка с главой при наведении на шкалу
$('tl').addEventListener('pointermove', (e) => {
  if (!current) return;
  const r = $('tl').getBoundingClientRect(); const k = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
  const tt = k * current.story.duration; let c = current.story.chapters[0];
  for (const x of current.story.chapters) if (tt >= x.t) c = x;
  const tip = $('tl-tip'); tip.textContent = `${fmt(tt)} · ${chTitle(current.story.chapters.indexOf(c))}`; tip.style.left = `${k * 100}%`; tip.classList.remove('hidden');
});
$('tl').addEventListener('pointerleave', () => $('tl-tip').classList.add('hidden'));

// ---------- заголовки глав и подписи ----------
function updateChapter() {
  const cs = current.story.chapters;
  let idx = 0;
  for (let i = 0; i < cs.length; i++) if (t >= cs[i].t) idx = i;
  if (idx !== lastChapter) {
    lastChapter = idx;
    $('chapter-banner').querySelector('.n').textContent = tr('chapterOf', idx + 1, cs.length);
    $('chapter-now').textContent = chTitle(idx);
    document.querySelectorAll('#chapters .ct').forEach((el, i) => { el.textContent = chTitle(i); });
    $('chapter-banner').querySelector('.t').textContent = chTitle(idx);
    const bn = $('chapter-banner'); bn.classList.remove('show'); void bn.offsetWidth; bn.classList.add('show');
    if (playing && !seeking) { const f = $('fade'); f.classList.remove('dip'); void f.offsetWidth; f.classList.add('dip'); }
    bannerTimer = 4;
    document.querySelectorAll('#chapters button').forEach((b, i) => b.classList.toggle('active', i === idx));
  }
}

const chTitle = (i) => (storyText(current.story.id, 'chapters') || [])[i] || current.story.chapters[i].title;
// ---------- субтитры ----------
const LANG_COL = { ru: 2, kk: 3, en: 4 };
let subsOn = (() => { try { return localStorage.getItem('iztime.subs') !== 'off'; } catch { return true; } })();
let lastCue = null, voiceCue = null;
function updateSubs(force = false, jumped = false) {
  const cap = $('caption');
  const list = current.story.subtitles || [];
  if (!voice.ready[`${current.story.id}/${getLang()}`]) voiceIndex(getLang());
  const times = cueTimes();
  const ci = times.findIndex((c) => t >= c[0] && t < c[1]);
  const anyCue = ci >= 0 ? list[ci] : null;
  if (anyCue !== voiceCue || jumped) { voiceCue = anyCue; voiceSync(ci, ci >= 0 ? times[ci][0] : 0, jumped); }
  const cue = subsOn ? anyCue : null;
  if (cue === lastCue && !force) return;
  lastCue = cue;
  if (!cue) { cap.classList.add('hidden'); return; }
  const txt = $('caption-text');
  txt.textContent = cue[LANG_COL[getLang()]] || cue[2];
  cap.classList.remove('hidden');
  txt.classList.remove('cue-in'); void txt.offsetWidth; txt.classList.add('cue-in');
}
function setSubsUI() {
  const b = $('subs-btn'); const k = subsOn ? 'subsOn' : 'subsOff';
  b.classList.toggle('on', subsOn); b.title = tr(k); b.setAttribute('aria-label', tr(k)); b.setAttribute('aria-pressed', String(subsOn));
}
$('subs-btn').addEventListener('click', () => {
  subsOn = !subsOn; try { localStorage.setItem('iztime.subs', subsOn ? 'on' : 'off'); } catch { /* приватный режим */ }
  setSubsUI(); toast(tr(subsOn ? 'subsOn' : 'subsOff'), { ms: 1300 }); if (current) updateSubs(true);
});
$('voice-btn').addEventListener('click', () => togglePanel('voice-panel'));

// ---------- озвучка рассказчика ----------
const store = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch { return null; } };
const voice = { on: store('iztime.voice') !== 'off', vol: Number(store('iztime.vol') ?? 0.9), index: {}, ready: {}, audio: null, cue: -1, lang: null };
// время фраз для текущего языка: из подгонки под озвучку, иначе из сценария
function cueTimes() {
  const list = current.story.subtitles || [];
  const idx = voice.ready[`${current.story.id}/${getLang()}`];
  return list.map((c, i) => (idx?.[i]?.start != null ? [idx[i].start, idx[i].end] : [c[0], c[1]]));
}
async function voiceIndex(lang) {
  const id = current?.story.id; if (!id) return null;
  const key = `${id}/${lang}`;
  if (!(key in voice.index)) {
    voice.index[key] = fetch(`/audio/${voiceDirOf(current.story, lang)}/${lang}/index.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null)
      .then((j) => { voice.ready[key] = j; if (current) updateSubs(true, true); return j; });
  }
  return voice.index[key];
}
// папка озвучки: строка — общая для всех языков, объект — своя для каждого
function voiceDirOf(story, lang) { const v = story.voiceDir; return (typeof v === 'object' ? v[lang] : v) || story.id; }
function voiceStop() { if (voice.audio) { stopIn('voice'); voice.audio = null; } voice.cue = -1; }
async function voicePlay(i, offset = 0) {
  if (!voice.on || !current || i < 0) return;
  const lang = getLang();
  const idx = await voiceIndex(lang);
  $('voice-missing').classList.toggle('hidden', !!idx?.[i]);
  if (i !== voice.want) return;
  if (!idx?.[i]) { voiceStop(); return; }
  const entry = idx[i];
  if (offset * (entry.rate || 1) > entry.dur - 0.2) return;
  offset *= entry.rate || 1;
  // постоянный элемент, «размороженный» первым кликом — Safari больше не блокирует первые фразы
  const a = playIn('voice', `/audio/${voiceDirOf(current.story, lang)}/${lang}/${entry.file}`, { offset, volume: voice.vol, rate: speed * (entry.rate || 1), autoplay: playing });
  voice.rate = entry.rate || 1;
  voice.audio = a; voice.cue = i; voice.lang = lang;
  // заранее подгружаем следующую фразу
  if (idx[i + 1]) { const n = new Audio(`/audio/${voiceDirOf(current.story, lang)}/${lang}/${idx[i + 1].file}`); n.preload = 'auto'; }
}
// вызывается при смене фразы субтитров или после перемотки
function voiceSync(i, cueStart, jumped) {
  voice.want = i;
  // после перемотки старая фраза не должна звучать поверх новой (или поверх фразы без файла)
  if (jumped) voiceStop();
  if (i < 0) return;
  if (voice.cue === i && voice.lang === getLang() && !jumped) return;
  voicePlay(i, jumped ? Math.max(0, t - cueStart) : 0);
}
function setVoiceUI() {
  const k = voice.on ? 'voiceOn' : 'voiceOff';
  $('voice-btn').classList.toggle('on', voice.on); $('voice-btn').title = tr(k);
  $('voice-state').textContent = tr(k); $('voice-toggle').classList.toggle('on', voice.on);
  $('voice-vol').value = String(voice.vol);
}
// остановки «Проверь сцену» — можно выключить в «Как читать сцену»
let checksOn = store('iztime.checks') !== 'off';
function setChecksUI() { $('checks-state').textContent = tr(checksOn ? 'checksOn' : 'checksOff'); $('checks-toggle').classList.toggle('on', checksOn); }
$('checks-toggle').addEventListener('click', () => { checksOn = !checksOn; store('iztime.checks', checksOn ? 'on' : 'off'); setChecksUI(); if (!checksOn) current?.checks?.hide(); });
setChecksUI(); onLang(setChecksUI);
$('voice-toggle').addEventListener('click', () => {
  voice.on = !voice.on; store('iztime.voice', voice.on ? 'on' : 'off'); setVoiceUI(); toast(tr(voice.on ? 'voiceOn' : 'voiceOff'), { ms: 1300 });
  if (!voice.on) voiceStop(); else if (current) { lastCue = undefined; updateSubs(true, true); }
});
$('voice-vol').addEventListener('input', (e) => { voice.vol = Number(e.target.value); store('iztime.vol', String(voice.vol)); if (voice.audio) voice.audio.volume = voice.vol; });
setVoiceUI();
setSubsUI();

// ---------- метки (3D → экран) ----------
const tmp = new THREE.Vector3(), tmp0 = new THREE.Vector3(), occA = new THREE.Vector3(), occDir = new THREE.Vector3();
const occRay = new THREE.Raycaster();
// окно, в котором метка видна: у персон — по появлениям персонажа, у остальных — vis
function markerActor(hs) {
  if (!hs.actors) return hs.vis && t >= hs.vis[0] && t <= hs.vis[1] ? (hs.actor || true) : null;
  for (const [id, a, b] of hs.actors) if (t >= a && t <= b) return id;
  return null;
}
let mkCount = -1, mkTimer = 0;
function updateMarkers(dt = 0) {
  const w = viewport.clientWidth, h = viewport.clientHeight;
  // во время просмотра в режиме режиссёра метки спрятаны, но подсказка говорит, что в кадре их можно посмотреть
  const off = playing && camMode === 'director';
  markersEl.classList.toggle('off', off);
  let inFrame = 0;
  for (const m of current.markers) {
    const hs = m.hotspot;
    const who = markerActor(hs);
    if (!who) { m.el.style.display = 'none'; continue; }
    if (hs.at) tmp.set(...hs.at);
    else { if (!current.cast.anchor(typeof who === 'string' ? who : hs.actor, tmp, hs.inst)) { m.el.style.display = 'none'; continue; } tmp.y += hs.lift ?? 2.6; }
    tmp0.copy(tmp);
    tmp.project(camera);
    const visible = tmp.z < 1 && tmp.z > -1 && Math.abs(tmp.x) < 1.05 && Math.abs(tmp.y) < 1.05;
    if (visible && camera.position.distanceTo(tmp0) < (hs.kind === 'person' ? 140 : 900)) inFrame++;
    if (off) continue;
    m.el.style.display = visible ? 'grid' : 'none';
    // метка за стеной не видна: раз в ~0,3 с проверяем лучом, не загорожена ли точка
    if (visible && (m.checkT = (m.checkT || 0) - 1) <= 0) {
      m.checkT = 18;
      const target = occA.copy(tmp0);
      occDir.copy(target).sub(camera.position); const dist = occDir.length(); occDir.normalize();
      occRay.set(camera.position, occDir); occRay.far = dist - 1.2;
      m.occluded = occRay.intersectObject(current.group.children[0], true).length > 0;
    }
    m.el.classList.toggle('occluded', !!m.occluded);
    const px = (tmp.x * 0.5 + 0.5) * w;
    m.el.classList.toggle('flip', px > w - 180);
    m.el.style.left = `${px}px`;
    m.el.style.top = `${(-tmp.y * 0.5 + 0.5) * h}px`;
  }
  // напоминание: «в кадре есть метки — поставьте на паузу или включите свободную камеру»
  mkTimer -= dt;
  if (mkTimer <= 0 || (inFrame > 0) !== (mkCount > 0)) {
    mkTimer = 0.5;
    const hint = $('mk-hint');
    if (inFrame !== mkCount) {
      mkCount = inFrame;
      hint.querySelector('b').textContent = String(inFrame);
      hint.querySelector('span').textContent = tr('markersInFrame', inFrame);
      hint.classList.remove('ping'); void hint.offsetWidth; if (inFrame) hint.classList.add('ping');
    }
    hint.classList.toggle('hidden', !(off && inFrame > 0));
  }
}
$('mk-hint').addEventListener('click', () => { if (current) { setPlaying(false); toast(tr('markersHow'), { ms: 3200, once: 'markers-how' }); } });

// ---------- кадр ----------
function tick(dt, force = false) {
  const s = current.story;
  const lk = camMode === 'director' ? current.director.look : camMode === 'manual' ? manual.look : camMode === 'free' ? fp.pos : orbit.target;
  camera.getWorldPosition(camWorld);
  const reach = Math.hypot(camWorld.x - lk.x, camWorld.z - lk.z) * 0.8 + camWorld.y * 0.6;   // насколько далеко видно от точки взгляда
  const snap = reach > 120 ? 24 : 8;
  world.setTimeOfDay(s.tod, t, [Math.round(lk.x / snap) * snap, 0, Math.round(lk.z / snap) * snap], reach);
  current.cast.update(t, dt * speed, camera);
  if (current.cityChunks) { camera.getWorldPosition(camWorld); current.cityChunks.update(camera, renderer.domElement.height, current.story.groundAt?.(camWorld.x, camWorld.z) ?? 0); }
  camera.getWorldPosition(camWorld);
  fx.update(force ? 0 : dt * speed, t, camWorld, current.cast.movers, world.state);
  findGame.update();
  current.volley?.update(t);
  current.ladders?.update(t);
  current.works?.update(t);
  updateChapter();
  updateSubs();
  current.checks?.update(t, playing, !!voiceCue);
  current.nature?.update(force ? 0 : dt * speed, world.state, camWorld);
  s.nightLights?.update(world.state.night, camWorld, clockTime, renderer);
  $('time-label').textContent = `${fmt(t)} / ${fmt(s.duration)}`;
  $('timeline').value = String(Math.round((t / s.duration) * 1000));
  $('tl-fill').style.width = `${(t / s.duration) * 100}%`;
}

// режим определяем по классу, а не по всей строке className (там бывает ещё 'idle')
const inPlayer = () => document.getElementById('app').classList.contains('mode-player');
const clock = new THREE.Clock();
function frame() {
  const dt = Math.min(clock.getDelta(), 0.1);
  clockTime += dt;
  if (current) {
    if (playing) {
      t += dt * speed;
      if (t >= current.story.duration) { t = current.story.duration; setPlaying(false); if (current.story.quiz) { toast(tr('quizInvite'), { ms: 3500, icon: '★' }); setTimeout(openQuiz, 900); } }
    }
    if (inPlayer()) tick(playing ? dt : 0);
    updateFree(dt);
    applyCamera(clockTime);
    if (siege.active) {
      const sh = siege.update(dt);
      if (sh > 0 && camMode === 'manual' && !inVR()) { camera.position.x += Math.sin(clockTime * 47) * sh * 0.5; camera.position.y += Math.sin(clockTime * 61) * sh * 0.4; }
    }
    if (!inVR()) updateMarkers(dt); // в шлеме меток нет, а проверка «не загорожена ли метка» — луч по всему городу
    if (inPlayer()) current.chatter?.update(t, dt * speed, { vr: inVR(), lang: getLang(), playing, vol: voice.vol, canSpeak: voice.on, duck: !!(voice.audio && !voice.audio.paused && !voice.audio.ended) });
    world.updateClouds(dt);
    // атмосфера: тише на паузе и при выключенной озвучке, гул — в сценах с дрожью камеры
    let tension = 0; for (const [a, b] of current.story.shake || []) if (t > a && t < b) tension = Math.min(1, (t - a) / 3, (b - t) / 3);
    ambience.update(inPlayer() && voice.on && playing ? voice.vol : 0, world.state.night, tension, clockTime, playing);   // на паузе — тишина
    // звуки сцены: слушатель — камера; под голосом рассказчика тише
    sfx.frame(camera, inPlayer() && voice.on ? voice.vol : 0, playing && inPlayer(), !!(voice.audio && !voice.audio.paused && !voice.audio.ended));
    // боевые барабаны издали, пока идёт штурм (сцены с дрожью камеры)
    if (playing && tension > 0.5) { drumT -= dt; if (drumT <= 0) { sfx.playFlat('drum', 0.22 * tension, 0.78); drumT = 1.25; } } else drumT = 0;
    if (bannerTimer > 0) { bannerTimer -= dt; if (bannerTimer <= 0) $('chapter-banner').classList.remove('show'); }
  }
  if (inVR()) { if (current) updateVR(dt); renderer.render(scene, camera); }
  else if (inPlayer()) composer.render();
}

// ---------- вкладки ----------
const tabs = $('story-tabs');
const READY = new Set(['otrar']); // заготовки остальных историй не показываем жюри как готовые
function renderTabs() {
  tabs.innerHTML = '';
  for (const s of stories) {
    const b = document.createElement('button');
    b.textContent = storyText(s.id, 'title') || s.title; b.dataset.id = s.id;
    b.classList.toggle('active', current?.story.id === s.id);
    if (!READY.has(s.id)) { b.disabled = true; b.title = tr('soon'); }
    b.addEventListener('click', () => openStory(s.id));
    tabs.appendChild(b);
  }
}

// ---------- главная страница ----------
const app = $('app');
function renderHome() {
  const grid = $('story-grid'); grid.innerHTML = '';
  const main = stories.find((x) => x.id === 'otrar');
  $('hero-stats').innerHTML = [[Math.round(main.duration / 60), tr('minutes')], [main.chapters.length, tr('statChapters')], ['3', tr('statLangs').replace(/^3\s*/, '')], ['✓', tr('statVoice')], ['§', tr('statSources')]]
    .map(([n, l]) => `<li><b>${n}</b><span>${l}</span></li>`).join('');
  // лента глав: кадр, номер, название — щелчок открывает историю с этого места
  const strip = $('strip'); strip.innerHTML = '';
  const titles = storyText('otrar', 'chapters') || [];
  main.chapters.forEach((c, i) => {
    const b = document.createElement('button'); b.className = 'chap';
    b.innerHTML = `<span class="im" style="background-image:url('/img/ch-otrar-${i}.jpg')"></span><span class="no">${String(i + 1).padStart(2, '0')}</span><span class="nm"></span><span class="tm">${fmt(c.t)}</span>`;
    b.querySelector('.nm').textContent = titles[i] || c.title;
    b.addEventListener('click', () => openStory('otrar', c.t));
    strip.appendChild(b);
  });
  for (const s of stories) {
    const ready = READY.has(s.id);
    if (ready) continue;
    const el = document.createElement('article');
    el.className = 'story-card' + (ready ? '' : ' soon');
    const meta = ready ? `${Math.round(s.duration / 60)} ${tr('minutes')} · ${s.chapters.length} ${tr('chapters')}` : tr('soon');
    el.innerHTML = `<div class="thumb"${ready ? ` style="background-image:url('/img/story-${s.id}.jpg')"` : ''}><span class="thumb-label">${ready ? '' : tr('soon')}</span></div>
      <div class="body"><div class="years">${storyText(s.id, 'years')}</div><h3>${storyText(s.id, 'title')}</h3>
      <p>${storyText(s.id, 'blurb')}</p><div class="meta">${meta}</div>
      ${ready ? `<button class="cta small">${tr('watch')}</button>` : ''}</div>`;
    if (ready) { el.addEventListener('click', () => openStory(s.id)); el.tabIndex = 0; el.addEventListener('keydown', (e) => { if (e.key === 'Enter') openStory(s.id); }); }
    grid.appendChild(el);
  }
  $('hero-story').textContent = storyText('otrar', 'title');
}
$('hero-cta').addEventListener('click', () => openStory('otrar'));
$('how-btn').addEventListener('click', () => $('how-title').scrollIntoView({ behavior: 'smooth', block: 'start' }));
// трейлер: окно поверх главной. Видео начинает грузиться только по нажатию (preload="none")
{
  const box = $('trailer'), vid = $('trailer-video'), end = $('trailer-end');
  let back = null;
  const open = () => {
    back = document.activeElement; end.classList.add('hidden');
    box.classList.remove('hidden'); requestAnimationFrame(() => box.classList.add('show'));
    document.body.classList.add('no-scroll');
    vid.currentTime = 0; vid.play().catch(() => {});
    $('trailer-close').focus({ preventScroll: true });
  };
  const close = () => {
    vid.pause(); box.classList.remove('show'); document.body.classList.remove('no-scroll');
    setTimeout(() => { if (!box.classList.contains('show')) box.classList.add('hidden'); }, 260);
    back?.focus?.({ preventScroll: true });
  };
  $('trailer-btn').addEventListener('click', open);
  $('trailer-close').addEventListener('click', close);
  box.addEventListener('click', (e) => { if (e.target === box) close(); });   // щелчок по затемнению
  window.addEventListener('keydown', (e) => { if (e.code === 'Escape' && box.classList.contains('show')) close(); });
  vid.addEventListener('play', () => end.classList.add('hidden'));
  vid.addEventListener('ended', () => { if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {}); end.classList.remove('hidden'); });
  $('trailer-again').addEventListener('click', () => { vid.currentTime = 0; vid.play().catch(() => {}); });
  $('trailer-watch').addEventListener('click', () => { close(); openStory('otrar'); });
}
$('strip-prev').addEventListener('click', () => $('strip').scrollBy({ left: -$('strip').clientWidth * 0.8, behavior: 'smooth' }));
$('strip-next').addEventListener('click', () => $('strip').scrollBy({ left: $('strip').clientWidth * 0.8, behavior: 'smooth' }));
// появление блоков при прокрутке и лёгкий параллакс заставки за курсором
const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: 0.12 });
document.querySelectorAll('.reveal').forEach((el) => io.observe(el));
const heroEl = document.querySelector('.hero');
heroEl.addEventListener('pointermove', (e) => {
  const r = heroEl.getBoundingClientRect();
  heroEl.style.setProperty('--px', ((e.clientX - r.left) / r.width - 0.5).toFixed(3)); heroEl.style.setProperty('--py', ((e.clientY - r.top) / r.height - 0.5).toFixed(3));
});
heroEl.addEventListener('pointerleave', () => { heroEl.style.setProperty('--px', 0); heroEl.style.setProperty('--py', 0); });
// ссылка прямо на историю (#/otrar?t=95), открытая без единого нажатия: браузер не дал бы ей звучать.
// Поэтому сначала главное меню, а нажатие «Смотреть» (это и есть действие пользователя) открывает историю
// со звуком — с того же места, что в ссылке
let pendingAt = null;
function openStory(id, at) {
  if (at === undefined && pendingAt && pendingAt.id === id) at = pendingAt.at;
  pendingAt = null;
  const h = `#/${id}${at ? `?t=${Math.floor(at)}` : ''}`;
  if (location.hash !== h) history.pushState(null, '', h);
  showPlayer(id, at);
}
async function showPlayer(id, at) {
  app.className = 'mode-player';
  world.resize(); wake();
  if (current?.story.id !== id) await loadStory(id, at || 0); else setPlaying(true);
  if (at > 0 && current?.story.id === id) { seek(at); setPlaying(true); }
  renderTabs(); updateContentNote();
}
function showHome() {
  app.className = 'mode-home';
  current?.checks?.hide();
  voiceStop();
  if (current) setPlaying(false);
  closeCard();
  window.scrollTo(0, 0);
}
$('home-btn').addEventListener('click', () => { history.pushState(null, '', '#/'); showHome(); });
let firstRoute = true;
function route() {
  const [id, q] = location.hash.replace(/^#\/?/, '').split('?');
  const at = Number(new URLSearchParams(q || '').get('t')) || 0;
  const first = firstRoute; firstRoute = false;
  if (READY.has(id) && first && !hasGesture()) { pendingAt = { id, at }; history.replaceState(null, '', '#/'); showHome(); return; }
  if (READY.has(id)) showPlayer(id, at); else showHome();
}
window.addEventListener('popstate', route);

// ---------- язык и тема ----------
function renderLang() {
  const box = $('lang-switch');
  if (!box.dataset.built) {
    box.dataset.built = '1';
    box.innerHTML = '<span class="ind" aria-hidden="true"></span>';
    for (const l of LANGS) {
      const b = document.createElement('button');
      b.textContent = l.label; b.lang = l.id; b.dataset.id = l.id;
      b.addEventListener('click', (e) => { if (l.id !== getLang()) transition('lang', () => setLang(l.id), e); });
      box.appendChild(b);
    }
  }
  const i = LANGS.findIndex((l) => l.id === getLang());
  box.style.setProperty('--i', i);
  box.querySelectorAll('button').forEach((b) => { const on = b.dataset.id === getLang(); b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
}
function updateContentNote() {
  const n = $('content-note'); const msg = tr('contentNote');
  n.classList.add('hidden');
  if (msg && inPlayer()) toast(msg, { ms: 6000 });
}
onLang(() => {
  renderLang(); renderHome(); renderTabs(); updateContentNote();
  if (current) $('draft-note').textContent = storyText(current.story.id, 'draft') || current.story.draftNote || '';
  setPlaying(playing);
  setSubsUI(); setVoiceUI();
  if (current) { setCamUI(); lastChapter = -1; updateSubs(true, true); $('story-title').textContent = storyText(current.story.id, 'title') || current.story.title; }
  if (!card.classList.contains('hidden') && current) showExamples();
});
$('theme-btn').addEventListener('click', (e) => transition('theme', () => setTheme(getTheme() === 'dark' ? 'light' : 'dark'), e));

// анимации смены темы (круговое раскрытие от кнопки) и языка (текст «перелистывается»)
function transition(kind, apply, e) {
  const root = document.documentElement;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (e) {
    const r = e.currentTarget.getBoundingClientRect();
    root.style.setProperty('--vt-x', `${r.left + r.width / 2}px`);
    root.style.setProperty('--vt-y', `${r.top + r.height / 2}px`);
  }
  if (reduce) { apply(); return; }
  if (kind === 'lang') {
    root.classList.remove('lang-anim'); void root.offsetWidth;
    apply(); root.classList.add('lang-anim');
    setTimeout(() => root.classList.remove('lang-anim'), 700);
    return;
  }
  if (document.startViewTransition) {
    root.dataset.vt = kind;
    const vt = document.startViewTransition(apply);
    vt.finished.finally(() => { delete root.dataset.vt; });
  } else {
    root.classList.add(`fallback-${kind}`);
    apply();
    setTimeout(() => root.classList.remove(`fallback-${kind}`), 600);
  }
  if (kind === 'theme') { const b = $('theme-btn'); b.classList.remove('spin'); void b.offsetWidth; b.classList.add('spin'); }
}

// для отладки в консоли
// проверка камеры: где камера внутри геометрии или вид на цель перекрыт
function checkCam(step = 0.5) {
  const env = current.group.children[0];
  const rc = new THREE.Raycaster();
  const bad = [];
  for (let tt = 0; tt <= current.story.duration; tt += step) {
    current.director.update(tt, 0);
    const pos = current.director.pos.clone(), look = current.director.look.clone();
    const dir = pos.clone().sub(look); const dist = dir.length(); dir.normalize();
    rc.set(look, dir); rc.far = dist;
    const hit = rc.intersectObject(env, true)[0];
    // камера слишком близко к поверхности: лучи в 6 сторон
    let near = 99;
    for (const v of [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]]) {
      rc.set(pos, new THREE.Vector3(...v)); rc.far = 1.5;
      const h = rc.intersectObject(env, true)[0]; if (h) near = Math.min(near, h.distance);
    }
    if ((hit && hit.distance < dist - 0.3) || near < 0.45) bad.push({ t: +tt.toFixed(1), blocked: hit ? +(dist - hit.distance).toFixed(1) : 0, near: +near.toFixed(2), obj: hit?.object.name });
  }
  return bad;
}
function heightAt(x, z) {
  const rc = new THREE.Raycaster(new THREE.Vector3(x, 200, z), new THREE.Vector3(0, -1, 0));
  const h = rc.intersectObject(current.group.children[0], true)[0];
  return h ? +h.point.y.toFixed(2) + ' ' + h.object.name : null;
}
async function snapshot(name, w = 1600, h = 900) {
  const prev = [renderer.domElement.width, renderer.domElement.height];
  renderer.setSize(w, h, false); composer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix();
  composer.render();
  const data = renderer.domElement.toDataURL('image/jpeg', 0.84);
  world.resize();
  return fetch('/api/dev-snapshot', { method: 'POST', body: JSON.stringify({ name, data }) }).then((r) => r.status);
}
// пошаговый режим для записи ролика: останавливаем обычный цикл и рисуем кадры вручную
const offline = {
  begin(w, h) { renderer.setAnimationLoop(null); renderer.setPixelRatio(1); renderer.setSize(w, h, false); composer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); setPlaying(false); voiceStop(); camMode = 'director'; },
  seek(sec) { seek(sec); voiceStop(); },
  // один кадр: история сдвигается на dt секунд
  frame(dt, real = dt) {
    t = Math.min(current.story.duration, t + dt); clockTime += real; tick(dt); applyCamera(clockTime);
    if (siege.active) { const sh = siege.update(real); if (sh > 0 && camMode === 'manual') { camera.position.x += Math.sin(clockTime * 47) * sh * 0.5; camera.position.y += Math.sin(clockTime * 61) * sh * 0.4; } }
    world.updateClouds(real); composer.render(); return renderer.domElement;
  },
  muteSiege() { siege.setVolume(0); },
  manual(p, l, fov = 40) { manual.pos.set(...p); manual.look.set(...l); manual.fov = fov; camMode = 'manual'; },
  // свободная камера: облёт вокруг точки (для показа в ролике)
  orbit({ target, theta, phi, radius }) { camMode = 'orbit'; orbit.target.set(...target); orbit.theta = theta; orbit.phi = phi; orbit.radius = radius; },
  director() { camMode = 'director'; },
  end() { camMode = 'director'; setCamUI(); renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5)); world.resize(); renderer.setAnimationLoop(frame); },
};
window.iztime = { siege, renderer, composer, world, vrIn, fp, keys, fx,   // fx — для проверки дыма в скрытой вкладке (кадры не идут)
  stepFree: (dt) => { updateFree(dt); applyCamera(clockTime); }, offline, rig, toast, vrHud, setVRLite, updateVR, get voice() { return voice; }, snapshot, checkCam, heightAt, scene, get cur() { return current; }, get t() { return t; }, look: (p, l, fov = 30) => { manual.pos.set(...p); manual.look.set(...l); manual.fov = fov; camMode = 'manual'; }, actor: (id, i = 0) => { const v = new THREE.Vector3(); return current.cast.anchor(id, v) ? v.toArray() : null; }, seek: (x) => seek(x), setCam: (m) => setCamMode(m), get story() { return current?.story; } };

applyStatic(); renderLang(); renderHome(); renderTabs(); updateContentNote(); setPlaying(false);
// пока человек читает главную, тихо скачиваем модели главной истории — потом сцена откроется быстрее
const prefetch = () => storyAssets(stories[0]).forEach((u) => loadGLB(u).catch(() => {}));
(window.requestIdleCallback || ((f) => setTimeout(f, 1500)))(prefetch, { timeout: 3000 });
renderer.setAnimationLoop(frame);
route();
mountDebugPanel({ world, getGroup: () => current?.group, getNature: () => current?.nature });   // только с ?debug в адресе
