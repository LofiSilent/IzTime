// Реестр историй. «Захват Отрара» — полноценный черновик; остальные пока короткие заготовки на том же движке.
import { otrar } from './stories/otrar.js';

const morning = {
  t: 0, az: 130, el: 34, sun: 0xffe2b8, sunI: 3.0, hemiSky: 0xcfe3ff, hemiGround: 0x6b5638, hemiI: 0.9,
  fog: 0xdcc9a0, fogNear: 90, fogFar: 300, skyTop: 0x4f86c6, skyBottom: 0xf0d9b0, exposure: 1.0, night: 0, glow: 0.5,
};

const anyrakay = {
  id: 'anyrakay', title: 'Аныракайская битва', duration: 40, draftNote: 'Заготовка: сюжет и тексты ещё не написаны.',
  ground: 0x7d8a52,
  chapters: [{ t: 0, title: 'Заготовка', caption: 'Сцена будет создана после проверки источников.' }],
  tod: [morning, { ...morning, t: 40 }],
  camera: [
    { t: 0, pos: [-40, 14, 46], look: [0, 1.5, 0], fov: 42 },
    { t: 40, pos: [40, 14, 46], look: [0, 1.5, 0], fov: 42 },
  ],
  flags: [], props: [], emitters: [],
  actors: [
    { id: 'army1', kind: 'character', model: 'defender', pal: 'defender', count: 16, cols: 4, spacing: 1.9, seed: 5, dust: 1.5,
      path: [[2, -20, 6], [36, -5, 0]], clip: 'Jog_Fwd_Loop', idle: 'Sword_Idle', dust: 2 },
    { id: 'army2', kind: 'character', model: 'attacker', pal: 'attacker', count: 16, cols: 4, spacing: 1.9, seed: 6, dust: 1.5,
      path: [[2, 20, -6], [36, 5, 0]], clip: 'Jog_Fwd_Loop', idle: 'Sword_Idle', dust: 2 },
  ],
  hotspots: [
    { id: 'a1', actor: 'army1', lift: 3.0, label: 'Войско', badge: 'assumption', vis: [0, 40],
      title: 'ТЕСТ: войско', text: 'Заглушка. Реальные сведения о сторонах и ходе битвы будут добавлены после проверки источников.', sources: ['(будет добавлен)'] },
  ],
};

const silkroad = {
  id: 'silkroad', title: 'Шёлковый путь', duration: 40, draftNote: 'Заготовка: сюжет и тексты ещё не написаны.',
  ground: 0xb59a64,
  chapters: [{ t: 0, title: 'Заготовка', caption: 'Сцена будет создана после проверки источников.' }],
  tod: [{ ...morning, t: 0, az: 110, el: 24 }, { ...morning, t: 40, az: 200, el: 40 }],
  camera: [
    { t: 0, pos: [-34, 6, 30], look: [-6, 1.8, 6], fov: 42 },
    { t: 40, pos: [20, 5, 28], look: [4, 1.8, 6], fov: 42 },
  ],
  flags: [], props: [], emitters: [],
  actors: [
    { id: 'camels', kind: 'camel', count: 5, cols: 1, spacing: 5.4, seed: 7, path: [[0, 0, -28], [40, 0, 40]], appear: false },
    { id: 'merch', kind: 'character', model: 'merchant', pal: 'merchant', count: 3, cols: 1, spacing: 9, seed: 8,
      path: [[0, -2.2, -28], [40, -2.2, 40]], clip: 'Walk_Loop', idle: 'Idle_Loop' },
    { id: 'port', kind: 'character', model: 'porter', pal: 'porter', count: 5, cols: 1, spacing: 5, seed: 9,
      path: [[0, 2.2, -28], [40, 2.2, 40]], clip: 'Walk_Loop', idle: 'Idle_Loop' },
  ],
  hotspots: [
    { id: 's1', actor: 'merch', lift: 2.6, label: 'Купцы', badge: 'reconstruction', vis: [0, 40],
      title: 'ТЕСТ: купцы', text: 'Заглушка. Здесь будет проверенное описание торговли и пометка о реконструкции облика.', sources: ['(будет добавлен)'] },
  ],
};

export const stories = [otrar, anyrakay, silkroad];

export const badgeLabels = {
  fact: 'Факт',
  version: 'Версия источника',
  reconstruction: 'Реконструкция',
  assumption: 'Художественное допущение',
};
