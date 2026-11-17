// Реплики людей в облачках (ru, kk, en). Это художественная реконструкция бытовой речи, а не цитаты из источников.
// id группы + номер строки = имя звукового файла (tools/voice/chatter.mjs).
const W = (ru, kk, en) => [ru, kk, en];
export const otrarChatter = [
  // ===== торговый город =====
  { id: 'talk', actor: 'plazaTalkers', t0: 40, t1: 214, who: W('Горожанин', 'Қала тұрғыны', 'Townsman'), lines: [
    W('Слыхал? Из Бухары пришёл караван с шёлком.', 'Естідің бе? Бұхарадан жібек артқан керуен келіпті.', 'Have you heard? A caravan with silk came from Bukhara.'),
    W('Говорят, на востоке поднялся новый хан — Чингиз.', 'Шығыста жаңа хан шықты дейді — Шыңғыс.', 'They say a new khan has risen in the east — Chinggis.'),
    W('Пока стены крепкие, Отрару бояться нечего.', 'Қамал берік тұрғанда, Отырарға қорқатын ештеңе жоқ.', 'As long as the walls stand, Otrar has nothing to fear.'),
    W('Вечером схожу в баню, потом — на базар.', 'Кешке моншаға барам, сосын базарға.', 'This evening — the bathhouse, then the bazaar.'),
  ] },
  { id: 'sell', actor: 'stallMerchants', t0: 40, t1: 214, tone: 'warm', who: W('Торговец', 'Саудагер', 'Trader'), lines: [
    W('Посуда отрарских мастеров! Глазурь не трескается!', 'Отырар шеберлерінің ыдысы! Сыры шытынамайды!', 'Pottery by Otrar masters! The glaze never cracks!'),
    W('Подходи, смотри — ткань из Самарканда!', 'Кел, қара — Самарқанның маты!', 'Come, look — cloth from Samarkand!'),
    W('Медные светильники — почти даром!', 'Мыс шамдар — тегінге жуық!', 'Copper lamps — almost for nothing!'),
  ] },
  { id: 'buy', actor: 'buyers', t0: 40, t1: 214, who: W('Покупательница', 'Сатып алушы', 'Buyer'), lines: [
    W('Почём этот кувшин?', 'Мына құмыра қанша тұрады?', 'How much for this jug?'),
    W('Дорого! В прошлый раз было дешевле.', 'Қымбат қой! Өткенде арзанырақ еді.', 'Too dear! It was cheaper last time.'),
    W('Возьму два, если уступишь.', 'Түсірсең, екеуін алам.', 'I will take two if you lower the price.'),
  ] },
  { id: 'elders', actor: 'elders', t0: 40, t1: 214, tone: 'old', who: W('Старейшина', 'Ақсақал', 'Elder'), lines: [
    W('Через Отрар идут караваны с запада на восток.', 'Отырар арқылы батыстан шығысқа керуен өтеді.', 'Caravans pass through Otrar from west to east.'),
    W('Река рядом — значит, будут и хлеб, и сады.', 'Өзен жақын — демек, нан да, бақ та болады.', 'The river is near — so there will be bread and orchards.'),
  ] },
  { id: 'guard', actor: 'gateGuards', t0: 40, t1: 214, tone: 'stern', who: W('Стражник', 'Күзетші', 'Guard'), lines: [
    W('Откуда идёте? Показывайте поклажу.', 'Қайдан келесіңдер? Жүктеріңді көрсетіңдер.', 'Where are you from? Show your loads.'),
    W('Пошлину платят у ворот.', 'Баж қақпа алдында төленеді.', 'The toll is paid at the gate.'),
  ] },
  { id: 'caravan', actor: 'caravanMerch', t0: 125, t1: 214, tone: 'warm', who: W('Купец каравана', 'Керуен саудагері', 'Caravan merchant'), lines: [
    W('Мы купцы. Пришли торговать с миром.', 'Біз саудагерміз. Бейбіт сауда үшін келдік.', 'We are merchants. We came to trade in peace.'),
    W('Дорога была долгой — много месяцев пути.', 'Жол ұзақ болды — айлар бойы жүрдік.', 'The road was long — many months of travel.'),
  ] },
  // ===== подготовка к обороне =====
  { id: 'troops', actor: 'troopsIn', t0: 212, t1: 240, tone: 'stern', who: W('Десятник', 'Онбасы', 'Squad leader'), lines: [
    W('Шевелись! К вечеру все должны быть на стенах.', 'Тезірек! Кешке дейін бәрі қамалда болуы керек.', 'Move! By evening everyone must be on the walls.'),
  ] },
  { id: 'supply', actor: 'supplies', t0: 236, t1: 280, who: W('Носильщик', 'Жүк тасушы', 'Porter'), lines: [
    W('Зерно — в цитадель! Осада может быть долгой.', 'Астықты — ішкі қамалға! Қоршау ұзаққа созылуы мүмкін.', 'Grain to the citadel! The siege may be long.'),
    W('Сколько ещё мешков? Спина уже не держит…', 'Тағы қанша қап? Белім шыдамай тұр…', 'How many more sacks? My back is giving out…'),
  ] },
  // ===== лагерь осаждающих =====
  ...[0, 1, 2, 3].map((k) => ({ id: `camp${k}`, actor: `campFire${k}`, t0: 364, t1: 700, tone: 'stern', who: W('Воин', 'Жауынгер', 'Warrior'), lines: [
    [W('Стены высокие. Быстро не возьмём.', 'Қамалы биік. Тез ала алмаймыз.', 'The walls are high. We will not take it quickly.'),
      W('Царевичи не уйдут, пока город не падёт.', 'Ханзадалар қала құламайынша кетпейді.', 'The princes will not leave until the city falls.')],
    [W('Ночью у них на стенах горят факелы — не спят.', 'Түнде қамалда шырақ жанады — ұйықтамайды.', 'At night their torches burn on the walls — they never sleep.'),
      W('Вода в реке холодная. Скоро зима.', 'Өзен суы салқын. Қыс жақын.', 'The river is cold. Winter is coming.')],
    [W('Говорят, хан ушёл на Бухару.', 'Хан Бұхараға аттанды дейді.', 'They say the khan has gone to Bukhara.'),
      W('Точи стрелы — завтра опять к стене.', 'Жебеңді қайра — ертең тағы қамалға.', 'Sharpen your arrows — tomorrow we go to the wall again.')],
    [W('Сколько тут уже стоим? Месяц? Больше?', 'Мұнда қанша тұрдық? Бір ай ма? Одан да көп пе?', 'How long have we stood here? A month? More?'),
      W('Кони худеют — травы мало.', 'Аттар арықтап барады — шөп аз.', 'The horses grow thin — there is little grass.')],
  ][k] })),
  // ===== ночь у ворот =====
  { id: 'night', actor: 'karachaTroops', t0: 632, t1: 660, tone: 'whisper', who: W('Воин Карачи', 'Қарашаның жауынгері', "Karacha's soldier"), lines: [
    W('Тише! Не звените оружием.', 'Ақырын! Қаруды сылдыратпа.', 'Quiet! Do not rattle your weapons.'),
  ] },
  // ===== атака: жители и стража ночью у ворот =====
  { id: 'panic', actor: 'panic0', t0: 672, t1: 700, tone: 'sad', who: W('Горожанин', 'Қала тұрғыны', 'Townsman'), lines: [
    W('Монголы в городе! Бегите к цитадели!', 'Монғолдар қалада! Ішкі қамалға қашыңдар!', 'The Mongols are in the city! Run to the citadel!'),
    W('Ворота открыли изнутри — нас предали!', 'Қақпаны іштен ашты — бізді сатты!', 'The gate was opened from inside — we are betrayed!'),
  ] },
  { id: 'panicF', actor: 'panic1', t0: 672, t1: 700, tone: 'sad', who: W('Горожанка', 'Қала тұрғыны', 'Townswoman'), lines: [
    W('Дети, за мной! Не отставайте!', 'Балалар, соңымнан! Қалмаңдар!', 'Children, follow me! Keep up!'),
  ] },
  { id: 'doors', actor: 'doorShut', t0: 672, t1: 690, tone: 'sad', who: W('Хозяйка', 'Үй иесі', 'Housewife'), lines: [
    W('Закрывай засов! Быстрее!', 'Ысырманы жап! Тезірек!', 'Bolt the door! Hurry!'),
  ] },
  { id: 'guardsRun', actor: 'guardsRun', t0: 668, t1: 700, tone: 'stern', who: W('Стражник', 'Күзетші', 'Guard'), lines: [
    W('К воротам! Держать улицу!', 'Қақпаға! Көшені ұстаңдар!', 'To the gate! Hold the street!'),
    W('Всадники! Копья вперёд!', 'Аттылар! Найзаны алға!', 'Riders! Spears forward!'),
  ] },
  // ===== изгнание жителей =====
  ...[0, 1, 2].map((k) => ({ id: `exile${k}`, actor: `exiles${k}`, t0: 748, t1: 880, tone: 'sad', who: W('Житель', 'Тұрғын', 'Townsperson'), lines: [
    [W('Куда нас гонят?', 'Бізді қайда айдап барады?', 'Where are they driving us?'), W('Держись рядом, не потеряйся.', 'Қасымда жүр, адасып қалма.', 'Stay close, do not get lost.')],
    [W('Всё, что нажили, осталось там…', 'Жиған-тергеннің бәрі сонда қалды…', 'Everything we had is left behind…'), W('Мама, мне страшно.', 'Апа, қорқамын.', 'Mother, I am scared.')],
    [W('Сорок лет я жил в этом городе.', 'Қырық жыл осы қалада тұрдым.', 'Forty years I lived in this city.'), W('Хоть бы дети уцелели.', 'Тек балалар аман болсын.', 'If only the children survive.')],
  ][k] })),
  // ===== после =====
  { id: 'hashar', actor: 'hashar', t0: 998, t1: 1060, tone: 'sad', who: W('Пленник', 'Тұтқын', 'Captive'), lines: [
    W('Нас ведут к другим городам — работать на осаду.', 'Бізді басқа қалаларға — қоршау жұмысына айдап барады.', 'They lead us to other cities — to labour at the sieges.'),
  ] },
];
