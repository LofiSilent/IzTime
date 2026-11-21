// Оазис вокруг Отрара: каналы-арыки с водой, прямоугольные поля вдоль них, ряды тополей и тутовника, сады.
// Основа — археология: аэрофото и карта каналов Отрарского оазиса (Toonen и др., PNAS 2020; archaeology.kz;
// Грошев 1985): каналы брали воду из Арыси и шли с юго-востока на северо-запад длинными, почти параллельными
// линиями; распределители — через 500–700 м; поля — прямоугольники вдоль каналов. Точной схемы на 1219 г. нет —
// расположение здесь — реконструкция по этим образцам. Осада шла осенью и зимой, поэтому больше жнивья и пашни.
//
// Одна и та же разметка полей считается и в шейдере земли (цвет), и здесь, в JS (куда ставить деревья, траву):
// функции ниже и строка GLSL обязаны совпадать.
import * as THREE from 'three';

export const OASIS = {
  cx: 0, cz: -197,            // середина холма
  ex: 287 + 95, ez: 211 + 95, // холм-эллипс (по otrar_meta.json) плюс откос — внутри полей нет
  rOut: 1020,                 // дальше — степь
  // направление каналов и полей: с юго-востока (от Арыси) на северо-запад; +x — восток, +z — юг
  dx: -0.6, dz: -0.8,
  spacing: 580,               // расстояние между параллельными каналами (распределители через 500–700 м)
};
// южный подход к воротам и место лагеря/осады — без полей (там стоит войско)
const southGap = (x, z) => z > -30 && Math.abs(x) < 250 + Math.max(0, z) * 0.35;

const fract = (v) => v - Math.floor(v);
const h2 = (a, b) => fract(Math.sin(a * 127.1 + b * 311.7) * 43758.5453);
const sstep = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
const vn = (x, y) => { const ix = Math.floor(x), iy = Math.floor(y); let fx = x - ix, fy = y - iy; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  const a = h2(ix, iy), b = h2(ix + 1, iy), c = h2(ix, iy + 1), d = h2(ix + 1, iy + 1); return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy; };

// Насколько точка внутри оазиса (0…1) — с рваным краем
export function oasisWeight(x, z) {
  const e = Math.hypot((x - OASIS.cx) / OASIS.ex, (z - OASIS.cz) / OASIS.ez);
  const r = Math.hypot(x - OASIS.cx, z - OASIS.cz);
  if (e < 1 || southGap(x, z)) return 0;
  const edge = vn(x * 0.006 + 3.1, z * 0.006 + 1.7) * 160;
  return sstep(1.0, 1.08, e) * (1 - sstep(OASIS.rOut - 140 + edge, OASIS.rOut + edge, r));
}
// Оси оазиса в точке: u — вдоль каналов (на северо-запад), v — поперёк; направление чуть «плывёт», как на аэрофото
const TH0 = Math.atan2(OASIS.dx, OASIS.dz);
export function axes(x, z) {
  const th = TH0 + (vn(x * 0.0012 + 4.0, z * 0.0012 + 2.0) - 0.5) * 0.3;
  const rx = Math.sin(th), rz = Math.cos(th), dx = x - OASIS.cx, dz = z - OASIS.cz;
  return { u: dx * rx + dz * rz, v: -dx * rz + dz * rx, th };
}
// Участок: столбец поперёк каналов, клетка вдоль; тип: 0 жнивьё, 1 пашня, 2 залежь, 3 всходы, 4 бахча, 5 сад; bund — межа
export function fieldAt(x, z) {
  const { u, v, th } = axes(x, z);
  const W = 52, c = Math.floor(v / W), fv = fract(v / W);
  const L = 70 + h2(c, 3) * 80, off = h2(c, 9) * 60, i = Math.floor((u + off) / L), fu = fract((u + off) / L);
  const bund = Math.min(fu * L, (1 - fu) * L, fv * W, (1 - fv) * W);
  const r = h2(c * 31 + i, i * 17 + 5);
  // ближе к городу — больше садов и огородов (вокруг посада), дальше — пашня и жнивьё
  const near = 1 - sstep(520, 760, Math.hypot(x - OASIS.cx, z - OASIS.cz));
  const rr = near > 0.5 && h2(i, c + 41) < 0.35 ? 0.95 : r;
  const type = rr < 0.3 ? 0 : rr < 0.55 ? 1 : rr < 0.68 ? 2 : rr < 0.8 ? 3 : rr < 0.9 ? 4 : 5;
  return { c, i, type, bund, u, v, th };
}

