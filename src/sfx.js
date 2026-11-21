// Звуки сцены: записи BigSoundBank (CC0), нарезанные tools/audio/cut_sfx.py → public/audio/sfx/*.m4a;
// голоса боя (battle, warcry1/2, alarm) — ElevenLabs Sound Effects.
// Звук привязан к месту в сцене (тише с расстоянием, левее-правее), фоны (толпа, рынок, копыта, шаги)
// звучат от групп людей и коней, короткие (звон сабли, удар, лук, стрела) — по событиям истории.
// Всё приглушается под голос рассказчика и затихает на паузе. Запуск — после первого действия пользователя.
const NAMES = ['clash1', 'clash2', 'swish', 'whoosh', 'hit1', 'hit2', 'hit3', 'hit4', 'pain', 'bow', 'arrowhit1', 'arrowhit2', 'arrowfly',
  'neigh1', 'neigh2', 'donkey', 'drum', 'gallop', 'trot', 'steps', 'cart', 'fire', 'crowd', 'market',
  // голоса боя (сгенерированы ElevenLabs Sound Effects, без разборчивых слов): гул схватки, кличи атакующих, тревога на стенах
  'battle', 'warcry1', 'warcry2', 'alarm'];

let ctx = null, master = null, bus = null, buffers = {}, loading = null;
// файлы качаем сразу при открытии страницы (звук разрешён только после нажатия, а скачать можно заранее):
// раньше загрузка начиналась с первого нажатия, и звук появлялся с заметной задержкой
const raw = typeof fetch === 'function'
  ? Object.fromEntries(NAMES.map((n) => [n, fetch(`/audio/sfx/${n}.m4a`).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null)]))
  : {};
const loops = new Map();            // key → { src, gain, pan, name, seen }
let level = 0, playingNow = false;

function start() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  ctx = new AC();
  master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination);
  // общий сжатый «звук сцены»: компрессор не даёт десятку одновременных ударов перегрузить звук
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -20; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.25;
  bus = ctx.createGain(); bus.gain.value = 1; bus.connect(comp).connect(master);
  ctx.listener.positionX && (ctx.listener.positionX.value = 0);
  load();
}
function load() {
  if (loading || !ctx) return loading;
  // сначала — то, что звучит чаще всего (фоны и бой), остальное следом
  loading = Promise.all(NAMES.map((n) => (raw[n] || Promise.resolve(null)).then((b) => (b ? ctx.decodeAudioData(b.slice(0)) : null)).then((buf) => { if (buf) buffers[n] = buf; }).catch(() => {})));
  return loading;
}

function panner(x, y, z, ref = 4, roll = 1.1) {
  const p = ctx.createPanner();
  p.panningModel = 'equalpower'; p.distanceModel = 'inverse'; p.refDistance = ref; p.rolloffFactor = roll; p.maxDistance = 400;
  if (p.positionX) { p.positionX.value = x; p.positionY.value = y; p.positionZ.value = z; } else p.setPosition(x, y, z);
  return p;
}

// короткий звук в точке (x, y, z); vol — громкость, rate — высота (немного разнится, чтобы не было «одного и того же»)
function play(name, x, y, z, vol = 1, rate = 1, ref = 4) {
  if (!ctx || !playingNow || level <= 0.001) return;
  const buf = buffers[name]; if (!buf) return;
  // слишком далёкое не играем: тише шума и только тратит голоса
  const L = listenerPos; const d = Math.hypot(x - L.x, y - L.y, z - L.z); if (d > 160) return;
  const src = ctx.createBufferSource(); src.buffer = buf; src.playbackRate.value = rate * (0.94 + Math.random() * 0.12);
  const g = ctx.createGain(); g.gain.value = vol;
  src.connect(g).connect(panner(x, y, z, ref)).connect(bus); src.start();
}
// без места: например, далёкий боевой барабан
function playFlat(name, vol = 1, rate = 1) {
  if (!ctx || !playingNow || level <= 0.001 || !buffers[name]) return;
  const src = ctx.createBufferSource(); src.buffer = buffers[name]; src.playbackRate.value = rate;
  const g = ctx.createGain(); g.gain.value = vol; src.connect(g).connect(bus); src.start();
}

// фон от источника key: зовётся каждый кадр, пока источник звучит; кого не позвали — плавно затихают
function loop(key, name, x, y, z, vol, rate = 1, ref = 6) {
  if (!ctx || !buffers[name]) return;
  let L = loops.get(key);
  if (!L || L.name !== name) {
    if (L) fadeOut(L);
    const src = ctx.createBufferSource(); src.buffer = buffers[name]; src.loop = true;
    const g = ctx.createGain(); g.gain.value = 0;
    const p = panner(x, y, z, ref, 0.9);
    src.connect(g).connect(p).connect(bus);
    src.start(0, Math.random() * buffers[name].duration);
    L = { src, gain: g, pan: p, name }; loops.set(key, L);
  }
  L.seen = true;
  const now = ctx.currentTime;
  L.gain.gain.setTargetAtTime(vol, now, 0.35);
  L.src.playbackRate.setTargetAtTime(rate, now, 0.3);
  if (L.pan.positionX) { L.pan.positionX.setTargetAtTime(x, now, 0.15); L.pan.positionY.setTargetAtTime(y, now, 0.15); L.pan.positionZ.setTargetAtTime(z, now, 0.15); }
}
function fadeOut(L) {
  const now = ctx.currentTime; L.gain.gain.setTargetAtTime(0, now, 0.3);
  try { L.src.stop(now + 1.5); } catch { /* уже остановлен */ }
}

const listenerPos = { x: 0, y: 0, z: 0 };
const _f = { x: 0, y: 0, z: -1 };
// раз в кадр: где слушатель (камера), общая громкость, идёт ли история, звучит ли голос рассказчика
function frame(camera, vol, playing, duck) {
  if (!ctx) return;
  level = vol; playingNow = playing;
  const now = ctx.currentTime, Ls = ctx.listener;
  const e = camera.matrixWorld.elements; _f.x = -e[8]; _f.y = -e[9]; _f.z = -e[10];
  const p = listenerPos; p.x = e[12]; p.y = e[13]; p.z = e[14];
  if (Ls.positionX) {
    Ls.positionX.setTargetAtTime(p.x, now, 0.05); Ls.positionY.setTargetAtTime(p.y, now, 0.05); Ls.positionZ.setTargetAtTime(p.z, now, 0.05);
    Ls.forwardX.setTargetAtTime(_f.x, now, 0.05); Ls.forwardY.setTargetAtTime(_f.y, now, 0.05); Ls.forwardZ.setTargetAtTime(_f.z, now, 0.05);
    Ls.upX.value = e[4]; Ls.upY.value = e[5]; Ls.upZ.value = e[6];
  } else { Ls.setPosition(p.x, p.y, p.z); Ls.setOrientation(_f.x, _f.y, _f.z, e[4], e[5], e[6]); }
  // под голосом рассказчика сцена тише, на паузе — совсем тихо
  master.gain.setTargetAtTime(vol * (playing ? (duck ? 0.5 : 1) : 0.15), now, 0.25);
  for (const [k, L] of loops) {
    if (!L.seen) { fadeOut(L); loops.delete(k); }
    else L.seen = false;
  }
}

export const sfx = { start, play, playFlat, loop, frame, get ready() { return !!ctx; }, listener: listenerPos };
