// Продакшен-сервер İzTime: раздаёт собранный сайт (dist/) и обрабатывает POST /api/ask.
// Ключ берётся ТОЛЬКО из переменных окружения сервера (или локального .env), в браузер не попадает.
// Запуск:  npm run build && npm run serve      (порт: PORT, по умолчанию 8080)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { ask } from './assistant.js';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const DIST = path.join(ROOT, 'dist');

// .env читаем только если переменные не заданы хостингом
const env = { ...process.env };
const envFile = path.join(ROOT, '.env');
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !(m[1] in env)) env[m[1]] = m[2];
  }
}

const TYPES = { '.wasm': 'application/wasm', '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.png': 'image/png', '.jpg': 'image/jpeg', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2',
  '.m4a': 'audio/mp4', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.gif': 'image/gif', '.webp': 'image/webp', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8' };
const SECURITY = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'x-frame-options': 'SAMEORIGIN',
  'content-security-policy': "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self' blob: data:; media-src 'self' blob:; worker-src 'self' blob:",
};

// ограничение частоты по IP: 10 вопросов в минуту
const perIp = new Map();
function limited(ip) {
  const now = Date.now(); const arr = (perIp.get(ip) || []).filter((t) => now - t < 60000);
  arr.push(now); perIp.set(ip, arr);
  return arr.length > 10;
}

http.createServer(async (req, res) => {
  for (const [k, v] of Object.entries(SECURITY)) res.setHeader(k, v);
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/api/ask') {
    if (req.method !== 'POST') { res.statusCode = 405; return res.end(); }
    const ip = req.headers['x-forwarded-for']?.split(',')[0].trim() || req.socket.remoteAddress;
    if (limited(ip)) { res.statusCode = 429; res.setHeader('content-type', 'application/json; charset=utf-8'); return res.end('{"error":"Слишком много вопросов, подождите минуту"}'); }
    let raw = '';
    req.on('data', (c) => { raw += c; if (raw.length > 8000) req.destroy(); });
    req.on('end', async () => {
      let body = {}; try { body = JSON.parse(raw || '{}'); } catch { /* пусто */ }
      const r = await ask(env, body);
      res.statusCode = r.status; res.setHeader('content-type', 'application/json; charset=utf-8');
      res.end(JSON.stringify(r.body));
    });
    return;
  }
  // статика из dist/, без выхода за пределы папки
  let p = path.normalize(decodeURIComponent(url.pathname)).replace(/^(\.\.[/\\])+/, '');
  let file = path.join(DIST, p === '/' ? 'index.html' : p);
  if (!file.startsWith(DIST)) { res.statusCode = 403; return res.end(); }
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(DIST, 'index.html');
  res.setHeader('content-type', TYPES[path.extname(file)] || 'application/octet-stream');
  // аудио и модели: поддержка частичных запросов (Range) — без неё Safari и некоторые браузеры не играют звук
  const size = fs.statSync(file).size; res.setHeader('accept-ranges', 'bytes');
  if (/^\/(assets|audio|models|img|textures)\//.test(url.pathname)) res.setHeader('cache-control', 'public, max-age=86400');
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
  if (m && (m[1] || m[2])) {
    let start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2])); let end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
    if (start > end || start >= size) { res.statusCode = 416; res.setHeader('content-range', `bytes */${size}`); return res.end(); }
    res.statusCode = 206; res.setHeader('content-range', `bytes ${start}-${end}/${size}`); res.setHeader('content-length', end - start + 1);
    return fs.createReadStream(file, { start, end }).pipe(res);
  }
  res.setHeader('content-length', size);
  fs.createReadStream(file).pipe(res);
}).listen(Number(env.PORT) || 8080, () => console.log(`İzTime: http://localhost:${Number(env.PORT) || 8080}`));
