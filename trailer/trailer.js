// Трейлер İzTime: собирается в браузере из живой 3D-сцены, кадр за кадром (WebCodecs → mp4).
// Запуск из консоли на странице плеера (сервер разработки):
//   const T = await import('/trailer/trailer.js'); T.render();            — весь ролик → trailer/out/iztime_trailer.mp4
//   T.preview([2, 8, 19, 25, 31, 42, 51, 57, 63, 73]);                    — отдельные кадры → trailer/out/p_*.png
import { Muxer, ArrayBufferTarget } from 'mp4-muxer';

const W = 1920, H = 1080, FPS = 30, DUR = 78;
const AMBER = '#E0A458', INK = '#F6EEE4', SOFT = '#CDBFAB', DARK = '#120D0A';
const SERIF = 'Georgia, "Times New Roman", serif', SANS = '-apple-system, "Helvetica Neue", Arial, sans-serif';
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ease = (u) => { u = clamp(u); return 1 - (1 - u) ** 3; };
const inout = (u) => { u = clamp(u); return u * u * (3 - 2 * u); };
// появление и исчезновение: 0 → 1 за fin секунд, в конце обратно за fout
const env = (t, len, fin = 0.5, fout = 0.4) => Math.min(ease(t / fin), ease((len - t) / fout));

const img = {};
const load = (name) => new Promise((res, rej) => { const i = new Image(); i.onload = () => { img[name] = i; res(); }; i.onerror = rej; i.src = `/trailer/ui/${name}.png`; });

// ---------- рисование ----------
function text(c, s, x, y, { size = 60, font = SERIF, weight = 700, color = INK, alpha = 1, align = 'left', ls = 0, shadow = true } = {}) {
  c.save(); c.globalAlpha = clamp(alpha); c.font = `${weight} ${size}px ${font}`; c.fillStyle = color; c.textAlign = align; c.textBaseline = 'alphabetic';
  if ('letterSpacing' in c) c.letterSpacing = `${ls}px`;
  if (shadow) { c.shadowColor = 'rgba(0,0,0,0.65)'; c.shadowBlur = size * 0.35; c.shadowOffsetY = size * 0.04; }
  c.fillText(s, x, y); c.restore();
}
// слова появляются по очереди, каждое поднимается снизу
function words(c, s, x, y, t, o = {}) {
  const { size = 60, font = SERIF, weight = 700, color = INK, accent = [], stagger = 0.09, alpha = 1 } = o;
  c.save(); c.font = `${weight} ${size}px ${font}`; let cx = x;
  s.split(' ').forEach((w, i) => {
    const u = ease((t - i * stagger) / 0.45);
    text(c, w, cx, y + (1 - u) * size * 0.45, { size, font, weight, color: accent.includes(i) ? AMBER : color, alpha: u * alpha });
    cx += c.measureText(`${w} `).width;
  });
  c.restore();
}
function rr(c, x, y, w, h, r) { c.beginPath(); c.roundRect(x, y, w, h, r); }
function shade(c, a, color = DARK) { c.save(); c.globalAlpha = clamp(a); c.fillStyle = color; c.fillRect(0, 0, W, H); c.restore(); }
function gradLeft(c, a = 0.85, w = 1100) { const g = c.createLinearGradient(0, 0, w, 0); g.addColorStop(0, `rgba(18,13,10,${a})`); g.addColorStop(1, 'rgba(18,13,10,0)'); c.fillStyle = g; c.fillRect(0, 0, w, H); }
function gradBottom(c, a = 0.8, h = 420) { const g = c.createLinearGradient(0, H - h, 0, H); g.addColorStop(0, 'rgba(18,13,10,0)'); g.addColorStop(1, `rgba(18,13,10,${a})`); c.fillStyle = g; c.fillRect(0, H - h, W, h); }
function pill(c, s, x, y, { size = 30, bg = AMBER, fg = '#1B1410', alpha = 1, scale = 1 } = {}) {
  c.save(); c.globalAlpha = clamp(alpha); c.font = `700 ${size}px ${SANS}`; const w = c.measureText(s).width + size * 1.5, h = size * 1.9;
  c.translate(x + w / 2, y); c.scale(scale, scale); c.fillStyle = bg; rr(c, -w / 2, -h / 2, w, h, h / 2); c.fill();
  c.fillStyle = fg; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(s, 0, 2); c.restore(); return w;
}
// окно браузера с кадром интерфейса; crop = [sx, sy, sw, sh] в пикселях исходной картинки
function mock(c, image, x, y, w, crop, alpha = 1, scale = 1) {
  const [sx, sy, sw, sh] = crop || [0, 0, image.width, image.height]; const h = w * sh / sw, bar = 34;
  c.save(); c.globalAlpha = clamp(alpha); c.translate(x + w / 2, y + (h + bar) / 2); c.scale(scale, scale); c.translate(-w / 2, -(h + bar) / 2);
  c.shadowColor = 'rgba(0,0,0,0.6)'; c.shadowBlur = 70; c.shadowOffsetY = 26; c.fillStyle = '#241B14'; rr(c, 0, 0, w, h + bar, 18); c.fill(); c.shadowColor = 'transparent';
  ['#E0705A', '#E0A458', '#8FBF7A'].forEach((col, i) => { c.fillStyle = col; c.beginPath(); c.arc(24 + i * 22, bar / 2, 6, 0, 7); c.fill(); });
  c.save(); rr(c, 0, bar, w, h, [0, 0, 18, 18]); c.clip(); c.drawImage(image, sx, sy, sw, sh, 0, bar, w, h); c.restore();
  c.strokeStyle = 'rgba(224,164,88,0.5)'; c.lineWidth = 2; rr(c, 0, 0, w, h + bar, 18); c.stroke(); c.restore();
}
function finish(c, t) {
  // киношные полосы, виньетка и плавный вход и выход
  const v = c.createRadialGradient(W / 2, H / 2, H * 0.45, W / 2, H / 2, H * 0.95); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.5)');
  c.fillStyle = v; c.fillRect(0, 0, W, H);
  c.fillStyle = '#000'; c.fillRect(0, 0, W, 96); c.fillRect(0, H - 96, W, 96);
  const a = Math.max(1 - t / 0.8, (t - (DUR - 1.2)) / 1.2); if (a > 0) shade(c, a, '#000');
}
function flash(c, t) { if (t < 0.12) { c.save(); c.globalAlpha = (1 - t / 0.12) * 0.55; c.fillStyle = '#fff'; c.fillRect(0, 0, W, H); c.restore(); } }
function logo(c, x, y, size, alpha = 1, align = 'left') { text(c, 'İzTime', x, y, { size, color: AMBER, alpha, align }); }

