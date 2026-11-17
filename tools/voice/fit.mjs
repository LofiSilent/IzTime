// Подгоняет время субтитров под реальную длину озвучки (для каждого языка отдельно).
// Фразы остаются внутри своей главы; если места мало — речь ускоряется (не больше чем на 15%).
// Результат пишется в public/audio/otrar/<lang>/index.json: start, end, rate.
import fs from 'node:fs';
import path from 'node:path';
import { otrar } from '../../src/stories/otrar.js';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const subs = otrar.subtitles;
const chStarts = otrar.chapters.map((c) => c.t).concat([otrar.duration]);
const GAP = 0.45, HEAD = 0.6, TAIL = 0.5, MAXRATE = 1.22;
const report = [];

for (const lang of ['ru', 'kk', 'en']) {
  const f = path.join(ROOT, 'public/audio', (typeof otrar.voiceDir === 'object' ? otrar.voiceDir[lang] : otrar.voiceDir) || otrar.id, lang, 'index.json');
  if (!fs.existsSync(f)) { report.push(`${lang}: нет озвучки`); continue; }
  const idx = JSON.parse(fs.readFileSync(f, 'utf8'));
  let carry = 0; // конец последней фразы предыдущей главы: если она не уместилась, следующая глава начинается позже
  for (let k = 0; k < chStarts.length - 1; k++) {
    const a = Math.max(chStarts[k] + HEAD, carry + GAP), b = chStarts[k + 1] - TAIL;
    const ids = subs.map((c, i) => i).filter((i) => subs[i][0] >= chStarts[k] && subs[i][0] < chStarts[k + 1] && idx[i]);
    if (!ids.length) continue;
    const need = ids.reduce((s, i) => s + idx[i].dur, 0) + GAP * (ids.length - 1);
    const rate = Math.min(MAXRATE, Math.max(1, need / (b - a)));
    // сначала пробуем сохранить исходные моменты фраз, иначе укладываем плотно
    let t = a, ok = true;
    const lay = [];
    for (const i of ids) {
      const d = idx[i].dur / rate;
      const s = Math.max(t, Math.min(subs[i][0], b - d));
      lay.push([i, s, s + d]); t = s + d + GAP;
    }
    if (lay[lay.length - 1][2] > b + 0.01) { ok = false; }
    carry = lay[lay.length - 1][2];
    for (const [i, s, e] of lay) { idx[i].start = +s.toFixed(2); idx[i].end = +(e + 0.35).toFixed(2); idx[i].rate = +rate.toFixed(3); }
    const over = lay[lay.length - 1][2] - b;
    if (!ok) report.push(`${lang}: глава ${k + 1} не помещается на ${over.toFixed(1)} с (скорость ${rate.toFixed(2)})`);
    else if (rate > 1.001) report.push(`${lang}: глава ${k + 1} — речь ускорена до ${rate.toFixed(2)}`);
  }
  fs.writeFileSync(f, JSON.stringify(idx, null, 1));
}
console.log(report.length ? report.join('\n') : 'всё помещается без ускорения');
