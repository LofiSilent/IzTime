// Игра «Осада»: пока идёт викторина, у ворот Отрара стоит таран под навесом.
// Верный ответ — удар тарана: щепки, пыль, трещины на створках, ворота прогибаются. Ошибка — защитники
// осыпают навес стрелами. После HITS ударов ворота рушатся. Всё — художественная сцена для игры:
// по Джувайни, ворота не выбивали — Карача сам вывел войско через ворота Суфи-хане.
// Таран под навесом из шкур — известная техника осады того времени; конкретный облик — реконструкция.
import * as THREE from 'three';

export const HITS = 7;
const GATE_Z = 15.75, GW = 4.6, GH = 3.6;   // створки чуть внутри проезда, ширина и высота как в модели города

function plankTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 400;
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const base = c.getContext('2d');
  const planks = [];
  for (let i = 0; i < 6; i++) planks.push(0.75 + Math.random() * 0.35);
  function draw(dmg) {
    const g = base;
    g.clearRect(0, 0, 256, 400);
    planks.forEach((k, i) => {
      const x = (i * 256) / 6, w = 256 / 6;
      g.fillStyle = `rgb(${Math.round(104 * k)},${Math.round(72 * k)},${Math.round(44 * k)})`; g.fillRect(x, 0, w, 400);
      for (let s = 0; s < 14; s++) { g.strokeStyle = `rgba(40,25,12,${0.08 + Math.random() * 0.12})`; g.lineWidth = 1; g.beginPath(); const xx = x + Math.random() * w; g.moveTo(xx, 0); g.bezierCurveTo(xx + 4, 130, xx - 4, 260, xx + 2, 400); g.stroke(); }
      g.fillStyle = 'rgba(20,12,6,0.85)'; g.fillRect(x + w - 2, 0, 2, 400);
    });
    // копоть и грязь снизу
    const gr = g.createLinearGradient(0, 260, 0, 400); gr.addColorStop(0, 'rgba(30,20,10,0)'); gr.addColorStop(1, 'rgba(30,20,10,0.55)'); g.fillStyle = gr; g.fillRect(0, 0, 256, 400);
    // железные полосы с гвоздями
    for (const y of [70, 200, 330]) {
      g.fillStyle = '#2b2622'; g.fillRect(0, y - 9, 256, 18);
      g.fillStyle = '#4a423b'; for (let x = 10; x < 256; x += 28) { g.beginPath(); g.arc(x, y, 3.2, 0, 7); g.fill(); }
    }
    // трещины и пробоины: растут с каждым ударом (сид постоянный — трещины не прыгают)
    let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    g.lineCap = 'round';
    for (let k = 0; k < dmg * 3; k++) {
      let x = 128 + (rnd() - 0.5) * 120, y = 160 + (rnd() - 0.5) * 160;
      g.strokeStyle = 'rgba(12,7,3,0.95)'; g.lineWidth = 2.5 + rnd() * 2.5; g.beginPath(); g.moveTo(x, y);
      for (let s = 0; s < 5; s++) { x += (rnd() - 0.5) * 60; y += (rnd() - 0.5) * 70; g.lineTo(x, y); }
      g.stroke();
    }
    for (let k = 0; k < Math.max(0, dmg - 3); k++) {
      const x = 90 + rnd() * 80, y = 120 + rnd() * 160, r = 12 + rnd() * 16;
      g.fillStyle = 'rgba(5,3,2,0.95)'; g.beginPath();
      for (let a = 0; a < 7; a++) { const ang = (a / 7) * Math.PI * 2, rr = r * (0.6 + rnd() * 0.6); g[a ? 'lineTo' : 'moveTo'](x + Math.cos(ang) * rr, y + Math.sin(ang) * rr); }
      g.closePath(); g.fill();
      g.strokeStyle = 'rgba(190,150,100,0.7)'; g.lineWidth = 2; g.stroke();   // светлая щепа по краю пробоины
    }
    tex.needsUpdate = true;
  }
  return { tex, draw };
}

const puff = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 2, 32, 32, 31);
  gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
})();

