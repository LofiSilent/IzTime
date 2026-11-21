// «Проверь сцену»: во время просмотра история сама останавливается у спорного кадра и спрашивает,
// насколько показанному можно верить — факт, версия источника, реконструкция или допущение.
// Вопросы берутся из викторины (тип 'label' с моментом at); какие из них станут остановками — story.checks.
// Пауза — не посреди фразы рассказчика, а в ближайшем промежутке между фразами (не позже чем через 10 с).
import { BADGE, badgeNames } from './quiz.js';

const T = {
  ru: { title: 'Проверь сцену', ask: 'Насколько этому можно верить?', go: 'Продолжить', skip: 'Пропустить', right: 'Верно!', wrong: 'Не совсем. Верно:', result: (a, n) => `Проверка сцен: ${a} из ${n} · +${a * 150} очков к викторине` },
  kk: { title: 'Көріністі тексер', ask: 'Бұған қаншалықты сенуге болады?', go: 'Жалғастыру', skip: 'Өткізіп жіберу', right: 'Дұрыс!', wrong: 'Толық емес. Дұрысы:', result: (a, n) => `Көріністерді тексеру: ${n} сұрақтан ${a} дұрыс · викторинаға +${a * 150} ұпай` },
  en: { title: 'Check the scene', ask: 'How far can you trust this?', go: 'Continue', skip: 'Skip', right: 'Correct!', wrong: 'Not quite. The answer:', result: (a, n) => `Scene checks: ${a} of ${n} · +${a * 150} quiz points` },
};

export function createChecks(story, { stage, lang, pause, resume, enabled, toast, onScore }) {
  const ats = new Set(story.checks || []);
  const stops = (story.quiz || []).filter((q) => q.type === 'label' && ats.has(q.at)).sort((a, b) => a.at - b.at)
    .map((q) => ({ q, state: 'idle' }));                    // idle → waiting (ждём паузы между фразами) → asked → done
  const answers = new Map();                                 // stop → верно ли
  let open = null, el = null, lastT = null;

  function build() {
    el = document.createElement('div'); el.className = 'check-card hidden'; el.setAttribute('role', 'dialog');
    stage.appendChild(el);
  }
  function show(st) {
    if (!el) build();
    const L = lang(), t = T[L] || T.ru, names = badgeNames(L), Q = st.q;
    open = st; st.state = 'asked';
    el.innerHTML = `<div class="ck-head"><span class="ck-dot"></span>${t.title}</div>
      <p class="ck-q">«${Q.q[L] || Q.q.ru}»</p><p class="ck-ask">${t.ask}</p>
      <div class="ck-opts">${BADGE.map((b, k) => `<button class="badge ${b}" data-k="${k}">${names[k]}</button>`).join('')}</div>
      <p class="ck-why hidden"></p>
      <div class="ck-foot"><button class="ck-skip">${t.skip}</button><button class="ck-go hidden">${t.go}</button></div>`;
    el.classList.remove('hidden');
    el.querySelectorAll('.ck-opts .badge').forEach((b) => b.addEventListener('click', () => answer(Number(b.dataset.k))));
    el.querySelector('.ck-skip').addEventListener('click', () => close(false));
    el.querySelector('.ck-go').addEventListener('click', () => close(true));
    pause();
  }
  function answer(k) {
    if (!open || answers.has(open)) return;
    const L = lang(), t = T[L] || T.ru, names = badgeNames(L), Q = open.q, ok = k === Q.ok;
    answers.set(open, ok);
    // счёт сохраняется сразу: итог викторины прибавляет по 150 очков за каждую верно проверенную сцену
    onScore?.([...answers.values()].filter(Boolean).length, answers.size);
    el.querySelectorAll('.ck-opts .badge').forEach((b) => {
      const kk = Number(b.dataset.k);
      b.disabled = true;
      b.classList.toggle('dim', kk !== Q.ok && kk !== k);
      b.classList.toggle('picked-wrong', kk === k && !ok);
      b.classList.toggle('picked-right', kk === Q.ok);
    });
    const why = el.querySelector('.ck-why');
    why.innerHTML = `<b>${ok ? t.right : `${t.wrong} ${names[Q.ok]}.`}</b> ${Q.why[L] || Q.why.ru}`;
    why.classList.remove('hidden');
    el.querySelector('.ck-skip').classList.add('hidden');
    el.querySelector('.ck-go').classList.remove('hidden');
    el.querySelector('.ck-go').focus();
  }
  function close(go) {
    if (open) open.state = 'done';
    open = null; el?.classList.add('hidden');
    if (go !== null) resume();
    // все остановки пройдены — итог
    if (stops.every((s) => s.state === 'done') && answers.size) {
      const a = [...answers.values()].filter(Boolean).length, L = lang();
      toast?.((T[L] || T.ru).result(a, answers.size));
    }
  }
  // раз в кадр: t — время истории, playing — идёт ли, inCue — звучит ли сейчас фраза рассказчика
  function update(t, playing, inCue) {
    const prev = lastT; lastT = t;
    if (!enabled() || open) return;
    const jumped = prev === null || t < prev || t - prev > 1.5;
    for (const st of stops) {
      // перемотка назад раньше остановки — её снова можно задать (вопрос тот же, ответ запомнен)
      if (jumped && t < st.q.at - 0.5 && st.state !== 'asked') st.state = 'idle';
      if (jumped) { if (st.state === 'waiting' || (st.state === 'idle' && t >= st.q.at)) st.state = t >= st.q.at ? 'done' : 'idle'; continue; }
      if (!playing) continue;
      if (st.state === 'idle' && prev < st.q.at && t >= st.q.at) st.state = 'waiting';
      if (st.state === 'waiting' && (!inCue || t >= st.q.at + 10)) { show(st); return; }
    }
  }
  // выход из истории или перемотка с открытой карточкой — закрыть без продолжения
  function hide() { if (open) { open.state = 'done'; open = null; } el?.classList.add('hidden'); }
  return { update, hide, get open() { return !!open; } };
}
