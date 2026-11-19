// Фотореалистичные материалы: CC0-текстуры Poly Haven (public/textures/<набор>/diff|nor|rough.jpg).
// Модель города хранит UV в «плитках» скрипта сборки (метров на плитку — TILE); repeat переводит их в размер фото.
import * as THREE from 'three';

// материал из модели → набор текстур, оттенок, сколько метров покрывает фото, сила рельефа
const MAP = {
  // стены города и дома — сырцовый кирпич на глиняном растворе (размер фото — как у реального образца)
  adobe_a: { set: 'slumped_mortar_brick', tint: 0xf4e6d2, bright: 1.15, tile: 3, size: 1.77, n: 1.0, wear: 1.0 },
  adobe_b: { set: 'slumped_mortar_brick', tint: 0xe9d6bc, bright: 1.15, tile: 3, size: 1.77, n: 1.0, wear: 1.0 },
  // пояса, откосы рва, парапеты, ограды дворов — глиняная обмазка
  adobe_d: { set: 'clay_plaster', tint: 0xe6d2b6, bright: 1.15, tile: 3, size: 2.0, n: 0.8, wear: 0.9 },
  // оштукатуренные дома — глиняная штукатурка (без красного кирпича)
  plaster: { set: 'patterned_clay_plaster', tint: 0xf2e6d4, tile: 3.5, size: 2.0, n: 0.8, wear: 1.0 },
  plaster_w: { set: 'patterned_clay_plaster', tint: 0xe8d4b8, tile: 3.5, size: 2.0, n: 0.8, wear: 1.0 },
  // ворота, башни ворот, опоры моста, зубцы цитадели — обожжённый кирпич, как у реконструкции ворот Отрара
  brick: { set: 'yellow_brick', tint: 0xf6dcb6, bright: 1.15, flat: 0.28, tile: 2, size: 2.0, n: 0.55, wear: 0.7 },   // рельеф слабее: сильный давал искры-блики (рябь)
  packed: { set: 'raked_dirt', tint: 0xe8d6b8, tile: 4, size: 3.0, n: 0.8 },
  cobble: { set: 'cobblestone_floor_01', tint: 0xf0e2c8, tile: 3, size: 2.5, n: 1.0, wear: 0.5 },
  // дерево выгорело на солнце: серые доски (настил, створки, перила) и грубые балки
  wood: { set: 'wood_planks_grey', tint: 0xf3e8d8, bright: 4.2, tile: 2, size: 1.5, n: 0.9, wear: 0.5 },
  wood_d: { set: 'rough_wood', tint: 0xd8cfc4, bright: 1.6, tile: 2, size: 1.0, n: 1.0, wear: 0.5 },
  ground: { set: 'dry_ground_01', tint: 0xffffff, tile: 9, size: 3.5, n: 0.9 },
};

const loader = new THREE.TextureLoader();
const cache = new Map();
function tex(set, kind, renderer) {
  const k = `${set}/${kind}`;
  if (!cache.has(k)) {
    const t = loader.load(`/textures/${set}/${kind}.jpg`);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    if (kind === 'diff') t.colorSpace = THREE.SRGBColorSpace;
    cache.set(k, t);
  }
  return cache.get(k);
}
// средний цвет фото (для приглушения пестроты) — по уменьшенной до 1×1 копии
function avgColor(t, out) {
  const go = () => { const c = document.createElement('canvas'); c.width = c.height = 1; const g = c.getContext('2d'); g.drawImage(t.image, 0, 0, 1, 1);
    const d = g.getImageData(0, 0, 1, 1).data; out.value.setRGB(d[0] / 255, d[1] / 255, d[2] / 255, THREE.SRGBColorSpace); };
  if (t.image && t.image.width) go(); else { const iv = setInterval(() => { if (t.image && t.image.width) { clearInterval(iv); go(); } }, 100); }
}
const used = (t, rep) => { const c = t.clone(); c.repeat.set(rep, rep); c.needsUpdate = true; return c; };

// листва: пятнистая текстура «пучков листьев» рисуется на холсте (без файлов)
let leafTex = null;
function leaves() {
  if (leafTex) return leafTex;
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  g.fillStyle = '#7d7d7d'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2600; i++) {
    const x = Math.random() * 256, y = Math.random() * 256, r = 2 + Math.random() * 6, v = 70 + Math.random() * 150;
    g.fillStyle = `rgb(${v * 0.95},${v},${v * 0.8})`; g.beginPath(); g.ellipse(x, y, r, r * 0.6, Math.random() * 3, 0, 6.3); g.fill();
  }
  leafTex = new THREE.CanvasTexture(c); leafTex.wrapS = leafTex.wrapT = THREE.RepeatWrapping; leafTex.colorSpace = THREE.SRGBColorSpace; leafTex.repeat.set(2, 2);
  return leafTex;
}

