// Трейлер İzTime, версия 2 (рекламный): собирается в браузере из живой 3D-сцены, кадр за кадром (WebCodecs → mp4).
// Запуск из консоли на странице плеера (сервер разработки):
//   const T = await import('/trailer/trailer.js'); T.render();     — весь ролик → trailer/out/iztime_trailer.mp4
//   T.preview([2, 8, 19, 27, 33, 40, 47, 56, 62, 67, 75, 84]);     — отдельные кадры → trailer/out/p_*.png
// Темп 128 ударов в минуту; длина каждой сцены кратна удару, поэтому все склейки попадают в ритм.
import { Muxer, ArrayBufferTarget } from 'mp4-muxer';

const W = 1920, H = 1080, FPS = 30, B = 60 / 128;
const AMBER = '#E0A458', INK = '#F6EEE4', SOFT = '#CDBFAB', DARK = '#120D0A';
const SERIF = 'Georgia, "Times New Roman", serif', SANS = '-apple-system, "Helvetica Neue", Arial, sans-serif';
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ease = (u) => { u = clamp(u); return 1 - (1 - u) ** 3; };
const inout = (u) => { u = clamp(u); return u * u * (3 - 2 * u); };
const env = (t, len, fin = 0.4, fout = 0.3) => Math.min(ease(t / fin), ease((len - t) / fout));

const img = {};
const load = (name) => new Promise((res, rej) => { const i = new Image(); i.onload = () => { img[name] = i; res(); }; i.onerror = rej; i.src = `/trailer/ui/${name}.png`; });
let chapters = [], duration = 1110, snip = null;

