// Звуковая атмосфера без файлов: ветер степи, треск огня ночью и низкий гул в напряжённых сценах.
// Всё синтезируется из шума через WebAudio; запускается после первого действия пользователя.
export function createAmbience() {
  let ctx = null, master, wind, windFilter, fire, rumble;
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
  }
  // level 0..1 — общая громкость; night 0..1; tension 0..1; time — секунды
  function update(level, night, tension, time) {
    if (!ctx) return;
    const now = ctx.currentTime;
    master.gain.setTargetAtTime(level * 0.5, now, 0.4);
    windFilter.frequency.setTargetAtTime(380 + Math.sin(time * 0.23) * 160 + Math.sin(time * 0.71) * 60, now, 0.5);
    wind.gain.setTargetAtTime(0.38 + Math.sin(time * 0.31) * 0.14, now, 0.5);
    fire.gain.setTargetAtTime(night * (0.05 + Math.random() * 0.06), now, 0.05);
    rumble.gain.setTargetAtTime(tension * 0.9, now, 0.6);
  }
  return { start, update, stop: () => { if (ctx) master.gain.setTargetAtTime(0, ctx.currentTime, 0.2); } };
}
