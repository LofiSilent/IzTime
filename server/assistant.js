// ИИ-ассистент İzTime: отвечает ТОЛЬКО по проверенным фрагментам (server/knowledge/*.json).
// Ключ API читается на сервере из .env и никогда не попадает в браузер.
//
// Поддерживаются два провайдера:
//   1) Google Gemini:        GEMINI_API_KEY, GEMINI_MODEL (по умолчанию gemini-2.5-flash)
//   2) OpenAI-совместимый:   AI_BASE_URL (…/v1), AI_API_KEY, AI_MODEL — например, посреднический сервис
// Если ключа нет — ассистент работает в «офлайн-режиме»: показывает найденные проверенные фрагменты без генерации.
import fs from 'node:fs';
import path from 'node:path';

const KB_DIR = path.resolve(path.dirname(new URL(import.meta.url).pathname), 'knowledge');
const kbCache = new Map();
function loadKB(storyId) {
  if (!/^[a-z0-9_-]+$/i.test(storyId)) return null;
  if (!kbCache.has(storyId)) {
    const f = path.join(KB_DIR, `${storyId}.json`);
    kbCache.set(storyId, fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null);
  }
  return kbCache.get(storyId);
}

// --- поиск: грубая русская «основа» слова (первые 5 букв) + теги ---
const STOP = new Set('отрар отрара отраре город города городе и в во на с со по о об от до из за к ко у а но же ли бы не ни что как кто где когда почему зачем это этот эта эти тот та те был была были было ли его её их он она они мы вы я ты для при над под про так там тут же ещё уже или да нет'.split(' '));
const stem = (w) => w.slice(0, 5);
const words = (s) => (s.toLowerCase().replace(/ё/g, 'е').match(/[a-zа-я0-9-]+/g) || []).filter((w) => w.length > 2 && !STOP.has(w));
function retrieve(kb, question, hint, k = 6) {
  // вес слова = редкость в базе (IDF): общие слова вроде «город» почти не влияют
  if (!kb._idx) {
    kb._idx = kb.passages.map((p) => ({ p, body: new Set(words(p.text).map(stem)), tags: new Set(p.tags.flatMap((t) => words(t)).map(stem)) }));
    const df = new Map();
    for (const e of kb._idx) for (const w of new Set([...e.body, ...e.tags])) df.set(w, (df.get(w) || 0) + 1);
    kb._idf = (w) => Math.log((kb.passages.length + 1) / ((df.get(w) || 0) + 0.5));
  }
  const q = [...new Set(words(question).map(stem))];
  const scored = kb._idx.map(({ p, body, tags }) => {
    let s = 0;
    for (const w of q) { const idf = kb._idf(w); if (tags.has(w)) s += 1.6 * idf; if (body.has(w)) s += idf; }
    if (hint && p.tags.some((t) => hint.includes(t))) s += 0.8;
    return { p, s };
  }).sort((a, b) => b.s - a.s);
  const top = scored[0]?.s || 0;
  if (top < 2.2) return [];
  return scored.filter((x) => x.s >= Math.max(2.2, top * 0.35)).slice(0, k).map((x) => x.p);
}

const SYSTEM = `Ты — ИИ-ассистент образовательной платформы İzTime по истории Казахстана.
Правила (строго):
1. Отвечай ТОЛЬКО по фрагментам из блока ФРАГМЕНТЫ. Никаких сведений из своей памяти, даже если уверен.
2. Если во фрагментах нет ответа или его части — прямо напиши: «Недостаточно данных в проверенных источниках» и скажи, чего не хватает.
3. После каждого утверждения ставь ссылку на id фрагмента в квадратных скобках, например [j-sufi].
4. Различай: kind=source — сведения первоисточника (пиши «по Джувайни»); secondary — вторичный обзор (пиши «по обзору»); reconstruction — художественная реконструкция сцены. Не выдавай версию источника за бесспорный факт; числа источника называй числами источника.
5. Пиши на языке, указанном в строке ЯЗЫК ОТВЕТА (фрагменты на русском — переводи их смысл точно, имена собственные сохраняй), просто, для школьников и студентов, 2–6 предложений. Без выдуманных имён, дат и подробностей.
6. Если данных нет, используй точную фразу из строки ФРАЗА «НЕТ ДАННЫХ».
Ответ верни строго в JSON: {"answer": string, "used": [id, ...], "insufficient": boolean}.`;