// ---------- сценарий ----------
const BADGES = [['Факт', '#9CCB8E'], ['Версия источника', '#E9C46A'], ['Реконструкция', '#8FB8E0'], ['Допущение', '#C9A6E0']];
const CUTS = [[71, 'Торговый город'], [143, 'Караван'], [320, 'Войско у стен'], [531, 'Пять месяцев осады'], [962, 'Последний бой']];
const NUMS = [[443, '19', 'минут истории'], [622, '15', 'глав'], [832, '124', 'фразы рассказчика'], [1006, '3', 'языка: қазақша, русский, English']];
let langCue = null;

const SEGS = [
  { a: 0, b: 4.2, draw(c, t) {
    c.fillStyle = '#000'; c.fillRect(0, 0, W, H);
    const u = ease(t / 1.6); text(c, '1219', W / 2, 590, { size: 300, align: 'center', color: INK, alpha: env(t, 4.2, 1.2, 0.5), ls: 60 - u * 40, shadow: false });
    text(c, 'ОТРАР · ДОЛИНА СЫРДАРЬИ', W / 2, 690, { size: 30, font: SANS, weight: 600, align: 'center', color: AMBER, alpha: env(t - 1, 3.2, 0.8, 0.5), ls: 10, shadow: false });
  } },
  { a: 4.2, b: 10.5, scene: 28.5, draw(c, t) {
    gradBottom(c, 0.75); flash(c, t);
    words(c, 'Город, который держался', 140, 820, t - 0.9, { size: 84 });
    words(c, 'пять месяцев', 140, 925, t - 1.8, { size: 104, color: AMBER });
  } },
  ...CUTS.map(([st, name], i) => ({ a: 10.5 + i * 1.2, b: 10.5 + (i + 1) * 1.2, scene: st, draw(c, t) {
    flash(c, t); text(c, name.toUpperCase(), 140, 180, { size: 28, font: SANS, weight: 700, color: AMBER, ls: 8, alpha: ease(t / 0.3) });
    text(c, `0${i + 1}`, W - 140, 930, { size: 150, align: 'right', color: INK, alpha: 0.9 * ease(t / 0.25) });
  } })),
  { a: 16.5, b: 21, scene: 1040, draw(c, t) {
    shade(c, 0.62); flash(c, t);
    const u = ease(t / 1.2); logo(c, W / 2, 560 + (1 - u) * 30, 250, u, 'center');
    c.save(); c.globalAlpha = ease((t - 0.8) / 0.8); c.fillStyle = AMBER; c.fillRect(W / 2 - 170 * ease((t - 0.8) / 0.9), 618, 340 * ease((t - 0.8) / 0.9), 3); c.restore();
    text(c, 'ИСТОРИЯ В ДВИЖЕНИИ', W / 2, 700, { size: 40, font: SANS, weight: 600, align: 'center', ls: 14, alpha: ease((t - 1.3) / 0.8) });
  } },
  { a: 21, b: 27.5, scene: 316, speed: (t) => (t < 3.6 ? 1 : 0), draw(c, t) {
    gradLeft(c, 0.7, 1200);
    if (t < 3.6) words(c, 'Это не фильм.', 140, 560, t - 0.5, { size: 120, alpha: env(t, 3.6, 0.4, 0.3) });
    else {
      const k = t - 3.6; shade(c, 0.28 * ease(k / 0.4)); flash(c, k);
      const s = 1 + (1 - ease(k / 0.35)) * 0.6; c.save(); c.translate(W - 420, 520); c.scale(s, s); c.globalAlpha = ease(k / 0.25);
      c.fillStyle = AMBER; c.beginPath(); c.arc(0, 0, 130, 0, 7); c.fill(); c.fillStyle = '#1B1410'; rr(c, -52, -62, 36, 124, 8); c.fill(); rr(c, 16, -62, 36, 124, 8); c.fill(); c.restore();
      words(c, 'Здесь можно', 140, 500, k - 0.2, { size: 110 }); words(c, 'остановиться.', 140, 630, k - 0.6, { size: 110, color: AMBER });
    }
  } },
  { a: 27.5, b: 38, draw(c, t) {
    c.fillStyle = DARK; c.fillRect(0, 0, W, H); const g = c.createRadialGradient(1400, 400, 50, 1400, 400, 1000); g.addColorStop(0, 'rgba(224,164,88,0.20)'); g.addColorStop(1, 'rgba(224,164,88,0)'); c.fillStyle = g; c.fillRect(0, 0, W, H);
    const z = 1 + inout(t / 10.5) * 0.06; mock(c, t < 3 ? img.paused : img.card, 800, 210, 1020, null, ease(t / 0.6), (0.92 + 0.08 * ease(t / 0.7)) * z);
    text(c, 'МЕТКИ', 120, 250, { size: 28, font: SANS, weight: 700, color: AMBER, ls: 8, alpha: ease(t / 0.5), shadow: false });
    words(c, 'Нажми на метку', 120, 350, t - 0.3, { size: 76 });
    BADGES.forEach(([name, col], i) => { const k = t - 3.2 - i * 0.75; if (k > 0) pill(c, name, 120, 450 + i * 82, { bg: col, size: 34, alpha: ease(k / 0.3), scale: 1 + (1 - ease(k / 0.35)) * 0.35 }); });
    text(c, 'Каждая деталь говорит,', 120, 840, { size: 36, font: SANS, weight: 500, color: SOFT, alpha: ease((t - 6.8) / 0.6), shadow: false });
    text(c, 'насколько ей можно верить.', 120, 890, { size: 36, font: SANS, weight: 500, color: SOFT, alpha: ease((t - 7.1) / 0.6), shadow: false });
  } },
  { a: 38, b: 48, draw(c, t) {
    c.fillStyle = DARK; c.fillRect(0, 0, W, H); const g = c.createRadialGradient(500, 700, 50, 500, 700, 1000); g.addColorStop(0, 'rgba(181,80,47,0.22)'); g.addColorStop(1, 'rgba(181,80,47,0)'); c.fillStyle = g; c.fillRect(0, 0, W, H);
    mock(c, img.answer, 1230, 150, 520, [1194, 64, 390, 740], ease(t / 0.6), 0.94 + 0.06 * ease(t / 0.8) + inout(t / 10) * 0.04);
    text(c, 'ИИ-АССИСТЕНТ', 120, 250, { size: 28, font: SANS, weight: 700, color: AMBER, ls: 8, alpha: ease(t / 0.5), shadow: false });
    const q = 'Почему Карача решил сдать город?'; const n = Math.floor(clamp((t - 0.8) / 2.2) * q.length);
    c.save(); c.globalAlpha = ease((t - 0.5) / 0.4); c.fillStyle = '#241B14'; rr(c, 120, 300, 980, 96, 48); c.fill(); c.strokeStyle = 'rgba(224,164,88,0.6)'; c.lineWidth = 2; c.stroke(); c.restore();
    text(c, q.slice(0, n) + (n < q.length && Math.floor(t * 3) % 2 ? '|' : ''), 160, 362, { size: 42, font: SANS, weight: 500, alpha: ease((t - 0.6) / 0.4), shadow: false });
    words(c, 'Отвечает только', 120, 540, t - 3.6, { size: 84 }); words(c, 'по источникам', 120, 645, t - 4.1, { size: 84, color: AMBER });
    text(c, '[1] Джувайни, «Тарих-и джахангушай»', 120, 760, { size: 34, font: SANS, weight: 500, color: SOFT, alpha: ease((t - 5.4) / 0.6), shadow: false });
    text(c, 'Нет данных — так и скажет.', 120, 815, { size: 34, font: SANS, weight: 500, color: SOFT, alpha: ease((t - 6.4) / 0.6), shadow: false });
  } },
  { a: 48, b: 54.5, scene: 758, draw(c, t) {
    gradBottom(c, 0.85, 520); flash(c, t);
    const li = Math.min(2, Math.floor(t / 2.1)); let x = 140;
    ['ҚАЗ', 'РУС', 'ENG'].forEach((l, i) => { x += pill(c, l, x, 200, { size: 44, bg: i === li ? AMBER : 'rgba(36,27,20,0.85)', fg: i === li ? '#1B1410' : INK, alpha: ease((t - i * 0.12) / 0.4), scale: i === li ? 1.08 : 1 }) + 22; });
    const line = langCue ? langCue[[3, 2, 4][li]] : ''; const k = t - li * 2.1;
    const lines = []; let cur = ''; c.font = `600 44px ${SANS}`;
    for (const w of line.split(' ')) { if (c.measureText(`${cur} ${w}`).width > 1500 && cur) { lines.push(cur); cur = w; } else cur = cur ? `${cur} ${w}` : w; } if (cur) lines.push(cur);
    lines.slice(0, 2).forEach((s, i) => text(c, s, W / 2, 850 + i * 60, { size: 44, font: SANS, weight: 600, align: 'center', alpha: env(k, 2.1, 0.3, 0.25) }));
  } },
  { a: 54.5, b: 60, scene: 944, draw(c, t) {
    gradLeft(c, 0.75, 1100); flash(c, t);
    text(c, 'БЕТА', 140, 430, { size: 28, font: SANS, weight: 700, color: AMBER, ls: 8, alpha: ease(t / 0.5) });
    words(c, 'Режим VR', 140, 560, t - 0.3, { size: 130 });
    text(c, 'Встань внутри сцены в шлеме Meta Quest', 140, 640, { size: 40, font: SANS, weight: 500, color: SOFT, alpha: ease((t - 1.2) / 0.6) });
  } },
  ...NUMS.map(([st, num, label], i) => ({ a: 60 + i * 2, b: 62 + i * 2, scene: st, draw(c, t) {
    gradLeft(c, 0.8, 1200); flash(c, t);
    const u = ease(t / 0.4); text(c, num, 140, 640 + (1 - u) * 60, { size: 360, color: AMBER, alpha: u });
    text(c, label, 150, 730, { size: 52, font: SANS, weight: 600, alpha: ease((t - 0.25) / 0.4) });
  } })),
  { a: 68, b: 78, scene: 1062, draw(c, t) {
    shade(c, 0.66); flash(c, t);
    const u = ease(t / 1.0); logo(c, W / 2, 470 + (1 - u) * 30, 220, u, 'center');
    text(c, 'Захват Отрара · 1219–1220', W / 2, 560, { size: 46, align: 'center', alpha: ease((t - 0.8) / 0.7) });
    const k = ease((t - 1.8) / 0.5); c.save(); c.globalAlpha = k; c.font = `700 44px ${SANS}`; const w = c.measureText('iztime.onrender.com').width + 120;
    c.fillStyle = AMBER; rr(c, W / 2 - w / 2, 640, w, 96, 48); c.fill(); c.fillStyle = '#1B1410'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('iztime.onrender.com', W / 2, 690); c.restore();
    text(c, 'ITFEST 2026 · HISTORY & CULTURE IN MOTION', W / 2, 830, { size: 26, font: SANS, weight: 600, align: 'center', color: SOFT, ls: 8, alpha: ease((t - 2.6) / 0.8) });
  } },
];
const segAt = (t) => SEGS.find((s) => t >= s.a && t < s.b) || SEGS[SEGS.length - 1];