// GLSL: та же разметка, цвет участка. Подключается в шейдер степи (terrain.js).
export const OASIS_GLSL = `
  float oh2(float a, float b){ return fract(sin(a * 127.1 + b * 311.7) * 43758.5453); }
  float ovn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
    float a = oh2(i.x, i.y), b = oh2(i.x+1.0, i.y), c = oh2(i.x, i.y+1.0), d = oh2(i.x+1.0, i.y+1.0);
    return a + (b - a) * f.x + (c - a) * f.y + (a - b - c + d) * f.x * f.y; }
  float oasisW(vec2 p){
    vec2 d = p - vec2(${OASIS.cx.toFixed(1)}, ${OASIS.cz.toFixed(1)});
    float e = length(d / vec2(${OASIS.ex.toFixed(1)}, ${OASIS.ez.toFixed(1)}));
    if (e < 1.0) return 0.0;
    if (p.y > -30.0 && abs(p.x) < 250.0 + max(0.0, p.y) * 0.35) return 0.0;
    float edge = ovn(p * 0.006 + vec2(3.1, 1.7)) * 160.0, r = length(d);
    return smoothstep(1.0, 1.08, e) * (1.0 - smoothstep(${(OASIS.rOut - 140).toFixed(1)} + edge, ${OASIS.rOut.toFixed(1)} + edge, r));
  }
  // возвращает цвет-множитель поля (rgb) и в .a — насколько это «поле» (0 на валике и дорожке)
  vec4 oasisField(vec2 p, vec3 soil, float fine){
    vec2 d = p - vec2(${OASIS.cx.toFixed(1)}, ${OASIS.cz.toFixed(1)});
    float th = ${Math.atan2(OASIS.dx, OASIS.dz).toFixed(5)} + (ovn(p * 0.0012 + vec2(4.0, 2.0)) - 0.5) * 0.3;
    vec2 rd = vec2(sin(th), cos(th));
    float u = dot(d, rd), v = -d.x * rd.y + d.y * rd.x;
    float W = 52.0, cc = floor(v / W), fv = fract(v / W);
    float L = 70.0 + oh2(cc, 3.0) * 80.0, off = oh2(cc, 9.0) * 60.0, i = floor((u + off) / L), fu = fract((u + off) / L);
    float vv = v;
    float bund = min(min(fu * L, (1.0 - fu) * L), min(fv * W, (1.0 - fv) * W));
    float r = oh2(cc * 31.0 + i, i * 17.0 + 5.0), k = oh2(i + 3.0, cc);
    float near = 1.0 - smoothstep(520.0, 760.0, length(d));
    if (near > 0.5 && oh2(i, cc + 41.0) < 0.35) r = 0.95;
    float s = cc;
    vec3 c;
    if (r < 0.3) {          // жнивьё: соломенное, тонкие рядки
      c = vec3(0.86, 0.74, 0.48) * (0.92 + 0.1 * sin(vv * 9.0)) * (0.9 + 0.15 * k);
    } else if (r < 0.55) {  // пашня: тёмная, борозды вдоль полосы
      float fur = 0.5 + 0.5 * sin(vv * 6.2831853 / 0.9);
      c = mix(vec3(0.42, 0.32, 0.23), vec3(0.55, 0.44, 0.32), fur * 0.7) * (0.9 + 0.15 * k);
    } else if (r < 0.68) {  // залежь: сухая трава пятнами
      c = mix(vec3(0.78, 0.71, 0.5), vec3(0.6, 0.62, 0.42), smoothstep(0.4, 0.7, ovn(p * 0.2)));
    } else if (r < 0.8) {   // всходы озимых или люцерна: зелень по рядкам
      float rows = 0.5 + 0.5 * sin(vv * 6.2831853 / 0.45);
      c = mix(vec3(0.5, 0.45, 0.3), vec3(0.42, 0.55, 0.26), 0.55 + 0.35 * rows) * (0.9 + 0.15 * k);
    } else if (r < 0.9) {   // бахча: земля с кучками зелени
      float spots = smoothstep(0.55, 0.75, ovn(p * 1.3 + s));
      c = mix(vec3(0.62, 0.52, 0.36), vec3(0.45, 0.52, 0.28), spots);
    } else {                // сад: трава под деревьями
      c = mix(vec3(0.62, 0.6, 0.4), vec3(0.5, 0.55, 0.32), smoothstep(0.3, 0.7, ovn(p * 0.15)));
    }
    float onBund = 1.0 - smoothstep(0.6, 1.6, bund);              // валик между участками: утоптанная земля
    c = mix(c, vec3(0.7, 0.6, 0.43), onBund);
    return vec4(c * (0.94 + 0.12 * fine), 1.0 - onBund);
  }
`;

