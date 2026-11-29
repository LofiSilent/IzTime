// «Захват Отрара» — сценарий v4, ~18,5 минуты (1110 с).
// Ход событий осады взят из Джувайни, «Тарих-и джахангушай», глава об Отраре,
// пер. М. Х. Абусеитовой (1975), https://www.vostlit.info/Texts/rus3/Juweini/text5.phtml?id=13001
// В подписях — пересказ этой главы со ссылкой «по Джувайни». Джувайни — промонгольский автор,
// его числа могут быть преувеличены (docs/sources.md).
// Облик города, одежда, лица, расстановка, численность на экране, место ворот Суфи-хане, дворец на цитадели —
// художественная реконструкция. Сцена казни не показывается.
//
// Координаты: x вправо, y вверх, z к югу. Ворота на z = 14, мост z ≈ 16–27, подножие цитадели около z = -60,
// дворец на цитадели около (0, -95). Высота y задаётся над землёй; рельеф (groundAt) добавляется сам.
// Внутри цитадели земля выше на CH = 7 м — это учитывается вручную через y.

import { otrarSubs } from './otrar.subs.js';
import { relief, gateApron } from '../terrain.js';
import { otrarChatter } from './otrar.chatter.js';
import { otrarQuiz } from './otrar.quiz.js';
import { otrarHotspotI18n } from './otrar.hotspots.i18n.js';

const PH = 4.0, DD = 4.5, CH = 7.0, ROOF = CH + 6.0;   // как в tools/blender/build_otrar_city.py
const PROF = [[-2, PH], [2.5, PH], [3, PH - DD], [12, PH - DD], [12.5, PH], [14, PH], [60, 0]];
// Приближённая высота по южной стороне холма — нужна до загрузки контура; после загрузки
// otrar_meta.json сцена берёт точную (src/terrain.js, createSite).
export function groundAt(x, z) {
  return Math.max(groundAt0(x, z), gateApron(x, z));
}
function groundAt0(x, z) {
  const d = z - 14;
  if (d > 60) return relief(x, z);
  if (d <= 2.5) return PH;
  if (Math.abs(x) < 3.3 && d < 12.6) return PH; // мост
  for (let i = 1; i < PROF.length; i++) {
    if (d <= PROF[i][0]) { const [d0, h0] = PROF[i - 1], [d1, h1] = PROF[i]; return h0 + (h1 - h0) * (d - d0) / (d1 - d0); }
  }
  return 0;
}

// ---------- камера ----------
const camera = [];
const shot = (t, dur, p0, p1, l0, l1, fov = 40, fov1) => {
  camera.push({ t, cut: true, pos: p0, look: l0, fov });
  camera.push({ t: t + dur, pos: p1, look: l1 || [...l0], fov: fov1 ?? fov });
};
const GAYIR_TOWER = [-6.4, 15.6]; // площадка надвратной башни
// 0. Пролог: море войска (ночь)
shot(0, 8, [-60, 40, 160], [-30, 26, 90], [0, 14, 14], [0, 12, 14], 40);
shot(8, 8, [-6.9, 15.3, 13.4], [-6.6, 15.2, 13.6], [-3, 12, 70], [-2, 10, 120], 40);
shot(16, 12, [-14, 4, 42], [-11, 3.5, 38], [-6.4, 15, 15], [-6.4, 15.5, 15], 34);
shot(28, 12, [320, 220, 560], [220, 190, 460], [0, 0, -160], [0, 0, -170], 42);
// 1. Торговый город
shot(40, 10, [-300, 90, 300], [-130, 45, 130], [0, 8, -60], [0, 8, -40], 40);
shot(50, 10, [8, 3, 150], [4, 2.5, 62], [0, 6, 14], [0, 7, 14], 42);
shot(60, 10, [12, 3, 32], [14, 13, 27], [0, 9, 14], [0, 9, -10], 44);
shot(70, 10, [1.4, 2.2, 12.2], [0.9, 2.1, 11.2], [-4.6, 1.2, 7.2], [-4.6, 1.3, 8.4], 42);
// дорога к воротам: путники и вьюки
shot(80, 10, [10, 2, 46], [8, 2, 40], [0, 2.2, 16], [0, 2.4, 16], 40);
shot(90, 10, [2.4, 1.7, 10], [2.4, 1.7, -2], [0, 1.6, -26], [0, 1.6, -32], 46);
shot(100, 12, [9, 11, 6], [5, 10, -4], [0, 4, -14], [0, 4, -22], 44);
shot(112, 13, [20, 22, 2], [10, 24, -18], [0, 10, -90], [0, 12, -95], 40);
// 2. Караван и причина войны
shot(125, 12, [6.4, 15.9, 15.6], [6.4, 15.9, 15.6], [0, 2, 100], [0, 2, 82], 22); // с верха надвратной башни
shot(137, 12, [10, 1.7, 60], [9, 1.7, 58], [0, 1.8, 90], [0, 1.8, 66], 36);
shot(149, 12, [7, 2.4, 76], [7, 2.4, 52], [0, 1.6, 66], [0, 1.6, 44], 40);
shot(161, 14, [13, 14, 21], [13, 14, 21], [0, 2, 48], [0, 2, 38], 36);
shot(175, 13, [-2.4, 1.7, 22.5], [-2.2, 1.7, 23.5], [0.5, 1.7, 34], [0.5, 1.7, 34], 40);
shot(188, 14, [3, 1.8, -1], [2.5, 1.8, -3], [0, 2, 10], [0, 1.8, -10], 44);
shot(202, 13, [1.8, 2, -6], [1.8, 2, -14], [0, 3, -50], [0, 4, -55], 44);
// 3. Подготовка к обороне
shot(215, 12, [-4, 2.0, 3], [-3, 2.0, 4], [0, 2, 13], [0, 2, 13], 44);
shot(227, 12, [-34, 10.9, 13.0], [-26, 10.9, 13.0], [-5, 10, 13.5], [-5, 10, 13.5], 44);
shot(239, 12, [2.2, 1.8, 8], [2.2, 1.8, 3], [0, 1.5, -30], [0, 1.5, -34], 44);
shot(251, 14, [2.3, 1.7, 4.9], [1.9, 1.7, 5.1], [-0.6, 1.6, 8.6], [-0.6, 1.6, 8.6], 34);
shot(265, 15, [-120, 60, 160], [-80, 50, 120], [0, 8, 0], [0, 8, 0], 38);
shot(280, 20, [-7.4, 15.3, 13.2], [-7.0, 15.3, 13.4], [0, 4, 400], [0, 4, 500], 30, 22);
// 4. Войско окружает город
shot(300, 12, [16, 11.6, 12.8], [16, 11.6, 12.8], [0, 3, 560], [0, 3, 520], 20);
// конница на скаку: камера идёт рядом с колонной
shot(312, 12, [-40, 2.0, 792], [-40, 2.3, 672], [-60, 1.9, 772], [-60, 1.9, 652], 40);
shot(324, 16, [-220, 50, 420], [-200, 45, 440], [0, 2, 520], [0, 2, 495], 36);
shot(340, 12, [-116, 2.2, 497], [-113, 2.4, 499], [-100, 1.6, 481], [-100, 1.7, 481], 44);
shot(352, 12, [16, 3, 446], [11, 3, 449], [0, 2.5, 468], [0, 2.5, 468], 40);
shot(364, 26, [0, 520, 760], [260, 460, 560], [0, 0, -170], [0, 0, -180], 44);
// 5. Войско делится
shot(390, 15, [0, 300, 820], [120, 280, 780], [0, 0, 520], [0, 0, 540], 44);
shot(405, 15, [-213, 1.8, 664], [-216, 1.9, 668], [-195, 1.5, 632], [-206, 1.5, 646], 40);
shot(420, 20, [4.5, 1.8, 453.5], [3.0, 1.8, 454.5], [0, 1.9, 462.5], [0, 1.9, 462.5], 36);
// 6. Пять месяцев осады (монтаж)
shot(440, 12, [16, 2.2, 250], [12, 2.2, 232], [0, 4, 14], [0, 4, 14], 40);
shot(452, 12, [16, 11.6, 12.8], [16, 11.6, 12.8], [0, 1, 175], [0, 1, 160], 24);
shot(464, 12, [-14.5, 10.9, 12.0], [-13.2, 10.9, 12.0], [-21, 10.4, 14.4], [-21, 10.4, 14.4], 42);
shot(476, 12, [-112, 1.6, 446], [-108, 1.7, 448], [-100, 1, 462], [-100, 1, 462], 40);
shot(488, 12, [120, 40, 240], [100, 38, 220], [0, 5, 80], [0, 5, 80], 38);
shot(500, 12, [-44, 13, 44], [-34, 12, 36], [-6, 9, 14], [0, 9, 12], 40);
shot(512, 12, [-16, 11.2, 13.3], [-15, 11.2, 13.3], [0, 1, 90], [0, 1, 70], 38);
shot(524, 12, [-300, 120, 300], [-260, 110, 260], [0, 10, -150], [0, 10, -150], 38);
shot(536, 24, [-7.4, 15.3, 13.2], [-7.1, 15.3, 13.3], [0, 4, 300], [-2, 4, 300], 30, 26);
// 7. Совет: Карача и Гайр-хан (вечер, площадь у ворот)
shot(560, 12, [2.4, 3.0, -2.5], [2.2, 2.8, -1], [0, 1.6, 8], [0, 1.6, 8], 40);
shot(572, 15, [-1.6, 1.75, 10.6], [-1.5, 1.75, 10.4], [0.9, 1.6, 7.6], [0.9, 1.6, 7.6], 30);
shot(587, 15, [2.0, 1.75, 6.2], [1.9, 1.75, 6.4], [-0.9, 1.6, 8.8], [-0.9, 1.6, 8.8], 30);
shot(602, 14, [3, 1.8, -1], [2.5, 1.8, -2], [0, 1.8, 12], [0, 1.8, 14], 42);
shot(616, 14, [-24, 10.9, 12.8], [-20, 10.9, 12.8], [0, 10, 14], [0, 10, 14], 42);
// 8. Ночь у ворот Суфи-хане
shot(630, 12, [3, 1.8, -2], [2.5, 1.8, -1], [0, 2, 14], [0, 2, 14], 44);
shot(642, 12, [-16, 11.2, 13.3], [-15, 11.2, 13.3], [0, 1, 40], [0, 1, 60], 38);
// атака: конница галопом по дороге к воротам — камера мчится рядом с головой колонны
shot(654, 12, [6.5, 1.5, 212], [6.5, 1.9, 60], [0, 1.6, 200], [0, 2.2, 46], 42);
shot(666, 14, [-6, 2.2, 31], [-5, 2.2, 29], [0, 3, 14], [0, 3, 14], 40);
// внутри: всадники врываются на площадь, горожане бегут к цитадели
shot(680, 10, [-2.6, 1.9, 4.5], [-2.4, 1.9, 3.5], [0, 1.8, 0], [0.5, 1.8, -14], 50);
shot(690, 10, [-7, 3.2, -24], [-6, 3.0, -20], [0, 1.6, -6], [0, 1.6, -8], 44);
// 9. Суд над Карачой (рассвет, ставка)
shot(700, 12, [60, 8, 400], [52, 7, 408], [0, 2, 466], [0, 2, 466], 38);
shot(712, 12, [1.6, 1.8, 451.5], [1.3, 1.8, 451.9], [0, 1.8, 462.5], [0, 1.8, 462.5], 32);
shot(724, 11, [2.6, 1.7, 461.5], [2.3, 1.7, 461.2], [0, 0.9, 457], [0, 0.9, 457], 32);
shot(735, 10, [0, 260, 760], [40, 240, 720], [0, 0, 300], [0, 0, 300], 44);
// 10. Жителей выгоняют из города
shot(745, 12, [10, 2, 40], [8, 2, 38], [0, 2, 16], [0, 2, 16], 40);
shot(757, 12, [-2.6, 1.7, 21.5], [-2.4, 1.7, 22.5], [0.6, 1.7, 13], [0.6, 1.7, 13], 40);
shot(769, 12, [80, 60, 220], [60, 55, 200], [0, 0, 150], [0, 0, 150], 40);
shot(781, 14, [3, 1.8, 0], [2.5, 1.8, 1], [0, 1.6, 12], [0, 1.6, 12], 44);
shot(795, 20, [1.8, 1.7, -4], [1.8, 1.7, -16], [0, 2, -40], [0, 3, -50], 44);
// 11. Месяц в цитадели
shot(815, 12, [-80, 50, 60], [-70, 46, 50], [0, 8, -70], [0, 8, -75], 38);
shot(827, 12, [1.6, 2.2, -27], [1.5, 2.2, -29], [0, 2, -50], [0, 2, -52], 42);
shot(839, 12, [60, 70, -20], [40, 60, -30], [0, 8, -90], [0, 8, -90], 40);
shot(851, 12, [-2.4, 2.2, -28], [-2.2, 2.2, -30], [0, 2, -52], [0, 2, -52], 42);
shot(863, 12, [-120, 60, -40], [-110, 55, -60], [0, 8, -90], [0, 8, -95], 38);
shot(875, 12, [2.4, 2.6, -29], [2.2, 2.6, -31], [0, 2, -52], [0, 2, -52], 42);
shot(887, 14, [0, 40, 40], [0, 36, 20], [0, 8, -70], [0, 8, -75], 40);
shot(901, 14, [2.2, 3, -36], [2.0, 3.4, -40], [0, 9, -70], [0, 10, -80], 40);
shot(915, 15, [-40, 30, -40], [-34, 28, -50], [0, 12, -90], [0, 13, -95], 38);
// 12. Последний бой на крыше дворца
shot(930, 12, [40, 40, -40], [34, 34, -52], [0, 14, -95], [0, 14, -95], 38);
shot(942, 12, [-2.5, ROOF + 1.7, -98.5], [-2.2, ROOF + 1.7, -98.0], [1.5, ROOF + 1.2, -84], [1.5, ROOF + 1.2, -84], 40);
shot(954, 12, [7.8, ROOF + 1.6, -92.5], [7.6, ROOF + 1.6, -92.8], [5.2, ROOF + 1.0, -95.2], [5.2, ROOF + 1.0, -95.2], 34);
shot(966, 12, [6, CH + 1.8, -80], [5, CH + 1.8, -81], [1, ROOF + 1.5, -92], [1, ROOF + 1.5, -92], 36);
shot(978, 12, [8.6, ROOF + 2.2, -99.5], [8.2, ROOF + 2.2, -99], [1, ROOF + 1, -92], [1, ROOF + 1, -92], 38);
shot(990, 10, [30, 34, -60], [26, 32, -64], [0, ROOF, -94], [0, ROOF, -94], 40);
// 13. После
shot(1000, 15, [12, 2, 62], [10, 2, 58], [0, 2, 30], [0, 2, 30], 40);
shot(1015, 15, [-80, 50, 60], [-60, 45, 40], [0, 6, -40], [0, 6, -40], 38);
shot(1030, 30, [-300, 120, 300], [-100, 140, 380], [0, 10, -150], [0, 10, -150], 38);
// 14. Что мы знаем
shot(1060, 50, [250, 110, 250], [350, 100, 0], [0, 10, -150], [0, 10, -150], 38);