// ---------- рисование ----------
function text(c, s, x, y, { size = 60, font = SERIF, weight = 700, color = INK, alpha = 1, align = 'left', ls = 0, shadow = true } = {}) {
  c.save(); c.globalAlpha = clamp(alpha); c.font = `${weight} ${size}px ${font}`; c.fillStyle = color; c.textAlign = align; c.textBaseline = 'alphabetic';
  if ('letterSpacing' in c) c.letterSpacing = `${ls}px`;
  if (shadow) { c.shadowColor = 'rgba(0,0,0,0.7)'; c.shadowBlur = size * 0.35; c.shadowOffsetY = size * 0.04; }
  c.fillText(s, x, y); c.restore();
}
function words(c, s, x, y, t, o = {}) {
  const { size = 60, font = SERIF, weight = 700, color = INK, stagger = 0.07, alpha = 1 } = o;
  c.save(); c.font = `${weight} ${size}px ${font}`; let cx = x;
  s.split(' ').forEach((w, i) => { const u = ease((t - i * stagger) / 0.32); text(c, w, cx, y + (1 - u) * size * 0.5, { size, font, weight, color, alpha: u * alpha }); cx += c.measureText(`${w} `).width; });
  c.restore();
}
// текст печатается по буквам, с мигающим курсором
function typed(c, s, x, y, t, o = {}) {
  const cps = o.cps || 22, n = Math.floor(clamp(t * cps / s.length) * s.length);
  text(c, s.slice(0, n), x, y, o);
  if (n < s.length && t > 0) { c.save(); c.font = `${o.weight || 700} ${o.size || 60}px ${o.font || SERIF}`; const w = c.measureText(s.slice(0, n)).width; c.restore(); c.save(); c.fillStyle = o.color || INK; c.globalAlpha = Math.floor(t * 6) % 2 ? 0.9 : 0.2; c.fillRect(x + w + 6, y - (o.size || 60) * 0.8, 5, (o.size || 60) * 0.9); c.restore(); }
}
// расходящиеся лучи света (за логотипом и крупными фразами)
function rays(c, x, y, t, a = 0.35) {
  c.save(); c.translate(x, y); c.rotate(t * 0.12); c.globalAlpha = a;
  for (let i = 0; i < 18; i++) { c.rotate(Math.PI / 9); const g = c.createLinearGradient(0, 0, 1300, 0); g.addColorStop(0, 'rgba(224,164,88,0.55)'); g.addColorStop(1, 'rgba(224,164,88,0)'); c.fillStyle = g; c.beginPath(); c.moveTo(0, 0); c.lineTo(1300, -70); c.lineTo(1300, 70); c.closePath(); c.fill(); }
  c.restore();
}
function rr(c, x, y, w, h, r) { c.beginPath(); c.roundRect(x, y, w, h, r); }
function shade(c, a, color = DARK) { c.save(); c.globalAlpha = clamp(a); c.fillStyle = color; c.fillRect(0, 0, W, H); c.restore(); }
function gradLeft(c, a = 0.85, w = 1100) { const g = c.createLinearGradient(0, 0, w, 0); g.addColorStop(0, `rgba(18,13,10,${a})`); g.addColorStop(1, 'rgba(18,13,10,0)'); c.fillStyle = g; c.fillRect(0, 0, w, H); }
function gradBottom(c, a = 0.8, h = 420) { const g = c.createLinearGradient(0, H - h, 0, H); g.addColorStop(0, 'rgba(18,13,10,0)'); g.addColorStop(1, `rgba(18,13,10,${a})`); c.fillStyle = g; c.fillRect(0, H - h, W, h); }
function glow(c, x, y, r, col) { const g = c.createRadialGradient(x, y, 40, x, y, r); g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, W, H); }
function pill(c, s, x, y, { size = 30, bg = AMBER, fg = '#1B1410', alpha = 1, scale = 1 } = {}) {
  c.save(); c.globalAlpha = clamp(alpha); c.font = `700 ${size}px ${SANS}`; const w = c.measureText(s).width + size * 1.5, h = size * 1.9;
  c.translate(x + w / 2, y); c.scale(scale, scale); c.fillStyle = bg; rr(c, -w / 2, -h / 2, w, h, h / 2); c.fill();
  c.fillStyle = fg; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(s, 0, 2); c.restore(); return w;
}
function mock(c, image, x, y, w, crop, alpha = 1, scale = 1) {
  const [sx, sy, sw, sh] = crop || [0, 0, image.width, image.height]; const h = w * sh / sw, bar = 34;
  c.save(); c.globalAlpha = clamp(alpha); c.translate(x + w / 2, y + (h + bar) / 2); c.scale(scale, scale); c.translate(-w / 2, -(h + bar) / 2);
  c.shadowColor = 'rgba(0,0,0,0.6)'; c.shadowBlur = 70; c.shadowOffsetY = 26; c.fillStyle = '#241B14'; rr(c, 0, 0, w, h + bar, 18); c.fill(); c.shadowColor = 'transparent';
  ['#E0705A', '#E0A458', '#8FBF7A'].forEach((col, i) => { c.fillStyle = col; c.beginPath(); c.arc(24 + i * 22, bar / 2, 6, 0, 7); c.fill(); });
  c.save(); rr(c, 0, bar, w, h, [0, 0, 18, 18]); c.clip(); c.drawImage(image, sx, sy, sw, sh, 0, bar, w, h); c.restore();
  c.strokeStyle = 'rgba(224,164,88,0.55)'; c.lineWidth = 2; rr(c, 0, 0, w, h + bar, 18); c.stroke(); c.restore();
}
function label(c, s, x, y, t) { text(c, s, x, y, { size: 28, font: SANS, weight: 700, color: AMBER, ls: 8, alpha: ease(t / 0.3) }); }
function flash(c, t, k = 0.6) { if (t < 0.14) { c.save(); c.globalAlpha = (1 - t / 0.14) * k; c.fillStyle = '#fff'; c.fillRect(0, 0, W, H); c.restore(); } }
function logo(c, x, y, size, alpha = 1, align = 'left') { text(c, 'İzTime', x, y, { size, color: AMBER, alpha, align }); }
// шкала времени с главами и бегунком
function timeline(c, pos, title, t) {
  const x0 = 240, x1 = 1680, y = 900; c.save(); c.globalAlpha = ease(t / 0.3);
  c.fillStyle = 'rgba(246,238,228,0.25)'; rr(c, x0, y - 4, x1 - x0, 8, 4); c.fill();
  c.fillStyle = AMBER; rr(c, x0, y - 4, (x1 - x0) * pos, 8, 4); c.fill();
  for (const ch of chapters) { c.fillStyle = 'rgba(246,238,228,0.7)'; c.fillRect(x0 + (x1 - x0) * ch.t / duration - 1, y - 12, 2, 24); }
  const px = x0 + (x1 - x0) * pos; c.fillStyle = AMBER; c.beginPath(); c.arc(px, y, 18, 0, 7); c.fill(); c.strokeStyle = '#1B1410'; c.lineWidth = 4; c.stroke();
  c.restore(); pill(c, title, clamp(px - 160, 240, 1360), y - 70, { size: 34, alpha: ease(t / 0.3) });
}
// курсор и дуга: «тяни, чтобы вращать»
function dragHint(c, t, len) {
  const u = Math.sin((t / len) * Math.PI * 2 - 1.2), x = W / 2 + u * 360, y = 600;
  c.save(); c.globalAlpha = 0.9 * env(t, len, 0.4, 0.4); c.strokeStyle = AMBER; c.lineWidth = 5; c.setLineDash([6, 16]); c.lineCap = 'round';
  c.beginPath(); c.moveTo(W / 2 - 380, y); c.quadraticCurveTo(W / 2, y - 70, W / 2 + 380, y); c.stroke(); c.setLineDash([]);
  c.fillStyle = INK; c.beginPath(); c.arc(x, y - 35 * (1 - u * u), 26, 0, 7); c.fill(); c.strokeStyle = AMBER; c.lineWidth = 6; c.stroke(); c.restore();
}
function bars(c, x, y, t, on) { // «звук идёт»
  c.save(); c.fillStyle = AMBER; c.globalAlpha = on ? 1 : 0.25;
  for (let i = 0; i < 28; i++) { const h = on ? 14 + Math.abs(Math.sin(t * 9 + i * 1.3) * Math.sin(t * 5.3 + i * 0.7)) * 90 : 10; rr(c, x + i * 20, y - h / 2, 10, h, 5); c.fill(); }
  c.restore();
}
function card(c, x, y, w, h, title, lines, t) {
  const u = ease(t / 0.45); if (u <= 0) return;
  c.save(); c.globalAlpha = u; c.translate((1 - u) * 240, 0);
  c.fillStyle = 'rgba(36,27,20,0.9)'; rr(c, x, y, w, h, 26); c.fill(); c.strokeStyle = 'rgba(224,164,88,0.6)'; c.lineWidth = 2; c.stroke();
  c.fillStyle = AMBER; rr(c, x, y, 10, h, [26, 0, 0, 26]); c.fill(); c.restore();
  text(c, title, x + 44 + (1 - u) * 240, y + 70, { size: 50, alpha: u, shadow: false });
  lines.forEach((s, i) => text(c, s, x + 44 + (1 - u) * 240, y + 124 + i * 44, { size: 31, font: SANS, weight: 500, color: SOFT, alpha: u, shadow: false }));
}

// ---------- сценарий ----------
const BADGES = [['Факт', '#9CCB8E'], ['Версия источника', '#E9C46A'], ['Реконструкция', '#8FB8E0'], ['Допущение', '#C9A6E0']];
const CUTS = [[86, 'Город строится'], [143, 'Караван'], [316, 'Конница'], [446, 'Осада'], [669, 'Атака у ворот'], [940, 'Последний бой']];
const SCRUB = [60, 232, 435, 620, 800, 985];
const NUMS = [[204, '19', 'минут истории'], [622, '15', 'глав'], [1006, '4', 'хроники в сверке']];
const LANGS = [['ҚАЗ', 'kk', 3], ['РУС', 'ru', 2], ['ENG', 'en', 4]];

const SEGS = [], VO = [], IMPACTS = [];
let cursor = 0;
// e — энергия музыки (0–3), tr — переход от предыдущей сцены, vo — [сдвиг, номер реплики]
function seg(beats, def) { const s = { a: cursor, b: cursor + beats * B, ...def }; SEGS.push(s); if (def.vo) VO.push([s.a + def.vo[0], def.vo[1]]); if (def.impact) IMPACTS.push([s.a, def.impact]); cursor = s.b; return s; }

