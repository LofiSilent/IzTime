// Местность вокруг городища: рельеф степи, точная высота земли по контуру холма и препятствия.
// Контур холма, цитадели и список препятствий выгружает скрипт сборки города (public/models/otrar_meta.json).
import * as THREE from 'three';
import { GROUND_SIZE } from './pbr.js';
import { OASIS_GLSL } from './oasis.js';

const smoothstep = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };

// Пологие увалы степи. Та же формула — в tools/blender/build_otrar_city.py (по ней ставятся дома посада).
export function relief(x, z) {
  const d = Math.hypot(x, z + 190);
  const a = smoothstep(430, 650, d) * 1.2 + smoothstep(800, 1500, d) * 9;
  if (a <= 0) return 0;
  const b = 0.5 * Math.sin(x * 0.013 + 1.3) * Math.sin(z * 0.011 + 0.4) + 0.3 * Math.sin(x * 0.031 - z * 0.024 + 2.1) + 0.15 * Math.sin(x * 0.071 + z * 0.053);
  return (a * (b + 0.95)) / 1.9;
}

// Площадка перед южными воротами. На фото восстановленных ворот Отрара подход ровный: земля у ворот
// на уровне порога, мост едва поднят. Площадка на высоте плато (4 м) за рвом и полого сходит в степь.
// Та же формула — в tools/blender/build_otrar_city.py (gate_apron) и в src/stories/otrar.js.
export const APRON_H = 4.0;
export function gateApron(x, z) {
  const dz = z - 14;                                   // от стены на юг
  if (dz < 14) return -1e9;                            // ров, мост и бровка рва — без площадки (иначе у рва вставала «стенка»)
  return APRON_H * (1 - smoothstep(20, 170, dz)) * (1 - smoothstep(14, 70, Math.abs(x)));   // широкие мягкие края — без «выступа»
}

// знаковое расстояние до многоугольника (<0 внутри)
function sdistPoly(poly, x, z) {
  let best = 1e9, inside = false;
  for (let i = 0, n = poly.length; i < n; i++) {
    const [ax, az] = poly[i], [bx, bz] = poly[(i + 1) % n];
    if ((az > z) !== (bz > z) && x < ((bx - ax) * (z - az)) / (bz - az + 1e-12) + ax) inside = !inside;
    const vx = bx - ax, vz = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz + 1e-12)));
    best = Math.min(best, Math.hypot(x - ax - t * vx, z - az - t * vz));
  }
  return inside ? -best : best;
}

// Знаковое расстояние заранее считается на сетке 2 м и дальше берётся с интерполяцией — так быстро.
function sdGrid(poly, pad = 140, cell = 2) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const [x, z] of poly) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  x0 -= pad; x1 += pad; z0 -= pad; z1 += pad;
  const nx = Math.ceil((x1 - x0) / cell) + 1, nz = Math.ceil((z1 - z0) / cell) + 1;
  const g = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) g[j * nx + i] = sdistPoly(poly, x0 + i * cell, z0 + j * cell);
  return (x, z) => {
    const fx = (x - x0) / cell, fz = (z - z0) / cell;
    if (fx < 0 || fz < 0 || fx >= nx - 1 || fz >= nz - 1) return sdistPoly(poly, x, z);
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, k = j * nx + i;
    return (g[k] * (1 - u) + g[k + 1] * u) * (1 - v) + (g[k + nx] * (1 - u) + g[k + nx + 1] * u) * v;
  };
}

const PH = 4.0, DD = 4.5, CH = 7.0;   // как в tools/blender/build_otrar_city.py
const PROF = [[-2, PH], [2.5, PH], [3, PH - DD], [12, PH - DD], [12.5, PH], [14, PH], [60, 0]];
function prof(d) {
  if (d <= PROF[0][0]) return PH;
  for (let i = 1; i < PROF.length; i++) if (d <= PROF[i][0]) { const [d0, h0] = PROF[i - 1], [d1, h1] = PROF[i]; return h0 + ((h1 - h0) * (d - d0)) / (d1 - d0); }
  return 0;
}

