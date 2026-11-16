// Рассказ «Захват Отрара», версия 2: убирает фразы-подсказки и оговорки (они остаются в метках)
// и вставляет новые фразы в паузы. Переименовывает уже записанные аудиофайлы под новые номера.
// Запуск один раз: node tools/voice/narration_v2.mjs
// Новые фразы не добавляют фактов сверх docs/sources.md: это связки, образы и повторы уже сказанного.
import fs from 'node:fs';
import path from 'node:path';
import { otrarSubs } from '../../src/stories/otrar.subs.js';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
if (otrarSubs.length !== 82) { console.error('Ожидалось 82 фразы — похоже, скрипт уже запускали.'); process.exit(1); }

const REMOVE = new Set([9, 15, 24, 25, 27, 32, 39, 47, 59, 65, 73, 81]);
// [начало, конец, русский, казахский, английский]
const ADD = [
  [24.8, 28.6, 'Перед ним стояло войско Чингиз-хана. За спиной — город, который ему доверили.', 'Алдында Шыңғыс ханның әскері тұрды. Артында — өзіне сеніп тапсырылған қала.', 'Before him stood the army of Chinggis Khan. Behind him, the city entrusted to his care.'],
  [37.6, 40.4, 'Всё началось с одного каравана.', 'Бәрі бір керуеннен басталды.', 'It all began with a single caravan.'],
  [82.5, 85.8, 'Глина здесь была всем: из неё делали стены, печи и посуду.', 'Мұнда балшық бәріне жарады: одан қабырға да, пеш те, ыдыс та жасалды.', 'Clay was everything here: walls, ovens and pots were all made of it.'],
  [98, 106, 'На Востоке его называли «Вторым учителем» — вторым после Аристотеля.', 'Шығыста оны «Екінші ұстаз» — Аристотельден кейінгі екінші ұстаз деп атаған.', 'In the East he was called the “Second Teacher”, second only to Aristotle.'],
  [119.6, 125.6, 'С её стен был виден весь город — и степь до самого горизонта.', 'Оның қабырғаларынан бүкіл қала да, көкжиекке дейінгі дала да көрінетін.', 'From its walls one could see the whole city, and the steppe to the very horizon.'],
  [133.5, 137.8, 'Ткани, посуда, оружие, кони — здесь сходились товары далёких стран.', 'Мата, ыдыс, қару, жылқы — мұнда алыс елдердің тауарлары тоғысатын.', 'Cloth, pottery, weapons, horses: goods of distant lands met here.'],
  [146.5, 150.8, 'Купцы шли торговать. Домой они не вернулись.', 'Көпестер сауда жасауға келген еді. Олар үйлеріне қайтпады.', 'The merchants came to trade. They never returned home.'],
  [157.6, 163.6, 'Одно событие — и торговый город оказался на пути огромного войска.', 'Бір ғана оқиға — сауда қаласы орасан зор әскердің жолында қалды.', 'One event, and a trading city found itself in the path of a vast army.'],
  [170.6, 175.6, 'Но в главном источники сходятся: караван был уничтожен.', 'Бірақ басты мәселеде дереккөздер бір ауыздан: керуен жойылды.', 'But on the main point the sources agree: the caravan was destroyed.'],
  [176.5, 183, 'То, что произошло у этих ворот, стало поводом к большой войне.', 'Осы қақпа алдында болған оқиға үлкен соғыстың сылтауына айналды.', 'What happened at this gate became the pretext for a great war.'],
  [197, 203, 'Гонцы уехали. Теперь оставалось только ждать.', 'Шабармандар аттанып кетті. Енді тек күту қалды.', 'The messengers rode away. Now there was nothing left but to wait.'],
  [205, 214, 'Отрар стоял на самой границе. Первый удар должен был прийтись по нему.', 'Отырар шекараның дәл өзінде тұрды. Алғашқы соққы соған тиюі тиіс еді.', 'Otrar stood on the very frontier. The first blow was bound to fall on it.'],
  [223.6, 228.8, 'Город на глазах превращался в военный лагерь.', 'Қала көз алдында әскери қосынға айналып жатты.', 'Before everyone’s eyes the city was turning into a military camp.'],
  [246.6, 253.6, 'Чинили стены, запасали оружие, проверяли каждую башню.', 'Қабырғаларды жөндеді, қару жинады, әр мұнараны тексерді.', 'They repaired the walls, stockpiled weapons and checked every tower.'],
  [259, 267, 'Каждые ворота получили своих защитников. Слабого места быть не должно.', 'Әр қақпаға өз қорғаушылары қойылды. Осал жер болмауы тиіс.', 'Every gate received its own defenders. There must be no weak point.'],
  [276.5, 281.6, 'За рвом — стена. За стеной — тысячи людей.', 'Ордың ар жағында — қабырға. Қабырғаның ар жағында — мыңдаған адам.', 'Beyond the ditch, the wall. Beyond the wall, thousands of people.'],
  [289, 300, 'Сначала — тонкая полоса на краю степи. Потом она закрыла весь горизонт.', 'Алдымен — дала шетіндегі жіңішке жолақ. Сосын ол бүкіл көкжиекті жауып тастады.', 'First, a thin line at the edge of the steppe. Then it covered the whole horizon.'],
  [310, 318, 'Колонна за колонной войско выходило на равнину перед городом.', 'Лек-легімен әскер қала алдындағы жазыққа шығып жатты.', 'Column after column, the army came out onto the plain before the city.'],
  [320, 332, 'Ставили шатры, загоняли коней, разжигали костры. Лагерь рос на глазах.', 'Шатырлар тігілді, аттар қамалды, оттар жағылды. Қосын көз алдында өсті.', 'Tents went up, horses were penned, fires were lit. The camp grew by the hour.'],
  [347, 356, 'Отсюда были видны стены, которые ему предстояло взять.', 'Осы жерден ол алуға тиіс қабырғалар көрініп тұрды.', 'From here he could see the walls he meant to take.'],
  [374, 381, 'Кольцо замкнулось. Из Отрара больше никто не мог выйти.', 'Шеңбер тұйықталды. Отырардан енді ешкім шыға алмады.', 'The ring closed. No one could leave Otrar any more.'],
  [383, 390.5, 'Со стен были видны только огни — во все стороны.', 'Қабырғадан тек оттар ғана көрінді — жан-жақтың бәрінде.', 'From the walls only fires could be seen, in every direction.'],
  [395.6, 402.6, 'Одного города ему было мало. Он шёл за всей державой хорезмшаха.', 'Оған бір қала аз еді. Ол хорезмшахтың бүкіл мемлекетін көздеді.', 'One city was not enough for him. He was after the whole realm of the Khwarazmshah.'],
  [422, 430, 'Двум сыновьям он доверил город, с которого началась эта война.', 'Осы соғыс басталған қаланы ол екі ұлына сеніп тапсырды.', 'To two sons he entrusted the city where this war had begun.'],
  [432, 440, 'У них было время. У защитников — только стены.', 'Олардың уақыты бар еді. Қорғаушыларда — тек қабырғалар.', 'They had time. The defenders had only their walls.'],
  [446, 452.5, 'Ворота никто открывать не собирался.', 'Қақпаны ашуға ешкім ниет білдірмеді.', 'No one had any intention of opening the gates.'],
  [484, 491.5, 'А кольцо вокруг города не размыкалось.', 'Ал қаланы қоршаған шеңбер ажырамады.', 'And the ring around the city did not open.'],
  [497, 505.5, 'Пять месяцев — это полтораста дней и ночей под стенами.', 'Бес ай — қабырға түбіндегі жүз елу күн мен түн.', 'Five months: a hundred and fifty days and nights beneath the walls.'],
  [513, 522, 'Город держался. Но помощь не приходила.', 'Қала берілмеді. Бірақ көмек келмеді.', 'The city held. But no help came.'],
  [524, 535, 'Султан был далеко. А войско царевичей — под самыми стенами.', 'Сұлтан алыста еді. Ал ханзадалардың әскері — қабырғаның дәл түбінде.', 'The sultan was far away. The princes’ army was right beneath the walls.'],
  [542, 551, 'Пять месяцев назад он смотрел отсюда на костры. Теперь они были повсюду.', 'Бес ай бұрын ол осы жерден оттарға қараған. Енді олар барлық жерде еді.', 'Five months earlier he had looked out from here at the fires. Now they were everywhere.'],
  [553, 560.5, 'И тогда заговорил человек, присланный султаном на помощь.', 'Сол кезде сұлтан көмекке жіберген адам сөз бастады.', 'And then the man the sultan had sent to help began to speak.'],
  [606, 615, 'Два военачальника. Один город. И два разных решения.', 'Екі қолбасшы. Бір қала. Және екі түрлі шешім.', 'Two commanders. One city. And two different decisions.'],
  [619, 630, 'Город спал. Стража стояла на стенах. А у ворот собирались люди Карачи.', 'Қала ұйықтап жатты. Күзет қабырғада тұрды. Ал қақпа алдына Қарачаның адамдары жиналды.', 'The city slept. The guard stood on the walls. And at the gate Qaracha’s men were gathering.'],
  [638, 645, 'Ворота открылись — изнутри.', 'Қақпа ашылды — іштен.', 'The gate opened, from the inside.'],
  [647, 655, 'Где стояли эти ворота, сегодня не знает никто.', 'Ол қақпаның қай жерде тұрғанын бүгінде ешкім білмейді.', 'Where that gate stood, no one knows today.'],
  [661, 668.5, 'Пока Карачу держали в степи, ворота оставались открытыми.', 'Қарачаны далада ұстап тұрғанда, қақпа ашық қалды.', 'While Qaracha was held out in the steppe, the gate stood open.'],
  [675, 683.5, 'Пять месяцев стены держали врага. Одна ночь впустила его внутрь.', 'Бес ай бойы қабырғалар жауды ұстап тұрды. Бір түн оны ішке кіргізді.', 'For five months the walls held the enemy. A single night let him in.'],
  [690, 700, 'К утру Отрар был в руках монголов — весь, кроме цитадели.', 'Таңға қарай Отырар моңғолдардың қолына өтті — цитадельден басқасы түгел.', 'By morning Otrar was in Mongol hands, all but the citadel.'],
  [752, 758.5, 'Улицы, полные голосов, опустели за один день.', 'Дауысқа толы көшелер бір күнде қаңырап қалды.', 'Streets full of voices emptied in a single day.'],
  [763, 771.5, 'За спиной у них оставалось всё, что они имели.', 'Олардың артында бар мал-мүлкі қалды.', 'Behind them they left everything they owned.'],
  [779, 785.5, 'Рынок, с которого мы начали рассказ, замолчал.', 'Әңгімемізді бастаған базар тынып қалды.', 'The market where our story began fell silent.'],
  [792, 800, 'Цитадель — крепость внутри крепости. Последнее место, где ещё можно было драться.', 'Цитадель — қамал ішіндегі қамал. Әлі де шайқасуға болатын соңғы орын.', 'The citadel: a fortress within the fortress. The last place where one could still fight.'],
  [801, 809, 'Дороги назад отсюда не было.', 'Бұл жерден кері жол жоқ еді.', 'From here there was no way back.'],
  [822, 828.5, 'Двадцать тысяч — снова число хрониста. Но бой был настоящим.', 'Жиырма мың — тағы да шежірешінің саны. Бірақ шайқас шынайы еді.', 'Twenty thousand is again the chronicler’s figure. But the fighting was real.'],
  [851, 856.5, 'Каждый выход за ворота был прощанием.', 'Қақпадан әр шығу — қоштасу еді.', 'Every sortie beyond the gate was a farewell.'],
  [861, 870.5, 'Тридцать дней. Тридцать ночей. И никакой надежды на помощь.', 'Отыз күн. Отыз түн. Көмектен ешқандай үміт жоқ.', 'Thirty days. Thirty nights. And no hope of help.'],
  [876.5, 885, 'Пятьдесят уходили — и не возвращались. Потом ещё пятьдесят.', 'Елу адам шығып, қайтпады. Сосын тағы елу.', 'Fifty went out and did not return. Then another fifty.'],
  [907, 914.5, 'Двое — из двадцати тысяч.', 'Жиырма мыңнан — екеу.', 'Two, out of twenty thousand.'],
  [918, 930, 'Бой шёл уже не за город. Только за крышу одного дворца.', 'Шайқас енді қала үшін емес еді. Тек бір сарайдың төбесі үшін.', 'The fight was no longer for the city. Only for the roof of one palace.'],
  [984, 996, 'Так закончилась оборона Отрара — через полгода после её начала.', 'Отырар қорғанысы осылай аяқталды — басталғанынан жарты жыл өткенде.', 'So ended the defence of Otrar, half a year after it began.'],
  [1020, 1027.5, 'Тот, кто смотрел на костры с башни, не пережил этой войны.', 'Мұнарадан оттарға қараған адам бұл соғыстан аман шықпады.', 'The man who had watched the fires from the tower did not outlive this war.'],
  [1051, 1060.5, 'Жизнь вернулась на эти улицы. Но уже в другом мире.', 'Бұл көшелерге тіршілік қайта оралды. Бірақ енді басқа әлемде.', 'Life returned to these streets. But in a different world.'],
  [1098, 1106, 'А холм Отырар-тобе до сих пор хранит то, что ещё не рассказано.', 'Ал Отырартөбе әлі күнге дейін айтылмаған сырды сақтап тұр.', 'And the mound of Otyrar-tobe still keeps what has not yet been told.'],
];

