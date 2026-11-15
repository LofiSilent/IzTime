// Проверка перед публикацией: в собранном сайте (dist/) и в отслеживаемых Git файлах не должно быть ключей.
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const PATTERNS = [/AIza[0-9A-Za-z_-]{30,}/, /sk-[A-Za-z0-9]{20,}/, /GEMINI_API_KEY\s*=\s*\S+/, /AI_API_KEY\s*=\s*\S+/];
const bad = [];
function scan(file) {
  const buf = fs.readFileSync(file);
  if (buf.length > 20e6) return;
  const s = buf.toString('latin1');
  for (const re of PATTERNS) if (re.test(s)) bad.push(`${path.relative(ROOT, file)} — похоже на ключ (${re.source.slice(0, 18)}…)`);
}
function walk(dir) { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const f = path.join(dir, e.name); e.isDirectory() ? walk(f) : scan(f); } }
if (fs.existsSync(path.join(ROOT, 'dist'))) walk(path.join(ROOT, 'dist'));
try {
  const tracked = execSync('git ls-files', { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(Boolean);
  for (const f of tracked) { if (f === '.env.example') continue; const full = path.join(ROOT, f); if (fs.existsSync(full)) scan(full); }
  const ignored = execSync('git check-ignore .env || true', { cwd: ROOT, encoding: 'utf8' }).trim();
  if (!ignored) bad.push('.env НЕ в .gitignore');
} catch { /* не git-репозиторий */ }
if (bad.length) { console.error('НАЙДЕНЫ СЕКРЕТЫ:\n' + bad.join('\n')); process.exit(1); }
console.log('OK: ключей в dist/ и в файлах Git нет.');