seg(8, { e: 0, vo: [0.4, 0], draw(c, t) {
  c.fillStyle = '#000'; c.fillRect(0, 0, W, H);
  const u = ease(t / 1.4); text(c, '1219', W / 2, 590, { size: 300, align: 'center', alpha: env(t, 8 * B, 1.0, 0.3), ls: 60 - u * 40, shadow: false });
  text(c, 'ОТРАР · ДОЛИНА СЫРДАРЬИ', W / 2, 690, { size: 30, font: SANS, weight: 600, align: 'center', color: AMBER, alpha: env(t - 0.8, 8 * B - 0.8, 0.6, 0.3), ls: 10, shadow: false });
} });
seg(12, { e: 1, scene: 266, tr: 'zoomblur', impact: 1.2, vo: [0.9, 1], draw(c, t) {
  gradBottom(c, 0.78);
  words(c, 'Город, который держался', 140, 820, t - 0.5, { size: 84 }); words(c, 'пять месяцев', 140, 925, t - 1.2, { size: 104, color: AMBER });
} });
CUTS.forEach(([st, name], i) => seg(2, { e: 3, scene: st, tr: ['whipL', 'glitch', 'up', 'zoomblur', 'whipR', 'flash'][i], impact: 0.7, draw(c, t) {
  label(c, name.toUpperCase(), 140, 180, t);
  text(c, `0${i + 1}`, W - 140, 930, { size: 150, align: 'right', alpha: 0.9 * ease(t / 0.2) });
} }));
seg(8, { e: 3, scene: 1040, tr: 'flash', impact: 1.4, draw(c, t) {
  shade(c, 0.66); rays(c, W / 2, 500, t, 0.5 * ease(t / 0.6));
  const u = ease(t / 0.5), s = 1 + (1 - u) * 0.5; c.save(); c.translate(W / 2, 520); c.scale(s, s); logo(c, 0, 40, 250, u, 'center'); c.restore();
  c.save(); c.globalAlpha = ease((t - 0.5) / 0.5); c.fillStyle = AMBER; c.fillRect(W / 2 - 170 * ease((t - 0.5) / 0.6), 618, 340 * ease((t - 0.5) / 0.6), 3); c.restore();
  text(c, 'ИСТОРИЯ В ДВИЖЕНИИ', W / 2, 700, { size: 40, font: SANS, weight: 600, align: 'center', ls: 14, alpha: ease((t - 0.8) / 0.6) });
} });
seg(12, { e: 1, scene: 316, tr: 'dip', impact: 0.8, vo: [0.5, 2], speed: (t) => (t < 8 * B ? 1 : 0), draw(c, t) {
  gradLeft(c, 0.7, 1200); const f = 8 * B;
  if (t < f) typed(c, 'Это не фильм.', 140, 560, t - 0.3, { size: 120, alpha: env(t, f, 0.3, 0.2), cps: 16 });
  else {
    const k = t - f; shade(c, 0.28 * ease(k / 0.3)); flash(c, k, 0.7);
    const s = 1 + (1 - ease(k / 0.3)) * 0.7; c.save(); c.translate(W - 420, 520); c.scale(s, s); c.globalAlpha = ease(k / 0.2);
    c.fillStyle = AMBER; c.beginPath(); c.arc(0, 0, 130, 0, 7); c.fill(); c.fillStyle = '#1B1410'; rr(c, -52, -62, 36, 124, 8); c.fill(); rr(c, 16, -62, 36, 124, 8); c.fill(); c.restore();
    words(c, 'Здесь можно', 140, 500, k - 0.1, { size: 110 }); words(c, 'остановиться.', 140, 630, k - 0.4, { size: 110, color: AMBER });
  }
} });
seg(12, { e: 2, scene: 62, speed: 0.5, tr: 'zoomblur', impact: 1.0, vo: [0.5, 7],
  orbit: (t) => { const u = inout(t / (12 * B)); return { target: [0, 9, 14], theta: -0.95 + u * 1.9, phi: 0.5 - u * 0.24, radius: 86 - u * 44 }; },
  draw(c, t) {
    gradBottom(c, 0.8, 480); label(c, 'СВОБОДНАЯ КАМЕРА', 140, 180, t); dragHint(c, t, 12 * B);
    words(c, 'Смотри', 140, 850, t - 0.2, { size: 100 }); words(c, 'с любой стороны', 140, 955, t - 0.5, { size: 100, color: AMBER });
  } });
