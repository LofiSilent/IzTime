// Обрезает тишину в начале и конце каждой фразы озвучки и обновляет длительность в index.json.
// Запуск: node tools/voice/trim.mjs <папка озвучки> [ru kk en]
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
const dir = process.argv[2]; const langs = process.argv.slice(3).length ? process.argv.slice(3) : ['ru', 'kk', 'en'];
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'iztime-trim-'));
for (const lang of langs) {
  const idxFile = path.join(dir, lang, 'index.json'); const idx = JSON.parse(fs.readFileSync(idxFile, 'utf8'));
  let saved = 0;
  for (const [k, e] of Object.entries(idx)) {
    if (e.trimmed) continue;
    const src = path.join(dir, lang, e.file), w = path.join(TMP, 'a.wav'), o = path.join(TMP, 'b.wav');
    execFileSync('afconvert', ['-f', 'WAVE', '-d', 'LEI16@24000', '-c', '1', src, w]);
    const b = fs.readFileSync(w); let off = 12; while (b.toString('ascii', off, off + 4) !== 'data') off += 8 + b.readUInt32LE(off + 4);
    const pcm = new Int16Array(b.buffer, b.byteOffset + off + 8, b.readUInt32LE(off + 4) >> 1);
    const fr = 240, rms = []; for (let i = 0; i + fr <= pcm.length; i += fr) { let s = 0; for (let q = 0; q < fr; q++) s += pcm[i + q] ** 2; rms.push(Math.sqrt(s / fr)); }
    const thr = Math.max(...rms) * 0.04;
    const a = Math.max(0, rms.findIndex((v) => v > thr) - 4), z = Math.min(rms.length, rms.length - [...rms].reverse().findIndex((v) => v > thr) + 6);
    const cut = pcm.slice(a * fr, z * fr);
    const h = Buffer.alloc(44); h.write('RIFF', 0); h.writeUInt32LE(36 + cut.length * 2, 4); h.write('WAVE', 8); h.write('fmt ', 12); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(24000, 24); h.writeUInt32LE(48000, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(cut.length * 2, 40);
    fs.writeFileSync(o, Buffer.concat([h, Buffer.from(cut.buffer)]));
    execFileSync('afconvert', ['-f', 'm4af', '-d', 'aac', '-b', '64000', o, src]);
    const d = +(cut.length / 24000).toFixed(2); saved += e.dur - d; e.dur = d; e.trimmed = true;
  }
  fs.writeFileSync(idxFile, JSON.stringify(idx, null, 1));
  console.log(lang, 'срезано тишины, с:', saved.toFixed(1));
}
fs.rmSync(TMP, { recursive: true, force: true });
