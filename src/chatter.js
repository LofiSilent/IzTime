// «Живые» люди: короткие реплики в облачках над головами, когда камера рядом.
// Реплики — художественная реконструкция бытовой речи (не цитаты из источников).
// Если для реплики есть звук (/audio/<история>/chatter/<язык>/<id>.wav), она ещё и звучит — тише рассказчика
// и только в паузах между его фразами.
import * as THREE from 'three';
import { playIn, stopIn } from './audiopool.js';

const LANG_COL = { ru: 0, kk: 1, en: 2 };
const MAX_ON = 2;          // одновременно не больше двух облачков
const NEAR = 40;           // м: дальше реплики не показываются; режиссёрская камера обычно в 20–40 м от людей
const HEAR = 34;           // м: дальше голос не слышен; ближе — громче
const fall = (d, far) => Math.max(0.35, Math.min(1, (far - d) / (far * 0.6))) * (d < far ? 1 : 0);

// облачко для шлема: табличка на холсте, всегда повёрнута к зрителю
function bubbleSprite(who, text, tone) {
  const W = 512, c = document.createElement('canvas'); c.width = W; c.height = 200;
  const g = c.getContext('2d');
  g.font = '500 30px system-ui, sans-serif';
  const words = text.split(' '), lines = []; let line = '';
  for (const w of words) { const t = line ? `${line} ${w}` : w; if (g.measureText(t).width > W - 60 && line) { lines.push(line); line = w; } else line = t; }
  if (line) lines.push(line);
  const h = 70 + lines.length * 38; c.height = h + 24;
  const dark = tone === 'whisper';
  g.fillStyle = dark ? 'rgba(30,34,52,0.92)' : 'rgba(255,249,238,0.96)';
  g.beginPath(); g.roundRect(4, 4, W - 8, h, 26); g.fill();
  g.beginPath(); g.moveTo(W / 2 - 16, h + 2); g.lineTo(W / 2, h + 22); g.lineTo(W / 2 + 16, h + 2); g.fill();
  g.fillStyle = dark ? '#9fb0e6' : '#a86a24'; g.font = '700 22px system-ui, sans-serif'; g.fillText(who.toUpperCase(), 28, 40);
  g.fillStyle = dark ? '#e6e8f4' : '#2a1d12'; g.font = '500 30px system-ui, sans-serif';
  lines.forEach((l, i) => g.fillText(l, 28, 80 + i * 38));
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, fog: false }));
  sp.renderOrder = 999; sp.scale.set(1.3, 1.3 * (c.height / W), 1); sp.center.set(0.5, 0);
  return sp;
}

export function createChatter(story, cast, box, camera, viewport, scene) {
  const groups = (story.chatter || []).map((g, gi) => ({ ...g, gi, next: 1 + Math.random() * 3, line: Math.floor(Math.random() * g.lines.length), el: null, until: 0, inst: 0 }));
  const v = new THREE.Vector3(), head = new THREE.Vector3(), cp = new THREE.Vector3();
  let index = null, indexLang = null;
  const loadIndex = (lang) => {
    if (indexLang === lang) return; indexLang = lang; index = null;
    fetch(`/audio/${story.chatterDir || story.id}/chatter/${lang}/index.json`).then((r) => (r.ok ? r.json() : null)).then((j) => { if (indexLang === lang) index = j; }).catch(() => {});
  };
  let audio = null, audioG = null;
  function say(g, lang, canSpeak, vol, vr) {
    const ln = g.lines[g.line % g.lines.length];
    const text = ln[LANG_COL[lang]] || ln[0];
    if (vr) {
      g.sprite = bubbleSprite((g.who && (g.who[LANG_COL[lang]] || g.who[0])) || '', text, g.tone);
      scene.add(g.sprite); g.sprite.position.copy(g.headPos);
    }
    const el = document.createElement('div');
    el.className = `bubble ${g.tone || ''}`;
    el.innerHTML = '<b></b><span></span>';
    el.querySelector('b').textContent = (g.who && (g.who[LANG_COL[lang]] || g.who[0])) || '';
    el.querySelector('span').textContent = text;
    box.appendChild(el);
    g.el = el; g.until = 2.2 + text.length * 0.055;
    const id = `${g.id}_${g.line % g.lines.length}`;
    if (canSpeak && index?.[id] && !audio && g.pos[2] < HEAR) {
      audio = playIn('chatter', `/audio/${story.chatterDir || story.id}/chatter/${lang}/${index[id]}`, { volume: 0.55 * vol * fall(g.pos[2], HEAR) });
      audioG = g;
      audio.onended = () => { audio = null; audioG = null; };
      g.until = Math.max(g.until, (index[`${id}.dur`] || 0) + 0.4);
    }
    g.line++;
  }
  function hide(g) {
    if (g.sprite) { scene.remove(g.sprite); g.sprite.material.map.dispose(); g.sprite.material.dispose(); g.sprite = null; }
    if (!g.el) return;
    const el = g.el; g.el = null; el.classList.add('out'); setTimeout(() => el.remove(), 300);
  }
  function update(t, dt, { lang, playing, canSpeak, vol, vr = false, duck = false }) {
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
          g.best = best;
          if (best && dist < NEAR) {
            head.copy(best.wrapper.position); head.y += (g.lift ?? 2.05) * best.wrapper.scale.y;
            (g.headPos ||= new THREE.Vector3()).copy(head);
            v.copy(head).project(camera);
            ok = vr ? true : v.z < 1 && Math.abs(v.x) < 0.95 && v.y < 0.9 && v.y > -0.7;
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
        g.el.style.opacity = fall(g.pos[2], NEAR).toFixed(2);
        if (g.sprite) { g.sprite.position.copy(g.headPos); g.sprite.material.transparent = true; g.sprite.material.opacity = fall(g.pos[2], NEAR); g.el.style.display = vr ? 'none' : ''; }
        if (playing) g.until -= dt;
        if (g.best) g.best.talking = 0.25;   // говорящий шевелит губами, пока видна его реплика
        if (g.until <= 0) { hide(g); g.next = 1.6 + Math.random() * 3.2; }
      } else if (playing) {
        g.next -= dt;
        if (g.next <= 0) { say(g, lang, canSpeak, vol, vr); if (vr) g.el.style.display = 'none'; g.el.style.transform = `translate(${g.pos[0]}px, ${g.pos[1]}px) translate(-50%, -100%)`; }
      }
    }
    // громкость голоса: по расстоянию до говорящего; пока говорит рассказчик — почти шёпотом
    if (audio && audioG) { const d = audioG.el ? audioG.pos[2] : HEAR; audio.volume = Math.min(1, 0.55 * vol * fall(d, HEAR) * (duck ? 0.35 : 1)); }   // под рассказчиком — тише, как фон улицы
    if (audio && !playing) audio.pause();
    else if (audio && playing && audio.paused) audio.play().catch(() => {});
  }
  function reset() { for (const g of groups) hide(g); if (audio) { stopIn('chatter'); audio = null; audioG = null; } }
  return { update, reset, speaking: () => !!audio };
}