// ---------- реквизит ----------
const props = [
  { name: 'pots', at: [-3.8, 7.4] }, { name: 'sacks', at: [3.8, 7.3] }, { name: 'crates', at: [7.5, 9.5], rot: 0.4 },
  ...[-24, -16, 16, 24].map((x) => ({ name: 'brazier', at: [x, 13.0], y: 9.0, vis: [0, 40] })),
  ...[-24, -16, 16, 24].map((x) => ({ name: 'brazier', at: [x, 13.0], y: 9.0, vis: [440, 700] })),
  { name: 'torch', at: [-2.8, 10.5], vis: [560, 700] }, { name: 'torch', at: [2.8, 10.5], vis: [560, 700] },
  // груз на площади при подготовке к обороне
  { name: 'crates', at: [-6, 4], vis: [215, 560] }, { name: 'sacks', at: [6, 3], vis: [215, 560] }, { name: 'cart', at: [-8, -2], rot: 1.2, vis: [215, 745] },
  // осадные щиты: толкают к стене (≈125 м от рва)
  ...[-50, -30, -10, 10, 30, 50].map((x) => ({ name: 'mantlet', at: [x, 380], rot: Math.PI, vis: [430, 560], path: [[430, x, 380], [520, x, 150]] })),   // щиты — только днём, в перестрелках: ночью без света это были «чёрные кубы»
  ...[-120, -80, -40, 40, 80, 120].map((x, i) => ({ name: 'stakes', at: [x, 428], build: [340 + i * 2, 6] })),
  { name: 'cart', at: [-90, 470], rot: 0.5, vis: [340, 1110] }, { name: 'cart', at: [96, 474], rot: -0.3, vis: [340, 1110] },
  { name: 'sacks', at: [-104, 474], vis: [340, 1110] }, { name: 'crates', at: [108, 470], vis: [340, 1110] },
  // ставка «напротив цитадели» (Джувайни) — большой шатёр
  { name: 'tent_a', at: [0, 474], scale: 2.4, build: [338, 12] },
  // награбленное у ворот
  { name: 'sacks', at: [8, 34], vis: [781, 1110] }, { name: 'crates', at: [10, 36], vis: [781, 1110] }, { name: 'sacks', at: [-9, 35], vis: [781, 1110] },
];
// лагерь у ворот: палатки ставятся по очереди
const clusters = [[-100, 480], [-50, 500], [50, 500], [100, 480]];
clusters.forEach(([cx, cz], ci) => {
  [[-8, -4], [8, -2], [-2, 10]].forEach(([dx, dz], k) => props.push({ name: k % 2 ? 'tent_b' : 'tent_a', at: [cx + dx, cz + dz], rot: (ci * 1.3 + k) % 3, build: [336 + ci * 3 + k * 5, 8] }));
  props.push({ name: 'campfire', at: [cx, cz + 2], build: [360 + ci * 2, 2] });
});
// «обложило крепость несколькими кольцами» (Джувайни): кольцо лагерей вокруг холма (центр ≈ (0, -180))
const RING = [];
for (let i = 0; i < 28; i++) {
  const a = (i / 28) * Math.PI * 2 + 0.06;
  const r = 560 + (i % 2) * 70;
  const x = Math.sin(a) * r, z = -180 + Math.cos(a) * r;
  if (z > 380 && Math.abs(x) < 160) continue; // южную сторону занимает лагерь у ворот
  RING.push([x, z, i]);
  props.push({ name: i % 2 ? 'tent_b' : 'tent_a', at: [x + 6, z + 4], rot: a, build: [360 + i * 0.6, 4] });
}

// ---------- огонь и дым ----------
const emitters = [
  ...[-24, -16, 16, 24].map((x) => ({ kind: 'fire', at: [x, 10.2, 13.0], t0: 0, t1: 42, power: 22, size: 0.55, r: 0.2 })),
  ...[-24, -16, 16, 24].map((x) => ({ kind: 'fire', at: [x, 10.2, 13.0], t0: 462, t1: 700, power: 22, size: 0.55, r: 0.2 })),
  { kind: 'fire', at: [-2.8, 1.3, 10.5], t0: 560, t1: 700, power: 14, size: 0.35, r: 0.1 }, { kind: 'fire', at: [2.8, 1.3, 10.5], t0: 560, t1: 700, power: 14, size: 0.35, r: 0.1 },
  // очаги во дворах: дым от уровня площадки холма (4 м); было 3,6 — дым шёл из-под земли
  ...[[-9, -2], [9, -12], [-13, -30], [17, -18], [-21, -8]].map(([x, z], i) => ({ kind: 'smoke', at: [x, 4.4, z], t0: 40 + i * 3, t1: 300, rate: 4, size: 0.7, grow: 5, alpha: 0.16, rise: 1.0, light: true })),
  // горны квартала гончаров в рабаде (tools/blender/build_otrar_city.py, POTTERS): дым из отверстий в своде, пока город мирный
  ...[[-377, -122], [-372.5, -122.4], [-375, -127.5]].map(([x, z], i) => ({ kind: 'smoke', at: [x, 3.2, z], t0: 42 + i * 5, t1: 330, rate: 5, size: 0.9, grow: 6, alpha: 0.22, rise: 1.4 })),
  ...clusters.map(([cx, cz], ci) => ({ kind: 'camp', at: [cx, 0.45, cz + 2], t0: 362 + ci * 2, t1: 760, power: 34, size: 0.9 })),
  // пролог: кольцо костров вокруг города (ночь накануне)
  ...RING.map(([x, z, i]) => ({ kind: 'camp', at: [x, 0.45, z], t0: 0, t1: 42, power: 30, size: 1.0 })),
  // кольцо разгорается в главе 4
  ...RING.map(([x, z, i]) => ({ kind: 'camp', at: [x, 0.45, z], t0: 368 + i * 0.6, t1: 760, power: 30, size: 1.0 })),
  // город после изгнания жителей и бои у цитадели (дым — условное обозначение)
  ...[[-8, 5], [9, -9], [11, -20], [-12, -35], [16, -44]].map(([x, z], i) => ({ kind: 'smoke', at: [x, 3.4, z], t0: 795 + i * 4, t1: 1110, rate: 12, size: 1.6, grow: 6, alpha: 0.45, rise: 2.2 })),
  { kind: 'fire', at: [-8, 3.2, 5], t0: 798, t1: 1000, power: 30, size: 1.4, r: 1.4 }, { kind: 'fire', at: [11, 2.4, -20], t0: 805, t1: 1000, power: 30, size: 1.4, r: 1.4 },
];

const pingpong = (x0, x1, z, t0, period, total, clip) => {
  const p = []; let t = t0, a = true;
  while (t <= total) { p.push([t, a ? x0 : x1, z, clip]); p.push([t + period * 0.75, a ? x1 : x0, z, clip]); a = !a; t += period; }
  return p;
};
// вылазка из цитадели: отряд выходит, бьётся и отступает
const sortie = (id, t0, x, seed) => ({
  // строй уже и левее середины: справа у ворот цитадели стоит дом, крайних выталкивало то туда, то сюда
  id, kind: 'character', model: 'defender', pal: 'defender', count: 8, cols: 4, spacing: 1.4, jitter: 0.2, seed, lag: 0.4,
  path: [[t0, x, -56], [t0 + 5, x, -46, 'Sword_Attack'], [t0 + 14, x, -46], [t0 + 20, x, -56, 'Sword_Idle']], clip: 'Jog_Fwd_Loop', idle: 'Sword_Idle',
  // стоят в воротах цитадели со своей склейки (раньше «входили» издалека изнутри цитадели и метались между стенами)
  vis: [t0 - 1, t0 + 22],
});
const mongolLine = (id, t0, x, seed, fallers = false) => ({
  id, kind: 'character', model: 'attacker_h', pal: 'attackerH', count: 8, cols: 4, spacing: 1.4, jitter: 0.2, seed, yaw: Math.PI,
  // кто падает и когда — решает схватка (melees), а не путь: два источника спорили, и павший вставал
  path: [[t0, x, -40, 'Sword_Idle'], [t0 + 6, x, -41, 'Sword_Attack'], [t0 + 16, x, -41, 'Sword_Idle']], clip: 'Sword_Idle', idle: 'Sword_Idle',
  // павшие лежат до смены кадра перед следующей вылазкой — новая линия встаёт на то же место, тела не должны под ней оказаться
  // появление подтягивается к ближайшей склейке до него: с t0 − 4 линия вставала на прошлой склейке, прямо поверх идущего боя
  vis: [t0 - 1, fallers ? t0 + 19 : t0 + 22],
});

