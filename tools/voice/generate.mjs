// Озвучка рассказчика: каждая фраза субтитров → аудио (Gemini TTS) → AAC .m4a (afconvert, macOS).
// Запуск: node tools/voice/generate.mjs [ru|kk|en ...] [--batch] [--model=...] [--out=папка]
// --batch: одна глава = один запрос (экономит дневной лимит), запись режется на фразы по паузам.
// Ключ читается из .env (GEMINI_API_KEY) и никуда не сохраняется. Готовые файлы не перезаписываются.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { otrarSubs } from '../../src/stories/otrar.subs.js';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const env = Object.fromEntries(fs.readFileSync(path.join(ROOT, '.env'), 'utf8').split('\n').filter((l) => l.includes('=')).map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()]));
const ARGS = process.argv.slice(2);
const opt = (k, d) => (ARGS.find((a) => a.startsWith(`--${k}=`)) || '').split('=')[1] || d;
const MODEL = opt('model', 'gemini-3.1-flash-tts-preview');
const BATCH = ARGS.includes('--batch');
const OUTROOT = opt('out', path.join(ROOT, 'public/audio/otrar'));
const VOICE = 'Algenib'; // выбран автором проекта из четырёх проб
const COL = { ru: 2, kk: 3, en: 4 };
const STYLE = {
  ru: 'Ты — увлечённый рассказчик исторического сериала для подростков. Рассказывай живо и энергично, как захватывающую историю: меняй темп, делай выразительные паузы перед важным, подчёркивай ключевые слова голосом, звучи естественно, как живой человек, а не диктор:',
  kk: 'Сен — жасөспірімдерге арналған тарихи сериалдың қызық баяндаушысысың. Қазақ тілінде жанды, жігерлі, қызықты әңгіме сияқты айт: қарқынды өзгерт, маңызды жердің алдында мәнерлі кідіріс жаса, негізгі сөздерді дауыспен ерекшеле, диктор емес, тірі адам сияқты табиғи сөйле:',
  en: 'You are a passionate narrator of a history series for teenagers. Tell it with energy, like a gripping story: vary the pace, pause before key moments, stress the important words, sound like a real person, not an announcer:',
};
const langsArg = ARGS.filter((a) => !a.startsWith('--'));
const langs = langsArg.length ? langsArg : ['ru', 'kk', 'en'];
const TMP = fs.mkdtempSync(path.join(process.env.TMPDIR || '/tmp', 'iztime-voice-'));

function wav(pcm, rate) {
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVE', 8); h.write('fmt ', 12); h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34);
  h.write('data', 36); h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// произношение: в русском «Отрар» без ударения звучит как «Атрар»
const SAY = { ru: (t) => t.replace(/Отрар/g, 'О́трар').replace(/Отырар/g, 'Оты́рар') };
async function tts(text, lang, extra = '') {
  text = SAY[lang] ? SAY[lang](text) : text;
  for (let attempt = 0; attempt < 8; attempt++) {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
      method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
      body: JSON.stringify({ contents: [{ parts: [{ text: `${STYLE[lang]}${extra} ${text}` }] }], generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: VOICE } } } } }),
    });
    const j = await r.json().catch(() => ({}));
    if (r.status === 429 && /per_day/.test(j.error?.message || '')) throw new Error('дневной лимит модели исчерпан — продолжите завтра (готовые файлы сохранятся)');
    if (r.status === 429 || r.status >= 500) { const wait = 8000 * (attempt + 1); console.log(`  ${r.status}, жду ${wait / 1000} с`); await sleep(wait); continue; }
    if (!r.ok) throw new Error(`${r.status} ${j.error?.message || ''}`);
    const part = j.candidates?.[0]?.content?.parts?.find((p) => p.inlineData)?.inlineData;
    if (!part) { console.log('  нет аудио, повтор'); await sleep(3000); continue; }
    const raw = Buffer.from(part.data, 'base64');
    if (/wav/.test(part.mimeType)) return raw;
    return wav(raw, Number((part.mimeType.match(/rate=(\d+)/) || [])[1] || 24000));
  }
  throw new Error('не удалось получить аудио');
}