export function createSite(meta) {
  const sdMound = sdGrid(meta.mound), sdCit = sdGrid(meta.citadel, 20);
  function groundAt(x, z) {
    const d = sdMound(x, z);
    if (d > 0) {
      if (Math.abs(x) < 3.3 && z > 14 && z - 14 < 12.6) return PH; // мост
      return Math.max(prof(d) + relief(x, z), gateApron(x, z));
    }
    const dc = sdCit(x, z);
    if (dc <= 0) return PH + CH;
    if (dc < 9) return PH + CH * (1 - dc / 9);
    return PH;
  }

  // ---------- препятствия: пространственная сетка 8 м ----------
  const CELL = 8, grid = new Map();
  const key = (i, j) => i * 100003 + j;
  for (const o of meta.obstacles) {
    let ax, az, bx, bz;
    if (o.t === 'c') { ax = o.p[0] - o.r; bx = o.p[0] + o.r; az = o.p[1] - o.r; bz = o.p[1] + o.r; }
    else if (o.t === 'seg') { ax = Math.min(o.a[0], o.b[0]) - o.r; bx = Math.max(o.a[0], o.b[0]) + o.r; az = Math.min(o.a[1], o.b[1]) - o.r; bz = Math.max(o.a[1], o.b[1]) + o.r; }
    else { const r = Math.hypot(o.h[0], o.h[1]); ax = o.p[0] - r; bx = o.p[0] + r; az = o.p[1] - r; bz = o.p[1] + r; o.ca = Math.cos(o.a); o.sa = Math.sin(o.a); }
    for (let i = Math.floor(ax / CELL); i <= Math.floor(bx / CELL); i++) for (let j = Math.floor(az / CELL); j <= Math.floor(bz / CELL); j++) {
      const k = key(i, j); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(o);
    }
  }
  const out = [0, 0];
  // Сдвигает точку (x, z) за пределы препятствий; y — высота ступней. Возвращает [x, z] (общий массив).
  function push(x, z, y, rad = 0.3) {
    for (let pass = 0; pass < 3; pass++) {
      const list = grid.get(key(Math.floor(x / CELL), Math.floor(z / CELL)));
      if (!list) break;
      let moved = false;
      for (const o of list) {
        if (y > o.y1 - 0.45 || y < o.y0 - 1.0) continue;
        if (o.t === 'c') {
          const dx = x - o.p[0], dz = z - o.p[1], d = Math.hypot(dx, dz), R = o.r + rad;
          if (d < R) { const k = d > 1e-4 ? R / d : 0; x = o.p[0] + (d > 1e-4 ? dx * k : R); z = o.p[1] + (d > 1e-4 ? dz * k : 0); moved = true; }
        } else if (o.t === 'seg') {
          const vx = o.b[0] - o.a[0], vz = o.b[1] - o.a[1];
          const t = Math.max(0, Math.min(1, ((x - o.a[0]) * vx + (z - o.a[1]) * vz) / (vx * vx + vz * vz + 1e-9)));
          const cx = o.a[0] + vx * t, cz = o.a[1] + vz * t, dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz), R = o.r + rad;
          if (d < R && d > 1e-4) { x = cx + (dx / d) * R; z = cz + (dz / d) * R; moved = true; }
        } else {
          const dx = x - o.p[0], dz = z - o.p[1];
          const lx = dx * o.ca + dz * o.sa, lz = -dx * o.sa + dz * o.ca;
          const hx = o.h[0] + rad, hz = o.h[1] + rad;
          if (Math.abs(lx) < hx && Math.abs(lz) < hz) {
            let nx = lx, nz = lz;
            if (hx - Math.abs(lx) < hz - Math.abs(lz)) nx = Math.sign(lx || 1) * hx; else nz = Math.sign(lz || 1) * hz;
            x = o.p[0] + nx * o.ca - nz * o.sa; z = o.p[1] + nx * o.sa + nz * o.ca; moved = true;
          }
        }
      }
      if (!moved) break;
    }
    out[0] = x; out[1] = z;
    return out;
  }
  return { groundAt, push, sdMound, sdCit };
}

