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
    ['Сглаживание SMAA', true, (on) => { world.smaa.enabled = on; }],
    ['Свечение (bloom)', true, (on) => { world.bloom.enabled = on; }],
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
  document.body.appendChild(box);
}
