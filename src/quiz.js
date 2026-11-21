// Викторина «Проверь себя»: общий ход игры + два вида — окно на экране и панель в VR (выбор лучом контроллера).
import * as THREE from 'three';

const shuffle = (a) => { const r = a.slice(); for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; };
const T = {
  ru: { checksLine: (r, n, p) => `Проверка сцен при просмотре: ${r} из ${n} · +${p} очков`, total: 'Всего', checksHint: 'Включите «Проверь сцену» в настройках и смотрите историю — за каждую верно проверенную сцену +150 очков', next: 'Дальше', check: 'Проверить', again: 'Пройти ещё раз', watch: 'Смотреть историю', right: 'Верно!', wrong: 'Не совсем.', yes: 'Правда', no: 'Неправда', orderHint: 'Нажимайте по порядку — с первого', reset: 'Сбросить', of: (a, b) => `${a} из ${b}`, score: 'Ваш результат', ranks: ['Путник', 'Горожанин Отрара', 'Знаток хроник', 'Летописец Отрара'], streak: (n) => `Серия: ${n} подряд`, pts: 'очков', hint: 'Свиток летописца', hintNote: 'Свиток убрал два неверных ответа — очки за вопрос вдвое меньше', frame: 'Кадр из истории', label: 'Насколько этому можно верить?', best: (n) => `Рекорд: ${n}`, newBest: 'Новый рекорд!', badges: ['Факт', 'Версия источника', 'Реконструкция', 'Допущение'], gate: 'Ворота', siegeIntro: (n) => `Осада Отрара: каждый верный ответ — удар тарана. ${n} ударов — и ворота падут.`, broken: 'Ворота пали!', twist: 'А как было на самом деле? По Джувайни, ворота не выбивали: ночью Карача сам вывел войско через ворота Суфи-хане — и через них же вошли монголы.' },
  kk: { checksLine: (r, n, p) => `Көру кезінде көріністерді тексеру: ${n} ішінен ${r} · +${p} ұпай`, total: 'Барлығы', checksHint: 'Баптауларда «Көріністі тексер» қосып, тарихты көріңіз — дұрыс тексерілген әр көрініс үшін +150 ұпай', next: 'Әрі қарай', check: 'Тексеру', again: 'Қайта өту', watch: 'Тарихты көру', right: 'Дұрыс!', wrong: 'Толық емес.', yes: 'Шын', no: 'Жалған', orderHint: 'Ретімен басыңыз — біріншісінен', reset: 'Тазалау', of: (a, b) => `${b}-тен ${a}`, score: 'Сіздің нәтижеңіз', ranks: ['Жолаушы', 'Отырар тұрғыны', 'Шежіре білгірі', 'Отырар шежірешісі'], streak: (n) => `Қатарынан: ${n}`, pts: 'ұпай', hint: 'Шежіреші шиыршығы', hintNote: 'Шиыршық екі қате жауапты алып тастады — ұпай екі есе аз', frame: 'Тарихтағы кадр', label: 'Бұған қаншалықты сенуге болады?', best: (n) => `Рекорд: ${n}`, newBest: 'Жаңа рекорд!', badges: ['Факт', 'Дереккөз нұсқасы', 'Реконструкция', 'Болжам'], gate: 'Қақпа', siegeIntro: (n) => `Отырар қоршауы: әр дұрыс жауап — таранның бір соққысы. ${n} соққы — қақпа құлайды.`, broken: 'Қақпа құлады!', twist: 'Ал шын мәнінде қалай болды? Джувайни бойынша қақпаны бұзбаған: түнде Қараша әскерін Суфи-хане қақпасынан өзі алып шықты — монғолдар да сол қақпадан кірді.' },
  en: { checksLine: (r, n, p) => `Scene checks while watching: ${r} of ${n} · +${p} points`, total: 'Total', checksHint: 'Turn on “Check the scene” in settings and watch the story — +150 points for every scene you check correctly', next: 'Next', check: 'Check', again: 'Try again', watch: 'Watch the story', right: 'Correct!', wrong: 'Not quite.', yes: 'True', no: 'False', orderHint: 'Tap in order — starting with the first', reset: 'Reset', of: (a, b) => `${a} of ${b}`, score: 'Your result', ranks: ['Traveller', 'Citizen of Otrar', 'Chronicle expert', 'Chronicler of Otrar'], streak: (n) => `Streak: ${n} in a row`, pts: 'points', hint: 'Chronicler’s scroll', hintNote: 'The scroll removed two wrong answers — half points for this question', frame: 'Moment from the story', label: 'How far can this be trusted?', best: (n) => `Best: ${n}`, newBest: 'New record!', badges: ['Fact', 'Source’s version', 'Reconstruction', 'Assumption'], gate: 'Gate', siegeIntro: (n) => `The siege of Otrar: every correct answer is a blow of the ram. ${n} blows and the gate falls.`, broken: 'The gate has fallen!', twist: 'And what really happened? According to Juvaini, the gate was never broken: at night Karacha led his troops out through the Sufi-khane gate — and the Mongols came in the same way.' },
};