SCRUB.forEach((st, i) => seg(2, { e: 3, scene: st, tr: i === 0 ? 'glitch' : 'cut', impact: 0.6, draw(c, t) {
  gradBottom(c, 0.85, 460); 
  label(c, 'ГЛАВЫ И ПЕРЕМОТКА', 140, 180, i === 0 ? t : 1);
  text(c, 'Прыгай в любой момент истории', 140, 260, { size: 64, alpha: i === 0 ? ease(t / 0.4) : 1 });
  const prev = i ? SCRUB[i - 1] : 0, pos = (prev + (st - prev) * ease(t / 0.3)) / duration;
  let ci = 0; chapters.forEach((ch, k) => { if (st >= ch.t) ci = k; });
  timeline(c, pos, `${ci + 1}. ${chapters[ci].title}`, i === 0 ? t : 1);
} }));
seg(16, { e: 2, tr: 'up', impact: 1.0, vo: [0.7, 3], draw(c, t) {
  c.fillStyle = DARK; c.fillRect(0, 0, W, H); glow(c, 1400, 400, 1000, 'rgba(224,164,88,0.22)');
  const z = 1 + inout(t / (16 * B)) * 0.07; mock(c, t < 2.4 ? img.paused : img.card, 880, 230, 940, null, ease(t / 0.4), (0.9 + 0.1 * ease(t / 0.5)) * z);
  text(c, 'МЕТКИ', 120, 250, { size: 28, font: SANS, weight: 700, color: AMBER, ls: 8, alpha: ease(t / 0.3), shadow: false });
  typed(c, 'Нажми на метку', 120, 350, t - 0.2, { size: 64 });
  BADGES.forEach(([name, col], i) => { const k = t - 2.4 - i * B; if (k > 0) pill(c, name, 120, 450 + i * 82, { bg: col, size: 34, alpha: ease(k / 0.2), scale: 1 + (1 - ease(k / 0.25)) * 0.5 }); });
  text(c, 'Каждая деталь говорит,', 120, 840, { size: 36, font: SANS, weight: 500, color: SOFT, alpha: ease((t - 5) / 0.5), shadow: false });
  text(c, 'насколько ей можно верить.', 120, 890, { size: 36, font: SANS, weight: 500, color: SOFT, alpha: ease((t - 5.3) / 0.5), shadow: false });
} });
seg(16, { e: 2, tr: 'whipL', impact: 1.0, vo: [0.7, 4], draw(c, t) {
  c.fillStyle = DARK; c.fillRect(0, 0, W, H); glow(c, 500, 700, 1000, 'rgba(181,80,47,0.25)');
  mock(c, img.answer, 1300, 116, 426, [1194, 64, 390, 740], ease(t / 0.4), 0.92 + 0.08 * ease(t / 0.5) + inout(t / (16 * B)) * 0.04);
  text(c, 'ИИ-АССИСТЕНТ', 120, 250, { size: 28, font: SANS, weight: 700, color: AMBER, ls: 8, alpha: ease(t / 0.3), shadow: false });
  const q = 'Сколько воинов было у Гайр-хана?'; const n = Math.floor(clamp((t - 0.5) / 1.6) * q.length);
  c.save(); c.globalAlpha = ease((t - 0.3) / 0.3); c.fillStyle = '#241B14'; rr(c, 120, 300, 980, 96, 48); c.fill(); c.strokeStyle = 'rgba(224,164,88,0.6)'; c.lineWidth = 2; c.stroke(); c.restore();
  text(c, q.slice(0, n) + (n < q.length && Math.floor(t * 4) % 2 ? '|' : ''), 160, 362, { size: 42, font: SANS, weight: 500, alpha: ease((t - 0.4) / 0.3), shadow: false });
  words(c, 'Отвечает только', 120, 540, t - 2.6, { size: 84 }); words(c, 'по источникам', 120, 645, t - 3.0, { size: 84, color: AMBER });
  text(c, '[1] Джувайни · [2] Рашид ад-Дин', 120, 760, { size: 34, font: SANS, weight: 500, color: SOFT, alpha: ease((t - 4.2) / 0.5), shadow: false });
  text(c, 'Нет данных — так и скажет.', 120, 815, { size: 34, font: SANS, weight: 500, color: SOFT, alpha: ease((t - 5) / 0.5), shadow: false });
} });
const LANG_AT = [3.0, 5.6, 8.4]; // когда внутри сцены звучит каждый язык
seg(26, { e: 1, scene: 851.5, speed: 0.6, tr: 'iris', impact: 1.0, vo: [0.4, 8], lang: true, draw(c, t) {
  gradBottom(c, 0.7, 380); gradLeft(c, 0.5, 1000); 
  label(c, 'ТРИ ЯЗЫКА', 140, 180, t); words(c, 'Озвучка и субтитры', 140, 290, t - 0.2, { size: 84 });
  let li = -1; LANG_AT.forEach((at, i) => { if (t >= at) li = i; });
  let x = 140; LANGS.forEach(([l], i) => { x += pill(c, l, x, 400, { size: 50, bg: i === li ? AMBER : 'rgba(36,27,20,0.85)', fg: i === li ? '#1B1410' : INK, alpha: ease((t - 0.6 - i * 0.12) / 0.3), scale: i === li ? 1.12 : 1 }) + 26; });
  const on = li >= 0 && snip && t - LANG_AT[li] < Math.min(2.6, li === 0 ? 2.6 : snip.dur[li]);
  bars(c, 140, 520, t, on);
  // субтитр подгоняется по ширине кадра (раньше длинная строка обрезалась с обеих сторон)
  if (li >= 0 && snip) { const cue = snip.cue[LANGS[li][2]]; c.save(); c.font = `600 54px ${SANS}`; const fw = c.measureText(cue).width; c.restore();
    text(c, cue, W / 2, 900, { size: Math.min(54, Math.floor(54 * (W - 260) / fw)), font: SANS, weight: 600, align: 'center', alpha: env(t - LANG_AT[li], 2.7, 0.25, 0.25) }); }
} });
// живые люди: реплики в облачках над головами
seg(10, { e: 2, scene: 100, tr: 'whipR', impact: 0.9,
  orbit: (t) => { const u = inout(t / (10 * B)); return { target: [-2.5, 5.6, 8], theta: 0.45 - u * 0.2, phi: 0.3 - u * 0.04, radius: 5.5 - u * 0.5 }; },
  draw(c, t) {
    gradBottom(c, 0.75, 420); label(c, 'ЖИВЫЕ ЛЮДИ', 140, 180, t);
    const bub = (x, y, who, line, k) => { if (k <= 0) return; const a = ease(k / 0.25), sc = 0.7 + 0.3 * a; c.save(); c.globalAlpha = a; c.translate(x, y); c.scale(sc, sc);
      c.font = `500 34px ${SANS}`; const w = Math.max(c.measureText(line).width, 200) + 56; c.fillStyle = 'rgba(255,249,238,0.96)'; rr(c, -w / 2, -110, w, 104, 26); c.fill();
      c.beginPath(); c.moveTo(-14, -8); c.lineTo(0, 14); c.lineTo(14, -8); c.fill();
      c.fillStyle = '#a86a24'; c.font = `700 20px ${SANS}`; c.textAlign = 'center'; c.fillText(who.toUpperCase(), 0, -74);
      c.fillStyle = '#2a1d12'; c.font = `500 34px ${SANS}`; c.fillText(line, 0, -30); c.restore(); };
    bub(1180, 360, 'Торговец', 'Ткань из Самарканда!', t - 0.4);
    bub(640, 470, 'Покупательница', 'Почём этот кувшин?', t - 1.6);
    words(c, 'Город живёт', 140, 850, t - 0.3, { size: 100 }); words(c, 'и говорит', 140, 955, t - 0.7, { size: 100, color: AMBER });
  } });