// ---------- поверхность степи ----------
// Полярная сетка вокруг холма: мелкая там, где степь встречается с откосом, крупная у горизонта.
// Внутри холма земля опущена — там её закрывают плато, ров и откос из модели города.
export function buildTerrain(site, material, lite = false) {
  const C = [0, -190];
  const radii = [];
  for (let r = 0; r < 150; r += 15) radii.push(r);
  // облегчённая сетка для шлема: в ~9 раз меньше треугольников
  for (let r = 150; r < 470; r += lite ? 5 : 2) radii.push(r);
  for (let r = 470, s = lite ? 9 : 3; r < 2600; r += s, s = Math.min(lite ? 80 : 40, s * 1.045)) radii.push(r);
  radii.push(2600);
  const A = lite ? 260 : 720;
  const pos = new Float32Array(radii.length * A * 3);
  let k = 0;
  for (const r of radii) for (let a = 0; a < A; a++) {
    const ang = (a / A) * Math.PI * 2, x = C[0] + Math.cos(ang) * r, z = C[1] + Math.sin(ang) * r;
    const d = site.sdMound(x, z);
    const y0 = d < 40 ? -3 : relief(x, z) - (d < 44 ? (44 - d) * 0.75 : 0);   // под откосом холма (он кончается на 60 м)
    const y = Math.max(y0, gateApron(x, z) - 0.02);                            // ровная площадка перед воротами поверх откоса
    pos[k++] = x; pos[k++] = y; pos[k++] = z;
  }
  const idx = [];
  for (let i = 0; i < radii.length - 1; i++) for (let a = 0; a < A; a++) {
    const p = i * A + a, q = i * A + ((a + 1) % A), p2 = p + A, q2 = q + A;
    idx.push(p, q, p2, q, q2, p2); // обход против часовой при взгляде сверху — нормали вверх
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  // UV как у откоса в модели (метры / 9) — чтобы карта нормалей и шероховатости ложилась одинаково
  const uv = new Float32Array((pos.length / 3) * 2);
  for (let i = 0, j = 0; i < pos.length; i += 3, j += 2) { uv[j] = pos[i] / 9; uv[j + 1] = -pos[i + 2] / 9; }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, steppeMaterial(material));
  mesh.receiveShadow = true; mesh.name = lite ? 'steppe-lite' : 'steppe';
  return mesh;
}