// ---------- звук (синтез WebAudio, без файлов): удар бревна, треск досок, обрушение, свист стрел ----------
function createSiegeSound() {
  let ac = null, out = null, noiseBuf = null;
  const ctx = () => {
    if (!ac) { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null; ac = new AC(); out = ac.createGain(); out.connect(ac.destination);
      noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    if (ac.state === 'suspended') ac.resume();
    return ac;
  };
  const noise = (at, len, type, freq, vol, q = 0.8, sweepTo) => {
    const src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    src.buffer = noiseBuf; f.type = type; f.frequency.setValueAtTime(freq, at); f.Q.value = q; if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, at + len);
    g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(vol, at + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, at + len);
    src.connect(f).connect(g).connect(out); src.start(at, Math.random()); src.stop(at + len + 0.05);
  };
  const thump = (at, f0, f1, len, vol) => {
    const o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(f0, at); o.frequency.exponentialRampToValueAtTime(f1, at + len);
    g.gain.setValueAtTime(vol, at); g.gain.exponentialRampToValueAtTime(0.0001, at + len); o.connect(g).connect(out); o.start(at); o.stop(at + len + 0.02);
  };
  let vol = 1;
  return {
    setVolume(v) { vol = v; if (out) out.gain.value = v; },
    // скрип канатов, когда бревно отводят назад
    creak() { if (!ctx() || vol <= 0) return; const t = ac.currentTime; for (let k = 0; k < 3; k++) noise(t + k * 0.11, 0.16, 'bandpass', 700 + k * 120, 0.05, 9); },
    // удар: глухой «бум» бревна о дерево + треск досок; чем сильнее повреждены ворота, тем больше треска
    hit(k = 0) {
      if (!ctx() || vol <= 0) return; const t = ac.currentTime;
      thump(t, 95, 38, 0.6, 0.9); thump(t, 180, 60, 0.18, 0.5);
      noise(t, 0.35, 'lowpass', 900, 0.6, 0.7, 200);
      for (let n = 0; n < 2 + Math.round(k * 6); n++) noise(t + 0.02 + Math.random() * 0.25, 0.05 + Math.random() * 0.08, 'bandpass', 1800 + Math.random() * 2500, 0.18 + k * 0.15, 4);
      noise(t + 0.05, 0.9, 'bandpass', 420, 0.08, 3, 260);   // дрожь створок
    },
    // ворота рушатся: долгий треск, грохот, осыпь
    crash() {
      if (!ctx() || vol <= 0) return; const t = ac.currentTime;
      thump(t, 70, 28, 1.6, 1.0); noise(t, 1.8, 'lowpass', 1400, 0.7, 0.6, 120);
      for (let n = 0; n < 26; n++) noise(t + Math.random() * 1.4, 0.04 + Math.random() * 0.1, 'bandpass', 1200 + Math.random() * 3500, 0.25, 5);
      thump(t + 0.9, 60, 30, 0.9, 0.8); noise(t + 0.9, 1.2, 'lowpass', 700, 0.5, 0.6, 150);   // створка падает на камень
    },
    // залп: свист стрел и стук наконечников о навес
    arrows() {
      if (!ctx() || vol <= 0) return; const t = ac.currentTime;
      for (let n = 0; n < 7; n++) { const d = Math.random() * 0.5; noise(t + d, 0.5, 'bandpass', 3200, 0.07, 6, 900); noise(t + d + 0.75, 0.05, 'bandpass', 1500, 0.22, 3); }
    },
  };
}

