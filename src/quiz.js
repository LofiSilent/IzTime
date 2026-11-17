// Викторина «Проверь себя»: общий ход игры + два вида — окно на экране и панель в VR (выбор лучом контроллера).
import * as THREE from 'three';

const shuffle = (a) => { const r = a.slice(); for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; };
const T = {
  ru: { next: 'Дальше', check: 'Проверить', again: 'Пройти ещё раз', watch: 'Смотреть историю', right: 'Верно!', wrong: 'Не совсем.', yes: 'Правда', no: 'Неправда', orderHint: 'Нажимайте по порядку — с первого', reset: 'Сбросить', of: (a, b) => `${a} из ${b}`, score: 'Ваш результат', ranks: ['Путник', 'Горожанин Отрара', 'Знаток хроник', 'Летописец Отрара'], streak: (n) => `Серия: ${n} подряд` },
  kk: { next: 'Әрі қарай', check: 'Тексеру', again: 'Қайта өту', watch: 'Тарихты көру', right: 'Дұрыс!', wrong: 'Толық емес.', yes: 'Шын', no: 'Жалған', orderHint: 'Ретімен басыңыз — біріншісінен', reset: 'Тазалау', of: (a, b) => `${b}-тен ${a}`, score: 'Сіздің нәтижеңіз', ranks: ['Жолаушы', 'Отырар тұрғыны', 'Шежіре білгірі', 'Отырар шежірешісі'], streak: (n) => `Қатарынан: ${n}` },
  en: { next: 'Next', check: 'Check', again: 'Try again', watch: 'Watch the story', right: 'Correct!', wrong: 'Not quite.', yes: 'True', no: 'False', orderHint: 'Tap in order — starting with the first', reset: 'Reset', of: (a, b) => `${a} of ${b}`, score: 'Your result', ranks: ['Traveller', 'Citizen of Otrar', 'Chronicle expert', 'Chronicler of Otrar'], streak: (n) => `Streak: ${n} in a row` },
};

// ---------- ход игры ----------
export function createQuizGame(data) {
  const s = { qs: [], i: 0, score: 0, streak: 0, best: 0, picked: [], answered: null, done: false };
  function start() {
    s.qs = shuffle(data).slice(0, 10).map((q) => ({ ...q, opts: q.type === 'choice' ? shuffle(q.a.map((x, k) => ({ x, ok: k === 0 }))) : q.type === 'order' ? shuffle(q.items.map((x, k) => ({ x, k }))) : null }));
    s.i = 0; s.score = 0; s.streak = 0; s.best = 0; s.picked = []; s.answered = null; s.done = false;
  }
  const q = () => s.qs[s.i];
  function pick(k) {
    const Q = q(); if (!Q || s.answered) return;
    if (Q.type === 'choice') finish(Q.opts[k].ok, k);
    else if (Q.type === 'tf') finish((k === 0) === Q.ok, k);
    else if (Q.type === 'order') {
      if (s.picked.includes(k)) return;
      s.picked.push(k);
      if (s.picked.length === Q.opts.length) finish(s.picked.every((p, n) => Q.opts[p].k === n), k);
    }
  }
  function finish(ok, k) {
    s.answered = { ok, k };
    if (ok) { s.score++; s.streak++; s.best = Math.max(s.best, s.streak); } else s.streak = 0;
  }
  function next() { if (!s.answered) return; s.i++; s.picked = []; s.answered = null; if (s.i >= s.qs.length) s.done = true; }
  function unpick() { if (!s.answered) s.picked = []; }
  return { s, start, q, pick, next, unpick };
}