// ---------- звук ----------
const VO = [[0.7, 0], [5.3, 1], [21.5, 2], [28.3, 3], [38.9, 4], [48.7, 5], [69.2, 6]];
const HITS = [4.2, 10.5, 11.7, 12.9, 14.1, 15.3, 16.5, 24.6, 27.5, 38, 48, 54.5, 60, 62, 64, 66, 68];
async function renderAudio() {
  const SR = 48000, ac = new OfflineAudioContext(2, SR * DUR, SR);
  const music = ac.createGain(); music.connect(ac.destination);
  music.gain.setValueAtTime(0.0001, 0); music.gain.linearRampToValueAtTime(0.5, 3); music.gain.setValueAtTime(0.5, DUR - 3); music.gain.linearRampToValueAtTime(0.0001, DUR - 0.2);
  const bufs = await Promise.all([0, 1, 2, 3, 4, 5, 6].map((i) => fetch(`/trailer/vo/${i}.mp3`).then((r) => r.arrayBuffer()).then((b) => ac.decodeAudioData(b))));
  // голос; музыка под ним приглушается
  const duck = ac.createGain(); duck.connect(music); duck.gain.value = 1;
  for (const [at, i] of VO) {
    const s = ac.createBufferSource(); s.buffer = bufs[i]; const g = ac.createGain(); g.gain.value = 1.5; s.connect(g).connect(ac.destination); s.start(at);
    duck.gain.setTargetAtTime(0.45, at - 0.15, 0.12); duck.gain.setTargetAtTime(1, at + bufs[i].duration, 0.35);
  }
  // протяжный фон
  const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(300, 0); lp.frequency.linearRampToValueAtTime(900, 16); lp.frequency.setValueAtTime(500, 27); lp.frequency.linearRampToValueAtTime(1100, 68); lp.connect(duck);
  for (const [f, d] of [[73.42, -5], [73.42, 6], [110, -3], [146.83, 4], [220, 2]]) { const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = d; const g = ac.createGain(); g.gain.value = 0.09; o.connect(g).connect(lp); o.start(0); o.stop(DUR); }
  const noise = ac.createBuffer(1, SR * 2, SR); const nd = noise.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  // удар: низкий тон со спадом и щелчок шума
  const hit = (at, vol = 1) => {
    const o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(120, at); o.frequency.exponentialRampToValueAtTime(34, at + 0.5);
    g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(0.9 * vol, at + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, at + 1.3); o.connect(g).connect(music); o.start(at); o.stop(at + 1.4);
    const n = ac.createBufferSource(); n.buffer = noise; const ng = ac.createGain(), nf = ac.createBiquadFilter(); nf.type = 'lowpass'; nf.frequency.value = 1800;
    ng.gain.setValueAtTime(0.35 * vol, at); ng.gain.exponentialRampToValueAtTime(0.0001, at + 0.35); n.connect(nf).connect(ng).connect(music); n.start(at); n.stop(at + 0.4);
  };
  HITS.forEach((at) => hit(at, [16.5, 68, 4.2].includes(at) ? 1.25 : 0.8));
  // нарастание шума перед заставками
  for (const [a, b] of [[14.6, 16.5], [66.2, 68]]) { const n = ac.createBufferSource(); n.buffer = noise; n.loop = true; const g = ac.createGain(), f = ac.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.2; f.frequency.setValueAtTime(300, a); f.frequency.exponentialRampToValueAtTime(5000, b); g.gain.setValueAtTime(0.0001, a); g.gain.exponentialRampToValueAtTime(0.3, b); g.gain.setValueAtTime(0.0001, b + 0.02); n.connect(f).connect(g).connect(music); n.start(a); n.stop(b + 0.05); }
  // пульс и щипковая мелодия (ре минор)
  const pluck = (f, at, vol) => { const o = ac.createOscillator(), g = ac.createGain(), fl = ac.createBiquadFilter(); o.type = 'triangle'; o.frequency.value = f; fl.type = 'lowpass'; fl.frequency.setValueAtTime(2600, at); fl.frequency.exponentialRampToValueAtTime(500, at + 1); g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(vol, at + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, at + 1.8); o.connect(fl).connect(g).connect(duck); o.start(at); o.stop(at + 1.9); };
  const SC = [146.83, 174.61, 196, 220, 261.63, 293.66, 349.23, 392, 440], PH = [0, 3, 4, 3, 5, 4, 2, 3, 6, 5, 4, 3, 4, 2, 0, 3];
  const beat = 0.6; let n = 0;
  for (let t = 4.2; t < DUR - 4; t += beat / 2, n++) {
    const calm = (t > 27.5 && t < 48) || t > 70;
    if (n % 2 === 0) { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(70, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.2); g.gain.setValueAtTime(calm ? 0.16 : 0.42, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3); o.connect(g).connect(duck); o.start(t); o.stop(t + 0.32); }
    if (!(calm && n % 2) && n % 8 !== 7) pluck(SC[PH[n % PH.length]] * (calm ? 1 : (n % 16 > 7 ? 2 : 1)), t, calm ? 0.13 : 0.2);
  }
  return ac.startRendering();
}