// ---------- каналы, деревья, сады ----------
const UPY = new THREE.Vector3(0, 1, 0);
// Листва: текстура «пучка листьев», нарисованная кодом (сотни мелких листьев с прожилкой, оттенки
// от тёмно-зелёного до осенне-жёлтого). Прозрачный фон — крона собирается из множества таких пластинок.
let leafTex = null;
export function leafTexture() {
  if (leafTex) return leafTex;
  const n = 256, c = document.createElement('canvas'); c.width = c.height = n;
  const g = c.getContext('2d');
  let seed = 7; const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
  // тонкие веточки под листьями
  g.strokeStyle = 'rgba(70,52,34,0.9)'; g.lineWidth = 2;
  for (let k = 0; k < 6; k++) { g.beginPath(); g.moveTo(n / 2, n - 4); g.quadraticCurveTo(n * rnd(), n * 0.6, n * (0.15 + 0.7 * rnd()), n * (0.1 + 0.3 * rnd())); g.stroke(); }
  for (let k = 0; k < 340; k++) {
    // листья гуще к середине пучка, по краю — редкие
    const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * n * 0.46;
    const x = n / 2 + Math.cos(a) * r, y = n / 2 + Math.sin(a) * r * 0.9;
    const L = 9 + rnd() * 9, W = L * (0.38 + rnd() * 0.15), rot = rnd() * Math.PI * 2;
    const autumn = rnd() < 0.18, dark = 0.55 + rnd() * 0.45;
    const [R, G, B] = autumn ? [150 + rnd() * 60, 130 + rnd() * 40, 40] : [70 + rnd() * 40, 95 + rnd() * 45, 38 + rnd() * 20];
    g.save(); g.translate(x, y); g.rotate(rot);
    g.fillStyle = `rgb(${R * dark | 0},${G * dark | 0},${B * dark | 0})`;
    g.beginPath(); g.ellipse(0, 0, L / 2, W / 2, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = `rgba(${R * dark * 1.25 | 0},${G * dark * 1.25 | 0},${B * dark | 0},0.6)`; g.lineWidth = 0.8;
    g.beginPath(); g.moveTo(-L / 2, 0); g.lineTo(L / 2, 0); g.stroke();          // прожилка
    g.restore();
  }
  leafTex = new THREE.CanvasTexture(c); leafTex.colorSpace = THREE.SRGBColorSpace; leafTex.anisotropy = 4;
  return leafTex;
}

// Дерево: древесина (ствол и ветви) отдельной сеткой, крона — пластинки-пучки по объёму кроны.
// Нормали пластинок смотрят от центра кроны — свет ложится на крону как на объём, а не на плоские листы.
export function treeParts(kind) {
  let seed = kind === 'poplar' ? 11 : 23; const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
  const wood = [], cards = [];
  const limb = (x0, y0, z0, x1, y1, z1, r0, r1) => {
    const L = Math.hypot(x1 - x0, y1 - y0, z1 - z0), g = new THREE.CylinderGeometry(r1, r0, L, 6);
    g.translate(0, L / 2, 0);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(x1 - x0, y1 - y0, z1 - z0).normalize());
    g.applyQuaternion(q); g.translate(x0, y0, z0); wood.push(g);
  };
  const tall = kind === 'poplar';
  const H = tall ? 13 : 7.5, crownY = tall ? 7.8 : 4.8, crownR = tall ? 1.7 : 3.2, crownH = tall ? 6.2 : 2.6;
  limb(0, 0, 0, 0, H * 0.75, 0, tall ? 0.24 : 0.3, 0.07);
  const nb = tall ? 10 : 6;
  for (let k = 0; k < nb; k++) {                                     // основные ветви вверх и в стороны
    const y0 = (tall ? 2.6 : 2.2) + k * (tall ? 0.85 : 0.35), a = rnd() * 6.28, out = tall ? 0.9 + rnd() * 0.6 : 1.8 + rnd() * 1.4;
    limb(0, y0, 0, Math.cos(a) * out, y0 + (tall ? 2.4 : 1.8), Math.sin(a) * out, tall ? 0.07 : 0.13, 0.03);
  }
  const N = tall ? 46 : 54;
  for (let k = 0; k < N; k++) {
    // точка в объёме кроны (у тополя — вытянутый эллипсоид, у тутовника — приплюснутый шар)
    let x, y, z; do { x = rnd() * 2 - 1; y = rnd() * 2 - 1; z = rnd() * 2 - 1; } while (x * x + y * y + z * z > 1);
    const px = x * crownR, py = crownY + y * crownH, pz = z * crownR;
    const sz = (tall ? 1.6 : 2.2) * (0.75 + rnd() * 0.5);
    for (let c = 0; c < 2; c++) {                                    // две пластинки крест-накрест
      const g = new THREE.PlaneGeometry(sz, sz);
      g.rotateY(rnd() * Math.PI + c * Math.PI / 2); g.rotateX((rnd() - 0.5) * 0.7);
      g.translate(px, py, pz);
      const pa = g.attributes.position, na = g.attributes.normal;
      for (let i = 0; i < pa.count; i++) {
        const nx = pa.getX(i), ny = (pa.getY(i) - crownY) * (tall ? 0.35 : 0.9) + 0.4, nz = pa.getZ(i), l = Math.hypot(nx, ny, nz) || 1;
        na.setXYZ(i, nx / l, ny / l, nz / l);
      }
      cards.push(g);
    }
  }
  const merge = (list, keepUV) => {
    const geos = list.map((g) => { g = g.index ? g.toNonIndexed() : g; if (!keepUV) g.deleteAttribute('uv'); return g; });
    let total = 0; for (const g of geos) total += g.attributes.position.count;
    const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), uv = keepUV ? new Float32Array(total * 2) : null; let o = 0;
    for (const g of geos) { pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); if (uv) uv.set(g.attributes.uv.array, o * 2); o += g.attributes.position.count; }
    const m = new THREE.BufferGeometry();
    m.setAttribute('position', new THREE.BufferAttribute(pos, 3)); m.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    if (uv) m.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    return m;
  };
  return { wood: merge(wood, false), leaves: merge(cards, true) };
}

