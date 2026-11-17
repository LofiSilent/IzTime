// Пробные варианты двух реплик трейлера: «Отрар» (без «аканья») и «История в движении».
// Каждый вариант озвучивается голосом Harry и проверяется фонетической записью (Gemini), а не обычным распознаванием,
// которое само «исправляет» произношение. Запуск: node trailer/vo_fix.mjs
import fs from 'node:fs';
const env = Object.fromEntries(fs.readFileSync('.env', 'utf8').split('\n').filter((l) => l.includes('=')).map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()]));
const VARIANTS = {
  otrar_d: 'Тысяча двести девятнадцатый год. Otrar.',
  otrar_e: 'Тысяча двести девятнадцатый год. О́трар.',
  otrar_f: 'Тысяча двести девятнадцатый год. Отырар.',
  otrar_g: 'Тысяча двести девятнадцатый год. Город — Отрар, с буквой «О».',
};
fs.mkdirSync('trailer/vo/try', { recursive: true });
const ipa = async (file) => {
  const data = fs.readFileSync(file).toString('base64');
  const j = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-pro:generateContent', {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
    body: JSON.stringify({ contents: [{ parts: [{ inlineData: { mimeType: 'audio/mpeg', data } }, { text: 'Give a narrow phonetic transcription (IPA) of exactly what is heard, including vowel reduction and stress. Do not normalize spelling. Then on a new line, in Russian, say how the first vowel of the place name is pronounced (о or а) and whether any word sounds broken.' }] }], generationConfig: { temperature: 0 } }),
  }).then((r) => r.json());
  return j.candidates?.[0]?.content?.parts?.map((p) => p.text).join('').trim();
};
for (const [name, text] of Object.entries(VARIANTS)) {
  const f = `trailer/vo/try/${name}.mp3`;
  if (!fs.existsSync(f)) {
    const r = await fetch('https://api.elevenlabs.io/v1/text-to-speech/SOYHLrjzK2X1ezoPC6cr?output_format=mp3_44100_128', { method: 'POST', headers: { 'xi-api-key': env.ELEVENLABS_API_KEY, 'content-type': 'application/json' }, body: JSON.stringify({ text, model_id: 'eleven_v3' }) });
    if (!r.ok) { console.log(name, 'ошибка', r.status, (await r.text()).slice(0, 160)); continue; }
    fs.writeFileSync(f, Buffer.from(await r.arrayBuffer()));
  }
  console.log(`\n== ${name}: ${text}\n${await ipa(f)}`);
}
