// Постоянные звуковые элементы для озвучки и реплик людей.
// Safari разрешает запуск звука только в ответ на действие человека. История стартует после долгой загрузки,
// и новый элемент на каждую фразу молча блокировался — первые реплики (и голоса людей) не звучали.
// Здесь элементы создаются один раз и «размораживаются» при первом клике или нажатии клавиши;
// дальше им можно менять файл и запускать без нового клика.
function silentWav() {
  const n = 800, buf = new ArrayBuffer(44 + n * 2), d = new DataView(buf);
  const w = (o, s) => { for (let i = 0; i < s.length; i++) d.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); d.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt '); d.setUint32(16, 16, true);
  d.setUint16(20, 1, true); d.setUint16(22, 1, true); d.setUint32(24, 8000, true); d.setUint32(28, 16000, true);
  d.setUint16(32, 2, true); d.setUint16(34, 16, true); w(36, 'data'); d.setUint32(40, n * 2, true);
  return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
}
const els = { voice: new Audio(), chatter: new Audio() };
for (const a of Object.values(els)) { a.preload = 'auto'; a.preservesPitch = true; }
let unlocked = false, gestured = false;
const onGesture = new Set();
// было ли хоть одно действие человека на странице (без него браузер не даёт сайту звучать)
export const hasGesture = () => gestured || !!navigator.userActivation?.hasBeenActive;
// вызвать один раз при первом действии: включить музыку, звуки сцены, доиграть фразу рассказчика
export const whenGesture = (fn) => { if (gestured) fn(); else onGesture.add(fn); };
function unlock() {
  if (!gestured) { gestured = true; for (const fn of onGesture) { try { fn(); } catch { /* не мешаем остальным */ } } onGesture.clear(); }
  if (unlocked) return;
  unlocked = true;
  const src = silentWav();
  for (const a of Object.values(els)) {
    // уже стоит настоящий файл: если браузер не дал ему заиграть до первого нажатия — запускаем сейчас, в ответ на нажатие
    if (a.src && !a.src.startsWith('blob:')) { if (a.paused && a.dataset.want === '1') a.play().catch(() => {}); continue; }
    a.src = src; a.muted = true;
    const p = a.play();
    if (p) p.then(() => { a.pause(); a.muted = false; }).catch(() => { a.muted = false; unlocked = false; });
    else a.muted = false;
  }
}
for (const e of ['pointerdown', 'keydown', 'touchend']) window.addEventListener(e, unlock, { capture: true, passive: true });

// Запустить файл в постоянном элементе. offset — с какой секунды (после перемотки).
export function playIn(kind, url, { offset = 0, volume = 1, rate = 1, autoplay = true } = {}) {
  const a = els[kind];
  a.pause();
  a.muted = false;
  a.src = url;
  a.volume = Math.max(0, Math.min(1, volume));
  a.playbackRate = rate; a.preservesPitch = true;
  if (offset > 0) {
    const seek = () => { try { a.currentTime = offset; } catch { /* ещё не загружен */ } };
    if (a.readyState >= 1) seek(); else a.addEventListener('loadedmetadata', seek, { once: true });
  }
  a.dataset.want = autoplay ? '1' : '';
  if (autoplay) a.play().catch(() => {});
  return a;
}
export function stopIn(kind) { const a = els[kind]; a.pause(); a.onended = null; a.dataset.want = ''; }
