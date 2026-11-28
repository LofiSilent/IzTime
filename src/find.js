// «Найди в сцене»: история встаёт на паузу ясным днём, камера — в полёте над воротами.
// Игрок облетает город и щёлкает по нужному месту. Промах — подсказка «тепло / холодно» по расстоянию,
// попадание — короткая справка (облик — реконструкция, как в метках). Очки — за скорость, подсказка их уменьшает.
import * as THREE from 'three';

const T = {
  ru: { title: 'Найди в сцене', find: 'Найди', hint: 'Подсказка', skip: 'Пропустить', exit: 'Выйти', again: 'Ещё раз', of: (a, b) => `${a} из ${b}`,
    hot: 'Горячо!', warm: 'Тепло', cool: 'Прохладно', cold: 'Холодно', found: 'Нашли!', pts: 'очков', done: 'Город изучен', best: (n) => `Рекорд: ${n}`, newBest: 'Новый рекорд!',
    help: 'Летайте: перетаскивайте мышью, колесо — вперёд, W A S D. Щёлкните по найденному месту.', helpTouch: 'Летайте джойстиком и пальцем, коснитесь найденного места.', skipped: 'Пропущено' },
  kk: { title: 'Көріністен тап', find: 'Тап', hint: 'Кеңес', skip: 'Өткізу', exit: 'Шығу', again: 'Қайта', of: (a, b) => `${b} ішінен ${a}`,
    hot: 'Ыстық!', warm: 'Жылы', cool: 'Салқын', cold: 'Суық', found: 'Табылды!', pts: 'ұпай', done: 'Қала зерттелді', best: (n) => `Рекорд: ${n}`, newBest: 'Жаңа рекорд!',
    help: 'Ұшыңыз: тінтуірмен сүйреңіз, дөңгелек — алға, W A S D. Табылған жерді басыңыз.', helpTouch: 'Джойстикпен және саусақпен ұшыңыз, табылған жерді түртіңіз.', skipped: 'Өткізілді' },
  en: { title: 'Find in the scene', find: 'Find', hint: 'Hint', skip: 'Skip', exit: 'Exit', again: 'Play again', of: (a, b) => `${a} of ${b}`,
    hot: 'Hot!', warm: 'Warm', cool: 'Cool', cold: 'Cold', found: 'Found it!', pts: 'points', done: 'City explored', best: (n) => `Best: ${n}`, newBest: 'New record!',
    help: 'Fly: drag with the mouse, wheel to move forward, W A S D. Click the place when you find it.', helpTouch: 'Fly with the joystick and your finger, tap the place when you find it.', skipped: 'Skipped' },
};

// цели в координатах сцены (three.js): центр, радиус попадания по горизонтали, название и справка
const TARGETS = [
  { id: 'gate', at: [0, 9, 14], r: 9,
    name: { ru: 'Главные ворота', kk: 'Бас қақпа', en: 'The main gate' },
    fact: { ru: 'Две круглые башни и стрельчатая арка — по музейной реконструкции на руинах Отрара. Как ворота выглядели в 1219 году, неизвестно.', kk: 'Екі дөңгелек мұнара мен үшкір арка — Отырар орнындағы мұражайлық реконструкция бойынша. 1219 жылы қақпаның қандай болғаны белгісіз.', en: 'Two round towers and a pointed arch, after the museum reconstruction at the site. How the gate looked in 1219 is unknown.' } },
  { id: 'well', at: [0, 4.5, 1], r: 3.5,
    name: { ru: 'Колодец на площади', kk: 'Алаңдағы құдық', en: 'The well on the square' },
    fact: { ru: 'Колодцы из жжёного кирпича известны по раскопкам Отрара. Место и облик этого колодца — реконструкция.', kk: 'Күйдірілген кірпіштен жасалған құдықтар Отырар қазбаларынан белгілі. Бұл құдықтың орны мен келбеті — реконструкция.', en: 'Fired-brick wells are known from the excavations at Otrar. The place and look of this one are a reconstruction.' } },
  { id: 'bath', at: [-14, 6, 9], r: 7,
    name: { ru: 'Баня с куполами', kk: 'Күмбезді монша', en: 'The domed bathhouse' },
    fact: { ru: 'В Отраре раскопаны бани XI–XIV веков. Облик — по типу среднеазиатских бань: зал под куполом, топка снаружи.', kk: 'Отырарда XI–XIV ғасырлардың моншалары қазылған. Келбеті — Орта Азия моншаларының үлгісімен: күмбезді зал, сыртта от жағатын орын.', en: 'Bathhouses of the 11th–14th centuries have been excavated at Otrar. The look follows Central Asian baths: a domed hall, a furnace outside.' } },
  { id: 'mosque', at: [72, 7, -26], r: 18,
    name: { ru: 'Соборная мечеть', kk: 'Жамиғ мешіті', en: 'The Friday mosque' },
    fact: { ru: 'На руинах соборной мечети Отрара видны ряды кирпичных баз колонн. Колонный зал, двор и портал — реконструкция.', kk: 'Отырардың жамиғ мешітінің қирандыларында бағаналардың кірпіш табандары қатар тұр. Бағаналы зал, аула мен портал — реконструкция.', en: 'The ruins of Otrar’s Friday mosque show rows of brick column bases. The columned hall, courtyard and portal are a reconstruction.' } },
  { id: 'potters', at: [-375, 2, -124], r: 18,
    name: { ru: 'Квартал гончаров за стеной', kk: 'Қабырға сыртындағы құмырашылар', en: 'The potters’ quarter outside the wall' },
    fact: { ru: 'В рабаде Отрара раскопаны мастерские с двухкамерными печами-горнами и площадками для сушки посуды.', kk: 'Отырар рабадында екі камералы пештері мен ыдыс кептіретін алаңдары бар шеберханалар қазылған.', en: 'Workshops with two-chamber kilns and yards for drying pottery have been excavated in Otrar’s rabad.' } },
  { id: 'palace', at: [0, 14, -95], r: 13,
    name: { ru: 'Дворец на цитадели', kk: 'Ішкі қамалдағы сарай', en: 'The palace in the citadel' },
    fact: { ru: 'Здесь, по Джувайни, Гайр-хан бился до последнего, бросая кирпичи с крыши. Облик дворца — реконструкция.', kk: 'Джувайни бойынша, Қайыр хан осында соңына дейін соғысып, төбеден кірпіш лақтырған. Сарайдың келбеті — реконструкция.', en: 'Here, according to Juvaini, Ghayir Khan fought to the last, throwing bricks from the roof. The palace’s look is a reconstruction.' } },
];