// викторина-осада: верный ответ — удар тарана; на седьмом ударе ворота рушатся
const SIEGE_HITS = [0.4, 2.1, 3.8];   // 4 удара уже нанесены к началу кадра, эти три — 5-й, 6-й и 7-й
seg(14, { e: 2, scene: 322, speed: 0.4, tr: 'up', impact: 1.0,
  cam: [[-10.5, 6.6, 35], [-2.0, 6.0, 17.5], 42],
  enter() { const sg = window.iztime.siege; sg.setActive(true); for (let k = 0; k < 4; k++) sg.hit(true); this.fired = 0; },
  leave() { window.iztime.siege.setActive(false); },
  tick(lt) { const sg = window.iztime.siege; while (this.fired < SIEGE_HITS.length && lt >= SIEGE_HITS[this.fired]) { sg.hit(); this.fired++; } },
  draw(c, t) {
    gradLeft(c, 0.8, 900);
    text(c, 'ПРОВЕРЬ СЕБЯ', 140, 330, { size: 28, font: SANS, weight: 700, color: AMBER, ls: 8, alpha: ease(t / 0.3), shadow: false });
    words(c, 'Верный ответ —', 140, 450, t - 0.1, { size: 84 }); words(c, 'удар тарана', 140, 550, t - 0.35, { size: 84, color: AMBER });
    text(c, 'Семь ударов — и ворота Отрара падут', 140, 640, { size: 36, font: SANS, weight: 500, color: SOFT, alpha: ease((t - 0.8) / 0.5), shadow: false });
    // шкала ударов
    const hits = 4 + SIEGE_HITS.filter((h) => t >= h + 0.6).length, a = ease((t - 0.3) / 0.4);
    text(c, 'ВОРОТА', 140, 735, { size: 24, font: SANS, weight: 800, color: SOFT, ls: 4, alpha: a, shadow: false });
    for (let k = 0; k < 7; k++) { c.save(); c.globalAlpha = a; c.fillStyle = k < hits ? AMBER : 'rgba(255,255,255,0.14)'; rr(c, 290 + k * 62, 712, 52, 24, 6); c.fill(); c.restore(); }
    if (hits >= 7) { const k = ease((t - SIEGE_HITS[2] - 0.6) / 0.3); text(c, 'Ворота пали!', 140, 820, { size: 52, font: SANS, weight: 800, color: '#e07a4a', alpha: k, shadow: false }); }
  } });
seg(8, { e: 2, scene: 944, tr: 'glitch', impact: 0.9, draw(c, t) {
  gradLeft(c, 0.75, 1100); label(c, 'VR-РЕЖИМ', 140, 430, t);
  words(c, 'Гуляй в VR', 140, 560, t - 0.2, { size: 130 });
  text(c, 'Телепорт, руки и полёт — внутри города 1219 года', 140, 640, { size: 40, font: SANS, weight: 500, color: SOFT, alpha: ease((t - 0.8) / 0.5) });
} });
NUMS.forEach(([st, num, lab], i) => seg(4, { e: 3, scene: st, tr: ['flash', 'up', 'whipR', 'zoomblur'][i], impact: 0.8, draw(c, t) {
  gradLeft(c, 0.82, 1200); 
  const u = ease(t / 0.3), s = 1 + (1 - u) * 0.4; c.save(); c.translate(140, 640); c.scale(s, s); text(c, num, 0, 0, { size: 360, color: AMBER, alpha: u }); c.restore();
  text(c, lab, 150, 730, { size: 52, font: SANS, weight: 600, alpha: ease((t - 0.2) / 0.3) });
} }));
seg(20, { e: 3, scene: 30, tr: 'dip', impact: 1.3, vo: [0.5, 9], draw(c, t) {
  shade(c, 0.6); rays(c, 1500, 260, t, 0.25); label(c, 'В ПЛАНАХ', 140, 200, t);
  words(c, 'Дальше — больше', 140, 320, t - 0.1, { size: 110, color: AMBER });
  card(c, 140, 400, 1640, 150, 'Новые истории', ['Қазақ хандығы · Аныракайская битва · Шёлковый путь'], t - 1.2);
  card(c, 140, 570, 1640, 150, 'Новые функции', ['Урок с учителем в VR · голоса всех жителей · свой маршрут по городу'], t - 2.4);
  card(c, 140, 740, 1640, 150, 'Графика и детализация', ['Сканированные модели, лица и одежда по находкам археологов'], t - 3.6);
} });
seg(20, { e: 2, scene: 1062, tr: 'flash', impact: 1.4, vo: [0.9, 6], draw(c, t) {
  shade(c, 0.68); rays(c, W / 2, 440, t, 0.45 * ease(t / 0.8));
  const u = ease(t / 0.6), s = 1 + (1 - u) * 0.4; c.save(); c.translate(W / 2, 440); c.scale(s, s); logo(c, 0, 30, 220, u, 'center'); c.restore();
  text(c, 'Захват Отрара · 1219–1220', W / 2, 560, { size: 46, align: 'center', alpha: ease((t - 0.6) / 0.5) });
  // QR на сайт — по центру под названием
  const q = ease((t - 1.3) / 0.5); if (img.qr && q > 0) {
    c.save(); c.globalAlpha = q; c.translate(W / 2, 745); const sq = (0.85 + 0.15 * q) * (1 + Math.sin(t * 4) * 0.01); c.scale(sq, sq);
    c.shadowColor = 'rgba(0,0,0,0.6)'; c.shadowBlur = 40; c.drawImage(img.qr, -130, -130, 260, 260); c.restore();
  }
  text(c, 'ITFEST 2026 · HISTORY & CULTURE IN MOTION', W / 2, 945, { size: 26, font: SANS, weight: 600, align: 'center', color: SOFT, ls: 8, alpha: ease((t - 2) / 0.6) });
} });
const DUR = cursor;
const segAt = (t) => SEGS.find((s) => t >= s.a && t < s.b) || SEGS[SEGS.length - 1];