// ---------- персонажи ----------
const actors = [
  // ===== пролог: Гайр-хан на башне (Джувайни: «поднялся сам он в башню, глядел на врага») =====
  { id: 'gayirTower', kind: 'character', model: 'gayir_war', pal: 'gayir', count: 1, y: 13.5, seed: 1, faceTo: [0, 400],
    path: [[0, GAYIR_TOWER[0], GAYIR_TOWER[1]]], clip: 'Idle_Loop', idle: 'Idle_Loop', vis: [0, 42] },
  { id: 'gayirTower2', kind: 'character', model: 'gayir_war', pal: 'gayir', count: 1, y: 13.5, seed: 1, faceTo: [0, 400],
    path: [[0, GAYIR_TOWER[0], GAYIR_TOWER[1]]], clip: 'Idle_Loop', idle: 'Idle_Loop', vis: [278, 300] },
  { id: 'gayirTower3', kind: 'character', model: 'gayir_war', pal: 'gayir', count: 1, y: 13.5, seed: 1, faceTo: [0, 400],
    path: [[0, GAYIR_TOWER[0], GAYIR_TOWER[1]]], clip: 'Idle_Loop', idle: 'Idle_Loop', vis: [534, 560] },
  { id: 'nightWall', kind: 'character', model: 'defender', pal: 'defender', count: 6, cols: 6, spacing: 3, jitter: 0.1, y: 9, yaw: 0, seed: 2,
    path: [[0, -20, 13.3]], clip: 'Idle_Torch_Loop', idle: 'Idle_Torch_Loop', vis: [0, 42] },

  // ===== торговый город =====
  { id: 'walkA', kind: 'character', model: 'citizen_m', pal: 'citizen', count: 6, cols: 1, spacing: 0, jitter: 0.5, seed: 3, stagger: 7,
    path: [[40, -1.3, -50], [86, -1.3, 8], [118, -1.3, 60], [160, -1.3, 120]], clip: 'Walk_Loop', idle: 'Idle_Loop', appear: true, vanish: true },
  { id: 'walkB', kind: 'character', model: 'citizen_f', pal: 'citizenF', count: 5, cols: 1, spacing: 0, jitter: 0.5, seed: 5, stagger: 8,
    path: [[36, 1.3, 70], [76, 1.3, 8], [120, 1.3, -50]], clip: 'Walk_Loop', idle: 'Idle_Loop', appear: true, vanish: true },
  { id: 'walkC', kind: 'character', model: 'citizen_f2', pal: 'citizenF', count: 4, cols: 1, spacing: 0, jitter: 0.6, seed: 9, stagger: 9,
    path: [[60, 1.7, -40], [86, 1.7, -6], [126, 1.7, 48]], clip: 'Walk_Loop', idle: 'Idle_Loop', appear: true, vanish: true },
  { id: 'porters', kind: 'character', model: 'porter', pal: 'porter', count: 4, cols: 1, spacing: 1.0, jitter: 0.2, seed: 11, stagger: 5,
    // разгружаются перед прилавком (раньше точка была внутри него — проходили сквозь купца)
    path: [[40, 0.6, 120], [120, 0.6, 18], [132, -1.8, 10.5, 'Idle_Loop'], [180, -1.8, 10.5], [200, -1.5, -40]], clip: 'Walk_Loop', idle: 'Idle_Loop', appear: true, vanish: true },
  { id: 'plazaTalkers', kind: 'character', model: 'citizen_m', pal: 'citizen', count: 4, scatter: 1.4, seed: 13, faceTo: [0, 8.5],
    path: [[0, -0.6, 9.4]], clip: 'Idle_Talking_Loop', idle: 'Idle_Talking_Loop', vis: [40, 214] },
  { id: 'buyers', kind: 'character', model: 'citizen_f', pal: 'citizenF', count: 3, spots: [[0.1, -0.95], [-0.05, 0], [0.15, 0.95]], seed: 15, faceTo: [-4.6, 7.0],
    path: [[0, -3.6, 8.4]], clip: 'PickUp_Table', idle: 'PickUp_Table', vis: [40, 214] },
  { id: 'buyers2', kind: 'character', model: 'citizen_m', pal: 'citizen', count: 2, scatter: 0.8, seed: 17, faceTo: [4.6, 7.0],
    path: [[0, 3.8, 8.4]], clip: 'Interact', idle: 'Interact', vis: [40, 214] },
  { id: 'stallMerchants', kind: 'character', model: 'merchant', pal: 'merchant', count: 2, cols: 2, spacing: 9.2, jitter: 0, seed: 19, faceTo: [0, 8.5], inStall: true,
    path: [[0, 0, 6.2]], clip: 'Idle_Talking_Loop', idle: 'Idle_Talking_Loop', vis: [40, 214] },
  { id: 'elders', kind: 'character', model: 'elder', pal: 'elder', count: 2, cols: 2, spacing: 3.6, jitter: 0.1, seed: 21, faceTo: [0, 1.0],
    path: [[0, 0, -1.2]], clip: 'Idle_Talking_Loop', idle: 'Idle_Talking_Loop', vis: [40, 214] },
  { id: 'atWell', kind: 'character', model: 'citizen_f2', pal: 'citizenF', count: 1, seed: 22, faceTo: [0, 1],
    path: [[0, 0.2, 2.3]], clip: 'Interact', idle: 'Interact', vis: [40, 214] },
  { id: 'craftL', kind: 'character', model: 'citizen_m', pal: 'citizen', count: 1, seed: 24, faceTo: [-8.6, 10.6],
    path: [[0, -8.6, 9.4]], clip: 'Fixing_Kneeling', idle: 'Fixing_Kneeling', vis: [40, 214] },
  { id: 'craftR', kind: 'character', model: 'porter', pal: 'porter', count: 1, seed: 25, faceTo: [8.8, 10.8],
    path: [[0, 8.8, 9.6]], clip: 'Fixing_Kneeling', idle: 'Fixing_Kneeling', vis: [40, 214] },
  { id: 'gateGuards', kind: 'character', model: 'defender', pal: 'defender', count: 2, cols: 2, spacing: 7, jitter: 0, faceTo: [0, 40], seed: 38,
    path: [[0, 0, 10]], clip: 'Sword_Idle', idle: 'Sword_Idle', vis: [40, 630] },
  { id: 'defL', kind: 'character', model: 'defender', pal: 'defender', count: 4, cols: 4, spacing: 2.6, jitter: 0.1, y: 9.0, yaw: 0, seed: 31,
    // стража слева от ворот — ближе к башне: середину пролёта займут прибежавшие на тревогу
    path: [[0, -34, 13.3]], clip: 'Idle_Loop', idle: 'Idle_Loop', vis: [40, 700] },
  { id: 'defR', kind: 'character', model: 'defender', pal: 'defender', count: 4, cols: 4, spacing: 2.6, jitter: 0.1, y: 9.0, yaw: 0, seed: 32,
    path: [[0, 24, 13.3]], clip: 'Idle_Loop', idle: 'Idle_Loop', vis: [40, 700] },
  { id: 'patrol', kind: 'character', model: 'defender', pal: 'defender', count: 1, y: 9.0, seed: 35,
    // дозорный ходит за спинами стражи (ближе к внешнему краю), а не сквозь её строй; уходит до тревоги
    path: pingpong(-40, -14, 14.3, 40, 30, 300, 'Walk_Loop'), clip: 'Walk_Loop', idle: 'Idle_Loop', vis: [40, 226] },

  // ===== караван =====
  { id: 'caravanCamels', kind: 'camel', count: 6, cols: 1, spacing: 5.6, jitter: 0, seed: 41,
    path: [[110, 0, 140], [175, 0, 36], [188, 0, 36], [200, 0, 2], [215, 0, 2]], appear: true, vis: [110, 214] },
  { id: 'caravanMerch', kind: 'character', model: 'merchant', pal: 'merchant', count: 3, cols: 1, spacing: 9.5, jitter: 0, seed: 42,
    path: [[110, -2.0, 140], [175, -2.0, 34, 'Idle_Talking_Loop'], [188, -2.0, 34], [198, -2.0, 4, 'Idle_Loop'], [202, -2.0, 4], [214, -1.2, -14]], clip: 'Walk_Loop', idle: 'Idle_Talking_Loop', appear: true, vis: [110, 214] },
  { id: 'caravanPorters', kind: 'character', model: 'porter', pal: 'porter', count: 6, cols: 1, spacing: 4.6, jitter: 0, seed: 43,
    path: [[110, 2.0, 140], [175, 2.0, 36, 'Idle_Loop'], [188, 2.0, 36], [200, 2.0, 2, 'Idle_Loop'], [215, 2.0, 2]], clip: 'Walk_Loop', idle: 'Idle_Loop', appear: true, vis: [110, 214] },
  { id: 'gayirGate', kind: 'character', model: 'gayir', pal: 'gayir', count: 1, faceTo: [0, 40], seed: 37,
    path: [[160, -1.6, 4], [173, -1.6, 29.5, 'Idle_Talking_Loop'], [190, -1.6, 29.5], [200, -1.6, 6, 'Idle_Loop']], clip: 'Walk_Formal_Loop', idle: 'Idle_Talking_Loop', vis: [150, 214] },
  { id: 'escort', kind: 'character', model: 'defender', pal: 'defender', count: 4, cols: 2, spacing: 2.4, jitter: 0, seed: 44,
    path: [[188, 0, 12], [198, -1.2, 6, 'Idle_Loop'], [202, -1.2, 6], [214, -1.2, -12]], clip: 'Walk_Loop', idle: 'Sword_Idle', appear: true, vis: [186, 214] },

  // ===== подготовка к обороне =====
  { id: 'troopsIn', kind: 'character', model: 'defender', pal: 'defender', count: 16, cols: 4, spacing: 1.5, jitter: 0.3, seed: 45, lag: 0.5,
    path: [[212, 0, 60], [226, 0, 14], [236, 0, -20]], clip: 'Walk_Loop', idle: 'Sword_Idle', appear: true, vanish: true },
  { id: 'wallRun', kind: 'character', model: 'defender', pal: 'defender', count: 6, cols: 6, spacing: 2.4, jitter: 0.1, y: 9.0, seed: 51,
    path: [[226, -80, 13.3], [240, -20, 13.3, 'Sword_Idle']], clip: 'Jog_Fwd_Loop', idle: 'Sword_Idle', appear: true, vis: [226, 700] },
  { id: 'supplies', kind: 'character', model: 'porter', pal: 'porter', count: 5, cols: 1, spacing: 0, jitter: 0.3, seed: 53, stagger: 3,
    path: [[236, 1.0, 12], [276, 1.0, -46]], clip: 'Walk_Loop', idle: 'Idle_Loop', appear: true, vanish: true },
  { id: 'gayirPlaza', kind: 'character', model: 'gayir', pal: 'gayir', count: 1, seed: 1, faceTo: [1.0, 7.6],
    path: [[0, -0.9, 8.8]], clip: 'Idle_Talking_Loop', idle: 'Idle_Talking_Loop', vis: [250, 266] },
  { id: 'karachaPlaza', kind: 'character', model: 'karacha', pal: 'hero', count: 1, seed: 2, faceTo: [-0.9, 8.8],
    path: [[0, 1.0, 7.6]], clip: 'Idle_Talking_Loop', idle: 'Idle_Talking_Loop', vis: [250, 266] },

  // ===== конные лучники: проносятся вдоль стены и бьют по зубцам на скаку (обычный приём монгольской конницы) =====
  // идут слева направо — стена у них слева, стреляют; обратно — дальше от стены, не стреляют
  { id: 'horseArchers', kind: 'rider', model: 'attacker_h', pal: 'attackerH', role: 'bow', count: 12, cols: 3, spacing: 3.4, jitter: 0.8, seed: 190, lag: 0.6, dust: 3,
    path: [[484, -115, 96], [498, 115, 96], [500, 124, 106], [510, -115, 118], [512, -124, 106], [522, 115, 96], [524, 124, 106], [534, -115, 118], [536, -124, 106], [558, 115, 96]],
    // цель — внешняя грань стены (z 15,5…16,7: выступы башен скрывают древко), чуть ниже верха
    shoot: { t: [485, 559], at: [PH + 8.8, 15.6], lead: 8, spread: 12, clamp: 44 }, appear: true, vis: [484, 560] },

  // ===== конница идёт на скаку впереди пеших колонн (облик коней и всадников — реконструкция) =====
  ...[[-60, 151], [0, 152], [60, 153]].map(([x, seed], k) => ({ id: `cav${k}`, kind: 'rider', model: k === 1 ? 'attacker' : 'attacker_h', pal: k === 1 ? 'attacker' : 'attackerH',
    count: 15, cols: 3, spacing: 3.4, jitter: 0.9, seed, lag: 0.7, dust: 3.5,
    path: [[290 + k * 1.5, x, 1010], [330 + k * 1.5, x, 600], [337 + k * 1.5, x, 584]], appear: true, vis: [288, 440] })),

  // ===== войско подходит и окружает город =====
  { id: 'armyL', kind: 'character', model: 'attacker', pal: 'attacker', count: 36, cols: 6, spacing: 2.2, jitter: 0.6, seed: 61, lag: 1.2, dust: 1.5,
    path: [[296, -90, 600], [336, -90, 545], [340, -90, 545, 'Idle_Talking_Loop'], [380, -90, 545]], clip: 'Walk_Loop', idle: 'Idle_Talking_Loop', appear: true, vis: [296, 440] },
  { id: 'armyM', kind: 'character', model: 'attacker_h', pal: 'attackerH', count: 36, cols: 6, spacing: 2.2, jitter: 0.6, seed: 62, lag: 1.2, dust: 1.5,
    path: [[298, 0, 600], [338, 0, 548, 'Sword_Idle']], clip: 'Walk_Loop', idle: 'Sword_Idle', appear: true, vis: [298, 440] },
  { id: 'armyR', kind: 'character', model: 'attacker', pal: 'attacker', count: 36, cols: 6, spacing: 2.2, jitter: 0.6, seed: 63, lag: 1.4, dust: 1.5,
    path: [[296, 90, 600], [336, 90, 545, 'Idle_Talking_Loop']], clip: 'Walk_Loop', idle: 'Idle_Talking_Loop', appear: true, vis: [296, 440] },
  ...clusters.map(([cx, cz], ci) => ({ id: `tentWork${ci}`, kind: 'character', model: ci % 2 ? 'attacker_h' : 'attacker', pal: ci % 2 ? 'attackerH' : 'attacker',
    count: 3, scatter: 4, seed: 70 + ci, faceTo: [cx, cz], path: [[0, cx, cz + 3]], clip: 'Fixing_Kneeling', idle: 'Fixing_Kneeling', vis: [334 + ci * 3, 362 + ci * 3] })),
  ...clusters.map(([cx, cz], ci) => ({ id: `campFire${ci}`, kind: 'character', model: ci % 2 ? 'attacker' : 'attacker_h', pal: ci % 2 ? 'attacker' : 'attackerH',
    count: 5, scatter: 2.6, seed: 80 + ci, faceTo: [cx, cz + 2], path: [[0, cx, cz + 2]], clip: ci % 2 ? 'Crouch_Idle_Loop' : 'Idle_Talking_Loop', idle: ci % 2 ? 'Crouch_Idle_Loop' : 'Idle_Talking_Loop', vis: [364, 700] })),
  // царевичи Чагатай и Угэдэй: у каждого своя модель по листу образа (tools/blender/build_gayir.py hero=…).
  // Угэдэй — по юаньскому портрету (Тайбэй, XIV в.); Чагатай — портрета нет, облик — допущение
  { id: 'chagatai', kind: 'character', model: 'chagatai', pal: 'hero', count: 1, seed: 88, faceTo: [-1.2, 455],
    path: [[0, -1.2, 462.5]], clip: 'Idle_Talking_Loop', idle: 'Idle_Talking_Loop', vis: [350, 440] },
  { id: 'ogedei', kind: 'character', model: 'ogedei', pal: 'hero', count: 1, seed: 89, faceTo: [1.2, 455],
    path: [[0, 1.2, 462.5]], clip: 'Idle_Talking_Loop', idle: 'Idle_Talking_Loop', vis: [350, 440] },
  { id: 'chagataiJudge', kind: 'character', model: 'chagatai', pal: 'hero', count: 1, seed: 88, faceTo: [-1.2, 455],
    path: [[0, -1.2, 462.5]], clip: 'Idle_Loop', idle: 'Idle_Loop', vis: [700, 745] },
  { id: 'ogedeiJudge', kind: 'character', model: 'ogedei', pal: 'hero', count: 1, seed: 89, faceTo: [1.2, 455],
    path: [[0, 1.2, 462.5]], clip: 'Idle_Loop', idle: 'Idle_Loop', vis: [700, 745] },
  { id: 'tentGuards', kind: 'character', model: 'attacker_h', pal: 'attackerH', count: 6, cols: 6, spacing: 3.2, jitter: 0.3, seed: 89, faceTo: [0, 456],
    path: [[0, 0, 465.5]], clip: 'Sword_Idle', idle: 'Sword_Idle', vis: [700, 745] },

  // ===== войско делится: колонны уходят (Джучи — к Дженду, эмиры — к Ходженту, Чингиз-хан — на Бухару) =====
  { id: 'colNW', kind: 'character', model: 'attacker', pal: 'attacker', count: 24, cols: 4, spacing: 2, jitter: 0.5, seed: 64, lag: 1, dust: 1.5,
    path: [[388, -60, 540], [440, -150, 600]], clip: 'Walk_Loop', idle: 'Idle_Loop', appear: true, vanish: true },
  { id: 'colSW', kind: 'character', model: 'attacker_h', pal: 'attackerH', count: 24, cols: 4, spacing: 2, jitter: 0.5, seed: 65, lag: 1, dust: 1.5,
    path: [[390, -170, 600], [420, -210, 650], [440, -240, 690]], clip: 'Walk_Loop', idle: 'Idle_Loop', appear: true, vanish: true },
  { id: 'colSE', kind: 'character', model: 'attacker', pal: 'attacker', count: 24, cols: 4, spacing: 2, jitter: 0.5, seed: 66, lag: 1, dust: 1.5,
    path: [[388, 60, 540], [440, 150, 610]], clip: 'Walk_Loop', idle: 'Idle_Loop', appear: true, vanish: true },

  // ===== пять месяцев осады =====
  { id: 'pushers', kind: 'character', model: 'attacker_h', pal: 'attackerH', count: 6, cols: 6, spacing: 20, jitter: 0, seed: 91, yaw: Math.PI,
    path: [[430, 0, 381.6], [520, 0, 151.6, 'Sword_Idle']], clip: 'Push_Loop', idle: 'Sword_Idle', vis: [430, 630] },
  { id: 'nightTorches', kind: 'character', model: 'defender', pal: 'defender', count: 3, cols: 3, spacing: 4.8, jitter: 0.05, y: 9.0, yaw: 0, seed: 39,
    // с факелами — в промежутках строя защитников и на полшага ближе к зубцам
    path: [[0, -20, 14.0]], clip: 'Idle_Torch_Loop', idle: 'Idle_Torch_Loop', vis: [462, 630] },

  // ===== совет: Карача предлагает сдать город, Гайр-хан отказывает =====
  { id: 'gayirCouncil', kind: 'character', model: 'gayir', pal: 'gayir', count: 1, seed: 1, faceTo: [1.0, 7.6],
    path: [[0, -0.9, 8.8]], clip: 'Idle_Talking_Loop', idle: 'Idle_Talking_Loop', vis: [558, 616] },
  { id: 'karachaCouncil', kind: 'character', model: 'karacha', pal: 'hero', count: 1, seed: 2, faceTo: [-0.9, 8.8],
    path: [[0, 1.0, 7.6, 'Idle_Talking_Loop'], [603, 1.0, 7.6], [614, 4, -6]], clip: 'Walk_Loop', idle: 'Idle_Talking_Loop', vis: [558, 616] },
  { id: 'officers', kind: 'character', model: 'defender', pal: 'defender', count: 4, scatter: 2.0, seed: 4, faceTo: [0, 8.2],
    path: [[0, 0, 11.5]], clip: 'Idle_Loop', idle: 'Idle_Loop', vis: [558, 630] },

  // ===== ночь: Карача уходит через ворота Суфи-хане, монголы входят через них же =====
  { id: 'karachaOut', kind: 'character', model: 'karacha', pal: 'hero', count: 1, seed: 2,
    path: [[630, 0, 0], [652, 0, 66, 'Idle_Loop'], [700, 0, 66]], clip: 'Walk_Loop', idle: 'Idle_Loop', appear: true, vis: [630, 700] },
  { id: 'karachaTroops', kind: 'character', model: 'defender', pal: 'karachaT', count: 24, cols: 4, spacing: 1.4, jitter: 0.3, seed: 46, lag: 0.4,
    path: [[632, 0, -8], [656, 0, 60, 'Idle_Loop'], [700, 0, 60]], clip: 'Walk_Loop', idle: 'Idle_Loop', appear: true, vis: [632, 700] },
  { id: 'mongolRing', kind: 'character', model: 'attacker_h', pal: 'attackerH', count: 20, scatter: 14, seed: 47, faceTo: [0, 62],
    path: [[0, 0, 64]], clip: 'Sword_Idle', idle: 'Sword_Idle', vis: [648, 700] },
  // ===== атака: конница галопом к воротам и через мост в город (облик — реконструкция) =====
  { id: 'nightRiders', kind: 'rider', model: 'attacker_h', pal: 'attackerH', count: 16, cols: 1, spacing: 3.6,   // 2,8 м — на повороте у ворот кони наезжали друг на друга jitter: 0.15, seed: 160, lag: 0.5, dust: 3,
    // проносятся по середине улицы и уходят вглубь города — до того, как навстречу выбежит стража
    // за воротами улица ~8 м, посередине площади — колодец: конница идёт цепочкой по левой половине
    path: [[652, 0, 230], [666, 0, 40], [671, 0, 14], [673, -2.6, 4], [676, -2.6, -8], [679, -2.6, -32], [684, -2.6, -62]], appear: true, vanish: true, vis: [650, 700] },
  // ===== жители в панике: бегут прочь от ворот к цитадели, стража — навстречу =====
  ...[0, 1, 2].map((k) => ({ id: `panic${k}`, kind: 'character', model: ['citizen_m', 'citizen_f', 'elder'][k], pal: ['citizen', 'citizenF', 'elder'][k],
    count: 6, cols: 1, spacing: 1.5, jitter: 0.25, seed: 170 + k, stagger: 0.8,
    // жители бросаются к краям улицы: середину занимает конница
    // по правой половине улицы друг за другом (левая — у конницы); группы идут одна за другой, не догоняя
    path: [[672, 2.2, [-6, 3, 14][k]], [690, 2.2, [-50, -41, -20][k]]]   /* третья группа на 2 м дальше: хвост второй (6 человек × 1,5 м) появлялся в её голове */, clip: k === 2 ? 'Walk_Loop' : 'Sprint_Loop', idle: 'Idle_Loop', appear: true, vanish: true, vis: [671, 700] })),
  { id: 'doorShut', kind: 'character', model: 'citizen_f2', pal: 'citizenF', count: 3, spots: [[0, 2], [0, -3], [0, -8]], seed: 175, faceTo: [-9, -3],
    // у дверей домов по левой стороне — вне полосы конницы
    path: [[0, -4.4, -3]], clip: 'Interact', idle: 'Interact', vis: [672, 690] },
  { id: 'guardsRun', kind: 'character', model: 'defender', pal: 'defender', count: 8, cols: 2, spacing: 1.4, jitter: 0.3, seed: 176, lag: 0.3,
    path: [[683, 0, -40], [690, 0, -8, 'Sword_Idle'], [692, 0, -8, 'Sword_Attack'], [700, 0, -8]], clip: 'Sprint_Loop', idle: 'Sword_Idle', appear: true, vis: [682, 745] },
  { id: 'mongolsEnter', kind: 'character', model: 'attacker', pal: 'attacker', count: 28, cols: 4, spacing: 1.3, jitter: 0.3, seed: 48, lag: 0.5,
    path: [[658, 20, 110], [670, 20, 62], [680, 0, 26], [698, 0, -8, 'Sword_Idle'], [745, 0, -8]], clip: 'Jog_Fwd_Loop'   /* в обход кольца вокруг сдавшихся (центр 0;62, радиус ~14): раньше колонна бежала сквозь отряд Карачи и кольцо */, idle: 'Sword_Idle', appear: true, vis: [658, 815] },

  // ===== суд над Карачой у ставки (казнь не показывается) =====
  { id: 'karachaJudged', kind: 'character', model: 'karacha', pal: 'hero', count: 1, seed: 2, faceTo: [0, 468],
    path: [[0, 0, 457]], clip: 'Crouch_Idle_Loop', idle: 'Crouch_Idle_Loop', vis: [700, 745] },
  { id: 'karachaOfficers', kind: 'character', model: 'defender', pal: 'karachaT', count: 4, cols: 4, spacing: 1.3, jitter: 0.1, seed: 49, faceTo: [0, 468],
    path: [[0, 0, 454.5]], clip: 'Crouch_Idle_Loop', idle: 'Crouch_Idle_Loop', vis: [700, 745] },

  // ===== жителей выгоняют из города, имущество грабят =====
  ...[0, 1, 2, 3].map((k) => ({ id: `exiles${k}`, kind: 'character', model: ['citizen_m', 'citizen_f', 'citizen_f2', 'elder'][k], pal: ['citizen', 'citizenF', 'citizenF', 'elder'][k],
    count: 10, cols: 2, spacing: 1.3, jitter: 0.6, seed: 100 + k, stagger: 1.6, lag: 0.5,
    path: [[744 + k * 4, (k % 2 ? 0.8 : -0.8), -10], [770 + k * 4, (k % 2 ? 0.8 : -0.8), 40], [800 + k * 4, (k % 2 ? 10 : -10), 150, 'Idle_Loop'], [880, (k % 2 ? 10 : -10), 150]],
    clip: 'Walk_Loop', idle: 'Idle_Loop', appear: true, vis: [744, 880] })),
  { id: 'exileGuards', kind: 'character', model: 'attacker_h', pal: 'attackerH', count: 8, scatter: 16, seed: 105, faceTo: [0, 150],
    path: [[0, 0, 156]], clip: 'Sword_Idle', idle: 'Sword_Idle', vis: [760, 880] },
  { id: 'plunder', kind: 'character', model: 'porter', pal: 'plunder', count: 8, cols: 1, spacing: 0, jitter: 0.5, seed: 106, stagger: 2.2,
    path: [[780, 1.6, -18], [800, 1.6, 12], [818, 6, 36]], clip: 'Walk_Loop', idle: 'Idle_Loop', appear: true, vanish: true },

  // ===== месяц в цитадели: отряды по очереди выходят в бой (на экране — условная часть) =====
  { id: 'mongolsCity', kind: 'character', model: 'attacker', pal: 'attacker', count: 24, cols: 3, spacing: 1.6, jitter: 0.3, seed: 107, yaw: Math.PI,
    path: [[0, 0, -26]], clip: 'Sword_Idle', idle: 'Sword_Idle', vis: [815, 930] },
  sortie('sortie1', 828, -1.5, 110), mongolLine('mline1', 828, -1.5, 111),
  sortie('sortie2', 852, -1.5, 112), mongolLine('mline2', 852, -1.5, 113, true),
  sortie('sortie3', 876, -1.5, 114), mongolLine('mline3', 876, -1.5, 115),
  // ===== штурм стены цитадели по лестницам (Джувайни: цитадель брали месяц; лестницы — обычный приём осады, реконструкция) =====
  // первые сорвавшиеся, один забрался наверх, остальные ещё лезут; над лестницами — защитники с саблями
  ...[0, 1, 2].map((k) => ({ id: `climb${k}`, kind: 'character', model: 'attacker', pal: 'attacker', count: 3, seed: 200 + k, collide: false,
    climb: { ladder: k, t0: 899 + k * 1.3, gap: 3.1, speed: 0.75, fates: [['fall', 'top', 'climb'], ['climb', 'fall', 'climb'], ['top', 'fall', 'climb']][k] },
    path: [[0, [9.7, 15, 21][k], -56]], clip: 'Sword_Idle', idle: 'Sword_Idle', vis: [887, 930] })),
  { id: 'ladderDef', kind: 'character', model: 'defender', pal: 'defender', count: 2, cols: 2, spacing: 6, jitter: 0, y: 6, seed: 205, yaw: 0,
    path: [[0, 18.6, -64.2]], clip: 'Sword_Attack', idle: 'Sword_Attack', vis: [887, 930] },
  { id: 'citadelWall', kind: 'character', model: 'defender', pal: 'defender', count: 5, cols: 5, spacing: 2.5, jitter: 0.1, y: 6, seed: 116, yaw: 0,
    path: [[0, 6, -64]], clip: 'Sword_Idle', idle: 'Sword_Idle', vis: [815, 930] },

  // ===== крыша дворца: Гайр-хан, двое товарищей, служанки подают кирпичи =====
  // высота людей считается от земли цитадели (PH + CH), поэтому крыша — ROOF - CH (раньше +CH лишний: висели в воздухе)
  { id: 'gayirRoof', kind: 'character', model: 'gayir_roof', pal: 'gayir', count: 1, y: ROOF - CH, seed: 1, faceTo: [1, -80],
    path: [[930, 1, -92.5, 'Sword_Idle'], [956, 1, -92.5, 'Spell_Simple_Shoot'], [976, 1, -92.5, 'Hit_Chest'], [980, 1, -92.5, 'Idle_Loop'], [1000, 1, -92.5]], clip: 'Sword_Idle', idle: 'Sword_Idle', vis: [930, 1000] },
  { id: 'friendA', kind: 'character', model: 'defender', pal: 'defender', count: 1, y: ROOF - CH, seed: 117, faceTo: [-1, -80],
    path: [[930, -1.6, -91.5, 'Sword_Attack'], [946, -1.6, -91.5, 'Death01'], [1000, -1.6, -91.5]], clip: 'Sword_Attack', idle: 'Sword_Attack', vis: [930, 1000] },
  { id: 'friendB', kind: 'character', model: 'defender', pal: 'defender', count: 1, y: ROOF - CH, seed: 118, faceTo: [3, -80],
    path: [[930, 3.4, -91.2, 'Sword_Attack'], [950, 3.4, -91.2, 'Death01'], [1000, 3.4, -91.2]], clip: 'Sword_Attack', idle: 'Sword_Attack', vis: [930, 1000] },
  { id: 'maids', kind: 'character', model: 'citizen_f', pal: 'citizenF', count: 2, cols: 2, spacing: 1.1, jitter: 0, y: ROOF - CH, seed: 119, faceTo: [1, -92.5],
    path: [[930, 4.6, -95.0, 'PickUp_Table'], [974, 4.6, -95.0, 'Idle_Loop']], clip: 'PickUp_Table', idle: 'PickUp_Table', vis: [930, 1000] },
  { id: 'roofMongols', kind: 'character', model: 'attacker_h', pal: 'attackerH', count: 6, cols: 2, spacing: 1.2, jitter: 0.3, y: ROOF - CH, seed: 120,
    path: [[940, 8.4, -96, 'Sword_Idle'], [960, 8.4, -96], [972, 3.0, -93.5, 'Sword_Idle'], [1000, 3.0, -93.5]], clip: 'Walk_Loop', idle: 'Sword_Idle', appear: true, vis: [940, 1000] },
  { id: 'citadelMongols', kind: 'character', model: 'attacker', pal: 'attacker', count: 18, scatter: 9, seed: 121, y: 0, faceTo: [0, -95],   // высота земли уже с цитаделью — раньше +CH поднимал их в воздух
    path: [[0, 0, -80]], clip: 'Sword_Idle', idle: 'Sword_Idle', vis: [930, 1000] },

  // ===== после: уцелевших уводят в хашар и на ремёсла =====
  { id: 'hashar', kind: 'character', model: 'porter', pal: 'porter', count: 16, cols: 2, spacing: 1.4, jitter: 0.5, seed: 122, lag: 0.6,
    path: [[998, 0, 20], [1030, 0, 70], [1060, 0, 120]], clip: 'Walk_Loop', idle: 'Idle_Loop', appear: true, vanish: true },
  { id: 'hasharArt', kind: 'character', model: 'citizen_m', pal: 'citizen', count: 10, cols: 2, spacing: 1.4, jitter: 0.5, seed: 123, lag: 0.6,
    path: [[1004, 0, 12], [1034, 0, 64], [1064, 0, 114]], clip: 'Walk_Loop', idle: 'Idle_Loop', appear: true, vanish: true },
  { id: 'hasharGuards', kind: 'character', model: 'attacker_h', pal: 'attackerH', count: 4, cols: 2, spacing: 6, jitter: 0, seed: 124,
    path: [[1000, 0, 16], [1032, 0, 68], [1062, 0, 118]], clip: 'Walk_Loop', idle: 'Idle_Loop', appear: true, vanish: true },
];