// ---------- кадры ----------
const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const ctx = cv.getContext('2d');
let curSeg = null;
function drawFrame(t, dt) {
  const s = segAt(t), lt = t - s.a; const o = window.iztime.offline;
  if (s.scene !== undefined) {
    if (curSeg !== s) o.seek(s.scene);
    const sp = typeof s.speed === 'function' ? s.speed(lt) : (s.speed ?? 1);
    ctx.drawImage(o.frame(dt * sp), 0, 0, W, H);
  }
  curSeg = s; s.draw(ctx, lt); finish(ctx, t);
}
async function prepare() {
  await Promise.all(['paused', 'card', 'answer', 'home', 'player'].map(load));
  const subs = window.iztime.story.subtitles; langCue = subs.find((c) => c[0] <= 761 && c[1] > 761) || subs.find((c) => c[0] > 756);
  window.iztime.offline.begin(W, H); curSeg = null;
}
const save = (name, blob) => fetch(`/api/dev-save?name=${name}`, { method: 'POST', body: blob }).then((r) => r.status);

export async function preview(times) {
  await prepare(); const out = [];
  for (const t of times) {
    const s = segAt(t); curSeg = null;
    if (s.scene !== undefined) { window.iztime.offline.seek(s.scene); const sp = typeof s.speed === 'function' ? 1 : (s.speed ?? 1); for (let k = 0; k < Math.min(60, (t - s.a) * FPS); k++) window.iztime.offline.frame(sp / FPS); curSeg = s; }
    drawFrame(t, 1 / FPS);
    const b = await new Promise((r) => cv.toBlob(r, 'image/png')); out.push(await save(`p_${String(Math.round(t * 10)).padStart(4, '0')}.png`, b));
  }
  window.iztime.offline.end(); return out;
}