// Износ: пятна выгорания и сырости, подтёки, потемнение у основания стен, мелкая грязь.
// Считается по мировым координатам — соседние дома отличаются, повтор плитки не читается.
// flat: насколько приглушить пестроту фото (0 — как есть, 1 — ровный средний цвет). Средний цвет фото считается при загрузке.
function weather(m, k, flat = 0, avg = null) {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uAvg = avg || { value: new THREE.Color(0.5, 0.5, 0.5) };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWW;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vWW;
      uniform vec3 uAvg;
      float wh(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      float wn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
        return mix(mix(mix(wh(i), wh(i+vec3(1,0,0)), f.x), mix(wh(i+vec3(0,1,0)), wh(i+vec3(1,1,0)), f.x), f.y),
                   mix(mix(wh(i+vec3(0,0,1)), wh(i+vec3(1,0,1)), f.x), mix(wh(i+vec3(0,1,1)), wh(i+vec3(1,1,1)), f.x), f.y), f.z); }
      float wf(vec3 p){ return wn(p) * 0.55 + wn(p * 2.1) * 0.3 + wn(p * 4.3) * 0.15; }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
      ${flat > 0 ? `diffuseColor.rgb = mix(diffuseColor.rgb, diffuse * uAvg, ${flat.toFixed(2)});` : ''}
      {
        float big = wf(vWW * 0.08);                         // крупный разнотон: стены разного «возраста»
        float blot = smoothstep(0.55, 0.8, wf(vWW * 0.45 + 3.1));   // пятна сырости
        float streak = smoothstep(0.62, 0.9, wn(vec3(vWW.x * 2.2 + vWW.z * 2.2, vWW.y * 0.18, 0.0)));  // подтёки сверху вниз
        float dy = min(min(abs(vWW.y), abs(vWW.y - 4.0)), abs(vWW.y - 11.0)); // уровни земли: степь, плато, цитадель
        float base = 1.0 - smoothstep(0.0, 0.9, dy) ;                     // у основания стен — грязь и сырость
        float grime = wn(vWW * 3.7);
        vec3 w = vec3(1.0);
        w *= mix(0.86, 1.1, big);
        w *= mix(1.0, 0.78, blot * ${k.toFixed(2)});
        w *= mix(1.0, 0.82, streak * ${k.toFixed(2)});
        w *= mix(1.0, 0.7, base * ${k.toFixed(2)});
        w *= 0.93 + 0.12 * grime;
        diffuseColor.rgb *= w;
      }`);
  };
  m.customProgramCacheKey = () => `wear-${k}-${flat}`;
}

export function applyPBR(root, renderer) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    const m = o.material, cfg = MAP[m.name];
    // фактуры из самой модели (булыжник, солома, ткань) — с анизотропной фильтрацией: без неё под острым углом рябят
    if (m.map && !m.map.userData.aniso) { m.map.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); m.map.userData.aniso = true; m.map.needsUpdate = true; }
    if (/^leaf/.test(m.name) && !m.userData.pbr) {
      // у крон нет UV — пятна листвы считаются в мировых координатах
      m.userData.pbr = true; m.roughness = 0.9;
      m.onBeforeCompile = (sh) => {
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLW;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvLW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
          varying vec3 vLW;
          float lh(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
          float ln(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
            return mix(mix(mix(lh(i), lh(i+vec3(1,0,0)), f.x), mix(lh(i+vec3(0,1,0)), lh(i+vec3(1,1,0)), f.x), f.y),
                       mix(mix(lh(i+vec3(0,0,1)), lh(i+vec3(1,0,1)), f.x), mix(lh(i+vec3(0,1,1)), lh(i+vec3(1,1,1)), f.x), f.y), f.z); }`)
          .replace('#include <color_fragment>', `#include <color_fragment>
          float lv = ln(vLW * 5.0) * 0.6 + ln(vLW * 13.0) * 0.4;
          diffuseColor.rgb *= 0.45 + 0.95 * smoothstep(0.25, 0.8, lv);`);
      };
      m.customProgramCacheKey = () => 'leaf-v1'; m.needsUpdate = true; return;
    }
    if (!cfg || m.userData.pbr) return;
    m.userData.pbr = true;
    const rep = cfg.tile / cfg.size;
    m.map = used(tex(cfg.set, 'diff', renderer), rep);
    m.normalMap = used(tex(cfg.set, 'nor', renderer), rep);
    m.normalScale.set(cfg.n, cfg.n);
    m.roughnessMap = used(tex(cfg.set, 'rough', renderer), rep);
    m.roughness = 1; m.metalness = 0;
    m.bumpMap = null;
    m.color.set(cfg.tint).multiplyScalar(cfg.bright || 1);
    let avg = null;
    if (cfg.flat) { avg = { value: new THREE.Color(0.5, 0.5, 0.5) }; avgColor(tex(cfg.set, 'diff', renderer), avg); }
    if (cfg.wear || cfg.flat) weather(m, cfg.wear || 0, cfg.flat || 0, avg);
    m.needsUpdate = true;
  });
}
// метров на одно повторение фото степи — для шейдера земли
export const GROUND_SIZE = MAP.ground.size;
