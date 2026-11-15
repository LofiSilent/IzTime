// Готовит куски текста для озвучки в vidIQ (ElevenLabs): ≤ 4900 символов, по границам фраз.
// vidIQ берёт 28 кредитов за каждую начатую 1000 символов запроса, поэтому крупные куски дешевле.
// Результат: tools/voice/chunks/<lang>-<n>.txt и .json (номера фраз в куске).
import fs from 'node:fs';
import path from 'node:path';
import { otrarSubs } from '../../src/stories/otrar.subs.js';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const OUT = path.join(ROOT, 'tools/voice/chunks'); fs.mkdirSync(OUT, { recursive: true });
const COL = { ru: 2, kk: 3, en: 4 }, MAX = 4900;
let total = 0;
for (const lang of Object.keys(COL)) {
  const chunks = []; let cur = { ids: [], text: '' };
  otrarSubs.forEach((c, i) => {
    const add = (cur.text ? '\n\n' : '') + c[COL[lang]];
    if (cur.text.length + add.length > MAX) { chunks.push(cur); cur = { ids: [], text: '' }; }
    cur.text += (cur.text ? '\n\n' : '') + c[COL[lang]]; cur.ids.push(i);
  });
  chunks.push(cur);
  chunks.forEach((ch, n) => {
    fs.writeFileSync(path.join(OUT, `${lang}-${n + 1}.txt`), ch.text);
    fs.writeFileSync(path.join(OUT, `${lang}-${n + 1}.json`), JSON.stringify(ch.ids));
    const cost = Math.ceil(ch.text.length / 1000) * 28; total += cost;
    console.log(`${lang}-${n + 1}: ${ch.ids.length} фраз, ${ch.text.length} символов, ~${cost} кредитов`);
  });
}
console.log(`итого ~${total} кредитов`);