export function createFind({ stage, scene, camera, lang, pickables, onStart, onEnd, toast, store, touch }) {
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  let el = null, active = false, order = [], i = 0, points = 0, t0 = 0, hinted = false, found = 0, pillar = null, pillarT = 0;
  const tx = () => T[lang()] || T.ru;
  const L = () => (T[lang()] ? lang() : 'ru');
  const shuffle = (a) => { for (let k = a.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [a[k], a[j]] = [a[j], a[k]]; } return a; };

  function build() {
    el = document.createElement('div'); el.className = 'find-hud hidden'; el.setAttribute('role', 'dialog');
    stage.appendChild(el);
    el.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      e.stopPropagation();
      if (b.dataset.act === 'hint') hint();
      else if (b.dataset.act === 'skip') { toast?.(tx().skipped); next(); }
      else if (b.dataset.act === 'exit') stop();
      else if (b.dataset.act === 'again') start();
    });
  }
  function render(msg = '') {
    const t = tx(), Tg = order[i];
    if (!Tg) {
      const best = Number(store('iztime.findBest')) || 0;
      el.innerHTML = `<div class="fd-head"><span class="ck-dot"></span>${t.title}</div>
        <p class="fd-q">${t.done}: ${points} ${t.pts}</p><p class="fd-sub">${t.of(found, order.length)} · ${points > best ? `🏆 ${t.newBest}` : t.best(best)}</p>
        <div class="fd-foot"><button class="ck-skip" data-act="exit">${t.exit}</button><button class="ck-go" data-act="again">${t.again}</button></div>`;
      if (points > best) store('iztime.findBest', String(points));
      return;
    }
    el.innerHTML = `<div class="fd-head"><span class="ck-dot"></span>${t.title} · ${t.of(i + 1, order.length)} · ${points} ${t.pts}</div>
      <p class="fd-q">${t.find}: <b>${Tg.name[L()]}</b></p>
      <p class="fd-sub">${msg || (touch() ? t.helpTouch : t.help)}</p>
      <div class="fd-foot"><button class="ck-skip" data-act="exit">${t.exit}</button><button class="ck-skip" data-act="skip">${t.skip}</button><button class="ck-go" data-act="hint"${hinted ? ' disabled' : ''}>${t.hint}</button></div>`;
  }
  function start() {
    if (!el) build();
    order = shuffle([...TARGETS]); i = 0; points = 0; found = 0; hinted = false; t0 = performance.now();
    active = true; el.classList.remove('hidden');
    onStart?.();
    render();
  }
  function stop() {
    active = false; el?.classList.add('hidden'); clearPillar();
    onEnd?.();
  }
  function next() { i++; hinted = false; t0 = performance.now(); clearPillar(); render(); }
  function hint() {
    const Tg = order[i]; if (!Tg || hinted) return;
    hinted = true;
    // столб света над целью на несколько секунд
    clearPillar();
    pillar = new THREE.Mesh(new THREE.CylinderGeometry(Tg.r * 0.35, Tg.r * 0.35, 80, 24, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    pillar.position.set(Tg.at[0], Tg.at[1] + 40, Tg.at[2]); scene.add(pillar); pillarT = performance.now();
    render();
  }
  function clearPillar() { if (pillar) { scene.remove(pillar); pillar.geometry.dispose(); pillar.material.dispose(); pillar = null; } }
  // щелчок по сцене (не перетаскивание): попали ли в нужное место
  function click(x, y, rect) {
    if (!active || !order[i]) return false;
    ndc.set(((x - rect.left) / rect.width) * 2 - 1, -((y - rect.top) / rect.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(pickables(), true)[0];
    if (!hit) { render(tx().cold); return true; }
    const Tg = order[i], d = Math.hypot(hit.point.x - Tg.at[0], hit.point.z - Tg.at[2]) - Tg.r, t = tx();
    if (d <= 0) {
      const secs = (performance.now() - t0) / 1000;
      const gain = Math.round(Math.max(100, 400 - secs * 4) * (hinted ? 0.5 : 1));
      points += gain; found++;
      toast?.(`${t.found} +${gain} · ${Tg.fact[L()]}`, 7000);
      next();
      return true;
    }
    render(d < 15 ? t.hot : d < 50 ? t.warm : d < 150 ? t.cool : t.cold);
    return true;
  }
  function update() {
    if (pillar) { const k = (performance.now() - pillarT) / 3500; pillar.material.opacity = 0.28 * Math.max(0, 1 - k); if (k >= 1) clearPillar(); }
  }
  return { start, stop, click, update, get active() { return active; } };
}