// ---------- звук ----------
async function renderAudio() {
  const SR = 48000, ac = new OfflineAudioContext(2, Math.ceil(SR * DUR), SR);
  const out = ac.createDynamicsCompressor(); out.threshold.value = -10; out.ratio.value = 4; out.connect(ac.destination);
  const music = ac.createGain(); music.connect(out); music.gain.setValueAtTime(0.0001, 0); music.gain.linearRampToValueAtTime(0.8, 1.5); music.gain.setValueAtTime(0.8, DUR - 2.5); music.gain.linearRampToValueAtTime(0.0001, DUR - 0.1);
  const duck = ac.createGain(); duck.connect(music);                      // музыка приглушается под голос
  const pump = ac.createGain(); pump.connect(duck);                       // «качание» баса и фона от бочки
  const dec = (u) => fetch(u).then((r) => r.arrayBuffer()).then((b) => ac.decodeAudioData(b));
  const vo = await Promise.all([0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => dec(`/trailer/vo/${i}.mp3`)));
  const say = (buf, at, gain = 1.6, max = 99) => { const s = ac.createBufferSource(); s.buffer = buf; const g = ac.createGain(); g.gain.value = gain; s.connect(g).connect(out); s.start(at, 0, max); const d = Math.min(max, buf.duration); duck.gain.setTargetAtTime(0.38, at - 0.12, 0.08); duck.gain.setTargetAtTime(1, at + d, 0.25); };
  for (const [at, i] of VO) say(vo[i], at);
  const ls = SEGS.find((s) => s.lang);
  if (snip) for (let i = 0; i < 3; i++) say(await dec(`/audio/${vdir(LANGS[i][1])}/${LANGS[i][1]}/${snip.file[i]}`), ls.a + LANG_AT[i], 1.5, 2.8);

  const noise = ac.createBuffer(1, SR * 2, SR); const nd = noise.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  const nz = (at, len, type, f, vol, dest = duck, q = 1) => { const n = ac.createBufferSource(); n.buffer = noise; n.loop = true; const fl = ac.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const g = ac.createGain(); g.gain.setValueAtTime(vol, at); g.gain.exponentialRampToValueAtTime(0.0001, at + len); n.connect(fl).connect(g).connect(dest); n.start(at, Math.random()); n.stop(at + len + 0.02); };
  const kick = (at, vol = 1) => { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(160, at); o.frequency.exponentialRampToValueAtTime(44, at + 0.13); g.gain.setValueAtTime(vol, at); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.3); o.connect(g).connect(duck); o.start(at); o.stop(at + 0.32); pump.gain.setValueAtTime(0.35, at); pump.gain.linearRampToValueAtTime(1, at + B * 0.8); };
  const tone = (type, f, at, len, vol, cut = 1200, dest = pump) => { const o = ac.createOscillator(), g = ac.createGain(), fl = ac.createBiquadFilter(); o.type = type; o.frequency.value = f; fl.type = 'lowpass'; fl.frequency.setValueAtTime(cut, at); fl.frequency.exponentialRampToValueAtTime(Math.max(120, cut * 0.3), at + len); g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(vol, at + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, at + len); o.connect(fl).connect(g).connect(dest); o.start(at); o.stop(at + len + 0.02); };
  const impact = (at, vol) => { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(110, at); o.frequency.exponentialRampToValueAtTime(30, at + 0.7); g.gain.setValueAtTime(0.9 * vol, at); g.gain.exponentialRampToValueAtTime(0.0001, at + 1.6); o.connect(g).connect(music); o.start(at); o.stop(at + 1.7); nz(at, 0.5, 'lowpass', 2200, 0.5 * vol, music); nz(at, 1.4, 'highpass', 6000, 0.12 * vol, music); };
  const riser = (a, b) => { const n = ac.createBufferSource(); n.buffer = noise; n.loop = true; const g = ac.createGain(), f = ac.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.4; f.frequency.setValueAtTime(250, a); f.frequency.exponentialRampToValueAtTime(7000, b); g.gain.setValueAtTime(0.0001, a); g.gain.exponentialRampToValueAtTime(0.34, b); g.gain.setValueAtTime(0.0001, b + 0.01); n.connect(f).connect(g).connect(music); n.start(a); n.stop(b + 0.03); };
  IMPACTS.forEach(([at, v]) => impact(at, v));
  // осада: скрип при замахе, удар бревна с треском досок, на седьмом — обрушение ворот
  const sg = SEGS.find((x) => x.enter && x.cam);
  if (sg) SIEGE_HITS.forEach((h, n) => {
    const at = sg.a + h, hit = at + 0.6;
    for (let k = 0; k < 3; k++) nz(at + k * 0.11, 0.16, 'bandpass', 700 + k * 120, 0.05, music, 9);
    impact(hit, 0.9); nz(hit, 0.35, 'lowpass', 900, 0.5, music, 0.7);
    for (let k = 0; k < 4 + n * 3; k++) nz(hit + 0.02 + Math.random() * 0.25, 0.05 + Math.random() * 0.08, 'bandpass', 1800 + Math.random() * 2500, 0.22, music, 4);
    if (n === SIEGE_HITS.length - 1) {
      impact(hit + 0.05, 1.3); nz(hit, 1.8, 'lowpass', 1400, 0.6, music, 0.6);
      for (let k = 0; k < 26; k++) nz(hit + Math.random() * 1.4, 0.04 + Math.random() * 0.1, 'bandpass', 1200 + Math.random() * 3500, 0.22, music, 5);
      impact(hit + 0.9, 0.9);
    }
  });
  // нарастания перед сменой энергии
  SEGS.forEach((s, i) => { const p = SEGS[i - 1]; if (p && s.e > p.e && s.e >= 2) riser(Math.max(p.a, s.a - 4 * B), s.a); });
  riser(0.3, SEGS[1].a);
  // аккорды по тактам: ре минор — ре минор — си-бемоль — до
  const ROOT = [73.42, 73.42, 58.27, 65.41];
  const CH = [[293.66, 349.23, 440, 587.33], [293.66, 349.23, 440, 587.33], [293.66, 349.23, 466.16, 587.33], [261.63, 329.63, 392, 523.25]];
  const beats = Math.floor(DUR / B);
  for (let n = 0; n < beats; n++) {
    const at = n * B, s = segAt(at + 0.001), e = s.e, bar = Math.floor(n / 4) % 4, inBar = n % 4, last = at + B >= s.b - 0.001;
    if (e === 0) { if (inBar === 0) tone('sawtooth', ROOT[bar], at, B * 4, 0.16, 500, duck); continue; }
    if (at > DUR - 4 * B) { if (inBar === 0) tone('sawtooth', ROOT[0], at, B * 4, 0.2, 700, duck); continue; }
    kick(at, e >= 2 ? 1 : 0.8);
    if (e >= 2 && (inBar === 1 || inBar === 3)) { nz(at, 0.16, 'bandpass', 1900, 0.5, duck, 0.8); nz(at, 0.1, 'highpass', 5000, 0.25); }      // хлопок
    if (e >= 2) for (let k = 0; k < 4; k++) nz(at + k * B / 4, k === 2 ? 0.09 : 0.035, 'highpass', 8000, k === 2 ? 0.2 : 0.11);          // тарелочки
    if (e >= 3 && last) for (let k = 0; k < 4; k++) nz(at + k * B / 4, 0.07, 'bandpass', 1900, 0.3 + k * 0.08, duck);                   // сбивка перед склейкой
    // бас восьмыми, со вторым звуком на октаву выше в быстрых сценах
    for (let k = 0; k < 2; k++) tone('sawtooth', ROOT[bar] * (e >= 3 && k === 1 ? 2 : 1), at + k * B / 2, B * 0.45, 0.34, e >= 3 ? 900 : 520);
    tone('sine', ROOT[bar], at, B * 0.9, 0.3, 200);
    // арпеджио шестнадцатыми
    if (e >= 2) for (let k = 0; k < 4; k++) tone('square', CH[bar][(n * 4 + k * (e >= 3 ? 3 : 1)) % 4] * (e >= 3 && k % 2 ? 2 : 1), at + k * B / 4, B * 0.3, e >= 3 ? 0.075 : 0.05, e >= 3 ? 3800 : 2200);
    else if (inBar % 2 === 0) tone('triangle', CH[bar][(n / 2) % 4 | 0], at, B * 1.4, 0.12, 1800);
    // аккорд-удар в начале такта
    if (e >= 3 && inBar === 0) CH[bar].forEach((f) => tone('sawtooth', f, at, B * 1.6, 0.06, 3000));
  }
  return ac.startRendering();
}

