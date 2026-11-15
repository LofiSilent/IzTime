// Режет запись vidIQ (кусок из vidiq_chunks) на отдельные фразы и кладёт в public/audio/otrar/<lang>/.
// Запуск: node tools/voice/vidiq_split.mjs <файл.mp3> <lang> <n куска> [--out=папка] [--ids=файл.json] [--texts=файл.txt]
// Границы фраз размечает Gemini (gemini-2.5-flash) по тексту, разрез подтягивается к ближайшей паузе.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { otrarSubs } from '../../src/stories/otrar.subs.js';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const env = Object.fromEntries(fs.readFileSync(path.join(ROOT, '.env'), 'utf8').split('\n').filter((l) => l.includes('=')).map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()]));
const [mp3, lang, n, ...rest] = process.argv.slice(2);
const opt = (k, d) => (rest.find((a) => a.startsWith(`--${k}=`)) || '').split('=')[1] || d;
const OUT = opt('out', path.join(ROOT, 'public/audio/otrar'));
const COL = { ru: 2, kk: 3, en: 4 };
const ids = JSON.parse(fs.readFileSync(opt('ids', path.join(ROOT, `tools/voice/chunks/${lang}-${n}.json`)), 'utf8'));
const texts = opt('texts', '') ? fs.readFileSync(opt('texts'), 'utf8').split('\n\n') : ids.map((i) => otrarSubs[i][COL[lang]]);
const TMP = fs.mkdtempSync(path.join(process.env.TMPDIR || '/tmp', 'iztime-split-'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function wav(pcm, rate) {
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVE', 8); h.write('fmt ', 12); h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34);
  h.write('data', 36); h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}

// mp3 -> wav 24 кГц моно
const full = path.join(TMP, 'full.wav');
execFileSync('afconvert', ['-f', 'WAVE', '-d', 'LEI16@24000', '-c', '1', mp3, full]);
let buf = fs.readFileSync(full);
// afconvert может добавить свои блоки — найдём блок data
const dataAt = buf.indexOf(Buffer.from('data'));
const pcmBuf = buf.subarray(dataAt + 8, dataAt + 8 + buf.readUInt32LE(dataAt + 4));
const rate = 24000;
const pcm = new Int16Array(pcmBuf.buffer, pcmBuf.byteOffset, pcmBuf.length >> 1);
const clean = wav(Buffer.from(pcmBuf), rate);

async function alignStarts() {
  const prompt = `This audio is a narrator reading these ${texts.length} paragraphs in order:\n` + texts.map((p, i) => `[${i}] ${p}`).join('\n') +
    `\nReturn ONLY JSON: an array of ${texts.length} numbers — the time in seconds when each paragraph starts being spoken. Be precise to 0.1 s.`;
  for (let a = 0; a < 4; a++) {
    const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent', {
      method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
      body: JSON.stringify({ contents: [{ parts: [{ inlineData: { mimeType: 'audio/wav', data: clean.toString('base64') } }, { text: prompt }] }], generationConfig: { responseMimeType: 'application/json', temperature: 0 } }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { console.log('разметка:', r.status, j.error?.message?.slice(0, 120)); await sleep(6000 * (a + 1)); continue; }
    try { const arr = JSON.parse(j.candidates[0].content.parts[0].text); if (Array.isArray(arr) && arr.length === texts.length) return arr.map(Number); } catch { /* повтор */ }
  }
  throw new Error('не удалось разметить фразы');
}
function silences() {
  const frame = Math.round(rate * 0.02), rms = [];
  for (let i = 0; i + frame <= pcm.length; i += frame) { let s = 0; for (let k = 0; k < frame; k++) s += pcm[i + k] * pcm[i + k]; rms.push(Math.sqrt(s / frame)); }
  const thr = Math.max(...rms) * 0.03, runs = []; let st = -1;
  rms.forEach((v, i) => { if (v < thr) { if (st < 0) st = i; } else if (st >= 0) { if (i - st >= 5) runs.push(((st + i) / 2) * 0.02); st = -1; } });
  return runs;
}

// Границы фраз: выбираем среди реальных пауз так, чтобы длины кусков соответствовали длине текста,
// а сами паузы были длинными (между абзацами ElevenLabs молчит дольше, чем внутри фразы). Динамическое программирование.
function pauseRuns() {
  const frame = Math.round(rate * 0.01), rms = [];
  for (let i = 0; i + frame <= pcm.length; i += frame) { let s2 = 0; for (let k = 0; k < frame; k++) s2 += pcm[i + k] * pcm[i + k]; rms.push(Math.sqrt(s2 / frame)); }
  const sorted = [...rms].sort((a, b) => a - b), thr = Math.max(sorted[Math.floor(sorted.length * 0.95)] * 0.025, 20);
  const runs = []; let st = -1;
  rms.forEach((v, i) => { if (v < thr) { if (st < 0) st = i; } else if (st >= 0) { if (i - st >= 15) runs.push({ t: ((st + i) / 2) * 0.01, len: (i - st) * 0.01, a: st * 0.01, b: i * 0.01 }); st = -1; } });
  const first = rms.findIndex((v) => v >= thr) * 0.01;
  return { runs, first: Math.max(0, first - 0.05) };
}
const { runs, first } = pauseRuns();
const total = pcm.length / rate;
const chars = texts.map((x) => x.replace(/\s+/g, ' ').length);
const sumC = chars.reduce((a, b) => a + b, 0);
const N = texts.length, J = runs.length;
const pausesTotal = (N - 1) * 0.7;
const spc = (total - first - pausesTotal) / sumC;
const expDur = chars.map((c) => c * spc);
const segCost = (d, e) => ((d - e) / (0.22 * e + 0.8)) ** 2;
const pauseBonus = (r) => -4 * Math.min(r.len, 1.0);
// dp[k][j]: граница после фразы k (0..N-2) стоит в паузе j
const INF = 1e18;
const dp = Array.from({ length: N - 1 }, () => new Float64Array(J).fill(INF));
const from = Array.from({ length: N - 1 }, () => new Int32Array(J).fill(-1));
for (let j = 0; j < J; j++) dp[0][j] = segCost(runs[j].a - first, expDur[0]) + pauseBonus(runs[j]);
for (let k = 1; k < N - 1; k++) {
  for (let j = k; j < J; j++) {
    let best = INF, bi = -1;
    for (let i = k - 1; i < j; i++) {
      if (dp[k - 1][i] >= INF) continue;
      const d = runs[j].a - runs[i].b;
      if (d < 0.5) continue;
      const c = dp[k - 1][i] + segCost(d, expDur[k]);
      if (c < best) { best = c; bi = i; }
    }
    if (bi >= 0) { dp[k][j] = best + pauseBonus(runs[j]); from[k][j] = bi; }
  }
}
let bestJ = -1, bestC = INF;
for (let j = 0; j < J; j++) {
  if (dp[N - 2][j] >= INF) continue;
  const c = dp[N - 2][j] + segCost(total - runs[j].b, expDur[N - 1]);
  if (c < bestC) { bestC = c; bestJ = j; }
}
if (bestJ < 0) throw new Error('не удалось подобрать границы');
const picked = new Array(N - 1);
for (let k = N - 2, j = bestJ; k >= 0; k--) { picked[k] = j; j = from[k][j]; }
// ручные поправки после проверки распознаванием: --shift=20:-1,40:+1 (граница после фразы k на n пауз раньше/позже)
for (const pair of opt('shift', '').split(',').filter(Boolean)) {
  const [k, n] = pair.split(':').map(Number);
  picked[k] = Math.max(0, Math.min(J - 1, picked[k] + n));
}
// режем внутри паузы: конец фразы — начало паузы + 0.25 с, начало следующей — конец паузы − 0.12 с
// куски встык, без промежутков: ничего из записи не теряется
const segs = [];
let s0 = first;
for (let k = 0; k < N; k++) {
  const r = k < N - 1 ? runs[picked[k]] : null;
  const cut = r ? r.a + Math.min(0.3, r.len * 0.6) : total;
  segs.push([s0, cut]);
  s0 = cut;
}
const dir = path.join(OUT, lang); fs.mkdirSync(dir, { recursive: true });
const idxFile = path.join(dir, 'index.json');
const index = fs.existsSync(idxFile) ? JSON.parse(fs.readFileSync(idxFile, 'utf8')) : {};
ids.forEach((i, k) => {
  const seg = wav(Buffer.from(pcm.slice(Math.round(segs[k][0] * rate), Math.round(segs[k][1] * rate)).buffer), rate);
  const tmp = path.join(TMP, `${i}.wav`), out = path.join(dir, `${String(i).padStart(3, '0')}.m4a`);
  fs.writeFileSync(tmp, seg);
  execFileSync('afconvert', ['-f', 'm4af', '-d', 'aac', '-b', '64000', tmp, out]);
  index[i] = { file: path.basename(out), dur: +((seg.length - 44) / (rate * 2)).toFixed(2), window: +(otrarSubs[i][1] - otrarSubs[i][0]).toFixed(2), voice: 'Harry (ElevenLabs via vidIQ)' };
});
fs.writeFileSync(idxFile, JSON.stringify(index, null, 1));
fs.rmSync(TMP, { recursive: true, force: true });
console.log(`${lang}-${n}: ${ids.length} фраз нарезано; длительности: ${ids.map((i) => index[i].dur).join(', ')}`);