// --- нарезка записи главы на фразы: ИИ отмечает начало каждой фразы, разрез подтягивается к тишине ---
async function alignStarts(wavBuf, paragraphs) {
  const prompt = `This audio is a narrator reading these ${paragraphs.length} paragraphs in order:\n` +
    paragraphs.map((p, i) => `[${i}] ${p}`).join('\n') +
    `\nReturn ONLY JSON: an array of ${paragraphs.length} numbers — the time in seconds when each paragraph starts being spoken.`;
  for (let attempt = 0; attempt < 4; attempt++) {
    const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent', {
      method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
      body: JSON.stringify({ contents: [{ parts: [{ inlineData: { mimeType: 'audio/wav', data: wavBuf.toString('base64') } }, { text: prompt }] }], generationConfig: { responseMimeType: 'application/json', temperature: 0 } }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { await sleep(5000 * (attempt + 1)); continue; }
    try { const arr = JSON.parse(j.candidates[0].content.parts[0].text); if (Array.isArray(arr) && arr.length === paragraphs.length) return arr.map(Number); } catch { /* повтор */ }
  }
  return null;
}
function silences(pcm, rate) {
  const frame = Math.round(rate * 0.02), rms = [];
  for (let i = 0; i + frame <= pcm.length; i += frame) { let s = 0; for (let k = 0; k < frame; k++) s += pcm[i + k] * pcm[i + k]; rms.push(Math.sqrt(s / frame)); }
  const thr = Math.max(...rms) * 0.03, runs = []; let st = -1;
  rms.forEach((v, i) => { if (v < thr) { if (st < 0) st = i; } else if (st >= 0) { if (i - st >= 6) runs.push(((st + i) / 2) * 0.02); st = -1; } });
  return runs; // середины пауз (с)
}
// запасной способ: n-1 самых длинных пауз внутри записи — границы абзацев
function splitByPauses(pcm, rate, n) {
  const fr = Math.round(rate * 0.02), rms = [];
  for (let i = 0; i + fr <= pcm.length; i += fr) { let s = 0; for (let k = 0; k < fr; k++) s += pcm[i + k] * pcm[i + k]; rms.push(Math.sqrt(s / fr)); }
  const thr = Math.max(...rms) * 0.03, runs = []; let st = -1;
  rms.forEach((v, i) => { if (v < thr) { if (st < 0) st = i; } else if (st >= 0) { runs.push([st, i]); st = -1; } });
  const inner = runs.filter(([a, b]) => a > 10 && b < rms.length - 10).sort((x, y) => (y[1] - y[0]) - (x[1] - x[0])).slice(0, n - 1).sort((x, y) => x[0] - y[0]);
  if (inner.length !== n - 1) return null;
  // паузы между абзацами должны быть заметно длиннее пауз внутри фраз
  const shortest = Math.min(...inner.map(([a, b]) => b - a));
  const next = runs.filter(([a, b]) => a > 10 && b < rms.length - 10).map(([a, b]) => b - a).sort((x, y) => y - x)[n - 1] || 0;
  if (shortest < 22 || shortest < next * 1.15) return null;
  const first = Math.max(0, rms.findIndex((v) => v >= thr) - 3);
  const cuts = [first, ...inner.map(([a, b]) => (a + b) >> 1), rms.length];
  return cuts.slice(0, -1).map((c, i) => wav(Buffer.from(pcm.slice(c * fr, cuts[i + 1] * fr).buffer), rate));
}
async function splitChapter(wavBuf, paragraphs) {
  const rate = wavBuf.readUInt32LE(24);
  const pcm = new Int16Array(wavBuf.buffer, wavBuf.byteOffset + 44, (wavBuf.length - 44) >> 1);
  const starts = await alignStarts(wavBuf, paragraphs);
  const fallback = () => splitByPauses(pcm, rate, paragraphs.length);
  if (!starts) return fallback();
  const sil = silences(pcm, rate);
  const total = pcm.length / rate;
  const snap = (x) => sil.filter((v) => Math.abs(v - x) < 1.3).sort((a, b) => Math.abs(a - x) - Math.abs(b - x))[0];
  const cuts = [starts[0] > 0.8 ? (snap(starts[0]) ?? Math.max(0, starts[0] - 0.15)) : 0];
  for (let i = 1; i < starts.length; i++) {
    const c = snap(starts[i]) ?? starts[i] - 0.15;
    if (c <= cuts[cuts.length - 1] + 0.5 || c >= total - 0.3) return fallback();
    cuts.push(c);
  }
  cuts.push(total);
  return cuts.slice(0, -1).map((c, i) => wav(Buffer.from(pcm.slice(Math.round(c * rate), Math.round(cuts[i + 1] * rate)).buffer), rate));
}

if (BATCH) {
  const { otrar } = await import('../../src/stories/otrar.js');
  const chStarts = otrar.chapters.map((c) => c.t).concat([otrar.duration]);
  const PAUSE = { ru: ' Между абзацами делай паузу ровно в две секунды.', kk: ' Абзацтар арасында дәл екі секунд кідіріс жаса.', en: ' Pause for exactly two seconds between paragraphs.' };
  for (const lang of langs) {
    const dir = path.join(OUTROOT, lang); fs.mkdirSync(dir, { recursive: true });
    const idxFile = path.join(dir, 'index.json');
    const index = fs.existsSync(idxFile) ? JSON.parse(fs.readFileSync(idxFile, 'utf8')) : {};
    const only = opt('only', '') ? opt('only').split(',').map(Number) : null; // номера глав с 1
    for (let k = 0; k < chStarts.length - 1; k++) {
      if (only && !only.includes(k + 1)) continue;
      const ids = otrarSubs.map((c, i) => i).filter((i) => otrarSubs[i][0] >= chStarts[k] && otrarSubs[i][0] < chStarts[k + 1]);
      const todo = ids.filter((i) => !(index[i] && fs.existsSync(path.join(dir, index[i].file))));
      if (!todo.length) continue;
      const text = todo.map((i) => otrarSubs[i][COL[lang]]).join('\n\n');
      const parts = await splitChapter(await tts(text, lang, PAUSE[lang]), todo.map((i) => otrarSubs[i][COL[lang]]));
      if (!parts) { console.log(`${lang} глава ${k + 1}: не удалось разрезать на ${todo.length} фраз — пропуск (повторите без --batch)`); continue; }
      parts.forEach((buf, j) => {
        const i = todo[j], out = path.join(dir, `${String(i).padStart(3, '0')}.m4a`), tmpWav = path.join(TMP, `${lang}-${i}.wav`);
        fs.writeFileSync(tmpWav, buf);
        execFileSync('afconvert', ['-f', 'm4af', '-d', 'aac', '-b', '64000', tmpWav, out]);
        const rate = buf.readUInt32LE(24);
        index[i] = { file: path.basename(out), dur: +((buf.length - 44) / (rate * 2)).toFixed(2), window: +(otrarSubs[i][1] - otrarSubs[i][0]).toFixed(2) };
      });
      fs.writeFileSync(idxFile, JSON.stringify(index, null, 1));
      console.log(`${lang} глава ${k + 1}: ${todo.length} фраз`);
      await sleep(1500);
    }
  }
  fs.rmSync(TMP, { recursive: true, force: true });
  console.log('готово');
  process.exit(0);
}

for (const lang of langs) {
  const dir = path.join(OUTROOT, lang);
  fs.mkdirSync(dir, { recursive: true });
  const idxFile = path.join(dir, 'index.json');
  const index = fs.existsSync(idxFile) ? JSON.parse(fs.readFileSync(idxFile, 'utf8')) : {};
  for (let i = 0; i < otrarSubs.length; i++) {
    const cue = otrarSubs[i];
    const out = path.join(dir, `${String(i).padStart(3, '0')}.m4a`);
    if (fs.existsSync(out) && index[i]) continue;
    const text = cue[COL[lang]];
    const wavBuf = await tts(text, lang);
    const tmpWav = path.join(TMP, `${lang}-${i}.wav`);
    fs.writeFileSync(tmpWav, wavBuf);
    execFileSync('afconvert', ['-f', 'm4af', '-d', 'aac', '-b', '64000', tmpWav, out]);
    const dur = (wavBuf.length - 44) / 48000;
    index[i] = { file: path.basename(out), dur: +dur.toFixed(2), window: +(cue[1] - cue[0]).toFixed(2) };
    fs.writeFileSync(idxFile, JSON.stringify(index, null, 1));
    console.log(`${lang} ${i}: ${dur.toFixed(1)} с (окно ${(cue[1] - cue[0]).toFixed(0)} с)${dur > cue[1] - cue[0] ? '  ⚠ длиннее окна' : ''}`);
    await sleep(600);
  }
}
fs.rmSync(TMP, { recursive: true, force: true });
console.log('готово');
