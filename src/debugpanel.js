// Панель диагностики картинки: открывается по адресу с ?debug (например /?debug#/otrar).
// Переключатели выключают по одному составляющие кадра — по ним видно, откуда берётся рябь на конкретном устройстве.
// В обычном показе панели нет.
import * as THREE from 'three';

export function mountDebugPanel({ world, getGroup, getNature }) {
  if (!new URLSearchParams(location.search).has('debug')) return;
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;left:12px;bottom:110px;z-index:9999;background:rgba(20,16,12,.88);color:#f3e6cf;'
    + 'font:13px/1.5 system-ui;padding:10px 12px;border-radius:10px;max-width:260px;user-select:none';
  const gl = world.renderer.getContext();
  const info = `${world.isSafari ? 'Safari' : 'браузер'} · буфер ${world.composer.renderTarget1.texture.type === THREE.UnsignedByteType ? '8 бит' : 'float'} · MSAA ${world.composer.renderTarget1.samples}/${gl.getParameter(gl.MAX_SAMPLES)}`;
  box.innerHTML = `<b>Диагностика картинки</b><div style="opacity:.7;font-size:11px;margin-bottom:6px">${info}</div>`;
  const mats = () => {
    const out = new Set();
    getGroup()?.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) out.add(m); });
    return [...out];
  };
  const saved = new WeakMap();
  const remember = (m) => { if (!saved.has(m)) saved.set(m, { map: m.map, normalMap: m.normalMap, roughnessMap: m.roughnessMap, obc: m.onBeforeCompile, key: m.customProgramCacheKey }); return saved.get(m); };
  const items = [
    ['Сглаживание SMAA', true, (on) => { if (world.smaa) world.smaa.enabled = on; }],
    ['Свечение (bloom)', true, (on) => { if (world.bloom) world.bloom.enabled = on; }],
    ['Тени солнца', true, (on) => { world.sun.castShadow = on; world.renderer.shadowMap.needsUpdate = true; }],
    ['Рельеф (карты нормалей)', true, (on) => { for (const m of mats()) { const s = remember(m); if (s.normalMap) { m.normalMap = on ? s.normalMap : null; m.needsUpdate = true; } } }],
    ['Износ стен (шум в шейдере)', true, (on) => { for (const m of mats()) { const s = remember(m); if (s.obc && /wear/.test(String(s.key?.call(m) || ''))) { m.onBeforeCompile = on ? s.obc : () => {}; m.customProgramCacheKey = on ? s.key : () => 'nowear'; m.needsUpdate = true; } } }],
    ['Фактуры (картинки)', true, (on) => { for (const m of mats()) { const s = remember(m); if (s.map) { m.map = on ? s.map : null; m.needsUpdate = true; } } }],
    ['Трава и кусты', true, (on) => { getNature()?.group && (getNature().group.visible = on); }],
    ['Высокое разрешение', world.renderer.getPixelRatio() > 1, (on) => { world.renderer.setPixelRatio(on ? Math.min(devicePixelRatio, 1.5) : 1); world.resize(); }],
  ];
  for (const [label, init, fn] of items) {
    const row = document.createElement('label');
    row.style.cssText = 'display:flex;gap:8px;align-items:center;cursor:pointer';
    const cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = init;
    cb.addEventListener('change', () => fn(cb.checked));
    row.append(cb, document.createTextNode(label)); box.appendChild(row);
  }
  const hint = document.createElement('div');
  hint.style.cssText = 'opacity:.7;font-size:11px;margin-top:6px';
  hint.textContent = 'Буфер: добавьте к адресу &rt=float или &rt=byte и обновите страницу.';
  box.appendChild(hint);
  // Запись кадров: 24 кадра подряд прямо из игры (без сжатия видео), середина экрана в полном разрешении,
  // одним файлом iztime-frames.png в «Загрузки». По нему видно рябь ровно так, как её рисует это устройство.
  const rec = document.createElement('button');
  rec.textContent = 'Записать кадры';
  rec.style.cssText = 'margin-top:8px;width:100%;padding:6px;border-radius:8px;border:0;background:#e0a040;color:#1a120a;font-weight:600;cursor:pointer';
  box.appendChild(rec);
  rec.addEventListener('click', () => {
    const cv = world.renderer.domElement, N = 24;
    let sheet = null, g = null, cw = 0, ch = 0, sx = 0, sy = 0, k = 0;
    const orig = world.composer.render.bind(world.composer);
    rec.textContent = 'Пишу… продолжайте лететь';
    world.composer.render = (...a) => {
      orig(...a);
      if (!cv.width || !cv.height) return;                       // окно свёрнуто — ждём настоящий кадр
      if (!sheet) {
        cw = Math.min(900, cv.width); ch = Math.min(500, cv.height);
        sx = Math.floor((cv.width - cw) / 2); sy = Math.floor((cv.height - ch) / 2);
        sheet = document.createElement('canvas'); sheet.width = cw; sheet.height = ch * N + 40;
        g = sheet.getContext('2d');
        g.fillStyle = '#000'; g.fillRect(0, 0, cw, 40); g.fillStyle = '#fff'; g.font = '14px monospace';
        g.fillText(`${navigator.userAgent.slice(0, 110)}`, 6, 16);
        g.fillText(`canvas ${cv.width}x${cv.height} dpr ${devicePixelRatio} ratio ${world.renderer.getPixelRatio()} ${info}`, 6, 34);
      }
      g.drawImage(cv, sx, sy, cw, ch, 0, 40 + k * ch, cw, ch);   // сразу после отрисовки — кадр ещё в буфере
      if (++k >= N) {
        world.composer.render = orig;
        sheet.toBlob((b) => {
          const a2 = document.createElement('a'); a2.href = URL.createObjectURL(b); a2.download = 'iztime-frames.png'; a2.click();
          rec.textContent = 'Готово: iztime-frames.png в Загрузках';
        }, 'image/png');
      }
    };
  });
  document.body.appendChild(box);
}
