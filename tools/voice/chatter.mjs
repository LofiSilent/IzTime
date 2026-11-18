// Озвучка реплик в облачках (src/stories/otrar.chatter.js) голосами Gemini TTS.
// Реплики одного голоса и языка идут одним запросом, запись режется на фразы по паузам (с проверкой разметкой ИИ).
// Запуск: node tools/voice/chatter.mjs [ru|kk|en ...]  → public/audio/otrar-v3/chatter/<lang>/<id>_<n>.m4a + index.json
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { otrarChatter } from '../../src/stories/otrar.chatter.js';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const env = Object.fromEntries(fs.readFileSync(path.join(ROOT, '.env'), 'utf8').split('\n').filter((l) => l.includes('=')).map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()]));
const MODEL = process.env.TTS_MODEL || 'gemini-3.1-flash-tts-preview';
const COL = { ru: 0, kk: 1, en: 2 };
// голос по типу говорящего
const VOICE = { talk: 'Orus', sell: 'Puck', buy: 'Kore', elders: 'Iapetus', guard: 'Fenrir', caravan: 'Achird', troops: 'Alnilam', supply: 'Umbriel', night: 'Enceladus', hashar: 'Umbriel' };
const voiceOf = (id) => VOICE[id] || (id.startsWith('camp') ? 'Fenrir' : id.startsWith('exile') ? (id === 'exile1' ? 'Leda' : 'Sadaltager') : 'Orus');
const MOOD = {
  ru: { warm: 'весело и зазывно, как торговец на базаре', stern: 'твёрдо и коротко, как воин', sad: 'тихо и горько', whisper: 'шёпотом', old: 'неторопливо, как мудрый старик', '': 'живо и естественно, как в обычном разговоре' },
  kk: { warm: 'базардағы саудагердей көңілді, шақыра', stern: 'жауынгердей нық әрі қысқа', sad: 'ақырын әрі мұңды', whisper: 'сыбырлап', old: 'асықпай, дана қарттай', '': 'әдеттегі әңгімедегідей жанды әрі табиғи' },
  en: { warm: 'cheerfully, like a trader calling out in a bazaar', stern: 'firmly and briefly, like a soldier', sad: 'quietly and bitterly', whisper: 'in a whisper', old: 'slowly, like a wise old man', '': 'lively and natural, like everyday talk' },
};
const LEAD = {
  ru: (m) => `Произнеси эти реплики жителя средневекового города ${m}. Между репликами делай паузу примерно в полторы секунды. Читай только реплики:`,
  kk: (m) => `Ортағасырлық қала тұрғынының мына сөздерін ${m} айт. Сөздер арасында шамамен бір жарым секунд кідір. Тек сөздерді оқы:`,
  en: (m) => `Say these lines of a medieval townsperson ${m}. Pause for about one and a half seconds between lines. Read only the lines:`,
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const wav = (pcm, rate) => { const h = Buffer.alloc(44); h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVE', 8); h.write('fmt ', 12); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(pcm.length, 40); return Buffer.concat([h, pcm]); };

// ElevenLabs (ENGINE=eleven): по реплике на запрос, голоса — стандартные голоса библиотеки ElevenLabs
const EL_VOICE = { Kore: 'XrExE9yKIg1WjnnlVkGX', Leda: 'pFZP5JQG7iQjIQuC4Bku', Puck: 'N2lVS1w4EtoT3dr4eOWO', Orus: 'iP95p4xoKVk53GoZ742B', Iapetus: 'pqHfZKP75CvOlQylNhV4',
  Fenrir: 'pNInz6obpgDQGcFmaJgB', Achird: 'cjVigY5qzO86Huf0OWal', Alnilam: 'IKne3meq5aSn9XLyUdCD', Umbriel: 'nPczCjzI2devNBz1zQrb', Enceladus: 'CwhRBWXzGAHq8TQ4Fs17', Sadaltager: 'JBFqnCBsd6RMkjVDRZzb' };
const EL_KEYS = Object.keys(env).filter((k) => /^ELEVENLABS_API_KEY/.test(k)).sort().reverse().map((k) => env[k]);
async function ttsEleven(line, voice) {
  for (const key of EL_KEYS) {
    const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${EL_VOICE[voice] || 'TxGEqnHWrfWFTfGW9XjX'}?output_format=pcm_24000`, { method: 'POST', headers: { 'xi-api-key': key, 'content-type': 'application/json' }, body: JSON.stringify({ text: line, model_id: 'eleven_v3' }) });
    if (r.ok) return wav(Buffer.from(await r.arrayBuffer()), 24000);
    const t = await r.text(); if (!/quota_exceeded/.test(t)) throw new Error(`ElevenLabs ${r.status} ${t.slice(0, 120)}`);
  }
  throw new Error('лимит ElevenLabs исчерпан на всех ключах');
}
async function tts(text, voice) {
  for (let a = 0; a < 6; a++) {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
      method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
      body: JSON.stringify({ contents: [{ parts: [{ text }] }], generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } } } }),
    });
    const j = await r.json().catch(() => ({}));
    if (r.status === 429 && /per_day/.test(j.error?.message || '')) throw new Error('дневной лимит исчерпан');
    if (r.status === 429 || r.status >= 500) { await sleep(8000 * (a + 1)); continue; }
    if (!r.ok) throw new Error(`${r.status} ${j.error?.message || ''}`);
    const part = j.candidates?.[0]?.content?.parts?.find((p) => p.inlineData)?.inlineData;
    if (!part) { await sleep(3000); continue; }
    return wav(Buffer.from(part.data, 'base64'), Number((part.mimeType.match(/rate=(\d+)/) || [])[1] || 24000));
  }
  throw new Error('нет аудио');
}
// паузы в записи: границы фраз
function split(buf, n) {
  const rate = buf.readUInt32LE(24), pcm = new Int16Array(buf.buffer, buf.byteOffset + 44, (buf.length - 44) >> 1);
  const fr = Math.round(rate * 0.02), rms = [];
  for (let i = 0; i + fr <= pcm.length; i += fr) { let s = 0; for (let k = 0; k < fr; k++) s += pcm[i + k] * pcm[i + k]; rms.push(Math.sqrt(s / fr)); }
  const thr = Math.max(...rms) * 0.03; const runs = []; let st = -1;
  rms.forEach((v, i) => { if (v < thr) { if (st < 0) st = i; } else if (st >= 0) { runs.push([st, i]); st = -1; } });
  // n-1 самых длинных пауз внутри записи — это границы реплик
  const inner = runs.filter(([a, b]) => a > 5 && b < rms.length - 5).sort((x, y) => (y[1] - y[0]) - (x[1] - x[0])).slice(0, n - 1).sort((x, y) => x[0] - y[0]);
  if (inner.length !== n - 1 || inner.some(([a, b]) => b - a < 20)) return null; // пауза меньше 0,4 с — не доверяем
  let first = rms.findIndex((v) => v >= thr), last = rms.length - 1 - [...rms].reverse().findIndex((v) => v >= thr);
  const bounds = [[first, inner[0]?.[0] ?? last]];
  inner.forEach(([, b], k) => bounds.push([b, inner[k + 1]?.[0] ?? last]));
  return bounds.map(([a, b]) => wav(Buffer.from(pcm.slice(Math.max(0, a - 4) * fr, Math.min(rms.length, b + 6) * fr).buffer), rate));
}

const langs = process.argv.slice(2).length ? process.argv.slice(2) : ['ru', 'kk', 'en'];
const TMP = fs.mkdtempSync(path.join(process.env.TMPDIR || '/tmp', 'iztime-chat-'));
// группы: один голос + одно настроение
const groups = new Map();
for (const g of otrarChatter) {
  const key = `${voiceOf(g.id)}|${g.tone || ''}`;
  if (!groups.has(key)) groups.set(key, []);
  g.lines.forEach((ln, n) => groups.get(key).push({ id: `${g.id}_${n}`, ln }));
}
for (const lang of langs) {
  const dir = path.join(ROOT, 'public/audio/otrar-v3/chatter', lang); fs.mkdirSync(dir, { recursive: true });
  const idxFile = path.join(dir, 'index.json');
  const index = fs.existsSync(idxFile) ? JSON.parse(fs.readFileSync(idxFile, 'utf8')) : {};
  for (const [key, items] of groups) {
    const todo = items.filter((x) => !index[x.id]);
    if (!todo.length) continue;
    const [voice, tone] = key.split('|');
    // не больше 6 реплик за запрос — так паузы надёжнее
    for (let s = 0; s < todo.length; s += 6) {
      const part = todo.slice(s, s + 6);
      const text = `${LEAD[lang](MOOD[lang][tone])}\n\n${part.map((x) => x.ln[COL[lang]]).join('\n\n')}`;
      let pieces = null;
      if (process.env.ENGINE === 'eleven') {
        try { pieces = []; for (const x of part) pieces.push(await ttsEleven(x.ln[COL[lang]], voice)); }
        catch (e) { console.log(`${lang} ${key}: ${e.message}`); if (/лимит/.test(e.message)) break; pieces = null; }
      }
      for (let attempt = 0; attempt < 2 && !pieces && process.env.ENGINE !== 'eleven'; attempt++) {
        try { pieces = part.length === 1 ? [await tts(text, voice)] : split(await tts(text, voice), part.length); }
        catch (e) { if (/лимит/.test(e.message)) throw e; console.log(`${lang} ${key}: ${e.message}`); break; }
      }
      if (!pieces) { console.log(`${lang} ${key}: не разрезалось — пропуск`); continue; }
      pieces.forEach((buf, k) => {
        const x = part[k], tmp = path.join(TMP, `${x.id}.wav`), out = path.join(dir, `${x.id}.m4a`);
        fs.writeFileSync(tmp, buf);
        execFileSync('afconvert', ['-f', 'm4af', '-d', 'aac', '-b', '48000', tmp, out]);
        index[x.id] = path.basename(out); index[`${x.id}.dur`] = +((buf.length - 44) / (buf.readUInt32LE(24) * 2)).toFixed(2);
      });
      fs.writeFileSync(idxFile, JSON.stringify(index, null, 1));
      console.log(`${lang} ${key}: ${part.length}`);
      await sleep(1200);
    }
  }
}
fs.rmSync(TMP, { recursive: true, force: true });
console.log('готово');
