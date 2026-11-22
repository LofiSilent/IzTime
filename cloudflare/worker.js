import { ask } from './assistant.js';

const headers = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'x-frame-options': 'SAMEORIGIN',
  'content-security-policy': "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self' blob: data:; media-src 'self' blob:; worker-src 'self' blob:",
};
const json = (body, status = 200) => Response.json(body, { status, headers });

// кусок потока: пропустить skip байт, отдать len байт
function sliceStream(body, skip, len) {
  const reader = body.getReader();
  let pos = 0, left = len;
  return new ReadableStream({
    async pull(ctrl) {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) { ctrl.close(); return; }
        const s = pos; pos += value.length;
        if (pos <= skip) continue;
        const a = Math.max(0, skip - s), chunk = value.subarray(a, Math.min(value.length, a + left));
        left -= chunk.length; ctrl.enqueue(chunk);
        if (left <= 0) { ctrl.close(); reader.cancel(); }
        return;
      }
    },
    cancel() { reader.cancel(); },
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname !== '/api/ask') {
      const response = await env.ASSETS.fetch(request);
      let output = new Response(response.body, response);
      const range = request.headers.get('range');
      // видео (трейлер): Safari на iPhone играет mp4 только с ответами 206 на запросы частей файла.
      // Файл 22 МБ не держим в памяти целиком — отдаём нужный кусок из потока
      const total = Number(response.headers.get('content-length') || 0);
      if (range && response.status === 200 && total && /\.mp4$/i.test(url.pathname)) {
        const match = /^bytes=(\d*)-(\d*)$/.exec(range);
        if (match && (match[1] || match[2])) {
          const start = match[1] ? Number(match[1]) : Math.max(0, total - Number(match[2]));
          const end = match[1] && match[2] ? Math.min(Number(match[2]), total - 1) : total - 1;
          const h = new Headers(response.headers);
          h.set('accept-ranges', 'bytes');
          if (start > end || start >= total) { h.set('content-range', `bytes */${total}`); h.delete('content-length'); response.body?.cancel(); output = new Response(null, { status: 416, headers: h }); }
          else { h.set('content-range', `bytes ${start}-${end}/${total}`); h.set('content-length', String(end - start + 1)); output = new Response(sliceStream(response.body, start, end - start + 1), { status: 206, headers: h }); }
        }
      } else if (range && response.status === 200 && /\.(m4a|mp3|wav|glb|mp4)$/i.test(url.pathname)) {
        const match = /^bytes=(\d*)-(\d*)$/.exec(range);
        if (match && (match[1] || match[2])) {
          const bytes = await response.arrayBuffer();
          const size = bytes.byteLength;
          const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
          const end = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
          const h = new Headers(response.headers);
          h.set('accept-ranges', 'bytes');
          if (start > end || start >= size) { h.set('content-range', `bytes */${size}`); h.delete('content-length'); output = new Response(null, { status: 416, headers: h }); }
          else { h.set('content-range', `bytes ${start}-${end}/${size}`); h.set('content-length', String(end - start + 1)); output = new Response(bytes.slice(start, end + 1), { status: 206, headers: h }); }
        }
      }
      for (const [name, value] of Object.entries(headers)) output.headers.set(name, value);
      // страница всегда свежая (иначе шлем и телефоны показывают старую версию); файлы сборки с хешем — надолго
      if ((output.headers.get('content-type') || '').includes('text/html')) output.headers.set('cache-control', 'no-store');
      else if (url.pathname.startsWith('/assets/')) output.headers.set('cache-control', 'public, max-age=31536000, immutable');
      return output;
    }
    if (request.method !== 'POST') return json({ error: 'Метод не поддерживается' }, 405);
    const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
    if (!(await env.ASK_LIMITER.limit({ key: ip })).success) return json({ error: 'Слишком много вопросов, подождите минуту' }, 429);
    if (Number(request.headers.get('content-length') || 0) > 8000) return json({ error: 'Запрос слишком большой' }, 413);
    const reader = request.body?.getReader();
    let size = 0;
    const chunks = [];
    if (reader) {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > 8000) { await reader.cancel(); return json({ error: 'Запрос слишком большой' }, 413); }
        chunks.push(value);
      }
    }
    let body;
    try {
      const bytes = new Uint8Array(size); let offset = 0;
      for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
      body = JSON.parse(new TextDecoder().decode(bytes) || '{}');
      if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error();
    } catch { return json({ error: 'Некорректный запрос' }, 400); }
    const result = await ask(env, body);
    return json(result.body, result.status);
  },
};