// ---------- ход игры ----------
// Игра «Летописец»: 10 вопросов из пула, у каждого — свой кадр истории. Очки: 100 за ответ + бонус за скорость,
// серия верных ответов умножает очки (до ×2). Раз за игру можно открыть «свиток» — он убирает два неверных ответа.
export const BADGE = ['fact', 'version', 'reconstruction', 'assumption'];
export const badgeNames = (L) => (T[L] || T.ru).badges;
export function createQuizGame(data) {
  const on = {};   // on.answer(ok, s) — после каждого ответа (сцена осады)
  const s = { qs: [], i: 0, score: 0, points: 0, streak: 0, best: 0, picked: [], answered: null, done: false, hint: 1, hinted: null, t0: 0, gain: 0, mult: 1 };
  const now = () => performance.now() / 1000;
  function start() {
    // в каждой игре: 3–4 вопроса «можно ли верить», не больше двух на порядок, остальное — вперемешку
    const lab = shuffle(data.filter((q) => q.type === 'label')).slice(0, 3 + (Math.random() < 0.5 ? 1 : 0));
    const ord = shuffle(data.filter((q) => q.type === 'order')).slice(0, 1 + (Math.random() < 0.4 ? 1 : 0));
    const rest = shuffle(data.filter((q) => q.type !== 'label' && q.type !== 'order')).slice(0, 10 - lab.length - ord.length);
    s.qs = shuffle([...lab, ...ord, ...rest]).map((q) => ({ ...q,
      opts: q.type === 'choice' ? shuffle(q.a.map((x, k) => ({ x, ok: k === 0 })))
        : q.type === 'label' ? BADGE.map((b, k) => ({ x: null, badge: b, ok: k === q.ok }))
        : q.type === 'order' ? shuffle(q.items.map((x, k) => ({ x, k }))) : null }));
    Object.assign(s, { i: 0, score: 0, points: 0, streak: 0, best: 0, picked: [], answered: null, done: false, hint: 1, hinted: null, t0: now(), gain: 0, mult: 1 });
    on.start?.();
  }
  const q = () => s.qs[s.i];
  function pick(k) {
    const Q = q(); if (!Q || s.answered) return;
    if (s.hinted?.includes(k)) return;
    if (Q.type === 'choice' || Q.type === 'label') finish(Q.opts[k].ok, k);
    else if (Q.type === 'tf') finish((k === 0) === Q.ok, k);
    else if (Q.type === 'order') {
      if (s.picked.includes(k)) return;
      s.picked.push(k);
      if (s.picked.length === Q.opts.length) finish(s.picked.every((p, n) => Q.opts[p].k === n), k);
    }
  }
  function finish(ok, k) {
    s.answered = { ok, k }; s.gain = 0;
    if (ok) {
      s.score++; s.streak++; s.best = Math.max(s.best, s.streak);
      const secs = now() - s.t0, speed = Math.max(0, Math.round(60 - secs * 4));   // быстрее 15 с — бонус
      s.mult = Math.min(2, 1 + 0.25 * (s.streak - 1));
      s.gain = Math.round((100 + speed) * s.mult * (s.hinted ? 0.5 : 1));
      s.points += s.gain;
    } else { s.streak = 0; s.mult = 1; }
    on.answer?.(ok, s);
  }
  // свиток: убирает два неверных варианта (только для вопросов с выбором)
  function useHint() {
    const Q = q(); if (!Q || s.answered || !s.hint || (Q.type !== 'choice' && Q.type !== 'label')) return false;
    s.hint = 0; s.hinted = shuffle(Q.opts.map((o, k) => (o.ok ? -1 : k)).filter((k) => k >= 0)).slice(0, 2);
    return true;
  }
  function next() { if (!s.answered) return; s.i++; s.picked = []; s.answered = null; s.hinted = null; s.t0 = now(); if (s.i >= s.qs.length) s.done = true; }
  function unpick() { if (!s.answered) s.picked = []; }
  const optText = (o, L) => (o.badge ? (T[L] || T.ru).badges[BADGE.indexOf(o.badge)] : o.x[L] || o.x.ru);
  return { s, start, q, pick, next, unpick, useHint, optText, on };
}

