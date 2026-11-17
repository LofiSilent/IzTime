// «Живые» люди: короткие реплики в облачках над головами, когда камера рядом.
// Реплики — художественная реконструкция бытовой речи (не цитаты из источников).
// Если для реплики есть звук (/audio/<история>/chatter/<язык>/<id>.wav), она ещё и звучит — тише рассказчика
// и только в паузах между его фразами.
import * as THREE from 'three';

const LANG_COL = { ru: 0, kk: 1, en: 2 };
const MAX_ON = 2;          // одновременно не больше двух облачков
const NEAR = 32;           // м: дальше реплики не показываются

export function createChatter(story, cast, box, camera, viewport) {
  const groups = (story.chatter || []).map((g, gi) => ({ ...g, gi, next: 1 + Math.random() * 3, line: Math.floor(Math.random() * g.lines.length), el: null, until: 0, inst: 0 }));
  const v = new THREE.Vector3(), head = new THREE.Vector3(), cp = new THREE.Vector3();
  let index = null, indexLang = null;
  const loadIndex = (lang) => {
    if (indexLang === lang) return; indexLang = lang; index = null;
    fetch(`/audio/${story.chatterDir || story.id}/chatter/${lang}/index.json`).then((r) => (r.ok ? r.json() : null)).then((j) => { if (indexLang === lang) index = j; }).catch(() => {});
  };
  let audio = null;
  function say(g, lang, canSpeak, vol) {
    const ln = g.lines[g.line % g.lines.length];
    const text = ln[LANG_COL[lang]] || ln[0];
    const el = document.createElement('div');
    el.className = `bubble ${g.tone || ''}`;
    el.innerHTML = '<b></b><span></span>';
    el.querySelector('b').textContent = (g.who && (g.who[LANG_COL[lang]] || g.who[0])) || '';
    el.querySelector('span').textContent = text;
    box.appendChild(el);
    g.el = el; g.until = 2.2 + text.length * 0.055;
    const id = `${g.id}_${g.line % g.lines.length}`;
    if (canSpeak && index?.[id] && !audio) {
      audio = new Audio(`/audio/${story.chatterDir || story.id}/chatter/${lang}/${index[id]}`);
      audio.volume = 0.55 * vol;
      audio.play().catch(() => {});
      audio.onended = () => { audio = null; };
      g.until = Math.max(g.until, (index[`${id}.dur`] || 0) + 0.4);
    }
    g.line++;
  }
  function hide(g) {
    if (!g.el) return;
    const el = g.el; g.el = null; el.classList.add('out'); setTimeout(() => el.remove(), 300);
  }
  function update(t, dt, { lang, playing, canSpeak, vol }) {
    loadIndex(lang);
    const w = viewport.clientWidth, h = viewport.clientHeight;
    const camPos = camera.getWorldPosition(cp);
    // кандидаты: группа на экране, видна и близко
    const cands = [];
    for (const g of groups) {
      const on = t >= g.t0 && t <= g.t1;
      let ok = false, dist = 1e9;
      if (on) {
        // в группе выбираем того, кто ближе к камере
        const a = cast.actors.find((q) => q.spec.id === g.actor);
        if (a) {
          let best = null;
          for (const i of a.instances) {
            if (!i.wrapper.visible || i.alpha < 0.6) continue;
            const d = i.wrapper.position.distanceTo(camPos);
            if (d < dist) { dist = d; best = i; }
          }
          if (best && dist < NEAR) {
            head.copy(best.wrapper.position); head.y += (g.lift ?? 2.05) * best.wrapper.scale.y;
            v.copy(head).project(camera);
            ok = v.z < 1 && Math.abs(v.x) < 0.95 && v.y < 0.9 && v.y > -0.7;
            if (ok) g.pos = [(v.x * 0.5 + 0.5) * w, (-v.y * 0.5 + 0.5) * h, dist];
          }
        }
      }
      if (!ok) { if (g.el) hide(g); continue; }
      cands.push([dist, g]);
    }
    cands.sort((a, b) => a[0] - b[0]);
    const allowed = new Set(cands.slice(0, MAX_ON).map((c) => c[1]));
    for (const [, g] of cands) {
      if (!allowed.has(g)) { hide(g); continue; }
      if (g.el) {
        // облачко держится над говорящим, чуть уменьшаясь с расстоянием
        const s = Math.max(0.72, Math.min(1, 9 / g.pos[2]));
        g.el.style.transform = `translate(${g.pos[0]}px, ${g.pos[1]}px) translate(-50%, -100%) scale(${s.toFixed(3)})`;
        if (playing) g.until -= dt;
        if (g.until <= 0) { hide(g); g.next = 1.6 + Math.random() * 3.2; }
      } else if (playing) {
        g.next -= dt;
        if (g.next <= 0) { say(g, lang, canSpeak, vol); g.el.style.transform = `translate(${g.pos[0]}px, ${g.pos[1]}px) translate(-50%, -100%)`; }
      }
    }
    if (audio && !playing) audio.pause();
    else if (audio && playing && audio.paused) audio.play().catch(() => {});
  }
  function reset() { for (const g of groups) hide(g); if (audio) { audio.pause(); audio = null; } }
  return { update, reset, speaking: () => !!audio };
}