// ---------- кадры ----------
const mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
const cv = mk(), ctx = cv.getContext('2d'), scn = mk(), sctx = scn.getContext('2d'), prev = mk(), pctx = prev.getContext('2d');
let curSeg = null;
function drawFrame(t, dt) {
  const s = segAt(t), lt = t - s.a, o = window.iztime.offline;
  if (curSeg && curSeg !== s) pctx.drawImage(scn, 0, 0);               // последний кадр прошлой сцены — для перехода
  if (s.scene !== undefined) {
    if (curSeg !== s) { curSeg?.leave?.(); o.seek(s.scene); if (s.cam) o.manual(...s.cam); else if (!s.orbit) o.director(); s.enter?.(); }
    if (s.orbit) o.orbit(s.orbit(lt));
    s.tick?.(lt);
    const sp = typeof s.speed === 'function' ? s.speed(lt) : (s.speed ?? 1);
    sctx.drawImage(o.frame(dt * sp, dt), 0, 0, W, H);
  }
  curSeg = s; s.draw(sctx, lt);
  // сборка кадра: переход от прошлой сцены (картинка внутри сцены не дёргается)
  const TRL = { cut: 0, flash: 0.36, glitch: 0.24, whipL: 0.32, whipR: 0.32, up: 0.36, zoomblur: 0.42, dip: 0.5, iris: 0.5 };
  const len = TRL[s.tr] ?? 0, u = len && lt < len ? lt / len : 1, eu = inout(u);
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  const put = (src, dx = 0, dy = 0, sc = 1, a = 1, blur = 0) => { ctx.save(); ctx.globalAlpha = a; if (blur > 0.3) ctx.filter = `blur(${blur.toFixed(1)}px)`; ctx.translate(W / 2 + dx, H / 2 + dy); ctx.scale(sc, sc); ctx.drawImage(src, -W / 2, -H / 2); ctx.restore(); };
  // размытие в движении: несколько полупрозрачных копий вдоль направления
  const smear = (src, dx, dy, k) => { put(src, dx, dy); for (let j = 1; j <= 4; j++) put(src, dx - k * j * 0.06 * Math.sign(dx || 1) * (dx ? 1 : 0), dy - k * j * 0.06 * Math.sign(dy || 1) * (dy ? 1 : 0), 1, 0.22, 0); };
  if (u >= 1) put(scn);
  else if (s.tr === 'flash') { put(u < 0.4 ? prev : scn, 0, 0, u < 0.4 ? 1 + u * 0.1 : 1.04 - (u - 0.4) * 0.07); ctx.save(); ctx.globalAlpha = u < 0.4 ? u / 0.4 : 1 - (u - 0.4) / 0.6; ctx.fillStyle = '#FFF7EC'; ctx.fillRect(0, 0, W, H); ctx.restore(); }
  else if (s.tr === 'whipL' || s.tr === 'whipR') { const d = s.tr === 'whipL' ? -1 : 1, sp = Math.sin(u * Math.PI) * 900; smear(prev, d * W * eu, 0, sp * -d); smear(scn, -d * W * (1 - eu), 0, sp * -d); }
  else if (s.tr === 'up') { const sp = Math.sin(u * Math.PI) * 500; smear(prev, 0, -H * eu, -sp); smear(scn, 0, H * (1 - eu), -sp); }
  else if (s.tr === 'zoomblur') { put(prev, 0, 0, 1 + eu * 0.25, 1 - eu, eu * 18); put(scn, 0, 0, 1.18 - 0.18 * eu, eu, (1 - eu) * 22); }
  else if (s.tr === 'dip') { if (u < 0.5) put(prev, 0, 0, 1, 1 - u * 2); else put(scn, 0, 0, 1.03 - (u - 0.5) * 0.06, (u - 0.5) * 2); }
  else if (s.tr === 'iris') { put(prev); ctx.save(); ctx.beginPath(); ctx.arc(W / 2, H / 2, eu * Math.hypot(W, H) / 2, 0, 7); ctx.clip(); put(scn); ctx.restore(); ctx.save(); ctx.strokeStyle = AMBER; ctx.lineWidth = 6; ctx.globalAlpha = 1 - eu; ctx.beginPath(); ctx.arc(W / 2, H / 2, eu * Math.hypot(W, H) / 2, 0, 7); ctx.stroke(); ctx.restore(); }
  else if (s.tr === 'glitch') {
    // цифровой сбой: полосы со сдвигом и цветное расслоение
    const src = u < 0.5 ? prev : scn, r = (k) => (Math.sin(k * 91.7 + Math.floor(t * 30) * 13.1) + 1) / 2;
    put(src);
    for (let k = 0; k < 9; k++) { const y = r(k) * H, h = 20 + r(k + 5) * 110, dx = (r(k + 9) - 0.5) * 260; ctx.drawImage(src, 0, y, W, h, dx, y, W, h); }
    ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = 0.45; ctx.filter = 'hue-rotate(180deg) saturate(3)'; ctx.drawImage(src, 18, 0); ctx.filter = 'hue-rotate(-60deg) saturate(3)'; ctx.drawImage(src, -18, 0); ctx.restore();
  }
  else put(scn);
  // киношные полосы, виньетка, вход и выход
  const v = ctx.createRadialGradient(W / 2, H / 2, H * 0.45, W / 2, H / 2, H * 0.95); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.5)'); ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, 96); ctx.fillRect(0, H - 96, W, 96);
  const a = Math.max(1 - t / 0.6, (t - (DUR - 1.2)) / 1.2); if (a > 0) shade(ctx, a, '#000');
}
// папка озвучки рассказчика для языка (см. voiceDir в src/stories/otrar.js)
const vdir = (l) => { const v = window.iztime.story.voiceDir; return (typeof v === 'object' ? v[l] : v) || 'otrar'; };
async function prepare() {
  await Promise.all(['paused', 'card', 'answer', 'qr'].map(load));
  const st = window.iztime.story; chapters = st.chapters; duration = st.duration;
  const i = st.subtitles.findIndex((c) => c[2].startsWith('Так продолжалось целый месяц'));
  const idx = await Promise.all(LANGS.map(([, l]) => fetch(`/audio/${vdir(l)}/${l}/index.json`).then((r) => r.json())));
  snip = i >= 0 && idx.every((d) => d[i]) ? { cue: st.subtitles[i], file: idx.map((d) => d[i].file), dur: idx.map((d) => d[i].dur) } : null;
  window.iztime.offline.begin(W, H); window.iztime.offline.muteSiege(); curSeg = null; pctx.fillStyle = '#000'; pctx.fillRect(0, 0, W, H);
}
const save = (name, blob) => fetch(`/api/dev-save?name=${name}`, { method: 'POST', body: blob }).then((r) => r.status);