const items = [];
otrarSubs.forEach((c, i) => { if (!REMOVE.has(i)) items.push({ cue: c, old: i }); });
for (const c of ADD) items.push({ cue: c, old: null });
items.sort((a, b) => a.cue[0] - b.cue[0]);

// 1) новый файл субтитров
const q = (s) => `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
const head = fs.readFileSync(path.join(ROOT, 'src/stories/otrar.subs.js'), 'utf8').split('export const otrarSubs')[0];
const body = items.map(({ cue }) => `  [${cue[0]}, ${cue[1]},\n    ${q(cue[2])},\n    ${q(cue[3])},\n    ${q(cue[4])}],`).join('\n');
fs.writeFileSync(path.join(ROOT, 'src/stories/otrar.subs.js'), `${head}export const otrarSubs = [\n${body}\n];\n`);

// 2) аудио: старые файлы получают новые номера, записи убранных фраз удаляются
for (const lang of ['ru', 'kk', 'en']) {
  const dir = path.join(ROOT, 'public/audio/otrar', lang);
  const idx = JSON.parse(fs.readFileSync(path.join(dir, 'index.json'), 'utf8'));
  const tmp = path.join(dir, '_v2'); fs.mkdirSync(tmp, { recursive: true });
  const out = {};
  items.forEach(({ old }, n) => {
    if (old === null || !idx[old]) return;
    const name = `${String(n).padStart(3, '0')}.m4a`;
    fs.copyFileSync(path.join(dir, idx[old].file), path.join(tmp, name));
    const { start, end, rate, ...rest } = idx[old];
    out[n] = { ...rest, file: name };
  });
  for (const f of fs.readdirSync(dir)) if (f.endsWith('.m4a')) fs.unlinkSync(path.join(dir, f));
  for (const f of fs.readdirSync(tmp)) fs.renameSync(path.join(tmp, f), path.join(dir, f));
  fs.rmdirSync(tmp);
  fs.writeFileSync(path.join(dir, 'index.json'), JSON.stringify(out, null, 1));
  console.log(lang, 'файлов:', Object.keys(out).length, 'из', items.length);
}
const fresh = items.map((it, n) => (it.old === null ? n : -1)).filter((n) => n >= 0);
fs.writeFileSync(path.join(ROOT, 'tools/voice/chunks/new_v2.json'), JSON.stringify(fresh));
console.log('новых фраз:', fresh.length, 'символов (ru):', ADD.reduce((s, c) => s + c[2].length, 0), '\nномера:', fresh.join(','));