const LANG = {
  ru: { name: 'русский', none: 'Недостаточно данных в проверенных источниках' },
  kk: { name: 'казахский (қазақ тілі)', none: 'Тексерілген дереккөздерде деректер жеткіліксіз' },
  en: { name: 'английский (English)', none: 'Not enough data in the verified sources' },
};
const NONE_RE = /недостаточно данных|деректер жеткіліксіз|not enough data/i;

function buildUser(question, passages, context, kb, lang) {
  const block = passages.map((p) => `id=${p.id}; kind=${p.kind}; источник=${kb.sources[p.src]}${p.page ? ', ' + p.page : ''}\n${p.text}`).join('\n\n');
  return `ЯЗЫК ОТВЕТА: ${LANG[lang].name}\nФРАЗА «НЕТ ДАННЫХ»: ${LANG[lang].none}\nКОНТЕКСТ СЦЕНЫ: ${context || 'нет'}\n\nФРАГМЕНТЫ:\n${block || '(ничего не найдено)'}\n\nВОПРОС: ${question}`;
}

async function callGemini(env, system, user, json = true) {
  const model = env.GEMINI_MODEL || 'gemini-2.5-flash';
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: 'user', parts: [{ text: user }] }],
      // у Gemini 2.5 «размышления» входят в лимит ответа и съедали его целиком (ответ обрывался посреди JSON) — отключаем
      generationConfig: { temperature: 0.2, maxOutputTokens: 1000, ...(/2\.5/.test(model) ? { thinkingConfig: { thinkingBudget: 0 } } : {}), ...(json ? { responseMimeType: 'application/json' } : {}) },
    }),
    signal: AbortSignal.timeout(30000),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`Gemini ${r.status}: ${j.error?.message || 'ошибка'}`);
  return { text: j.candidates?.[0]?.content?.parts?.map((p) => p.text).join('') || '', model };
}

async function callOpenAICompatible(env, system, user) {
  const model = env.AI_MODEL;
  const r = await fetch(`${env.AI_BASE_URL.replace(/\/$/, '')}/chat/completions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${env.AI_API_KEY}` },
    body: JSON.stringify({ model, temperature: 0.2, max_tokens: 700, messages: [{ role: 'system', content: system }, { role: 'user', content: user }] }),
    signal: AbortSignal.timeout(30000),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`AI ${r.status}: ${j.error?.message || 'ошибка'}`);
  return { text: j.choices?.[0]?.message?.content || '', model };
}

function parseJSON(text) {
  const m = text.match(/\{[\s\S]*\}/);
  try { return JSON.parse(m ? m[0] : text); } catch { return null; }
}

// простое ограничение частоты: 20 запросов в минуту на весь сервер
let stamps = [];

