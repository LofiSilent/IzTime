import { ask } from './assistant.js';

const headers = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'x-frame-options': 'SAMEORIGIN',
  'content-security-policy': "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self' blob: data:; media-src 'self' blob:; worker-src 'self' blob:",
};
const json = (body, status = 200) => Response.json(body, { status, headers });

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname !== '/api/ask') {
      const response = await env.ASSETS.fetch(request);
      let output = new Response(response.body, response);
      const range = request.headers.get('range');
      if (range && response.status === 200 && /\.(m4a|mp3|wav|glb)$/i.test(url.pathname)) {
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