export function createOasis(group, groundAt, { lite = false } = {}) {
  const rand = (a, b) => a + Math.random() * (b - a);
  // --- каналы: параллельные, с юго-востока на северо-запад, по межам полей (v = const), огибают холм ---
  // шаг — 11 полос по 52 м (≈570 м): по Грошеву распределители отходят через 500–700 м
  const canals = [];
  const D = new THREE.Vector2(OASIS.dx, OASIS.dz).normalize(), P = new THREE.Vector2(-D.y, D.x);
  const inMound = (x, z) => Math.hypot((x - OASIS.cx) / OASIS.ex, (z - OASIS.cz) / OASIS.ez);
  const onLine = (sv, u) => {
    let x = OASIS.cx + P.x * sv + D.x * u, z = OASIS.cz + P.y * sv + D.y * u;
    for (let k = 0; k < 3; k++) { const a = axes(x, z); x += P.x * (sv - a.v); z += P.y * (sv - a.v); }   // ровно по меже
    return [x, z];
  };
  const STEP = 11 * 52;
  for (let k = -3; k <= 3; k++) {
    const sv = k * STEP;
    let seg = [];
    const flush = () => { if (seg.length > 6) canals.push({ pts: seg, w: k % 2 ? 1.6 : 2.4 }); seg = []; };
    for (let u = -1400; u <= 1400; u += 12) {
      const [x, z] = onLine(sv, u);
      // у холма канал обрывается у подножия (вода уходила в ров и городские арыки)
      if (inMound(x, z) < 1.07 || southGap(x, z) || Math.hypot(x - OASIS.cx, z - OASIS.cz) > OASIS.rOut + 120) { flush(); continue; }
      seg.push([x, z]);
    }
    flush();
  }
  // два отвода к самому городу: раскопками найдены каналы, подававшие воду в город и посад (BIPS)
  for (const sv of [-STEP, STEP]) {
    const pts = [];
    for (let u = -900; u <= 900; u += 12) { const [x, z] = onLine(sv, u); if (Math.abs(u) < 40) { pts.push([x, z]); break; } }
    const [x0, z0] = pts[0] || onLine(sv, 0), branch = [];
    for (let t = 0; t <= 1; t += 0.03) {
      const x = x0 + (OASIS.cx - x0) * t, z = z0 + (OASIS.cz - z0) * t;
      if (inMound(x, z) < 1.08 || southGap(x, z)) break;
      branch.push([x, z]);
    }
    if (branch.length > 3) canals.push({ pts: branch, w: 1.3 });
  }
  // вода и земляные берега — полосы по земле
  const water = [], bank = [];
  const strip = (arr, pts, w, lift) => {
    const base = arr.length / 3;
    pts.forEach(([x, z], i) => {
      const [x2, z2] = pts[Math.min(i + 1, pts.length - 1)], [x1, z1] = pts[Math.max(i - 1, 0)];
      let nx = -(z2 - z1), nz = x2 - x1; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
      const y = groundAt(x, z) + lift;
      arr.push(x - nx * w, y, z - nz * w, x + nx * w, y, z + nz * w);
    });
    return base;
  };
  const idxW = [], idxB = [];
  // берега — насыпные валы (на аэрофото каналы — двойные гребни): поперечный профиль из 6 точек
  // земля — гребень вала — кромка воды | кромка воды — гребень — земля; вода чуть ниже гребней
  const levee = (pts, w) => {
    const base = bank.length / 3, H = 0.55 + w * 0.12, prof = [[-(w + 2.6), 0.02], [-(w + 1.0), H], [-w * 0.8, 0.12], [w * 0.8, 0.12], [w + 1.0, H], [w + 2.6, 0.02]];
    pts.forEach(([x, z], i) => {
      const [x2, z2] = pts[Math.min(i + 1, pts.length - 1)], [x1, z1] = pts[Math.max(i - 1, 0)];
      let nx = -(z2 - z1), nz = x2 - x1; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
      const g = groundAt(x, z);
      for (const [o, h] of prof) bank.push(x + nx * o, g + h, z + nz * o);
    });
    for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < 5; k++) {
      const p = base + i * 6 + k, q = p + 6;
      idxB.push(p, q, p + 1, p + 1, q, q + 1);
    }
  };
  for (const c of canals) {
    levee(c.pts, c.w);
    const w0 = strip(water, c.pts, c.w * 0.8, 0.22);
    for (let i = 0; i < c.pts.length - 1; i++) { const q = w0 + i * 2; idxW.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); }
  }
  const mk = (pos, idx, mat) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; group.add(m); return m; };
  mk(bank, idxB, new THREE.MeshStandardMaterial({ color: 0x8c7653, roughness: 1, side: THREE.DoubleSide }));
  mk(water, idxW, new THREE.MeshStandardMaterial({ color: 0x5f5a47, roughness: 0.22, metalness: 0.1,   /* мутная арычная вода */ side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));

  // --- деревья: ряды вдоль каналов (тополь, тутовник, карагач) и сады на садовых участках ---
  const MAXT = lite ? 900 : 3600;
  const barkMat = new THREE.MeshStandardMaterial({ color: 0x5a4632, roughness: 1 });
  const leafMat = new THREE.MeshStandardMaterial({ map: leafTexture(), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.9 });
  const kinds = {};
  for (const k of ['poplar', 'round']) {
    const parts = treeParts(k);
    const w = new THREE.InstancedMesh(parts.wood, barkMat, MAXT), l = new THREE.InstancedMesh(parts.leaves, leafMat, MAXT);
    kinds[k] = { w, l, n: 0 };
  }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), pv = new THREE.Vector3(), col = new THREE.Color();
  // оттенок кроны: светлее/темнее, часть деревьев осенне желтеет (текстура уже зелёная — цвет только подкрашивает)
  const TINT = [0xffffff, 0xf2f5e6, 0xe4ead2, 0xfff2cc, 0xffe9b0, 0xdfe6cf];
  const put = (kind, x, z, s) => {
    const K = kinds[kind]; if (K.n >= MAXT) return false;
    pv.set(x, groundAt(x, z) - 0.05, z); q.setFromAxisAngle(UPY, Math.random() * 6.28); sc.set(s * rand(0.85, 1.15), s * rand(0.9, 1.15), s * rand(0.85, 1.15));
    m4.compose(pv, q, sc); K.w.setMatrixAt(K.n, m4); K.l.setMatrixAt(K.n, m4);
    K.l.setColorAt(K.n, col.setHex(TINT[Math.floor(Math.random() * TINT.length)]).multiplyScalar(rand(0.85, 1.05)));
    K.n++; return true;
  };
  for (const c of canals) {
    for (let i = 0; i < c.pts.length - 1; i++) {
      const [x, z] = c.pts[i], [x2, z2] = c.pts[i + 1];
      let nx = -(z2 - z), nz = x2 - x; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
      const segL = Math.hypot(x2 - x, z2 - z);
      for (let d = 0; d < segL; d += rand(6, 11)) {
        if (Math.random() < 0.25) continue;                              // ряды с прогалами
        const t = d / segL, bx = x + (x2 - x) * t, bz = z + (z2 - z) * t;
        for (const side of [-1, 1]) {
          if (Math.random() < 0.35) continue;
          const off = c.w + rand(3, 5);
          const tx = bx + nx * off * side, tz = bz + nz * off * side;
          if (Math.random() < 0.55) put('poplar', tx, tz, rand(0.8, 1.2));
          else put('round', tx, tz, rand(0.8, 1.3));
        }
      }
    }
  }
  // сады: деревья сеткой на садовых участках
  const step = lite ? 14 : 8;
  for (let x = -OASIS.rOut; x < OASIS.rOut; x += step) for (let z = OASIS.cz - OASIS.rOut; z < OASIS.cz + OASIS.rOut; z += step) {
    const w = oasisWeight(x, z); if (w < 0.6) continue;
    const f = fieldAt(x, z); if (f.type !== 5 || f.bund < 3) continue;
    if (!put('round', x + rand(-1, 1), z + rand(-1, 1), rand(0.5, 0.75))) break;   // фруктовые деревья ниже придорожных
  }
  for (const K of Object.values(kinds)) {
    K.w.count = K.l.count = K.n;
    for (const m of [K.w, K.l]) { m.castShadow = !lite; m.receiveShadow = true; m.userData.tile = 150; group.add(m); }   // на квадраты: src/tiles.js
  }

  // где не растёт степная трава: на пашне, жнивье, всходах и бахче (кроме межевых валиков)
  const noGrass = (x, z) => {
    if (oasisWeight(x, z) < 0.5) return false;
    const f = fieldAt(x, z);
    return f.bund > 1.4 && f.type !== 2 && f.type !== 5;
  };
  return { noGrass, canals };
}