export async function ask(env, { story = 'otrar', question = '', context = '', hint = '', lang = 'ru' }) {
  if (!LANG[lang]) lang = 'ru';
  question = String(question).slice(0, 500).trim();
  if (!question) return { status: 400, body: { error: 'Пустой вопрос' } };
  const kb = loadKB(story);
  if (!kb) return { status: 404, body: { error: 'Нет базы знаний для этой истории' } };
  const now = Date.now(); stamps = stamps.filter((t) => now - t < 60000);
  if (stamps.length >= 20) return { status: 429, body: { error: 'Слишком много вопросов, подождите минуту' } };
  stamps.push(now);

  const provider = env.AI_BASE_URL && env.AI_API_KEY && env.AI_MODEL ? 'openai' : env.GEMINI_API_KEY ? 'gemini' : null;
  // вопрос на казахском/английском: для поиска переводим его на русский (база фрагментов русская)
  let searchQ = question;
  if (lang !== 'ru' && provider) {
    try {
      const sys = 'Переведи вопрос пользователя на русский язык. Верни только перевод, без пояснений. Имена: Гайр-хан (Иналчук, Қайыр-хан), Карача, Отрар, Чагатай, Угэдэй, Джучи, Чингиз-хан, ворота Суфи-хане (Сопыхана).';
      const { text } = provider === 'gemini' ? await callGemini(env, sys, question, false) : await callOpenAICompatible(env, sys, question);
      if (text && text.length < 400) searchQ = `${text} ${question}`;
    } catch { /* ищем по исходному вопросу */ }
  }
  const passages = retrieve(kb, searchQ, String(hint).toLowerCase());
  const cite = (ids) => ids.map((id) => kb.passages.find((p) => p.id === id)).filter(Boolean)
    .map((p) => ({ id: p.id, kind: p.kind, text: p.text, source: kb.sources[p.src] + (p.page ? ', ' + p.page : '') }));

  if (!provider) {
    return { status: 200, body: { mode: 'offline', answer: null, insufficient: passages.length === 0, citations: cite(passages.slice(0, 3).map((p) => p.id)) } };
  }
  if (!passages.length) {
    return { status: 200, body: { mode: 'ai', answer: LANG[lang].none + '.', insufficient: true, citations: [] } };
  }
  try {
    const user = buildUser(question, passages, String(context).slice(0, 300), kb, lang);
    const { text, model } = provider === 'gemini' ? await callGemini(env, SYSTEM, user) : await callOpenAICompatible(env, SYSTEM, user);
    const out = parseJSON(text);
    if (!out || typeof out.answer !== 'string') throw new Error('Модель вернула ответ не в том формате');
    const allowed = new Set(passages.map((p) => p.id));
    const used = (Array.isArray(out.used) ? out.used : []).filter((id) => allowed.has(id));
    // ссылки в тексте только на реально выданные фрагменты
    // оставляем только предложения со ссылкой на выданный фрагмент (или честное «недостаточно данных»)
    const sentences = out.answer.match(/[^.!?…]+[.!?…]*(\s*\[[a-z0-9-]+\])*\s*/gi) || [];
    let trimmed = false;
    const kept = sentences.filter((sn) => {
      const ids = [...sn.matchAll(/\[([a-z0-9-]+)\]/gi)].map((m) => m[1]);
      const ok = ids.some((id) => allowed.has(id)) || NONE_RE.test(sn);
      if (!ok && sn.trim()) trimmed = true;
      return ok;
    });
    const answer = kept.join('').replace(/\[([a-z0-9-]+)\]/gi, (m, id) => (allowed.has(id) ? m : '')).trim();
    const usedInText = [...new Set([...answer.matchAll(/\[([a-z0-9-]+)\]/gi)].map((m) => m[1]))];
    const insufficient = Boolean(out.insufficient) || usedInText.length === 0;
    return { status: 200, body: { mode: 'ai', model, answer: answer || LANG[lang].none + '.', insufficient, trimmed, citations: cite(usedInText.length ? usedInText : used) } };
  } catch (e) {
    return { status: 200, body: { mode: 'error', error: String(e.message || e).slice(0, 200), citations: cite(passages.slice(0, 3).map((p) => p.id)) } };
  }
}

// подключение к Vite (dev и preview): POST /api/ask
export function assistantPlugin(env) {
  const handler = async (req, res, next) => {
    if (req.url !== '/api/ask') return next();
    if (req.method !== 'POST') { res.statusCode = 405; return res.end(); }
    let raw = '';
    req.on('data', (c) => { raw += c; if (raw.length > 8000) req.destroy(); });
    req.on('end', async () => {
      let body = {};
      try { body = JSON.parse(raw || '{}'); } catch { /* пусто */ }
      const r = await ask(env, body);
      res.statusCode = r.status;
      res.setHeader('content-type', 'application/json; charset=utf-8');
      res.end(JSON.stringify(r.body));
    });
  };
  return {
    name: 'iztime-assistant',
    configureServer(server) { server.middlewares.use(handler); },
    configurePreviewServer(server) { server.middlewares.use(handler); },
  };
}
