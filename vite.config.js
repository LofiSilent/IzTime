import { defineConfig, loadEnv } from 'vite';
import fs from 'node:fs';
import { assistantPlugin } from './server/assistant.js';

// только в режиме разработки: сохранить кадр сцены как картинку для главной страницы
const snapshotPlugin = {
  name: 'iztime-dev-snapshot', apply: 'serve',
  configureServer(server) {
    server.middlewares.use('/api/dev-snapshot', (req, res) => {
      if (req.method !== 'POST') { res.statusCode = 405; return res.end(); }
      let raw = ''; req.on('data', (c) => { raw += c; });
      req.on('end', () => {
        const { name, data } = JSON.parse(raw);
        if (!/^[a-z0-9-]+$/.test(name) || !String(data).startsWith('data:image/jpeg;base64,')) { res.statusCode = 400; return res.end(); }
        fs.mkdirSync('public/img', { recursive: true });
        fs.writeFileSync(`public/img/${name}.jpg`, Buffer.from(data.split(',')[1], 'base64'));
        res.end('ok');
      });
    });
  },
};

export default defineConfig(({ mode }) => {
  // загружаем ВСЕ переменные .env только на сервере; в браузер попадают лишь VITE_*, а таких ключей нет
  const env = loadEnv(mode, process.cwd(), '');
  return { plugins: [assistantPlugin(env), snapshotPlugin] };
});
