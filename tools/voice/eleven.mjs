// Озвучка фраз напрямую через API ElevenLabs: одна фраза — один файл, без нарезки.
// Запуск: node tools/voice/eleven.mjs <lang> <ids: 0-81 | 1,5,7> [--model=eleven_v3] [--voice=id] [--out=папка] [--test]
// --test: файлы кладутся в --out, index.json не трогается.
// Ключ берётся из .env (ELEVENLABS_API_KEY), в код и в логи не попадает.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { otrarSubs } from '../../src/stories/otrar.subs.js';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const env = Object.fromEntries(fs.readFileSync(path.join(ROOT, '.env'), 'utf8').split('\n').filter((l) => l.includes('=')).map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()]));

const [lang, idArg, ...rest] = process.argv.slice(2);
const opt = (k, d) => { const a = rest.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const TEST = rest.includes('--test');
// какой ключ из .env брать: --key=ELEVENLABS_API_KEY_2 (по умолчанию ELEVENLABS_API_KEY)
// все ключи ELEVENLABS_API_KEY* из .env; когда у одного кончаются знаки — берём следующий
const KEYS = Object.keys(env).filter((k) => /^ELEVENLABS_API_KEY/.test(k)).sort().reverse().map((k) => env[k]).filter(Boolean);
if (!KEYS.length) { console.error('Нет ключа ElevenLabs в .env'); process.exit(1); }
let KEY = KEYS[0];
const MODEL = opt('model', 'eleven_v3');
const VOICE = opt('voice', 'SOYHLrjzK2X1ezoPC6cr'); // Harry — Fierce Warrior (premade)
const VOICE_NAME = 'Harry (ElevenLabs)';
const COL = { ru: 2, kk: 3, en: 4 }[lang];
if (!COL || !idArg) { console.error('node tools/voice/eleven.mjs <ru|kk|en> <0-81|1,5,7> [--test --out=...]'); process.exit(1); }
const ids = idArg.includes('-') && !idArg.includes(',')
  ? (([a, b]) => Array.from({ length: b - a + 1 }, (_, k) => a + k))(idArg.split('-').map(Number))
  : idArg.split(',').map(Number);
const OUT = opt('out', path.join(ROOT, 'public/audio/otrar', lang));
fs.mkdirSync(OUT, { recursive: true });
const TMP = fs.mkdtempSync(path.join(process.env.TMPDIR || '/tmp', 'iztime-eleven-'));
const idxFile = path.join(OUT, 'index.json');
const index = !TEST && fs.existsSync(idxFile) ? JSON.parse(fs.readFileSync(idxFile, 'utf8')) : {};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// убираем тишину в начале и в конце, оставляя по 60 мс
function trimWav(file) {
  const buf = fs.readFileSync(file);
  const at = buf.indexOf(Buffer.from('data'));
  const pcmBuf = buf.subarray(at + 8, at + 8 + buf.readUInt32LE(at + 4));
  const pcm = new Int16Array(pcmBuf.buffer.slice(pcmBuf.byteOffset, pcmBuf.byteOffset + pcmBuf.length));
  const rate = 24000, win = 240;
  const level = [];
  for (let s = 0; s < pcm.length; s += win) { let m = 0; for (let k = s; k < Math.min(s + win, pcm.length); k++) m = Math.max(m, Math.abs(pcm[k])); level.push(m); }
  const peak = [...level].sort((a, b) => a - b)[Math.floor(level.length * 0.95)] || 1;
  const thr = peak * 0.03;
  let a = level.findIndex((v) => v > thr); let b = level.length - 1 - [...level].reverse().findIndex((v) => v > thr);
  if (a < 0) { a = 0; b = level.length - 1; }
  const pad = Math.round(0.06 * rate);
  const s0 = Math.max(0, a * win - pad), s1 = Math.min(pcm.length, (b + 1) * win + pad);
  const seg = Buffer.from(pcm.slice(s0, s1).buffer);
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + seg.length, 4); h.write('WAVE', 8); h.write('fmt ', 12); h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34);
  h.write('data', 36); h.writeUInt32LE(seg.length, 40);
  fs.writeFileSync(file, Buffer.concat([h, seg]));
  return +((s1 - s0) / rate).toFixed(2);
}

async function tts(text) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${VOICE}?output_format=mp3_44100_128`, {
      method: 'POST',
      headers: { 'xi-api-key': KEY, 'content-type': 'application/json', accept: 'audio/mpeg' },
      body: JSON.stringify({ text, model_id: MODEL }),
    });
    if (r.ok) return Buffer.from(await r.arrayBuffer());
    const body = await r.text();
    if (r.status === 401 && /quota_exceeded/.test(body) && KEYS.indexOf(KEY) < KEYS.length - 1) { KEY = KEYS[KEYS.indexOf(KEY) + 1]; console.warn('  знаки на ключе кончились — следующий ключ'); attempt--; continue; }
    if (r.status === 429 || r.status >= 500) { console.warn(`  ${r.status}, повтор через ${5 * (attempt + 1)} с`); await sleep(5000 * (attempt + 1)); continue; }
    throw new Error(`ElevenLabs ${r.status}: ${body.slice(0, 300)}`);
  }
  throw new Error('ElevenLabs: не удалось после повторов');
}

let chars = 0;
for (const i of ids) {
  // --text= заменяет текст для голоса (только для одной фразы): например, упростить кавычки и дефисы,
  // если модель на них сбивается. Субтитры при этом не меняются.
  let text = (ids.length === 1 && opt('text', '')) || otrarSubs[i][COL];
  if (lang === 'ru') text = text.replace(/Отрар/g, 'О́трар').replace(/отрар/g, 'о́трар'); // без ударения звучит как «Атрар»
  const name = String(i).padStart(3, '0');
  const mp3 = path.join(TMP, `${name}.mp3`), wavF = path.join(TMP, `${name}.wav`), out = path.join(OUT, `${name}.m4a`);
  const audio = await tts(text);
  chars += text.length;
  fs.writeFileSync(mp3, audio);
  execFileSync('afconvert', ['-f', 'WAVE', '-d', 'LEI16@24000', '-c', '1', mp3, wavF]);
  const dur = trimWav(wavF);
  execFileSync('afconvert', ['-f', 'm4af', '-d', 'aac', '-b', '64000', wavF, out]);
  if (TEST) fs.copyFileSync(mp3, path.join(OUT, `${name}.mp3`));
  index[i] = { file: `${name}.m4a`, dur, window: +(otrarSubs[i][1] - otrarSubs[i][0]).toFixed(2), voice: VOICE_NAME, model: MODEL };
  console.log(`${lang} ${name}: ${dur} с, ${text.length} симв.`);
  if (!TEST) fs.writeFileSync(idxFile, JSON.stringify(index, null, 1)); // сохраняем после каждой фразы
}
console.log(`готово: ${ids.length} фраз, ${chars} символов`);