export async function render() {
  const st = (window.__trailer = { frame: 0, total: DUR * FPS, done: false, error: null, stage: 'подготовка' });
  try {
    await prepare();
    const muxer = new Muxer({ target: new ArrayBufferTarget(), video: { codec: 'avc', width: W, height: H }, audio: { codec: 'aac', sampleRate: 48000, numberOfChannels: 2 }, fastStart: 'in-memory', firstTimestampBehavior: 'offset' });
    const venc = new VideoEncoder({ output: (c, m) => muxer.addVideoChunk(c, m), error: (e) => { st.error = String(e); } });
    venc.configure({ codec: 'avc1.640028', width: W, height: H, bitrate: 12_000_000, framerate: FPS, avc: { format: 'avc' } });
    st.stage = 'видео';
    for (let i = 0; i < DUR * FPS && !st.error; i++) {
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
    for (let off = 0; off < L.length; off += N) {
      const n = Math.min(N, L.length - off), d = new Float32Array(n * 2); d.set(L.subarray(off, off + n), 0); d.set(R.subarray(off, off + n), n);
      const ad = new AudioData({ format: 'f32-planar', sampleRate: 48000, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round(off / 48000 * 1e6), data: d });
      aenc.encode(ad); ad.close();
    }
    await aenc.flush(); aenc.close();
    muxer.finalize(); st.stage = 'сохранение';
    const blob = new Blob([muxer.target.buffer], { type: 'video/mp4' }); st.size = blob.size;
    st.saved = await save('iztime_trailer.mp4', blob);
  } catch (e) { st.error = String(e && e.stack || e); }
  window.iztime.offline.end(); st.done = true; return st;
}