// ---------- окно на экране ----------
// Карточка стоит сбоку: за ней видна сцена осады (src/siege.js) — каждый верный ответ бьёт тараном в ворота.
export function createQuizDOM(root, game, { lang, onClose, onWatch, onFinish, bestOf, gateHits, gateNeed, bonus }) {
  const body = root.querySelector('#qz-body'), bar = root.querySelector('#qz-bar');
  const s = game.s;
  function render() {
    const L = lang(), t = T[L] || T.ru;
    bar.style.width = `${(Math.min(s.i + (s.answered ? 1 : 0), s.qs.length) / s.qs.length) * 100}%`;
    if (s.done) {
      const k = s.score / s.qs.length, rank = t.ranks[k >= 0.9 ? 3 : k >= 0.7 ? 2 : k >= 0.4 ? 1 : 0];
      const stars = k >= 0.9 ? 3 : k >= 0.6 ? 2 : k >= 0.3 ? 1 : 0;
      const prev = bestOf?.() || 0;
      // проверка сцен при просмотре: +150 очков за каждую верную (src/checks.js); итог и рекорд — по сумме
      const ck = bonus?.() || { r: 0, n: 0 }, ckPts = ck.r * 150, total = s.points + ckPts;
      body.innerHTML = `<div class="qz-final"><div class="qz-stars">${[0, 1, 2].map((i) => `<i class="${i < stars ? 'on' : ''}" style="--d:${i * 0.15}s">★</i>`).join('')}</div>
        <p class="qz-sub">${ck.n ? t.total : t.score}</p><div class="qz-score" data-to="${total}">0<small> ${t.pts}</small></div><h3>${rank}</h3>
        <p class="qz-sub">${t.of(s.score, s.qs.length)} · ${t.streak(s.best)}</p>
        <p class="qz-sub qz-checks">${ck.n ? t.checksLine(ck.r, ck.n, ckPts) : t.checksHint}</p>
        <p class="qz-twist">${t.twist}</p>
        <p class="qz-sub qz-rec">${total > prev ? `🏆 ${t.newBest}` : t.best(prev)}</p>
        <div class="qz-actions"><button class="cta" data-act="again">${t.again}</button><button class="ghost" data-act="watch">${t.watch}</button></div></div>`;
      // счётчик очков «набегает»
      const to = total, t0 = performance.now();
      const set = (v) => { const el = body.querySelector('.qz-score'); if (el?.firstChild) el.firstChild.nodeValue = String(v); return !!el; };
      const tick = () => { const f = Math.min(1, (performance.now() - t0) / 1200); if (set(Math.round(to * (1 - (1 - f) ** 3))) && f < 1) requestAnimationFrame(tick); };
      requestAnimationFrame(tick); setTimeout(() => set(to), 1400);   // если кадры не идут (вкладка в фоне)
      onFinish?.(s.score, s.qs.length, total);
      return;
    }
    const Q = game.q();
    root.classList.add('scene');
    const hits = gateHits?.() ?? 0, need = gateNeed || 7;
    const hid = (k) => (s.hinted?.includes(k) ? ' gone' : '');
    let opts = '';
    if (Q.type === 'choice') opts = Q.opts.map((o, k) => `<button class="qz-opt${hid(k)}${s.answered ? (o.ok ? ' ok' : k === s.answered.k ? ' bad' : ' dim') : ''}" data-k="${k}"><i>${'ABCD'[k]}</i><span></span></button>`).join('');
    else if (Q.type === 'label') opts = Q.opts.map((o, k) => `<button class="qz-opt lab b-${o.badge}${hid(k)}${s.answered ? (o.ok ? ' ok' : k === s.answered.k ? ' bad' : ' dim') : ''}" data-k="${k}"><i></i><span></span></button>`).join('');
    else if (Q.type === 'tf') opts = [t.yes, t.no].map((x, k) => `<button class="qz-opt tf${s.answered ? ((k === 0) === Q.ok ? ' ok' : k === s.answered.k ? ' bad' : ' dim') : ''}" data-k="${k}"><i>${k ? '✕' : '✓'}</i><span>${x}</span></button>`).join('');
    else opts = Q.opts.map((o, k) => { const n = s.picked.indexOf(k); const st = s.answered ? (n === o.k ? ' ok' : ' bad') : n >= 0 ? ' sel' : ''; return `<button class="qz-opt ord${st}" data-k="${k}"><i>${n >= 0 ? n + 1 : '·'}</i><span></span>${s.answered && n !== o.k ? `<em>${o.k + 1}</em>` : ''}</button>`; }).join('');
    const canHint = !s.answered && s.hint && (Q.type === 'choice' || Q.type === 'label');
    body.innerHTML = `${s.i === 0 && !s.answered ? `<p class="qz-intro">${t.siegeIntro(need)}</p>` : ''}
      <div class="qz-gate"><span>${t.gate}</span><div>${Array.from({ length: need }, (_, k) => `<i class="${k < hits ? 'on' : ''}"></i>`).join('')}</div>${hits >= need ? `<b>${t.broken}</b>` : ''}</div>
      <div class="qz-meta"><span>${t.of(s.i + 1, s.qs.length)}</span>
        <span class="qz-pts">${s.streak > 1 ? `<span class="qz-streak">🔥 ×${Math.min(2, 1 + 0.25 * (s.streak - 1)).toFixed(2).replace(/\.?0+$/, '')}</span> ` : ''}<b>${s.points}</b> ${t.pts}</span></div>
      ${s.answered ? '' : '<div class="qz-timer"><i></i></div>'}
      ${Q.type === 'label' ? `<p class="qz-hint qz-lab">${t.label}</p>` : ''}
      <h3 class="qz-q"></h3>${Q.type === 'order' && !s.answered ? `<p class="qz-hint">${t.orderHint}</p>` : ''}
      ${s.hinted && !s.answered ? `<p class="qz-hint">📜 ${t.hintNote}</p>` : ''}
      <div class="qz-opts${Q.type === 'label' ? ' grid2' : ''}">${opts}</div>
      ${s.answered ? `${s.gain ? `<div class="qz-gain">+${s.gain}</div>` : ''}<div class="qz-why ${s.answered.ok ? 'ok' : 'bad'}"><b>${s.answered.ok ? t.right : t.wrong}</b> <span></span></div><div class="qz-actions"><button class="cta" data-act="next">${t.next}</button></div>`
        : `<div class="qz-actions">${canHint ? `<button class="ghost" data-act="hint">📜 ${t.hint}</button>` : ''}${Q.type === 'order' && s.picked.length ? `<button class="ghost" data-act="reset">${t.reset}</button>` : ''}</div>`}`;
    body.querySelector('.qz-q').textContent = Q.q[L] || Q.q.ru;
    if (Q.type !== 'tf') body.querySelectorAll('.qz-opt span').forEach((el, k) => { el.textContent = game.optText(Q.opts[k], L); });
    if (s.answered) body.querySelector('.qz-why span').textContent = Q.why[L] || Q.why.ru;
    // карточка не прыгает: после ответа прокручиваем к пояснению и кнопке «Дальше», вопрос остаётся на месте
    if (s.answered) { const c = body.closest('.qz-card'); c.scrollTo({ top: c.scrollHeight, behavior: 'smooth' }); }
    else { body.closest('.qz-card').scrollTop = 0; body.querySelector('.qz-opt:not(.gone)')?.focus({ preventScroll: true }); }
  }
  body.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.k != null) game.pick(Number(b.dataset.k));
    else if (b.dataset.act === 'next') game.next();
    else if (b.dataset.act === 'reset') game.unpick();
    else if (b.dataset.act === 'hint') game.useHint();
    else if (b.dataset.act === 'again') game.start();
    else if (b.dataset.act === 'watch') { onWatch?.(); return; }
    render();
  });
  root.querySelector('#quiz-close').addEventListener('click', () => onClose?.());
  root.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { onClose?.(); return; }
    const n = '1234'.indexOf(e.key); if (n >= 0 && !s.answered && !s.done) { game.pick(n); render(); }
    else if (e.key === 'Enter' && s.answered) { game.next(); render(); }
  });
  return { render };
}

