// Звуковая атмосфера без файлов: ветер степи, треск огня ночью и низкий гул в напряжённых сценах.
// Всё синтезируется из шума через WebAudio; запускается после первого действия пользователя.
export function createAmbience() {
  let ctx = null, master, wind, windFilter, fire, rumble, music, pad = [], nextNote = 0, step = 0;
  // лад для музыки: ре-минорная пентатоника, две октавы
  const SCALE = [146.83, 174.61, 196.0, 220.0, 261.63, 293.66, 349.23, 392.0, 440.0];
  const PHRASE = [0, 2, 3, 2, 4, 3, 1, 2, 5, 4, 3, 2, 3, 1, 0, 2];
  const noise = (seconds, brown) => {
    const buf = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
    const d = buf.getChannelData(0); let last = 0;
    for (let i = 0; i < d.length; i++) {
      const w = Math.random() * 2 - 1;
      if (brown) { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } else d[i] = w;
    }
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true; return src;
  };
  function start() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination);
    // ветер: коричневый шум через полосовой фильтр, частота «гуляет»
    const w = noise(6, true); windFilter = ctx.createBiquadFilter(); windFilter.type = 'bandpass'; windFilter.frequency.value = 420; windFilter.Q.value = 0.6;
    wind = ctx.createGain(); wind.gain.value = 0.5; w.connect(windFilter).connect(wind).connect(master); w.start();
    // огонь: белый шум через верхний фильтр, громкость дрожит
    const f = noise(3, false); const ff = ctx.createBiquadFilter(); ff.type = 'highpass'; ff.frequency.value = 2600;
    fire = ctx.createGain(); fire.gain.value = 0; f.connect(ff).connect(fire).connect(master); f.start();
    // гул: низкий шум
    const r = noise(5, true); const rf = ctx.createBiquadFilter(); rf.type = 'lowpass'; rf.frequency.value = 70;
    rumble = ctx.createGain(); rumble.gain.value = 0; r.connect(rf).connect(rumble).connect(master); r.start();
    // музыка: тихий протяжный фон (две квинты) и редкие щипковые ноты, как у домбры
    music = ctx.createGain(); music.gain.value = 0; music.connect(master);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 520; lp.connect(music);
    for (const [f, det] of [[73.42, -4], [73.42, 5], [110.0, -3], [146.83, 4]]) {
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = det;
      const g = ctx.createGain(); g.gain.value = 0.045; o.connect(g).connect(lp); o.start(); pad.push(g);
    }
  }
  // одна щипковая нота: резкая атака и долгое затухание
  function pluck(freq, when, vol) {
    const o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter();
    o.type = 'triangle'; o.frequency.value = freq; f.type = 'lowpass'; f.frequency.setValueAtTime(2400, when); f.frequency.exponentialRampToValueAtTime(500, when + 1.2);
    g.gain.setValueAtTime(0.0001, when); g.gain.exponentialRampToValueAtTime(vol, when + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, when + 2.2);
    o.connect(f).connect(g).connect(music); o.start(when); o.stop(when + 2.3);
  }
  // level 0..1 — общая громкость; night 0..1; tension 0..1; time — секунды; playing — идёт ли история
  function update(level, night, tension, time, playing = true) {
    if (!ctx) return;
    const now = ctx.currentTime;
    music.gain.setTargetAtTime(playing ? 0.55 + tension * 0.25 : 0.2, now, 0.8);
    pad.forEach((g, i) => g.gain.setTargetAtTime(0.035 + Math.sin(time * 0.11 + i * 1.7) * 0.015 + tension * 0.02, now, 1.2));
    // мелодия: ноты ложатся заранее, с запасом в полсекунды; в напряжённых сценах — чаще и ниже
    if (playing && now + 0.5 > nextNote) {
      if (nextNote < now) nextNote = now + 0.1;
      const beat = tension > 0.3 ? 0.42 : 0.84;
      const idx = PHRASE[step % PHRASE.length] + (Math.floor(step / PHRASE.length) % 2 ? 2 : 0);
      const rest = (step % 8 === 7) || (tension < 0.3 && step % 4 === 2);
      if (!rest) pluck(SCALE[Math.min(SCALE.length - 1, idx)] * (night > 0.6 ? 0.5 : 1), nextNote, 0.16 + tension * 0.08);
      if (tension > 0.3 && step % 2 === 0) pluck(73.42, nextNote, 0.2);   // низкий удар в такт
      nextNote += beat; step++;
    }
    master.gain.setTargetAtTime(level * 0.5, now, level > 0 ? 0.4 : 0.12);   // на паузе гаснет быстро
    windFilter.frequency.setTargetAtTime(380 + Math.sin(time * 0.23) * 160 + Math.sin(time * 0.71) * 60, now, 0.5);
    wind.gain.setTargetAtTime(0.38 + Math.sin(time * 0.31) * 0.14, now, 0.5);
    fire.gain.setTargetAtTime(night * (0.05 + Math.random() * 0.06), now, 0.05);
    rumble.gain.setTargetAtTime(tension * 0.9, now, 0.6);
  }
  return { start, update, stop: () => { if (ctx) master.gain.setTargetAtTime(0, ctx.currentTime, 0.2); } };
}