// Деревья во дворах города: места и высоты — из otrar_meta.json (tools/blender/build_otrar_city.py, TREES),
// сами деревья — те же, что в оазисе: ствол с ветвями и крона из пучков листвы. Раньше — гранёные шары, запечённые в модель.
// list: [[x, y земли, z, высота дерева, 'poplar' | 'round'], ...]
export function plantCityTrees(group, list, { lite = false } = {}) {
  const H = { poplar: 13, round: 7.5 };                           // высота дерева treeParts при масштабе 1
  const barkMat = new THREE.MeshStandardMaterial({ color: 0x5a4632, roughness: 1 });
  const leafMat = new THREE.MeshStandardMaterial({ map: leafTexture(), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.9 });
  const TINT = [0xffffff, 0xf2f5e6, 0xe4ead2, 0xfff2cc, 0xffe9b0];   // осень 1219 г.: часть крон желтеет
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), pv = new THREE.Vector3(), col = new THREE.Color();
  let seed = 5; const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);   // одинаково при каждом заходе
  for (const kind of ['poplar', 'round']) {
    const items = list.filter((t) => t[4] === kind);
    if (!items.length) continue;
    const parts = treeParts(kind);
    const w = new THREE.InstancedMesh(parts.wood, barkMat, items.length), l = new THREE.InstancedMesh(parts.leaves, leafMat, items.length);
    items.forEach(([x, y, z, h], i) => {
      const s = h / H[kind];
      pv.set(x, y - 0.05, z); q.setFromAxisAngle(UPY, rnd() * 6.28); sc.set(s * (0.9 + rnd() * 0.2), s, s * (0.9 + rnd() * 0.2));
      m4.compose(pv, q, sc); w.setMatrixAt(i, m4); l.setMatrixAt(i, m4);
      l.setColorAt(i, col.setHex(TINT[Math.floor(rnd() * TINT.length)]).multiplyScalar(0.85 + rnd() * 0.2));
    });
    for (const m of [w, l]) { m.castShadow = !lite; m.receiveShadow = true; m.userData.tile = 80; group.add(m); }
  }
}