// ---------- окно на экране ----------
export function createQuizDOM(root, game, { lang, onClose, onWatch, onFinish }) {
  const body = root.querySelector('#qz-body'), bar = root.querySelector('#qz-bar');
  const s = game.s;
  function render() {
    const L = lang(), t = T[L] || T.ru;
    bar.style.width = `${(Math.min(s.i + (s.answered ? 1 : 0), s.qs.length) / s.qs.length) * 100}%`;
    if (s.done) {
      const k = s.score / s.qs.length, rank = t.ranks[k >= 0.9 ? 3 : k >= 0.7 ? 2 : k >= 0.4 ? 1 : 0];
      const stars = k >= 0.9 ? 3 : k >= 0.6 ? 2 : k >= 0.3 ? 1 : 0;
      body.innerHTML = `<div class="qz-final"><div class="qz-stars">${[0, 1, 2].map((i) => `<i class="${i < stars ? 'on' : ''}" style="--d:${i * 0.15}s">★</i>`).join('')}</div>
        <p class="qz-sub">${t.score}</p><div class="qz-score">${s.score}<small>/${s.qs.length}</small></div><h3>${rank}</h3>
        <p class="qz-sub">${t.streak(s.best)}</p>
        <div class="qz-actions"><button class="cta" data-act="again">${t.again}</button><button class="ghost" data-act="watch">${t.watch}</button></div></div>`;
      onFinish?.(s.score, s.qs.length);
      return;
    }
    const Q = game.q();
    let opts = '';
    if (Q.type === 'choice') opts = Q.opts.map((o, k) => `<button class="qz-opt${s.answered ? (o.ok ? ' ok' : k === s.answered.k ? ' bad' : ' dim') : ''}" data-k="${k}"><i>${'ABCD'[k]}</i><span></span></button>`).join('');
    else if (Q.type === 'tf') opts = [t.yes, t.no].map((x, k) => `<button class="qz-opt tf${s.answered ? ((k === 0) === Q.ok ? ' ok' : k === s.answered.k ? ' bad' : ' dim') : ''}" data-k="${k}"><i>${k ? '✕' : '✓'}</i><span>${x}</span></button>`).join('');
    else opts = Q.opts.map((o, k) => { const n = s.picked.indexOf(k); const st = s.answered ? (n === o.k ? ' ok' : ' bad') : n >= 0 ? ' sel' : ''; return `<button class="qz-opt ord${st}" data-k="${k}"><i>${n >= 0 ? n + 1 : '·'}</i><span></span>${s.answered && n !== o.k ? `<em>${o.k + 1}</em>` : ''}</button>`; }).join('');
    body.innerHTML = `<div class="qz-meta"><span>${t.of(s.i + 1, s.qs.length)}</span>${s.streak > 1 ? `<span class="qz-streak">🔥 ${s.streak}</span>` : ''}</div>
      <h3 class="qz-q"></h3>${Q.type === 'order' && !s.answered ? `<p class="qz-hint">${t.orderHint}</p>` : ''}
      <div class="qz-opts">${opts}</div>
      ${s.answered ? `<div class="qz-why ${s.answered.ok ? 'ok' : 'bad'}"><b>${s.answered.ok ? t.right : t.wrong}</b> <span></span></div><div class="qz-actions"><button class="cta" data-act="next">${t.next}</button></div>`
        : Q.type === 'order' && s.picked.length ? `<div class="qz-actions"><button class="ghost" data-act="reset">${t.reset}</button></div>` : ''}`;
    body.querySelector('.qz-q').textContent = Q.q[L] || Q.q.ru;
    if (Q.type === 'choice' || Q.type === 'order') body.querySelectorAll('.qz-opt span').forEach((el, k) => { const o = Q.opts[k]; el.textContent = o.x[L] || o.x.ru; });
    if (s.answered) body.querySelector('.qz-why span').textContent = Q.why[L] || Q.why.ru;
    body.querySelector('.qz-opt')?.focus({ preventScroll: true });
  }
  body.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.k != null) game.pick(Number(b.dataset.k));
    else if (b.dataset.act === 'next') game.next();
    else if (b.dataset.act === 'reset') game.unpick();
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
  // лучи контроллеров
  const ctrls = [0, 1].map((i) => {
    const c = renderer.xr.getController(i);
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, -1)]), new THREE.LineBasicMaterial({ color: 0xffd28a, transparent: true, opacity: 0.85, depthTest: false }));
    line.scale.z = 3; line.visible = false; line.renderOrder = 1001; c.add(line);
    c.userData.line = line;
    return c;
  });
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
      g.fillStyle = '#fff'; g.font = '800 120px system-ui, sans-serif'; g.fillText(`${s.score}/${s.qs.length}`, 48, 240);
      const k = s.score / s.qs.length; g.font = '700 46px system-ui, sans-serif'; g.fillStyle = '#e8be78'; g.fillText(t.ranks[k >= 0.9 ? 3 : k >= 0.7 ? 2 : k >= 0.4 ? 1 : 0], 48, 320);
      rects.push({ x: 48, y: 560, w: 440, h: 110, act: 'again', label: t.again });
    } else {
      const Q = game.q();
      g.fillStyle = '#fff'; g.font = '700 40px system-ui, sans-serif';
      let y = wrap(Q.q[L] || Q.q.ru, 48, 124, W - 96, 48) + 6;
      const labels = Q.type === 'tf' ? [t.yes, t.no] : Q.opts.map((o) => o.x[L] || o.x.ru);
      const n = labels.length, bh = Q.type === 'tf' ? 110 : 92, gap = 14;
      if (s.answered) y = Math.min(y, H - 230 - n * (bh + gap));
      labels.forEach((lab, k) => {
        const r = { x: 48, y, w: W - 96, h: bh, k }; rects.push(r);
        let fill = k === hover && !s.answered ? 'rgba(232,190,120,0.32)' : 'rgba(255,255,255,0.08)';
        let mark = Q.type === 'order' ? (s.picked.includes(k) ? String(s.picked.indexOf(k) + 1) : '·') : Q.type === 'tf' ? (k ? '✕' : '✓') : 'ABCD'[k];
        if (s.answered) {
          const ok = Q.type === 'choice' ? Q.opts[k].ok : Q.type === 'tf' ? (k === 0) === Q.ok : s.picked.indexOf(k) === Q.opts[k].k;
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
    panel.visible = true; ctrls.forEach((c) => { c.userData.line.visible = true; c.parent || scene.add(c); });
    draw();
  }
  function close() { panel.visible = false; ctrls.forEach((c) => { c.userData.line.visible = false; }); }
  function update() {
    if (!panel.visible) return;
    let h = -1;
    for (const c of ctrls) { const x = hit(c); c.userData.line.scale.z = x ? x.d : 3; if (x?.r) h = x.r.act || x.r.k; }
    if (h !== hover) { hover = h; draw(); }
  }
  function select(inputSource) {
    if (!panel.visible) return false;
    const c = ctrls.find((cc, i) => renderer.xr.getSession()?.inputSources?.[i] === inputSource) || ctrls[0];
    const x = hit(c) || ctrls.map(hit).find(Boolean);
    if (x?.r) {
      if (x.r.act === 'next') game.next(); else if (x.r.act === 'again') game.start(); else game.pick(x.r.k);
      if (game.s.done) onFinish?.(game.s.score, game.s.qs.length);
      draw();
    }
    return true;
  }
  return { open, close, update, select, get open_() { return panel.visible; }, draw };
}
