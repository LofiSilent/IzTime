// Казахская фраза для трейлера голосом Gemini TTS: в наших проверках он произносит казахский чище, чем ElevenLabs.
// Запуск: node trailer/vo_kk.mjs  → trailer/vo/kk.wav, затем проверка распознаванием речи.
import fs from 'node:fs';
const env = Object.fromEntries(fs.readFileSync('.env', 'utf8').split('\n').filter((l) => l.includes('=')).map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()]));
const TEXT = 'Бұл бір ай бойы жалғасты.';
const VOICE = process.argv[2] || 'Algenib';
const STYLE = 'Сен — тарихи сериалдың жанды, жігерлі баяндаушысысың. Қазақ тілінде анық, табиғи айт. Тек мына мәтінді оқы:';
const key = env.GEMINI_API_KEY;
const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-tts-preview:generateContent', {
  method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
  body: JSON.stringify({ contents: [{ parts: [{ text: `${STYLE} ${TEXT}` }] }], generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: VOICE } } } } }),
});
const j = await r.json();
const part = j.candidates?.[0]?.content?.parts?.find((p) => p.inlineData)?.inlineData;
if (!part) { console.error('нет звука:', JSON.stringify(j).slice(0, 300)); process.exit(1); }
const pcm = Buffer.from(part.data, 'base64'), rate = Number((part.mimeType.match(/rate=(\d+)/) || [])[1] || 24000);
const h = Buffer.alloc(44);
h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVE', 8); h.write('fmt ', 12); h.writeUInt32LE(16, 16);
h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34);
h.write('data', 36); h.writeUInt32LE(pcm.length, 40);
const wavBuf = Buffer.concat([h, pcm]); fs.writeFileSync('trailer/vo/kk.wav', wavBuf);
console.log('kk.wav', (pcm.length / rate / 2).toFixed(2), 'с, голос', VOICE);
// проверка: что услышит распознаватель
const asr = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-pro:generateContent', {
  method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
  body: JSON.stringify({ contents: [{ parts: [{ inlineData: { mimeType: 'audio/wav', data: wavBuf.toString('base64') } }, { text: 'Transcribe verbatim in Kazakh Cyrillic. Output only the transcript.' }] }], generationConfig: { temperature: 0 } }),
}).then((x) => x.json());
console.log('распознано:', asr.candidates?.[0]?.content?.parts?.map((p) => p.text).join('').trim(), '| ожидалось:', TEXT);
