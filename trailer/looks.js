// Контрольные кадры эталонного уголка (ворота и площадь) — чтобы сравнивать «до/после» с одних и тех же точек.
// Только для сервера разработки. Из консоли страницы плеера:
//   const L = await import('/trailer/looks.js'); await L.shots('before');   → trailer/out/<метка>_<точка>.png
const W = 1600, H = 900;
// [имя, позиция камеры, точка взгляда, угол обзора]; город стоит на плато ~4 м, мост и ров — снаружи ворот (z > 15.75)
export const SPOTS = [
  ['bridge', [0, 5.7, 27], [0, 8.2, 15.7], 50],          // как на фото реконструкции: с моста на ворота
  ['outside', [-16, 7.5, 42], [0, 7, 16], 40],           // ворота и стена снаружи, общий план
  ['square', [1.5, 5.65, 11.5], [0, 5.2, 2], 55],         // площадь с прилавками на уровне глаз
  ['street', [0.4, 5.65, 4], [0, 5.4, -20], 55],          // улица вглубь города
  ['aerial', [26, 32, 48], [0, 4, 6], 45],                // сверху: ворота, площадь, крыши
];
const save = (cv, name) => new Promise((res) => cv.toBlob(async (b) => { await fetch(`/api/dev-save?name=${name}`, { method: 'POST', body: b }); res(); }, 'image/png'));

export async function shots(tag = 'before', { t = 100, only = null } = {}) {
  const I = window.iztime;
  I.offline.begin(W, H); I.offline.seek(t);
  for (const [name, pos, look, fov] of SPOTS) {
    if (only && !only.includes(name)) continue;
    I.offline.manual(pos, look, fov);
    I.offline.frame(0.001); I.offline.frame(0.001);   // второй кадр — чтобы тени и AO успели обновиться
    await save(I.offline.frame(0.001), `${tag}_${name}.png`);
  }
  I.offline.end();
}

// крупный план актёра (по id из сценария): камера сбоку-спереди на расстоянии dist
export async function actorShot(id, t, { dist = 6, h = 1.6, side = 0.6, fov = 40, name = id, dy = 1.0 } = {}) {
  const I = window.iztime;
  I.offline.begin(W, H); I.offline.seek(t); I.offline.frame(0.05);
  const p = I.actor(id);
  if (!p) { I.offline.end(); return 'нет актёра ' + id; }
  const a = side * Math.PI;
  I.offline.manual([p[0] + Math.sin(a) * dist, p[1] + h, p[2] + Math.cos(a) * dist], [p[0], p[1] + dy, p[2]], fov);
  for (let k = 0; k < 4; k++) I.offline.frame(1 / 30);
  await save(I.offline.frame(1 / 30), `${name}.png`);
  I.offline.end();
  return p;
}

// стенд для животных: отдельный маленький «состав» (всадник, конь, верблюд) на ровном месте у ворот снаружи
export async function animalStand({ t = 2, name = 'stand', speed = 0, cams = null, rider = null } = {}) {
  const I = window.iztime, C = await import('/src/cast.js'), T = await import('/node_modules/.vite/deps/three.js');
  if (rider) Object.assign(C.HORSE.rider, rider);
  const g = new T.Group(); I.scene.add(g);
  const z0 = 62, x0 = 10, gy = I.story.groundAt(x0, z0);
  const still = (x, z) => [[0, x, z], [100, x, z]];
  const run = (x, z) => [[0, x, z - 0], [100, x, z - speed * 100]];
  const story = { groundAt: () => gy, actors: [
    { id: 'tRider', kind: 'rider', model: 'attacker_h', pal: 'attackerH', count: 1, seed: 3, path: speed ? run(x0, z0) : still(x0, z0), yaw: Math.PI / 2 },
    { id: 'tHorse', kind: 'horse', count: 1, seed: 5, path: still(x0 + 4, z0 + 1), yaw: Math.PI / 2 },
    { id: 'tCamel', kind: 'camel', count: 1, seed: 7, path: speed ? run(x0 - 5, z0) : still(x0 - 5, z0), yaw: Math.PI / 2 },
  ] };
  const cast = await C.buildCast(story, g);
  I.offline.begin(W, H); I.offline.seek(100);
  const cam = I.scene.getObjectByProperty('isPerspectiveCamera', true);
  for (let k = 0; k < 40; k++) cast.update(t + k / 30, 1 / 30, cam);
  const views = cams || [['side', [x0 - 1, gy + 1.6, z0 + 9], [x0 - 1, gy + 1.1, z0], 45], ['close', [x0 + 2.5, gy + 1.8, z0 + 3.2], [x0, gy + 1.4, z0], 45]];
  for (const [v, p, l, f] of views) { I.offline.manual(p, l, f); I.offline.frame(0.001); cast.update(t + 41 / 30, 0, cam); await save(I.offline.frame(0.001), `${name}_${v}.png`); }
  window.__stand = cast; I.scene.remove(g); I.offline.end();
}