// ---------- панель в VR ----------
// Холст 1024×768 на плоскости 1,6×1,2 м перед зрителем; варианты выбираются лучом контроллера и курком.
export function createQuizVR(scene, renderer, game, { lang, onFinish }) {
  const W = 1024, H = 768;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.2), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false, fog: false }));
  panel.renderOrder = 1000; panel.visible = false; scene.add(panel);
  const rects = []; let hover = -1;
  // контроллеры (лучи рисует src/vrinput.js; сами контроллеры живут в «оснастке» зрителя)
  const ctrls = [0, 1].map((i) => renderer.xr.getController(i));

  const wrap = (text, x, y, maxW, lh) => {
    const words = String(text).split(' '); let line = '', yy = y;
    for (const w of words) { const t = line ? `${line} ${w}` : w; if (g.measureText(t).width > maxW && line) { g.fillText(line, x, yy); line = w; yy += lh; } else line = t; }
    if (line) g.fillText(line, x, yy);
    return yy + lh;
  };
  const rr = (x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
  function draw() {
    const L = lang(), t = T[L] || T.ru, s = game.s;
    g.clearRect(0, 0, W, H);
    rr(8, 8, W - 16, H - 16, 34); g.fillStyle = 'rgba(22,17,12,0.92)'; g.fill(); g.strokeStyle = 'rgba(232,190,120,0.55)'; g.lineWidth = 3; g.stroke();
    g.fillStyle = '#e8be78'; g.font = '600 26px system-ui, sans-serif'; g.fillText(s.done ? t.score : t.of(Math.min(s.i + 1, s.qs.length), s.qs.length), 48, 64);
    rects.length = 0;
    if (s.done) {
      g.fillStyle = '#fff'; g.font = '800 120px system-ui, sans-serif'; g.fillText(`${s.points}`, 48, 240); const pw = g.measureText(`${s.points}`).width; g.font = '600 40px system-ui, sans-serif'; g.fillStyle = '#c9c2b4'; g.fillText(`${t.pts} · ${s.score}/${s.qs.length}`, 48 + pw + 24, 240); g.fillStyle = '#fff';
      const k = s.score / s.qs.length; g.font = '700 46px system-ui, sans-serif'; g.fillStyle = '#e8be78'; g.fillText(t.ranks[k >= 0.9 ? 3 : k >= 0.7 ? 2 : k >= 0.4 ? 1 : 0], 48, 320);
      rects.push({ x: 48, y: 560, w: 440, h: 110, act: 'again', label: t.again });
    } else {
      const Q = game.q();
      g.textAlign = 'right'; g.fillStyle = '#e8be78'; g.font = '700 26px system-ui, sans-serif'; g.fillText(`${s.points} ${t.pts}${s.streak > 1 ? ` · 🔥${s.streak}` : ''}`, W - 48, 64); g.textAlign = 'left';
      g.fillStyle = '#fff'; g.font = '700 40px system-ui, sans-serif';
      let y = wrap(Q.q[L] || Q.q.ru, 48, 124, W - 96, 48) + 6;
      const labels = Q.type === 'tf' ? [t.yes, t.no] : Q.opts.map((o) => game.optText(o, L));
      const n = labels.length, bh = Q.type === 'tf' ? 110 : 92, gap = 14;
      if (s.answered) y = Math.min(y, H - 230 - n * (bh + gap));
      labels.forEach((lab, k) => {
        const r = { x: 48, y, w: W - 96, h: bh, k }; rects.push(r);
        let fill = k === hover && !s.answered ? 'rgba(232,190,120,0.32)' : 'rgba(255,255,255,0.08)';
        let mark = Q.type === 'order' ? (s.picked.includes(k) ? String(s.picked.indexOf(k) + 1) : '·') : Q.type === 'tf' ? (k ? '✕' : '✓') : 'ABCD'[k];
        if (s.answered) {
          const ok = Q.type === 'choice' || Q.type === 'label' ? Q.opts[k].ok : Q.type === 'tf' ? (k === 0) === Q.ok : s.picked.indexOf(k) === Q.opts[k].k;
          fill = ok ? 'rgba(90,180,110,0.45)' : k === s.answered.k || Q.type === 'order' ? 'rgba(200,80,70,0.45)' : 'rgba(255,255,255,0.05)';
        } else if (Q.type === 'order' && s.picked.includes(k)) fill = 'rgba(232,190,120,0.22)';
        rr(r.x, r.y, r.w, r.h, 20); g.fillStyle = fill; g.fill();
        g.fillStyle = '#e8be78'; g.font = '700 34px system-ui, sans-serif'; g.fillText(mark, r.x + 24, r.y + bh / 2 + 12);
        g.fillStyle = '#fff'; g.font = '500 31px system-ui, sans-serif'; wrap(lab, r.x + 80, r.y + bh / 2 + 10 - (g.measureText(lab).width > r.w - 110 ? 18 : 0), r.w - 110, 36);
        y += bh + gap;
      });
      if (s.answered) {
        g.fillStyle = s.answered.ok ? '#8fe0a0' : '#ff9a8a'; g.font = '700 32px system-ui, sans-serif';
        g.fillText(s.answered.ok ? t.right : t.wrong, 48, H - 196);
        g.fillStyle = '#ddd'; g.font = '400 26px system-ui, sans-serif'; wrap(Q.why[L] || Q.why.ru, 48, H - 156, W - 380, 32);
        rects.push({ x: W - 300, y: H - 150, w: 252, h: 100, act: 'next', label: t.next });
      }
    }
    for (const r of rects) if (r.act) {
      rr(r.x, r.y, r.w, r.h, 24); g.fillStyle = hover === r.act ? '#f3cf8f' : '#e8be78'; g.fill();
      g.fillStyle = '#1a140e'; g.font = '700 36px system-ui, sans-serif'; g.fillText(r.label, r.x + 34, r.y + r.h / 2 + 12);
    }
    tex.needsUpdate = true;
  }
  const ray = new THREE.Raycaster(), m4 = new THREE.Matrix4();
  function hit(ctrl) {
    m4.identity().extractRotation(ctrl.matrixWorld);
    ray.ray.origin.setFromMatrixPosition(ctrl.matrixWorld); ray.ray.direction.set(0, 0, -1).applyMatrix4(m4);
    const h = ray.intersectObject(panel)[0]; if (!h) return null;
    const px = h.uv.x * W, py = (1 - h.uv.y) * H;
    for (const r of rects) if (px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h) return { r, d: h.distance };
    return { r: null, d: h.distance };
  }
  function open(camera) {
    // панель встаёт перед взглядом на расстоянии 1,7 м
    const p = new THREE.Vector3(), d = new THREE.Vector3();
    camera.getWorldPosition(p); camera.getWorldDirection(d); d.y = 0; d.normalize();
    panel.position.copy(p).addScaledVector(d, 1.7); panel.position.y = p.y - 0.1;
    panel.lookAt(p.x, panel.position.y, p.z);
    panel.visible = true;
    draw();
  }
  function close() { panel.visible = false; }
  function update() {
    if (!panel.visible) return;
    let h = -1;
    for (const c of ctrls) { const x = hit(c); if (x?.r) h = x.r.act || x.r.k; }
    if (h !== hover) { hover = h; draw(); }
  }
  function select(inputSource) {
    if (!panel.visible) return false;
    const c = ctrls.find((cc, i) => renderer.xr.getSession()?.inputSources?.[i] === inputSource) || ctrls[0];
    const x = hit(c) || ctrls.map(hit).find(Boolean);
    if (x?.r) {
      if (x.r.act === 'next') game.next(); else if (x.r.act === 'again') game.start(); else game.pick(x.r.k);
      if (game.s.done) onFinish?.(game.s.score, game.s.qs.length, game.s.points);
      draw();
    }
    return true;
  }
  return { open, close, update, select, get open_() { return panel.visible; }, draw };
}
