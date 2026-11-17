// Озвучка реплик трейлера голосом Harry (ElevenLabs). Запуск: node trailer/vo.mjs
import fs from 'node:fs';
const env = Object.fromEntries(fs.readFileSync('.env', 'utf8').split('\n').filter((l) => l.includes('=')).map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()]));
const LINES = [
  'Тысяча двести девятнадцатый год. О́трар.', // ударение — чтобы «О» не звучала как «А»
  'Город, который держался пять месяцев.',
  'Это не фильм. Здесь можно остановиться.',
  'Нажми на метку — и узнай, что здесь факт, а что догадка.',
  'Спроси — и получи ответ по источникам.',
  'На казахском, русском и английском.',
  'Из-тайм. Исто́рия в движе́нии.', // без ударений фраза обрывалась на «в»
  'Смотри с любой стороны.',
  'Озвучка и субтитры — на трёх языках.',
  'Дальше — больше: новые истории, новые функции, новая графика.',
];
let chars = 0;
for (const [i, text] of LINES.entries()) {
  const f = `trailer/vo/${i}.mp3`; if (fs.existsSync(f)) continue;
  const r = await fetch('https://api.elevenlabs.io/v1/text-to-speech/SOYHLrjzK2X1ezoPC6cr?output_format=mp3_44100_128', { method: 'POST', headers: { 'xi-api-key': env.ELEVENLABS_API_KEY, 'content-type': 'application/json' }, body: JSON.stringify({ text, model_id: 'eleven_v3' }) });
  if (!r.ok) { console.error(i, r.status, (await r.text()).slice(0, 200)); process.exit(1); }
  fs.writeFileSync(f, Buffer.from(await r.arrayBuffer())); chars += text.length; console.log(i, text.length);
}
console.log('символов:', chars);