// Материал степи: та же текстура земли, что у города, плюс крупные пятна (сухая трава, полынь, солончак, тропы),
// чтобы не было видно повтора плитки, и мелкий рельеф по текстуре.
// Тот же материал получает и откос холма из модели города — поэтому степь и откос сходятся без шва.
function steppeMaterial(src) {
  const m = src || new THREE.MeshStandardMaterial({ color: 0xb09a68 });
  if (m.userData.steppe) return m;
  m.userData.steppe = true;
  m.roughness = 1; m.metalness = 0;
  if (m.map) { m.map.wrapS = m.map.wrapT = THREE.RepeatWrapping; m.map.needsUpdate = true; if (!m.normalMap) { m.bumpMap = m.map; m.bumpScale = 1.4; } }
  // основа степи — рыхлая почва; потрескавшийся такыр — только пятнами (раньше трещины были везде)
  const soil = new THREE.TextureLoader().load('/textures/raked_dirt/diff.jpg');
  soil.wrapS = soil.wrapT = THREE.RepeatWrapping; soil.colorSpace = THREE.SRGBColorSpace; soil.anisotropy = 8;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uSoil = { value: soil };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vWP;
      uniform sampler2D uSoil;
      float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
        return mix(mix(h2(i), h2(i+vec2(1,0)), f.x), mix(h2(i+vec2(0,1)), h2(i+vec2(1,1)), f.x), f.y); }
      float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++){ s += a * vn(p); p *= 2.03; a *= 0.5; } return s; }
      ${OASIS_GLSL}`)
      .replace('#include <map_fragment>', `
      vec2 wp = vWP.xz;
      // текстура в двух масштабах — повтор плитки не читается
      vec3 t1 = texture2D(map, wp / ${GROUND_SIZE.toFixed(2)}).rgb, t2 = texture2D(map, wp / ${(GROUND_SIZE * 4.3).toFixed(2)} + 0.31).rgb;
      vec3 crack = mix(t1, t2, 0.45);
      vec3 s1 = texture2D(uSoil, wp / 3.0).rgb, s2 = texture2D(uSoil, wp / 11.0 + 0.17).rgb;
      vec3 soilc = mix(s1, s2, 0.5) * vec3(0.9, 0.86, 0.8);                 // серо-бурый суглинок (по фото Отырарского района), не светлый песок
      float takyr = smoothstep(0.7, 0.8, fbm(wp * 0.012 + 11.0));           // пятна такыра (редко)
      vec3 base = mix(soilc, crack, takyr);
      float big = fbm(wp * 0.0065), mid = fbm(wp * 0.031 + 7.0), fine = fbm(wp * 0.21);
      // покров: мелкая трава и полынь вдали, где отдельных растений уже не видно — тёмно-оливковые крапинки
      float cover = (smoothstep(0.4, 0.7, fbm(wp * 0.9 + 3.0)) * 0.6 + smoothstep(0.45, 0.7, fbm(wp * 0.08 + 5.0)) * 0.6) * (1.0 - takyr);
      vec3 dry = vec3(0.70, 0.62, 0.48), sage = vec3(0.56, 0.56, 0.46), dirt = vec3(0.48, 0.41, 0.33), salt = vec3(0.82, 0.8, 0.74);
      vec3 tint = mix(dry, sage, smoothstep(0.42, 0.7, big));
      tint = mix(tint, dirt, smoothstep(0.62, 0.8, mid) * 0.55);
      tint = mix(tint, salt, smoothstep(0.82, 0.9, fbm(wp * 0.004 + 3.0)) * 0.3);
      vec3 col = base * mix(vec3(1.0), tint * 1.3, 0.55) * (0.9 + 0.2 * fine);
      col = mix(col, col * vec3(0.66, 0.74, 0.5), clamp(cover, 0.0, 1.0) * 0.7);   // полынь и злаки: оливково-серые пятна
      // растительность вдали: там, где у зрителя растут пучки, издали — серо-оливковая «шуба» тех же пятен,
      // чтобы за поясами травы не начиналась голая земля
      float camD = length(vWP - cameraPosition);
      float veg = smoothstep(0.32, 0.62, vn(wp * 0.07) * 0.65 + vn(wp * 0.31 + vec2(5.0, 9.0)) * 0.35);
      float far = smoothstep(25.0, 140.0, camD);
      // осенняя степь издали: соломенные и рыжевато-бурые пятна, местами серые подушки полыни
      vec3 vegc = mix(vec3(0.86, 0.72, 0.52), vec3(0.78, 0.58, 0.44), smoothstep(0.4, 0.75, vn(wp * 0.05 + 7.0)));
      vegc = mix(vegc, vec3(0.74, 0.76, 0.68), smoothstep(0.6, 0.85, vn(wp * 0.11 + 3.0)) * 0.6);
      col = mix(col, col * vegc * 1.1, veg * far * 0.8);
      col *= 1.0 - 0.1 * far * smoothstep(0.5, 0.9, fbm(wp * 0.6 + 2.0));           // мелкие тени от кустиков
      // вблизи — сухой опад: тёмные веточки и стебельки, вытянутые в разные стороны
      float nearL = 1.0 - smoothstep(6.0, 35.0, camD);
      if (nearL > 0.01) {
        float a1 = vn(wp * 0.9) * 6.283;
        vec2 dl = vec2(cos(a1), sin(a1));
        float stick = smoothstep(0.74, 0.86, vn(vec2(dot(wp, dl) * 14.0, dot(wp, vec2(-dl.y, dl.x)) * 1.4)));
        col = mix(col, col * vec3(0.55, 0.5, 0.45), stick * nearL * 0.7);
      }
      // оазис: поля полосами вокруг города (src/oasis.js) — цвет участка поверх почвы, степные пятна под ним гаснут
      float ow = oasisW(wp);
      if (ow > 0.001) {
        vec4 fld = oasisField(wp, soilc, fine);
        float lum = dot(base, vec3(0.33));
        vec3 fieldCol = mix(vec3(lum), base, 0.35) * fld.rgb * 1.45;   // цвет участка поверх зерна почвы: пашня темнее, всходы зеленее, жнивьё светлее
        col = mix(col, fieldCol, ow * mix(0.55, 0.92, fld.a));
      }
      diffuseColor.rgb *= col;`);
  };
  m.customProgramCacheKey = () => 'steppe-v8-autumn';
  m.needsUpdate = true;
  return m;
}