export async function preview(times) {
  await prepare(); const res = [];
  for (const t of times) {
    const s = segAt(t), o = window.iztime.offline; curSeg = null;
    if (s.scene !== undefined) { window.iztime.siege.setActive(false); o.seek(s.scene); if (s.orbit) o.orbit(s.orbit(0)); else if (s.cam) o.manual(...s.cam); else o.director(); s.enter?.(); const sp = typeof s.speed === 'function' ? 1 : (s.speed ?? 1); const n = Math.round((t - s.a) * FPS); for (let k = 0; k < n; k++) { s.tick?.(k / FPS); o.frame(sp / FPS, 1 / FPS); } curSeg = s; }
    drawFrame(t, 1 / FPS);
    const b = await new Promise((r) => cv.toBlob(r, 'image/png')); res.push(await save(`p_${String(Math.round(t * 10)).padStart(4, '0')}.png`, b));
  }
  window.iztime.offline.end(); return { res, DUR, segs: SEGS.map((s) => +s.a.toFixed(2)) };
}

export async function render({ bitrate = 6_000_000, name = 'iztime_trailer.mp4' } = {}) {
  const total = Math.round(DUR * FPS);
  const st = (window.__trailer = { frame: 0, total, done: false, error: null, stage: 'подготовка' });
  try {
    await prepare();
    const muxer = new Muxer({ target: new ArrayBufferTarget(), video: { codec: 'avc', width: W, height: H }, audio: { codec: 'aac', sampleRate: 48000, numberOfChannels: 2 }, fastStart: 'in-memory', firstTimestampBehavior: 'offset' });
    const venc = new VideoEncoder({ output: (c, m) => muxer.addVideoChunk(c, m), error: (e) => { st.error = String(e); } });
    venc.configure({ codec: 'avc1.640028', width: W, height: H, bitrate, framerate: FPS, avc: { format: 'avc' } });
    st.stage = 'видео';
    for (let i = 0; i < total && !st.error; i++) {
      drawFrame(i / FPS, 1 / FPS);
      const vf = new VideoFrame(cv, { timestamp: Math.round(i * 1e6 / FPS), duration: Math.round(1e6 / FPS) });
      venc.encode(vf, { keyFrame: i % 60 === 0 }); vf.close(); st.frame = i + 1;
      while (venc.encodeQueueSize > 6) await new Promise((r) => setTimeout(r, 4));
      if (i % 20 === 0) await new Promise((r) => setTimeout(r, 0));
    }
    await venc.flush(); venc.close();
    st.stage = 'звук';
    const ab = await renderAudio();
    const aenc = new AudioEncoder({ output: (c, m) => muxer.addAudioChunk(c, m), error: (e) => { st.error = String(e); } });
    aenc.configure({ codec: 'mp4a.40.2', sampleRate: 48000, numberOfChannels: 2, bitrate: 192000 });
    const L = ab.getChannelData(0), R = ab.getChannelData(1), N = 4800;
    // нормализация: пик ровно 0,92 — без перегруза и хрипов
    let pk0 = 0; for (let i = 0; i < L.length; i++) pk0 = Math.max(pk0, Math.abs(L[i]), Math.abs(R[i]));
    if (pk0 > 0) { const k = 0.92 / pk0; for (let i = 0; i < L.length; i++) { L[i] *= k; R[i] *= k; } }
    for (let off = 0; off < L.length; off += N) {
      const n = Math.min(N, L.length - off), d = new Float32Array(n * 2); d.set(L.subarray(off, off + n), 0); d.set(R.subarray(off, off + n), n);
      const ad = new AudioData({ format: 'f32-planar', sampleRate: 48000, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round(off / 48000 * 1e6), data: d });
      aenc.encode(ad); ad.close();
    }
    await aenc.flush(); aenc.close();
    muxer.finalize(); st.stage = 'сохранение';
    const blob = new Blob([muxer.target.buffer], { type: 'video/mp4' }); st.size = blob.size;
    st.saved = await save(name, blob);
    // пиковый уровень звука — проверка, что дорожка не пустая и не перегружена
    let pk = 0; for (let i = 0; i < L.length; i += 7) pk = Math.max(pk, Math.abs(L[i])); st.peak = +pk.toFixed(2);
  } catch (e) { st.error = String(e && e.stack || e); }
  window.iztime.offline.end(); st.done = true; return st;
}