const J = 'Джувайни, «Тарих-и джахангушай», пер. М. Х. Абусеитовой (1975), с. 64–66 — vostlit.info';
// источники облика героев (лист образа — tools/blender/build_gayir.py hero=…)
// сверка с другими хрониками (22.11.2026, docs/sources.md)
const RASHID = 'Рашид ад-Дин, «Сборник летописей», т. I, кн. 2, пер. О. И. Смирновой (1952), с. 188–192, 198–199 — vostlit.info';
const NASAWI = 'ан-Насави, «Жизнеописание султана Джалал ад-Дина», пер. З. М. Буниятова (1996), гл. 14–16, с. 73–77 — vostlit.info';
const ATHIR = 'Ибн ал-Асир, «Полный свод всеобщей истории», 617 г. х., в кн.: В. Г. Тизенгаузен. Сборник материалов… Т. I (1884), с. 4–5 — vostlit.info';
const RUBRUCK = 'Гильом де Рубрук, «Путешествие в восточные страны» (1253–1255), гл. 7 — о причёске и одежде монголов';
const OGEDEI_PORTRAIT = 'Портрет Угэдэя, альбом юаньских императоров, XIV в., Национальный дворцовый музей, Тайбэй (общественное достояние)';
const MINAI = 'Чаша минаи, Иран, конец XII — начало XIII в., Музей Метрополитен, 12.206.1 (общественное достояние)';
const ph = '(будет добавлен после проверки)';
export const otrar = {
  id: 'otrar',
  title: 'Захват Отрара',
  duration: 1116,
  draftNote: 'Ход событий — по Джувайни (пер. Абусеитовой). Облик города, лица и численность на экране — реконструкция.',
  env: '/models/otrar_city.glb',
  meta: '/models/otrar_meta.json',
  // мост у главных ворот (настил 6,4 м) над рвом: по нему люди идут не шире 2,7 м от оси
  bridges: [{ x0: -2.6, x1: 2.6, z0: 15.4, z1: 27.8, near: 14 }],
  groundAt,
  subtitles: otrarSubs,
  // озвучка текста v3 по языкам: otrar-v4 — Harry (ElevenLabs), otrar-v3 — Gemini
  voiceDir: { ru: 'otrar-v4', kk: 'otrar-v4', en: 'otrar-v4' },
  chatterDir: 'otrar-v3',
  chatter: otrarChatter,
  quiz: otrarQuiz,
  // «Проверь сцену»: остановки в истории — моменты вопросов викторины «можно ли верить» (по одному на каждые 3–4 минуты, все четыре вида меток)
  checks: [60, 220, 640, 940, 1010],
  hotspotI18n: otrarHotspotI18n,
  // оазис вокруг города: поля, каналы, ряды деревьев (src/oasis.js; облик — реконструкция)
  oasis: true,
  // степь вокруг: кусты и трава вне города, лагеря и дороги
  nature: {
    center: [0, -180], cityRadius: 400,
    // снаружи рва (южнее z≈28) или за пределами холма
    allow: (x, z, r) => z > 28 || r > 400,
    keepOut: (x, z) => (Math.abs(x) < 5 && z > 0 && z < 400),
    // где камера бывает близко к земле — трава гуще: подход к воротам, лагерь, поле изгнания
    grassZones: [[-120, 120, 28, 160], [-170, 170, 380, 560], [-60, 60, 120, 260]],
  },
  // Схватки один на один (src/melee.js): вылазки гарнизона против монгольских рядов (Джувайни: «отряды по 50 человек
  // по очереди выходили в бой»), стража у ворот в ночь сдачи, последние товарищи Гайр-хана на крыше. Кто падает — условно.
  melees: [
    { t0: 833, t1: 842, a: 'sortie1', b: 'mline1', loser: 'mix', seed: 11 },
    { t0: 857, t1: 866, a: 'sortie2', b: 'mline2', loser: 'b', seed: 12 },
    { t0: 881, t1: 890, a: 'sortie3', b: 'mline3', loser: 'mix', seed: 13 },
    { t0: 694, t1: 703, a: 'guardsRun', b: 'mongolsEnter', loser: 'a', seed: 14 },
    { t0: 940, t1: 946, a: 'friendA', b: 'roofMongols', loser: 'a', seed: 15 },
    { t0: 941, t1: 950, a: 'friendB', b: 'roofMongols', off: 1, loser: 'a', seed: 16 },
  ],
  // перестрелки («днём — перестрелки») и кирпичи с крыши дворца — условная реконструкция; высоты абсолютные
  // лестницы к стене цитадели: нижний конец на склоне, верхний — у кромки стены (высоты абсолютные)
  ladders: [9.7, 15, 21].map((x, k) => ({ x, foot: [-55, PH], base: [-58.5, 6.75], top: [-62.75, 16.9], t0: 894 + k * 0.8, t1: 930 })),
  volleys: [
    // дневные перестрелки у стены: осаждающие бьют из-за щитов, со стены отвечают
    ...[[488, 500], [524, 558]].flatMap(([t0, t1]) => [
      { t0, t1, from: [-55, 55, 1.6, 156], to: [-45, 45, PH + 10, 14], n: 36, period: 5, flight: 3.4, arc: 26 },
      { t0: t0 + 1.5, t1, from: [-40, 40, PH + 10.5, 13.5], to: [-55, 55, 1.2, 152], n: 22, period: 5.5, flight: 3.2, arc: 18 },
    ]),
    // цитадель: со стены бьют по осаждающим в городе
    { t0: 820, t1: 900, from: [-6, 18, PH + CH + 7.5, -64], to: [-5, 5, PH + 1.2, -38], n: 10, period: 4, flight: 1.3, arc: 2.5 },
    { t0: 824, t1: 900, from: [-8, 8, PH + 1.6, -30], to: [-4, 16, PH + CH + 7, -64], n: 12, period: 4.5, flight: 1.5, arc: 5 },
    // крыша дворца: Гайр-хан бросает кирпичи (Джувайни)
    { kind: 'brick', t0: 957, t1: 975, from: [0.8, 1.2, PH + ROOF + 1.7, -92.6], to: [5, 7.5, PH + ROOF + 1.0, -95.2], n: 1, period: 2.2, flight: 0.75, arc: 0.7 },
  ],
  // дрожь камеры в напряжённые моменты
  shake: [[490, 500, 0.02], [526, 558, 0.02], [656, 700, 0.05], [828, 930, 0.035], [955, 990, 0.04]],

  chapters: [
    { t: 0, title: 'Море войска', caption: 'Гайр-хан поднялся на башню и смотрел на врага: войско в степи было как «море бушующее» (по Джувайни).' },
    { t: 40, title: 'Торговый город', caption: 'Отрар — город на караванном пути. Облик улиц и построек — реконструкция.' },
    { t: 125, title: 'Причина войны', caption: 'Чингиз-хан шёл мстить за убийство своих купцов в Отраре (по Джувайни). Подробности источники передают по-разному.' },
    { t: 215, title: 'Подготовка к обороне', caption: 'Султан дал Гайр-хану 50 тысяч воинов и прислал Карачу с 10 тысячами; укрепили цитадель, стены и башни (по Джувайни; у Рашид ад-Дина и ан-Насави — 20 тысяч, числа могут быть преувеличены).' },
    { t: 300, title: 'Город в кольце', caption: 'Ставку разбили напротив цитадели, войско обложило крепость несколькими кольцами (по Джувайни).' },
    { t: 390, title: 'Войско делится', caption: 'Джучи пошёл к Дженду, эмиры — к Ходженту, сам Чингиз-хан — на Бухару. Осаду вели Чагатай и Угэдэй (по Джувайни).' },
    { t: 440, title: 'Пять месяцев', caption: 'Защитники сопротивлялись пять месяцев (по Джувайни; историки спорят о точности этого срока). Время на экране сжато.' },
    { t: 560, title: 'Совет', caption: 'Карача предложил сдать город. Гайр-хан отказал: «Если мы проявим неверность… своему покровителю, то есть султану…» (Джувайни).' },
    { t: 630, title: 'Ночь у ворот', caption: 'Ночью Карача с большей частью войска вышел через ворота Суфи-хане; той же ночью через них вошли монголы (по Джувайни). Где были эти ворота — неизвестно.' },
    { t: 700, title: 'Суд над Карачой', caption: 'На рассвете Карачу привели к царевичам: «Ты не проявил верности своему господину». Его и сподвижников казнили (по Джувайни).' },
    { t: 745, title: 'Изгнание жителей', caption: 'Всех жителей выгнали из города «как стадо баранов», ткани и товары разграбили (по Джувайни).' },
    { t: 815, title: 'Месяц в цитадели', caption: 'Гайр-хан с 20 тысячами укрылся в цитадели. Отряды по 50 человек по очереди выходили в бой; бои шли месяц (по Джувайни).' },
    { t: 930, title: 'Крыша дворца', caption: 'Гайр-хан остался с двумя воинами. Оружия не было — служанки подавали ему кирпичи из стены дворца. Его взяли живым (по Джувайни).' },
    { t: 1000, title: 'После', caption: 'Уцелевших крестьян и ремесленников увели в хашар и на ремёсла. Гайр-хана казнили в Кок-Сарае у Самарканда (по Джувайни).' },
    { t: 1060, title: 'Что мы знаем', caption: 'Джувайни писал на службе у монголов; другие авторы и археология дополняют и поправляют его. Облик города — реконструкция.' },
  ],

  tod: [
    // пролог — ночь
    { t: 0, az: 40, el: 30, sun: 0x9ab4ff, sunI: 1.15, hemiSky: 0x2a3a6a, hemiGround: 0x15130f, hemiI: 0.8, fog: 0x141a30, fogNear: 300, fogFar: 1600, skyTop: 0x060b1f, skyBottom: 0x1a2040, exposure: 1.55, night: 1, glow: 0, grade: 0xd0daff },
    { t: 39.9, az: 40, el: 30, sun: 0x9ab4ff, sunI: 1.15, hemiSky: 0x2a3a6a, hemiGround: 0x15130f, hemiI: 0.8, fog: 0x141a30, fogNear: 300, fogFar: 1600, skyTop: 0x060b1f, skyBottom: 0x1a2040, exposure: 1.55, night: 1, glow: 0, grade: 0xd0daff },
    // мирный день
    { t: 40, az: 100, el: 6, sun: 0xffb36b, sunI: 2.1, hemiSky: 0xffd9b0, hemiGround: 0x6b5638, hemiI: 0.6, fog: 0xf0c9a0, fogNear: 450, fogFar: 2400, skyTop: 0x5f7fb0, skyBottom: 0xffc48a, exposure: 0.95, night: 0.05, glow: 0.9, grade: 0xfff0e0 },
    { t: 110, az: 150, el: 45, sun: 0xfff1d6, sunI: 3.3, hemiSky: 0xcfe3ff, hemiGround: 0x6b5638, hemiI: 1.0, fog: 0xe0d2ae, fogNear: 450, fogFar: 2400, skyTop: 0x3f7fd0, skyBottom: 0xe8dcc0, exposure: 1.0, night: 0, glow: 0.3 },
    { t: 205, az: 245, el: 14, sun: 0xffb070, sunI: 2.5, hemiSky: 0xe8b890, hemiGround: 0x5a4030, hemiI: 0.6, fog: 0xd8a878, fogNear: 400, fogFar: 2000, skyTop: 0x4a5a9a, skyBottom: 0xffa86a, exposure: 1.0, night: 0.05, glow: 1.0, grade: 0xffeedd },
    { t: 214.9, az: 250, el: 10, sun: 0xffa060, sunI: 2.3, hemiSky: 0xe8b890, hemiGround: 0x5a4030, hemiI: 0.58, fog: 0xd8a878, fogNear: 400, fogFar: 2000, skyTop: 0x4a5a9a, skyBottom: 0xffa86a, exposure: 1.0, night: 0.05, glow: 1.0, grade: 0xffeedd },
    // подготовка — ясный день
    { t: 215, az: 130, el: 35, sun: 0xffe8c8, sunI: 3.1, hemiSky: 0xcfe3ff, hemiGround: 0x6b5638, hemiI: 0.95, fog: 0xdcc9a0, fogNear: 450, fogFar: 2400, skyTop: 0x4f86c6, skyBottom: 0xf0d9b0, exposure: 1.0, night: 0, glow: 0.4 },
    { t: 330, az: 240, el: 18, sun: 0xffc890, sunI: 2.7, hemiSky: 0xe8c8a8, hemiGround: 0x5a4030, hemiI: 0.7, fog: 0xd8b088, fogNear: 400, fogFar: 2000, skyTop: 0x4a6aaa, skyBottom: 0xffb27a, exposure: 1.0, night: 0, glow: 0.9 },
    { t: 356, az: 268, el: 2, sun: 0xff6a3a, sunI: 1.0, hemiSky: 0x5a4a7a, hemiGround: 0x2a2230, hemiI: 0.45, fog: 0x4a4560, fogNear: 300, fogFar: 1600, skyTop: 0x1a2350, skyBottom: 0x8a4a5a, exposure: 1.1, night: 0.6, glow: 0.7, grade: 0xdde0ff },
    { t: 368, az: 40, el: 32, sun: 0x9ab4ff, sunI: 1.15, hemiSky: 0x2a3a6a, hemiGround: 0x15130f, hemiI: 0.8, fog: 0x141a30, fogNear: 300, fogFar: 1600, skyTop: 0x060b1f, skyBottom: 0x1a2040, exposure: 1.55, night: 1, glow: 0, grade: 0xd0daff },
    { t: 389.9, az: 70, el: 20, sun: 0x9ab4ff, sunI: 1.15, hemiSky: 0x2a3a6a, hemiGround: 0x15130f, hemiI: 0.8, fog: 0x1a2038, fogNear: 300, fogFar: 1600, skyTop: 0x0a1230, skyBottom: 0x2a2a4a, exposure: 1.5, night: 0.9, glow: 0.1, grade: 0xd0daff },
    // утро — войско делится
    { t: 390, az: 95, el: 8, sun: 0xffa86a, sunI: 2.0, hemiSky: 0xffcfa0, hemiGround: 0x5a4030, hemiI: 0.6, fog: 0xe0b090, fogNear: 400, fogFar: 2200, skyTop: 0x5f7fb0, skyBottom: 0xffb27a, exposure: 1.0, night: 0.1, glow: 1.0, grade: 0xffeedd },
    // монтаж «пять месяцев»: дни и ночи сменяются
    { t: 440, az: 95, el: 6, sun: 0xffa86a, sunI: 1.9, hemiSky: 0xffcfa0, hemiGround: 0x5a4030, hemiI: 0.55, fog: 0xe0b090, fogNear: 400, fogFar: 2000, skyTop: 0x5f7fb0, skyBottom: 0xffb27a, exposure: 1.0, night: 0.15, glow: 1.0, grade: 0xffeedd },
    { t: 452, az: 160, el: 40, sun: 0xfff1d6, sunI: 3.0, hemiSky: 0xcfd8e8, hemiGround: 0x6b5638, hemiI: 0.95, fog: 0xd8d0c0, fogNear: 400, fogFar: 2000, skyTop: 0x6a88b8, skyBottom: 0xe0dccc, exposure: 1.0, night: 0, glow: 0.3 },
    { t: 464, az: 265, el: 2, sun: 0xff7a40, sunI: 1.1, hemiSky: 0x5a4a7a, hemiGround: 0x2a2230, hemiI: 0.45, fog: 0x4a4560, fogNear: 300, fogFar: 1500, skyTop: 0x1a2350, skyBottom: 0x8a4a5a, exposure: 1.1, night: 0.6, glow: 0.7, grade: 0xdde0ff },
    { t: 476, az: 40, el: 30, sun: 0x9ab4ff, sunI: 1.15, hemiSky: 0x2a3a6a, hemiGround: 0x15130f, hemiI: 0.8, fog: 0x141a30, fogNear: 250, fogFar: 1400, skyTop: 0x060b1f, skyBottom: 0x141c3a, exposure: 1.55, night: 1, glow: 0, grade: 0xd0daff },
    { t: 488, az: 150, el: 35, sun: 0xf0f0ff, sunI: 2.6, hemiSky: 0xc8d0e0, hemiGround: 0x5a5048, hemiI: 0.95, fog: 0xc8c8c8, fogNear: 300, fogFar: 1600, skyTop: 0x8090a8, skyBottom: 0xd0d0d0, exposure: 1.0, night: 0, glow: 0.2 },
    { t: 500, az: 255, el: 6, sun: 0xff9a50, sunI: 1.6, hemiSky: 0x9a7a8a, hemiGround: 0x3a3030, hemiI: 0.5, fog: 0x8a7070, fogNear: 300, fogFar: 1500, skyTop: 0x3a4a7a, skyBottom: 0xd08a6a, exposure: 1.05, night: 0.3, glow: 0.9 },
    { t: 512, az: 40, el: 30, sun: 0x9ab4ff, sunI: 1.15, hemiSky: 0x2a3a6a, hemiGround: 0x15130f, hemiI: 0.8, fog: 0x141a30, fogNear: 250, fogFar: 1400, skyTop: 0x060b1f, skyBottom: 0x141c3a, exposure: 1.55, night: 1, glow: 0, grade: 0xd0daff },
    { t: 524, az: 95, el: 6, sun: 0xffa86a, sunI: 1.9, hemiSky: 0xffcfa0, hemiGround: 0x5a4030, hemiI: 0.55, fog: 0xe0b090, fogNear: 400, fogFar: 2000, skyTop: 0x5f7fb0, skyBottom: 0xffb27a, exposure: 1.0, night: 0.15, glow: 1.0, grade: 0xffeedd },
    { t: 540, az: 200, el: 28, sun: 0xfff0d8, sunI: 2.8, hemiSky: 0xc8d4e8, hemiGround: 0x5a4a38, hemiI: 0.85, fog: 0xd0c8b8, fogNear: 400, fogFar: 2000, skyTop: 0x5a7aaa, skyBottom: 0xe0d8c8, exposure: 1.0, night: 0, glow: 0.4 },
    // совет вечером, затем ночь у ворот
    { t: 560, az: 262, el: 6, sun: 0xff8a4a, sunI: 1.6, hemiSky: 0x8a6a7a, hemiGround: 0x3a2a28, hemiI: 0.5, fog: 0x7a5a5a, fogNear: 300, fogFar: 1500, skyTop: 0x2a3a6a, skyBottom: 0xd07a5a, exposure: 1.1, night: 0.35, glow: 0.9, grade: 0xffe0d0 },
    { t: 616, az: 272, el: -2, sun: 0xff6a3a, sunI: 0.5, hemiSky: 0x3a3a6a, hemiGround: 0x1a1620, hemiI: 0.42, fog: 0x2a2a44, fogNear: 250, fogFar: 1300, skyTop: 0x0e1430, skyBottom: 0x4a3a5a, exposure: 1.3, night: 0.85, glow: 0.3, grade: 0xd8dcff },
    { t: 630, az: 40, el: 30, sun: 0x9ab4ff, sunI: 1.15, hemiSky: 0x2a3a6a, hemiGround: 0x15130f, hemiI: 0.8, fog: 0x141a30, fogNear: 220, fogFar: 1200, skyTop: 0x060b1f, skyBottom: 0x141c3a, exposure: 1.6, night: 1, glow: 0, grade: 0xd0daff },
    { t: 692, az: 80, el: 0, sun: 0xffa070, sunI: 0.8, hemiSky: 0x6a5a7a, hemiGround: 0x2a2228, hemiI: 0.45, fog: 0x5a4a5a, fogNear: 250, fogFar: 1300, skyTop: 0x1a2350, skyBottom: 0xb07a6a, exposure: 1.2, night: 0.6, glow: 0.8 },
    // рассвет суда
    { t: 700, az: 92, el: 5, sun: 0xffa86a, sunI: 1.8, hemiSky: 0xffcfa0, hemiGround: 0x5a4030, hemiI: 0.55, fog: 0xe0b090, fogNear: 350, fogFar: 1800, skyTop: 0x5f7fb0, skyBottom: 0xffb27a, exposure: 1.0, night: 0.15, glow: 1.0, grade: 0xffeedd },
    // день изгнания, задымлённое небо
    { t: 760, az: 120, el: 24, sun: 0xffd8a8, sunI: 2.5, hemiSky: 0xc8c0b0, hemiGround: 0x5a4a38, hemiI: 0.85, fog: 0xc8b8a0, fogNear: 300, fogFar: 1600, skyTop: 0x6a7a98, skyBottom: 0xd8c8b0, exposure: 1.0, night: 0, glow: 0.4 },
    // месяц в цитадели: смена дней и ночей
    { t: 815, az: 250, el: 10, sun: 0xff9a50, sunI: 2.0, hemiSky: 0xa88a7a, hemiGround: 0x3a3028, hemiI: 0.55, fog: 0x9a8070, fogNear: 300, fogFar: 1600, skyTop: 0x3a4a7a, skyBottom: 0xd08a6a, exposure: 1.0, night: 0.2, glow: 0.9 },
    { t: 839, az: 40, el: 30, sun: 0x9ab4ff, sunI: 1.15, hemiSky: 0x2a3a6a, hemiGround: 0x15130f, hemiI: 0.8, fog: 0x1a2038, fogNear: 250, fogFar: 1400, skyTop: 0x0a1230, skyBottom: 0x2a2a4a, exposure: 1.5, night: 0.9, glow: 0.1, grade: 0xd0daff },
    { t: 851, az: 140, el: 30, sun: 0xffe8c8, sunI: 2.8, hemiSky: 0xc8d0e0, hemiGround: 0x5a4a38, hemiI: 0.9, fog: 0xc8c0b0, fogNear: 350, fogFar: 1800, skyTop: 0x5a7aaa, skyBottom: 0xd8d0c0, exposure: 1.0, night: 0, glow: 0.4 },
    { t: 863, az: 262, el: 4, sun: 0xff7a40, sunI: 1.2, hemiSky: 0x6a4a6a, hemiGround: 0x2a2228, hemiI: 0.45, fog: 0x5a4558, fogNear: 300, fogFar: 1500, skyTop: 0x1a2350, skyBottom: 0x9a4a5a, exposure: 1.1, night: 0.5, glow: 0.8 },
    { t: 875, az: 150, el: 34, sun: 0xfff0d8, sunI: 2.8, hemiSky: 0xc8d0e0, hemiGround: 0x5a4a38, hemiI: 0.9, fog: 0xc8c0b0, fogNear: 350, fogFar: 1800, skyTop: 0x5a7aaa, skyBottom: 0xd8d0c0, exposure: 1.0, night: 0, glow: 0.3 },
    { t: 901, az: 40, el: 30, sun: 0x9ab4ff, sunI: 1.15, hemiSky: 0x2a3a6a, hemiGround: 0x15130f, hemiI: 0.8, fog: 0x1a2038, fogNear: 250, fogFar: 1400, skyTop: 0x0a1230, skyBottom: 0x2a2a4a, exposure: 1.5, night: 0.9, glow: 0.1, grade: 0xd0daff },
    { t: 925, az: 92, el: 6, sun: 0xffa86a, sunI: 1.9, hemiSky: 0xffcfa0, hemiGround: 0x5a4030, hemiI: 0.55, fog: 0xe0b090, fogNear: 350, fogFar: 1800, skyTop: 0x5f7fb0, skyBottom: 0xffb27a, exposure: 1.0, night: 0.15, glow: 1.0, grade: 0xffeedd },
    { t: 960, az: 130, el: 30, sun: 0xffe2b8, sunI: 2.8, hemiSky: 0xcfd8e8, hemiGround: 0x6b5638, hemiI: 0.9, fog: 0xd0c8b0, fogNear: 400, fogFar: 2000, skyTop: 0x4f86c6, skyBottom: 0xe0d8c0, exposure: 1.0, night: 0, glow: 0.5 },
    { t: 1060, az: 230, el: 20, sun: 0xffc890, sunI: 2.6, hemiSky: 0xd8c8b0, hemiGround: 0x5a4a38, hemiI: 0.8, fog: 0xd8c0a0, fogNear: 450, fogFar: 2400, skyTop: 0x5a7aaa, skyBottom: 0xf0c8a0, exposure: 1.0, night: 0, glow: 0.8 },
    { t: 1110, az: 255, el: 8, sun: 0xff9a50, sunI: 2.2, hemiSky: 0xe8a878, hemiGround: 0x5a4030, hemiI: 0.6, fog: 0xd49a70, fogNear: 450, fogFar: 2400, skyTop: 0x3f4f8a, skyBottom: 0xff9a5a, exposure: 1.0, night: 0.1, glow: 1.1, grade: 0xffe8d8 },
  ],

  camera,
  flags: [],
  props,
  emitters,
  actors,

  hotspots: [
    // ===== значимые лица: метка следует за персонажем, где бы он ни появлялся =====
    { id: 'p_gayir', kind: 'person', label: 'Гайр-хан', badge: 'version', lift: 2.5,
      actors: [['gayirTower', 0, 42], ['gayirGate', 150, 214], ['gayirPlaza', 250, 266], ['gayirTower2', 278, 300], ['gayirTower3', 534, 560], ['gayirCouncil', 560, 616], ['gayirRoof', 930, 1000]],
      title: 'Гайр-хан (Иналчук) — наместник Отрара',
      text: 'Родственник матери хорезмшаха Мухаммеда, Теркен-хатун. Правил Отраром от имени султана. В 1218 году в Отраре был перебит караван купцов, пришедший от Чингиз-хана, — Джувайни связывает это с приказом или согласием наместника. Когда хан потребовал выдать виновного, султан отказал, и это стало поводом к войне. Гайр-хан оборонял город пять месяцев и цитадель ещё месяц, сражался до последнего на крыше дворца, был взят живым и казнён в Кок-Сарае у Самарканда. По ан-Насави, ему влили в уши и глаза расплавленное серебро; Джувайни и Рашид ад-Дин способа казни не называют. Облик и одежда на экране — реконструкция.',
      sources: [J, RASHID, NASAWI] },
    { id: 'p_karacha', kind: 'person', label: 'Карача-хаджиб', badge: 'version', lift: 2.4,
      actors: [['karachaPlaza', 250, 266], ['karachaCouncil', 560, 616], ['karachaOut', 630, 700], ['karachaJudged', 700, 745]],
      title: 'Карача-хаджиб — военачальник султана',
      text: '«Хаджиб» — придворный чин, примерно «камергер». По Джувайни, султан прислал Карачу на помощь Отрару с 10 тысячами воинов. Когда силы иссякли, он предложил сдать город, а получив отказ, ночью вывел своих людей через ворота Суфи-хане. Монголы взяли его в плен, но не пощадили: «Ты не проявил верности своему господину» — и казнили вместе со сподвижниками. Облик — реконструкция: внешность Карачи нигде не описана. Халат запахнут налево — так, по Рубруку, носили тюрки (монголы — направо); длинные косы и золотые полосы-тиразы на рукавах — как у всадников на иранской керамике того времени; высокая меховая шапка с бляхой (шарбуш) — допущение по сельджукской традиции.',
      sources: [J, RUBRUCK, MINAI] },
    { id: 'p_chagatai', kind: 'person', label: 'Чагатай', badge: 'version', lift: 2.5,
      actors: [['chagatai', 350, 440], ['chagataiJudge', 700, 745]],
      title: 'Чагатай — второй сын Чингиз-хана',
      text: 'Вместе с братом Угэдэем получил приказ осаждать Отрар, пока отец с главными силами шёл на Бухару. Позже стал правителем огромного улуса в Средней Азии — отсюда название «Чагатайский улус». Портрета нет: лицо и доспех на экране — допущение. Монгольская причёска — выбритая макушка и косы, заплетённые за ушами, — по описанию Рубрука; халат запахнут направо, как у монголов.',
      sources: [J, RUBRUCK] },
    { id: 'p_ogedei', kind: 'person', label: 'Угэдэй', badge: 'version', lift: 2.5,
      actors: [['ogedei', 350, 440], ['ogedeiJudge', 700, 745]],
      title: 'Угэдэй — третий сын Чингиз-хана',
      text: 'Осаждал Отрар вместе с Чагатаем. В 1229 году стал великим ханом — преемником Чингиз-хана. Облик — по юаньскому портрету XIV века: полное лицо, висячие усы, клок бороды, шапка с меховой опушкой, жёлтый шёлковый халат. Портрет написан после его смерти, поэтому сходство не гарантировано.',
      sources: [J, OGEDEI_PORTRAIT, RUBRUCK] },
    { id: 'p_merchants', kind: 'person', label: 'Купцы каравана', badge: 'version', lift: 2.6, actors: [['caravanMerch', 125, 214]],
      title: 'Купцы, с которых началась война',
      text: 'В 1218 году из земель Чингиз-хана пришёл большой караван — около 450 человек, в основном мусульманские купцы. В Отраре их обвинили в шпионаже и перебили, товары забрали. По Джувайни, это и стало причиной похода на Хорезм. Кто отдал приказ, источники передают по-разному: по Рашид ад-Дину и Ибн ал-Асиру, убить купцов велел сам султан; по ан-Насави, наместник оклеветал их как лазутчиков и расправился с ними, превысив разрешение султана. На экране показан мирный приход каравана до этих событий.',
      sources: [J, RASHID, NASAWI, ATHIR] },
    // ===== места и события =====
    { id: 'h_gate', at: [0, 13, 15], label: 'Ворота и мост', badge: 'reconstruction', vis: [40, 1110],
      title: 'Ворота и мост через ров', text: 'Облик ворот взят с современной музейной реконструкции на руинах Отрара (Отырар-тобе): две круглые башни и стрельчатая арка. Как ворота выглядели в 1219 году, неизвестно. Ров перед стеной во вторичных источниках — 10–15 м шириной; археологи расчищали его у южной башни. Была ли в рву вода, источники не говорят — в сцене он сухой.', sources: ['Фото музейной реконструкции на руинах Отрара', 'ruh.kz (вторичный)'] },
    { id: 'h_mosque', at: [72, 13.5, -26], label: 'Соборная мечеть', badge: 'reconstruction', vis: [40, 356],
      title: 'Соборная мечеть', text: 'В Отраре раскопаны руины соборной мечети: ряды кирпичных баз колонн, на которых стояла плоская кровля зала. В 2026 году найдена ещё более ранняя мечеть с михрабом — второй половины XIII–XIV века. Как выглядела мечеть в 1219 году и где именно стояла, неизвестно: план с колонным залом, двором и порталом — реконструкция по этим находкам.', sources: ['gov.kz: «В Отыраре обнаружены остатки мечети эпохи Золотой Орды» (2026)', 'Фото руин соборной мечети Отрара (Prof. Mortel, CC BY 2.0)'] },
    { id: 'h_bath', at: [-14, 9.5, 9], label: 'Баня', badge: 'reconstruction', vis: [40, 356],
      title: 'Городская баня', text: 'В Отраре раскопаны общественные бани XII и XIV веков, а в рабаде — ещё две бани XI–XII веков. Их подробных планов в открытых источниках мы не нашли, поэтому облик дан по типу среднеазиатских бань того времени: зал под куполом со световыми отверстиями, малые купола над угловыми комнатами, топка с дымоходом снаружи. Это реконструкция.', sources: ['«Казахстанская правда»: «Отрар, созданный руками древних градостроителей…»', '«Казахстанская правда»: «Город великий и научный»'] },
    { id: 'h_potters', at: [-375, 5.5, -124], label: 'Гончары', badge: 'reconstruction', vis: [40, 356],
      title: 'Квартал гончаров', text: 'Отрар славился керамикой. В рабаде — за стенами города — раскопаны мастерские с двухкамерными печами-горнами (внизу топка, над ней камера для обжига) и площадками, где сушили посуду. Раскопанная мастерская относится к XV–XVI векам, поэтому для 1219 года это реконструкция; число печей и их место условны.', sources: ['«Казахстанская правда»: «Мощь древнего оазиса»', 'Sputnik Казахстан: реставрация городища Отырар (2022)'] },
    { id: 'h_numbers', actor: 'troopsIn', lift: 3, label: 'Гарнизон', badge: 'version', vis: [215, 240],
      title: 'Сколько было защитников', text: 'По Джувайни: 50 тысяч у Гайр-хана и 10 тысяч у Карачи. У Рашид ад-Дина и ан-Насави у Гайр-хана — 20 тысяч. Средневековые числа часто преувеличены — это версия источника. На экране показана условная часть.', sources: [J, RASHID, NASAWI] },
    { id: 'h_tent', at: [0, 9, 474], label: 'Ставка', badge: 'version', vis: [338, 440],
      title: 'Ставка напротив цитадели', text: 'По Джувайни, «царственный шатёр» разбили напротив цитадели, а войско обложило крепость несколькими кольцами. Вид шатра — реконструкция.', sources: [J] },
    { id: 'h_months', at: [0, 3, 152], label: 'Осадные щиты', badge: 'assumption', vis: [440, 560],
      title: 'Пять месяцев осады', text: 'Джувайни пишет о пяти месяцах сопротивления; некоторые историки (например, Бартольд) считали срок преувеличенным. Как именно шла осада, источник почти не описывает, поэтому деревянные щиты и перестрелки на экране — допущение.', sources: [J, 'Бартольд — по ссылке в обзоре «Cities and the Mongol Conquest» (core.ac.uk), сверить'] },
    { id: 'h_sufi', at: [0, 10, 14], label: 'Ворота Суфи-хане', badge: 'assumption', vis: [630, 700],
      title: 'Где были ворота Суфи-хане', text: 'Название ворот есть у Джувайни, но где они стояли, неизвестно. Здесь условно показаны главные ворота.', sources: [J] },
    { id: 'h_exile', actor: 'exiles0', lift: 2.4, label: 'Изгнание', badge: 'version', vis: [745, 815],
      title: 'Что стало с жителями', text: 'По Джувайни, жителей выгнали из города, а ткани и товары разграбили. Позже уцелевших крестьян и ремесленников увели в хашар — на осадные работы под другими городами — и на ремёсла.', sources: [J] },
    { id: 'h_citadel', at: [0, 15, -75], label: 'Цитадель', badge: 'reconstruction', vis: [815, 1000],
      title: 'Оборона цитадели', text: 'По Джувайни, Гайр-хан с 20 тысячами держался в цитадели месяц; отряды по 50 человек выходили в бой. Облик цитадели и дворца — реконструкция.', sources: [J, 'archaeology.kz'] },
    { id: 'h_bricks', actor: 'gayirRoof', lift: 1.6, label: 'Кирпичи', badge: 'version', vis: [930, 1000],
      title: 'Последний бой Гайр-хана', text: 'Когда кончилось оружие, служанки подавали ему кирпичи из стены дворца. Его взяли живым по приказу и казнили позже в Кок-Сарае (по Джувайни). О казни расплавленным серебром пишет ан-Насави; у Джувайни и Рашид ад-Дина способ казни не назван — это версия одного источника.', sources: [J, RASHID, NASAWI] },
    { id: 'h_known', at: [0, 30, -150], label: 'Что мы знаем', badge: 'assumption', vis: [1060, 1110],
      title: 'Насколько точна картина', text: 'Ход событий взят у Джувайни — автора на службе у монголов. Числа могут быть преувеличены, а облик города восстановлен по археологии лишь в общих чертах.', sources: [J, 'docs/sources.md'] },
  ],
};

for (const k of otrar.camera) { k.pos[1] += groundAt(k.pos[0], k.pos[2]); k.look[1] += groundAt(k.look[0], k.look[2]); }
for (const e of otrar.emitters) e.at[1] += groundAt(e.at[0], e.at[2]);
for (const h of otrar.hotspots) if (h.at) h.at[1] += groundAt(h.at[0], h.at[2]);