export function createSiege(scene) {
  const snd = createSiegeSound();
  // город в модели поднят: настил моста и порог ворот — на высоте плато (~4 м)
  const BASE = 3.98;
  const root = new THREE.Group(); root.position.y = BASE; root.visible = false; scene.add(root);
  const wood = new THREE.MeshStandardMaterial({ color: 0x5a3e24, roughness: 0.9 });
  const darkWood = new THREE.MeshStandardMaterial({ color: 0x3b2918, roughness: 0.95 });
  const hide = new THREE.MeshStandardMaterial({ color: 0x7a5a3a, roughness: 1, side: THREE.DoubleSide });
  const iron = new THREE.MeshStandardMaterial({ color: 0x2c2a28, roughness: 0.5, metalness: 0.7 });
  const rope = new THREE.MeshStandardMaterial({ color: 0x8b7650, roughness: 1 });
  const shadowed = (m) => { m.castShadow = m.receiveShadow = true; return m; };

  // ---- створки ворот (закрыты): петли по краям проезда, поворот внутрь города (−z)
  const pt = plankTexture(); pt.draw(0);
  const doorMat = new THREE.MeshStandardMaterial({ map: pt.tex, roughness: 0.92 });
  const leaves = [-1, 1].map((sgn) => {
    const pivot = new THREE.Group(); pivot.position.set(sgn * GW / 2, 0, GATE_Z); root.add(pivot);
    const m = shadowed(new THREE.Mesh(new THREE.BoxGeometry(GW / 2, GH, 0.2), [darkWood, darkWood, darkWood, darkWood, doorMat, darkWood]));
    m.position.set(-sgn * GW / 4, GH / 2, 0); pivot.add(m);
    return { pivot, mesh: m, sgn, ang: 0, vel: 0, base: 0, tilt: 0, fall: 0 };
  });
  const bar = shadowed(new THREE.Mesh(new THREE.BoxGeometry(GW + 0.6, 0.22, 0.2), darkWood)); bar.position.set(0, 1.7, GATE_Z - 0.22); root.add(bar);

  // ---- таран под навесом на колёсах (стоит на мосту, нос к воротам)
  const ram = new THREE.Group(); root.add(ram);
  const R0 = 21.2; ram.position.set(0, 0.12, R0);
  for (const [x, z] of [[-1.2, -2], [1.2, -2], [-1.2, 2], [1.2, 2]]) {
    const post = shadowed(new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.5, 0.18), wood)); post.position.set(x, 1.45, z); ram.add(post);
    const wheel = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.16, 14), darkWood)); wheel.rotation.z = Math.PI / 2; wheel.position.set(x * 1.12, 0.42, z * 0.85); ram.add(wheel);
  }
  for (const x of [-1.2, 1.2]) { const s = shadowed(new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 4.6), wood)); s.position.set(x, 0.62, 0); ram.add(s); }
  for (const sgn of [-1, 1]) {   // двускатная крыша из шкур
    const roof = shadowed(new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.07, 4.8), hide)); roof.position.set(sgn * 0.72, 2.95, 0); roof.rotation.z = -sgn * 0.62; ram.add(roof);
  }
  const ridge = shadowed(new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 4.8), wood)); ridge.position.set(0, 3.45, 0); ram.add(ridge);
  // бревно на канатах
  const swing = new THREE.Group(); swing.position.set(0, 3.3, 0); ram.add(swing);
  const log = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 5.4, 12), wood)); log.rotation.x = Math.PI / 2; log.position.set(0, -2.0, -0.6); swing.add(log);
  const head = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.3, 0.55, 12), iron)); head.rotation.x = -Math.PI / 2; head.position.set(0, -2.0, -3.55); swing.add(head);
  for (const z of [-1.4, 0.8]) { const r = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 2.0, 5), rope); r.position.set(0, -1.0, z); swing.add(r); }

  // ---- щепки, пыль, стрелы
  const chipGeo = new THREE.BoxGeometry(0.05, 0.05, 0.35);
  const chips = new THREE.InstancedMesh(chipGeo, wood, 60); chips.count = 60; root.add(chips);
  const chipS = Array.from({ length: 60 }, () => ({ p: new THREE.Vector3(0, -50, 0), v: new THREE.Vector3(), r: new THREE.Euler(), w: new THREE.Vector3(), life: 0 }));
  let chipI = 0;
  const dusts = Array.from({ length: 28 }, () => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puff, color: 0xb59a78, transparent: true, depthWrite: false, opacity: 0 })); s.visible = false; root.add(s); return { s, v: new THREE.Vector3(), life: 0, max: 1 }; });
  let dustI = 0;
  const arrowGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.8, 4); arrowGeo.rotateX(Math.PI / 2);
  const arrows = new THREE.InstancedMesh(arrowGeo, darkWood, 40); arrows.count = 40; arrows.frustumCulled = false; root.add(arrows);
  const arrowS = Array.from({ length: 40 }, () => ({ a: new THREE.Vector3(), b: new THREE.Vector3(), u: 2, dur: 1, delay: 0, stuck: false, on: false }));
  let arrowI = 0;
  const o = new THREE.Object3D(), tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();

  const st = { hits: 0, anim: 0, animKind: '', shake: 0, broken: false, breakT: 0 };
  function reset() {
    st.hits = 0; st.anim = 0; st.animKind = ''; st.shake = 0; st.broken = false; st.breakT = 0;
    pt.draw(0); bar.visible = true; bar.position.y = 1.7; bar.rotation.set(0, 0, 0);
    for (const l of leaves) { l.ang = 0; l.vel = 0; l.base = 0; l.tilt = 0; l.fall = 0; }
    for (const c of chipS) { c.life = 0; c.p.set(0, -50, 0); }
    for (const a of arrowS) { a.on = false; }
    swing.rotation.x = 0; ram.position.z = R0;
  }
  function burst(n, at, spread, power) {
    for (let k = 0; k < n; k++) {
      const c = chipS[chipI++ % chipS.length];
      c.p.set(at.x + (Math.random() - 0.5) * spread, at.y + (Math.random() - 0.5) * spread, at.z);
      c.v.set((Math.random() - 0.5) * 5 * power, (1 + Math.random() * 3) * power, (1 + Math.random() * 4) * power);
      c.w.set(Math.random() * 12, Math.random() * 12, Math.random() * 12); c.life = 3;
    }
    for (let k = 0; k < Math.ceil(n * 0.6); k++) {
      const d = dusts[dustI++ % dusts.length];
      d.s.position.set(at.x + (Math.random() - 0.5) * spread * 1.5, 0.4 + Math.random() * at.y, at.z + Math.random() * 1.5);
      d.v.set((Math.random() - 0.5) * 1.6, 0.4 + Math.random() * 0.8, 0.6 + Math.random() * 1.2); d.life = 0; d.max = 1.6 + Math.random() * 1.4; d.s.visible = true;
    }
  }
  function impact(quiet) {
    st.hits = Math.min(HITS, st.hits + 1);
    const k = st.hits / HITS;
    pt.draw(st.hits);
    if (!quiet) { burst(10 + st.hits * 2, tmp.set(0, 1.5, GATE_Z + 0.15), 1.2, 1); st.shake = 0.12 + k * 0.18; snd.hit(k); }
    for (const l of leaves) { l.base = k * 0.09; if (!quiet) l.vel += 0.9 + k; else l.ang = l.base; }   // створки прогибаются внутрь и пружинят
    bar.rotation.z = (Math.random() - 0.5) * k * 0.2; bar.position.y = 1.7 - k * 0.25;
    if (st.hits >= HITS) breakGate(quiet);
  }
  function breakGate(quiet) {
    st.broken = true; st.breakT = 0; bar.visible = false;
    if (!quiet) { burst(36, tmp.set(0, 1.8, GATE_Z + 0.2), 3, 1.6); st.shake = 0.45; snd.crash(); }
  }
  // верный ответ: размах и удар
  function hit(instant) { if (instant) { if (!st.broken) impact(true); return; } if (st.broken) { burst(6, tmp.set(0, 1.4, GATE_Z), 2, 0.6); return; } if (st.anim > 0 && st.animKind === 'hit' && !st.hitDone) impact(); st.anim = 0.0001; st.animKind = 'hit'; st.hitDone = false; snd.creak(); }
  // ошибка: залп стрел со стены по навесу
  function miss() {
    for (let k = 0; k < 7; k++) {
      const a = arrowS[arrowI++ % arrowS.length];
      a.a.set((Math.random() - 0.5) * 12, 10 + Math.random(), 13.5); a.b.set((Math.random() - 0.5) * 2.2, 2.7 + Math.random() * 0.5, R0 + (Math.random() - 0.5) * 4);
      a.u = 0; a.dur = 0.7 + Math.random() * 0.3; a.delay = Math.random() * 0.5; a.on = true; a.stuck = false;
    }
    st.anim = 0.0001; st.animKind = 'recoil'; snd.arrows();
  }
  function update(dt) {
    if (!root.visible) return null;
    // качание бревна: назад (0..0.45 с), удар (0.45..0.6), откат
    if (st.anim > 0) {
      st.anim += dt; const t = st.anim;
      if (st.animKind === 'hit') {
        if (t < 0.45) swing.rotation.x = -0.42 * Math.sin((t / 0.45) * Math.PI / 2);
        else if (t < 0.6) { swing.rotation.x = -0.42 + (0.42 + 0.27) * ((t - 0.45) / 0.15) ** 2; }
        else { if (!st.hitDone) { st.hitDone = true; impact(); } swing.rotation.x = 0.27 * Math.max(0, 1 - (t - 0.6) / 0.8) * Math.cos((t - 0.6) * 9); }
        if (t > 1.6) { st.anim = 0; st.hitDone = false; swing.rotation.x = 0; }
      } else {
        ram.position.z = R0 + Math.sin(Math.min(1, t / 1.2) * Math.PI) * 0.35;
        if (t > 1.2) { st.anim = 0; ram.position.z = R0; }
      }
    }
    // створки: пружина к прогибу, после пролома — распахнуты, левая падает
    for (const l of leaves) {
      if (st.broken) {
        st.breakT += dt / 2;
        const target = l.sgn < 0 ? 1.25 : 0.95;
        l.ang += (target - l.ang) * Math.min(1, dt * 6);
        if (l.sgn < 0) l.fall = Math.min(1.35, l.fall + dt * (0.6 + l.fall * 3));
      } else {
        l.vel += (-l.ang + l.base) * 60 * dt; l.vel *= Math.exp(-6 * dt); l.ang += l.vel * dt;
      }
      // поворот внутрь: левая петля (sgn −1) — по часовой, правая — против
      l.pivot.rotation.set(0, -l.sgn * l.ang, 0);
      l.mesh.rotation.x = -l.fall; l.mesh.position.y = GH / 2 - Math.sin(l.fall) * 0.4;
    }
    // щепки
    for (let i = 0; i < chipS.length; i++) {
      const c = chipS[i];
      if (c.life > 0) {
        c.life -= dt; c.v.y -= 9.8 * dt; c.p.addScaledVector(c.v, dt);
        if (c.p.y < 0.1) { c.p.y = 0.1; c.v.set(c.v.x * 0.3, Math.abs(c.v.y) * 0.2, c.v.z * 0.3); c.w.multiplyScalar(0.5); }
        c.r.x += c.w.x * dt; c.r.y += c.w.y * dt; c.r.z += c.w.z * dt;
      }
      o.position.copy(c.p); o.rotation.copy(c.r); o.scale.setScalar(c.life > 0 || c.p.y > -10 ? 1 : 0); o.updateMatrix(); chips.setMatrixAt(i, o.matrix);
    }
    chips.instanceMatrix.needsUpdate = true;
    for (const d of dusts) {
      if (!d.s.visible) continue;
      d.life += dt; const k = d.life / d.max;
      if (k >= 1) { d.s.visible = false; continue; }
      d.s.position.addScaledVector(d.v, dt); d.v.multiplyScalar(Math.exp(-1.2 * dt));
      d.s.scale.setScalar(0.8 + k * 3.5); d.s.material.opacity = 0.55 * Math.sin(Math.PI * Math.min(1, k * 1.4)) * (1 - k);
    }
    for (let i = 0; i < arrowS.length; i++) {
      const a = arrowS[i];
      if (a.on && !a.stuck) {
        if (a.delay > 0) a.delay -= dt; else { a.u += dt / a.dur; if (a.u >= 1) { a.u = 1; a.stuck = true; } }
      }
      const show = a.on && a.delay <= 0;
      const u = Math.min(1, a.u);
      tmp.lerpVectors(a.a, a.b, u); tmp.y += 3 * 4 * u * (1 - u);
      tmp2.lerpVectors(a.a, a.b, Math.min(1, u + 0.02)); tmp2.y += 3 * 4 * Math.min(1, u + 0.02) * (1 - Math.min(1, u + 0.02));
      if (a.stuck) tmp2.copy(tmp).add(tmp.clone().sub(a.a).setY(-2).normalize().multiplyScalar(0.1));
      o.position.copy(tmp); o.lookAt(tmp2); o.scale.setScalar(show ? 1 : 0); o.updateMatrix(); arrows.setMatrixAt(i, o.matrix);
    }
    arrows.instanceMatrix.needsUpdate = true;
    st.shake = Math.max(0, st.shake - dt * 0.9);
    return st.shake;
  }
  function setActive(on) { root.visible = on; if (on) reset(); }
  // кадр для игры: ворота слева, справа место под карточку вопроса
  const cam = { pos: new THREE.Vector3(-9.5, BASE + 2.6, 35), look: new THREE.Vector3(4.2, BASE + 2.4, 17.5), fov: 42 };
  return { setActive, hit, miss, reset, update, cam, state: st, setVolume: snd.setVolume, get active() { return root.visible; } };
}
