// Строки интерфейса на трёх языках (Положение конкурса, п. 7.6: казахский, русский или английский).
// Исторические тексты сцены (подписи глав, карточки) пока только на русском — их перевод требует проверки.
// Казахские строки интерфейса нужно вычитать носителю языка перед публикацией (docs/i18n.md).

export const LANGS = [
  { id: 'kk', label: 'ҚАЗ' },
  { id: 'ru', label: 'РУС' },
  { id: 'en', label: 'ENG' },
];

const S = {
  ru: {
    graphicsUnavailable: '3D-графика недоступна в этом браузере. Попробуйте открыть сайт в другом браузере или посмотрите трейлер.',
    sceneUnavailable: 'Не удалось загрузить 3D-сцену. Попробуйте ещё раз или посмотрите трейлер.',
    checksOn: 'Остановки «Проверь сцену»: вкл', checksOff: 'Остановки «Проверь сцену»: выкл',
    voiceOn: 'Озвучка: вкл', voiceOff: 'Озвучка: выкл', voiceAi: 'Голос рассказчика синтезирован ИИ (ElevenLabs) по тексту субтитров. Язык голоса — язык интерфейса.', voiceMissing: 'Для этого языка озвучка ещё готовится.',
    ldWalls: 'Возводим стены и башни…', ldPeople: 'Собираем жителей и войско…', ldMotion: 'Оживляем движения…', ldBuild: 'Расставляем сцену…', ldReady: 'Ворота открываются',
    didYouKnow: 'Знаете ли вы?',
    facts: [
      'По Джувайни, Отрар сопротивлялся монгольскому войску пять месяцев.',
      'Холм Отырар-тобе сегодня — около 18 метров в высоту и 20 гектаров по площади.',
      'По преданию, Отрар — древний Фараб — родина философа аль-Фараби.',
      'Дома Отрара строили из сырцового кирпича — самана.',
      'Джувайни — персидский историк XIII века. Он служил монголам, поэтому его рассказ — версия, а не бесспорная истина.',
      'Ночью ворота Суфи-хане открылись — и город, державшийся пять месяцев, пал. Где были эти ворота, неизвестно.',
      'Каждая метка в сцене подписана: факт, версия источника, реконструкция или допущение.',
    ],
    subsOn: 'Субтитры: вкл', subsOff: 'Субтитры: выкл', voice: 'Озвучка', voiceSoon: 'Скоро: озвучка рассказчика на казахском, русском и английском.', soonShort: 'скоро',
    chaptersTitle: 'Главы', legendTitle: 'Что означают метки', fullscreen: 'Во весь экран',
    legFact: 'подтверждено источником со страницей', legVersion: 'так пишет конкретный источник; другие могут расходиться',
    legRecon: 'восстановлено по археологии и аналогиям', legAssume: 'художественное решение для сцены',
    keys: 'Пробел — пауза · ← → — перемотка · [ ] — главы · C — субтитры · M — озвучка · F — полный экран',
    tagline: 'История в движении',
    heroTitle: 'Войдите в историю — и остановите её, чтобы рассмотреть',
    heroText: 'Анимированные 3D-сцены событий истории Казахстана. Ставьте на паузу, нажимайте на людей, здания и предметы, спрашивайте ИИ — он отвечает только по проверенным источникам и честно говорит, когда данных нет.',
    chooseStory: 'Выберите историю',
    watch: 'Смотреть',
    soon: 'В разработке',
    minutes: 'мин',
    chapters: 'глав',
    howTitle: 'Как это устроено',
    how1t: 'Пауза в любой момент', how1: 'Останавливайте сцену и рассматривайте город, войско и людей с любой стороны.',
    how2t: 'Метки и карточки', how2: 'Каждая метка — карточка с пометкой: факт, версия источника, реконструкция или допущение.',
    how3t: 'ИИ по источникам', how3: 'ИИ-ассистент отвечает только по проверенным фрагментам и показывает, откуда взят каждый ответ.',
    honest: 'Облик зданий, одежда и лица — реконструкция. Ход событий — по указанным источникам; спорные места показаны как версии.',
    prevCh: 'Предыдущая глава', nextCh: 'Следующая глава', shot: 'Сохранить кадр', share: 'Ссылка на этот момент', vr: 'VR-режим', vrExit: 'Выйти из VR',
    linkCopied: 'Ссылка на этот момент скопирована', shotSaved: 'Кадр сохранён', hintPause: 'Поставьте на паузу — появятся метки, сцену можно вращать мышью',
    hintFree: 'Полёт: мышь — осмотреться · WASD/стрелки — лететь · Shift — быстрее · E/Q — вверх/вниз · V — режиссёр', hintFreeTouch: 'Полёт: джойстик слева — лететь, ▲▼ — вверх/вниз, ведите пальцем — осмотреться', modeWalk: 'Пешком (G)', modeFly: 'Полёт (G)',
    markersInFrame: (n) => (n === 1 ? 'метка в кадре — пауза, чтобы посмотреть' : n < 5 ? 'метки в кадре — пауза, чтобы посмотреть' : 'меток в кадре — пауза, чтобы посмотреть'), markersHow: 'Нажмите на метку: персоны отмечены значком человека',
    quizTag: 'Проверь себя', quizTitle: 'Викторина по истории', findTitle: 'Найди в сцене', quizInvite: 'История закончилась — проверьте себя!', close: 'Закрыть',
    hintDirector: 'Камера режиссёра', vrStart: 'VR запущен', vrNo: 'VR-шлем не найден',
    chapterOf: (i, n) => `Глава ${i} из ${n}`, statChapters: 'глав', statLangs: '3 языка', statVoice: 'озвучка и субтитры', statSources: 'по хронике Джувайни',
    insideTitle: 'Что внутри', insideHint: 'Нажмите на главу — история откроется с этого места', soonTitle: 'Скоро', howBtn: 'Как это устроено',
    trailer: 'Трейлер', trailerTitle: 'Захват Отрара, 1219', trailerWatch: 'Смотреть историю', trailerAgain: 'Ещё раз', trailerNote: 'Кадры — из самой сцены İzTime. Голос озвучки синтезирован ИИ (ElevenLabs).',
    vrControls: 'Курок или щипок по земле — телепорт · левый стик — идти · правый: влево/вправо — поворот, вверх/вниз — полёт · меню — на левом запястье', vrPaused: 'Пауза — нажмите курок',
    footer: 'İzTime © 2026',
    credits: 'Модели коня и верблюда: Henry S и eb78 (Sketchfab, CC BY 4.0).',
    loadingPrep: 'Готовим движения персонажей…',
    theme: 'Тема', themeDark: 'Тёмная тема', themeLight: 'Светлая тема', lang: 'Язык',
    home: 'На главную',
    loading: 'Загрузка сцены…', loadEnv: 'Окружение…', loadCast: 'Персонажи и анимации…',
    pause: 'Пауза', play: 'Играть', restart: 'В начало', speed: 'Скорость', timeline: 'Таймлайн',
    camDirector: 'Камера: режиссёр', camFree: 'Камера: свободная',
    askAI: 'Спросить ИИ',
    chapterOf: (i, n) => `Глава ${i} из ${n}`,
    draft: 'ЧЕРНОВИК',
    sources: 'Источники',
    askPlaceholder: 'Спросите ИИ об этом…', askBtn: 'Спросить',
    askHint: 'ИИ отвечает только по проверенным фрагментам источников и показывает их. Если данных нет — так и скажет.',
    aiName: 'ИИ-ассистент', aiSearching: 'Ищу в проверенных источниках…',
    aiOffline: 'ИИ-модель не подключена. Вот проверенные фрагменты по вашему вопросу:',
    aiError: (e) => `ИИ временно недоступен (${e}). Вот проверенные фрагменты:`,
    aiInsufficient: 'Полного ответа в проверенных источниках нет.',
    aiTrimmed: 'Часть ответа без ссылки на источник скрыта.',
    aiNoNet: 'Нет связи с сервером ассистента.', aiNothing: 'Ничего не найдено. Недостаточно данных.',
    aiAboutChapter: (c) => `Вопрос о главе «${c}»`, aiSourcesSee: 'проверенные фрагменты (см. ответ)',
    kind: { source: 'первоисточник', secondary: 'вторичный обзор', reconstruction: 'реконструкция İzTime' },
    badges: { fact: 'Факт', version: 'Версия источника', reconstruction: 'Реконструкция', assumption: 'Допущение' },
    contentNote: '',
  },
  kk: {
    graphicsUnavailable: 'Бұл браузерде 3D графика қолжетімсіз. Сайтты басқа браузерде ашып көріңіз немесе трейлерді қараңыз.',
    sceneUnavailable: '3D көрінісі жүктелмеді. Қайталап көріңіз немесе трейлерді қараңыз.',
    checksOn: '«Көріністі тексер» аялдамалары: қосулы', checksOff: '«Көріністі тексер» аялдамалары: өшірулі',
    voiceOn: 'Дыбыстау: қосулы', voiceOff: 'Дыбыстау: өшірулі', voiceAi: 'Баяндаушы дауысы субтитр мәтіні бойынша ЖИ (ElevenLabs) арқылы жасалған. Дауыс тілі — интерфейс тілі.', voiceMissing: 'Бұл тілдің дыбыстауы әлі дайындалуда.',
    ldWalls: 'Қабырғалар мен мұнаралар тұрғызылуда…', ldPeople: 'Тұрғындар мен әскер жиналуда…', ldMotion: 'Қозғалыстар жандануда…', ldBuild: 'Көрініс дайындалуда…', ldReady: 'Қақпа ашылып жатыр',
    didYouKnow: 'Білесіз бе?',
    facts: [
      'Жувайни бойынша, Отырар моңғол әскеріне бес ай қарсы тұрды.',
      'Отырартөбе төбесі бүгін шамамен 18 метр биік және 20 гектар.',
      'Аңыз бойынша, Отырар — көне Фараб — философ әл-Фарабидің отаны.',
      'Отырардың үйлері шикі кірпіштен — саманнан салынған.',
      'Жувайни — XIII ғасырдың парсы тарихшысы. Ол моңғолдарға қызмет етті, сондықтан оның әңгімесі — нұсқа, даусыз ақиқат емес.',
      'Түнде Сопыхана қақпасы ашылды — бес ай төтеп берген қала құлады. Бұл қақпаның қай жерде болғаны белгісіз.',
      'Көріністегі әр белгі жазылған: факт, дереккөз нұсқасы, реконструкция немесе болжам.',
    ],
    subsOn: 'Субтитрлер: қосулы', subsOff: 'Субтитрлер: өшірулі', voice: 'Дыбыстау', voiceSoon: 'Жақында: баяндаушы дауысы қазақ, орыс және ағылшын тілдерінде.', soonShort: 'жақында',
    chaptersTitle: 'Тараулар', legendTitle: 'Белгілер нені білдіреді', fullscreen: 'Толық экран',
    legFact: 'бет көрсетілген дереккөзбен расталған', legVersion: 'нақты дереккөз осылай жазады; басқалары өзгеше болуы мүмкін',
    legRecon: 'археология мен ұқсастықтар бойынша қалпына келтірілген', legAssume: 'көрініс үшін көркем шешім',
    keys: 'Бос орын — кідірту · ← → — айналдыру · [ ] — тараулар · C — субтитрлер · M — дыбыстау · F — толық экран',
    tagline: 'Қозғалыстағы тарих',
    heroTitle: 'Тарихқа еніңіз — және оны тоқтатып, жақынырақ қараңыз',
    heroText: 'Қазақстан тарихындағы оқиғалардың анимациялық 3D-көріністері. Кідіртіңіз, адамдарды, ғимараттар мен заттарды басыңыз, ЖИ-ден сұраңыз — ол тек тексерілген дереккөздер бойынша жауап береді және дерек жоқ болса, соны айтады.',
    chooseStory: 'Тарихты таңдаңыз',
    watch: 'Көру',
    soon: 'Әзірленуде',
    minutes: 'мин',
    chapters: 'тарау',
    howTitle: 'Қалай жұмыс істейді',
    how1t: 'Кез келген сәтте кідірту', how1: 'Көріністі тоқтатып, қаланы, әскерді және адамдарды кез келген жақтан қараңыз.',
    how2t: 'Белгілер мен карточкалар', how2: 'Әр белгі — карточка: факт, дереккөз нұсқасы, реконструкция немесе болжам.',
    how3t: 'Дереккөзге сүйенген ЖИ', how3: 'ЖИ-көмекші тек тексерілген үзінділер бойынша жауап береді және әр жауаптың қайдан алынғанын көрсетеді.',
    honest: 'Ғимараттардың, киімнің және бет-бейненің түрі — реконструкция. Оқиғалар барысы көрсетілген дереккөздер бойынша; даулы тұстар нұсқа ретінде берілген.',
    prevCh: 'Алдыңғы тарау', nextCh: 'Келесі тарау', shot: 'Кадрды сақтау', share: 'Осы сәтке сілтеме', vr: 'VR режимі', vrExit: 'VR-дан шығу',
    linkCopied: 'Осы сәтке сілтеме көшірілді', shotSaved: 'Кадр сақталды', hintPause: 'Кідіртіңіз — белгілер шығады, көріністі тінтуірмен айналдыруға болады',
    hintFree: 'Ұшу: тінтуір — айналаға қарау · WASD/бағыттар — ұшу · Shift — жылдамырақ · E/Q — жоғары/төмен · V — режиссер', hintFreeTouch: 'Ұшу: сол жақтағы джойстик — ұшу, ▲▼ — жоғары/төмен, саусақпен сүйреу — айналаға қарау', modeWalk: 'Жаяу (G)', modeFly: 'Ұшу (G)',
    markersInFrame: () => 'белгі кадрда — көру үшін кідіртіңіз', markersHow: 'Белгіні басыңыз: тұлғалар адам белгісімен көрсетілген',
    quizTag: 'Өзіңді тексер', quizTitle: 'Тарих бойынша викторина', findTitle: 'Көріністен тап', quizInvite: 'Тарих аяқталды — өзіңізді тексеріңіз!', close: 'Жабу',
    hintDirector: 'Режиссер камерасы', vrStart: 'VR қосылды', vrNo: 'VR құрылғысы табылмады',
    chapterOf: (i, n) => `${n} тараудың ${i}-тарауы`, statChapters: 'тарау', statLangs: '3 тіл', statVoice: 'дыбыстау мен субтитр', statSources: 'Жувайни шежіресі бойынша',
    insideTitle: 'Ішінде не бар', insideHint: 'Тарауды басыңыз — оқиға сол жерден ашылады', soonTitle: 'Жақында', howBtn: 'Қалай жасалған',
    trailer: 'Трейлер', trailerTitle: 'Отырардың алынуы, 1219', trailerWatch: 'Оқиғаны көру', trailerAgain: 'Қайта', trailerNote: 'Кадрлар — İzTime сахнасының өзінен. Трейлер орыс тілінде, дауысты ЖИ (ElevenLabs) жасаған.',
    vrControls: 'Жерге шүріппе не шымшу — телепорт · сол стик — жүру · оң стик: солға/оңға — бұрылу, жоғары/төмен — ұшу · мәзір — сол білекте', vrPaused: 'Кідіріс — шүріппені басыңыз',
    footer: 'İzTime © 2026',
    credits: 'Жылқы мен түйе модельдері: Henry S және eb78 (Sketchfab, CC BY 4.0).',
    loadingPrep: 'Кейіпкерлердің қимылын дайындап жатырмыз…',
    theme: 'Тақырып', themeDark: 'Қараңғы тақырып', themeLight: 'Ашық тақырып', lang: 'Тіл',
    home: 'Басты бетке',
    loading: 'Көрініс жүктелуде…', loadEnv: 'Қоршаған орта…', loadCast: 'Кейіпкерлер мен анимациялар…',
    pause: 'Кідірту', play: 'Ойнату', restart: 'Басынан', speed: 'Жылдамдық', timeline: 'Уақыт шкаласы',
    camDirector: 'Камера: режиссер', camFree: 'Камера: еркін',
    askAI: 'ЖИ-ден сұрау',
    chapterOf: (i, n) => `${n} тараудың ${i}-тарауы`,
    draft: 'ЖОБА',
    sources: 'Дереккөздер',
    askPlaceholder: 'Бұл туралы ЖИ-ден сұраңыз…', askBtn: 'Сұрау',
    askHint: 'ЖИ тек тексерілген дереккөз үзінділері бойынша жауап береді және оларды көрсетеді. Дерек болмаса, соны айтады.',
    aiName: 'ЖИ-көмекші', aiSearching: 'Тексерілген дереккөздерден іздеп жатырмын…',
    aiOffline: 'ЖИ моделі қосылмаған. Сұрағыңыз бойынша тексерілген үзінділер:',
    aiError: (e) => `ЖИ уақытша қолжетімсіз (${e}). Тексерілген үзінділер:`,
    aiInsufficient: 'Тексерілген дереккөздерде толық жауап жоқ.',
    aiTrimmed: 'Дереккөзге сілтемесі жоқ жауап бөлігі жасырылды.',
    aiNoNet: 'Көмекші серверімен байланыс жоқ.', aiNothing: 'Ештеңе табылмады. Деректер жеткіліксіз.',
    aiAboutChapter: (c) => `«${c}» тарауы туралы сұрақ`, aiSourcesSee: 'тексерілген үзінділер (жауапты қараңыз)',
    kind: { source: 'бастапқы дереккөз', secondary: 'екінші реттік шолу', reconstruction: 'İzTime реконструкциясы' },
    badges: { fact: 'Факт', version: 'Дереккөз нұсқасы', reconstruction: 'Реконструкция', assumption: 'Болжам' },
    contentNote: 'Субтитрлер мен ЖИ-көмекші қазақ тілінде. Белгі карточкалары әзірге орыс тілінде.',
  },
  en: {
    graphicsUnavailable: '3D graphics are unavailable in this browser. Try another browser or watch the trailer.',
    sceneUnavailable: 'The 3D scene could not load. Try again or watch the trailer.',
    checksOn: '“Check the scene” stops: on', checksOff: '“Check the scene” stops: off',
    voiceOn: 'Voice-over: on', voiceOff: 'Voice-over: off', voiceAi: 'The narrator voice is AI-generated (ElevenLabs) from the subtitle text. The voice language follows the interface language.', voiceMissing: 'Voice-over for this language is still being prepared.',
    ldWalls: 'Raising the walls and towers…', ldPeople: 'Gathering townspeople and troops…', ldMotion: 'Bringing movement to life…', ldBuild: 'Setting the scene…', ldReady: 'The gates are opening',
    didYouKnow: 'Did you know?',
    facts: [
      'According to Juvayni, Otrar held out against the Mongol army for five months.',
      'Today the Otyrar-Tobe mound is about 18 metres high and covers about 20 hectares.',
      'By tradition, Otrar — ancient Farab — was the homeland of the philosopher al-Farabi.',
      'Otrar’s houses were built of mud brick.',
      'Juvayni was a 13th-century Persian historian who served the Mongols, so his account is a version, not undisputed truth.',
      'One night the Sufi-khana gate was opened — and a city that had held out for five months fell. Where that gate stood is unknown.',
      'Every marker in the scene is labelled: fact, source version, reconstruction or assumption.',
    ],
    subsOn: 'Subtitles: on', subsOff: 'Subtitles: off', voice: 'Voice-over', voiceSoon: 'Coming soon: narrator voice-over in Kazakh, Russian and English.', soonShort: 'soon',
    chaptersTitle: 'Chapters', legendTitle: 'What the markers mean', fullscreen: 'Full screen',
    legFact: 'confirmed by a source with a page reference', legVersion: 'what a specific source says; others may differ',
    legRecon: 'restored from archaeology and analogies', legAssume: 'an artistic choice for the scene',
    keys: 'Space — pause · ← → — seek · [ ] — chapters · C — subtitles · M — voice-over · F — full screen',
    tagline: 'History in motion',
    heroTitle: 'Step into history — and pause it to take a closer look',
    heroText: 'Animated 3D scenes of events from the history of Kazakhstan. Pause at any moment, click on people, buildings and objects, and ask the AI — it answers only from verified sources and says so when there is not enough data.',
    chooseStory: 'Choose a story',
    watch: 'Watch',
    soon: 'In development',
    minutes: 'min',
    chapters: 'chapters',
    howTitle: 'How it works',
    how1t: 'Pause any time', how1: 'Stop the scene and look at the city, the army and the people from any side.',
    how2t: 'Markers and cards', how2: 'Every marker opens a card labelled as fact, source version, reconstruction or assumption.',
    how3t: 'Source-based AI', how3: 'The AI assistant answers only from verified passages and shows where each answer comes from.',
    honest: 'Buildings, clothing and faces are reconstructions. The course of events follows the cited sources; disputed points are shown as versions.',
    prevCh: 'Previous chapter', nextCh: 'Next chapter', shot: 'Save frame', share: 'Link to this moment', vr: 'VR mode', vrExit: 'Exit VR',
    linkCopied: 'Link to this moment copied', shotSaved: 'Frame saved', hintPause: 'Pause to reveal markers and rotate the scene with the mouse',
    hintFree: 'Fly: mouse — look around · WASD/arrows — fly · Shift — faster · E/Q — up/down · V — director', hintFreeTouch: 'Fly: joystick on the left — fly, ▲▼ — up/down, drag — look around', modeWalk: 'Walk (G)', modeFly: 'Fly (G)',
    markersInFrame: (n) => (n === 1 ? 'marker in view — pause to explore' : 'markers in view — pause to explore'), markersHow: 'Tap a marker: people are marked with a person icon',
    quizTag: 'Test yourself', quizTitle: 'Story quiz', findTitle: 'Find in the scene', quizInvite: 'The story is over — test yourself!', close: 'Close',
    hintDirector: 'Director camera', vrStart: 'VR started', vrNo: 'No VR headset found',
    chapterOf: (i, n) => `Chapter ${i} of ${n}`, statChapters: 'chapters', statLangs: '3 languages', statVoice: 'voice-over and subtitles', statSources: 'based on Juvayni’s chronicle',
    insideTitle: 'What’s inside', insideHint: 'Click a chapter to open the story from that point', soonTitle: 'Coming soon', howBtn: 'How it works',
    trailer: 'Trailer', trailerTitle: 'The Capture of Otrar, 1219', trailerWatch: 'Watch the story', trailerAgain: 'Watch again', trailerNote: 'All shots come from the İzTime scene itself. The trailer is in Russian; the voice is AI-generated (ElevenLabs).',
    vrControls: 'Trigger or pinch on the ground — teleport · left stick — walk · right: left/right — turn, up/down — fly · menu — on your left wrist', vrPaused: 'Paused — press the trigger',
    footer: 'İzTime © 2026',
    credits: 'Horse and camel models: Henry S and eb78 (Sketchfab, CC BY 4.0).',
    loadingPrep: 'Preparing character motion…',
    theme: 'Theme', themeDark: 'Dark theme', themeLight: 'Light theme', lang: 'Language',
    home: 'Home',
    loading: 'Loading scene…', loadEnv: 'Environment…', loadCast: 'Characters and animations…',
    pause: 'Pause', play: 'Play', restart: 'Restart', speed: 'Speed', timeline: 'Timeline',
    camDirector: 'Camera: director', camFree: 'Camera: free',
    askAI: 'Ask AI',
    chapterOf: (i, n) => `Chapter ${i} of ${n}`,
    draft: 'DRAFT',
    sources: 'Sources',
    askPlaceholder: 'Ask the AI about this…', askBtn: 'Ask',
    askHint: 'The AI answers only from verified source passages and shows them. If there is no data, it says so.',
    aiName: 'AI assistant', aiSearching: 'Searching verified sources…',
    aiOffline: 'The AI model is not connected. Verified passages for your question:',
    aiError: (e) => `The AI is temporarily unavailable (${e}). Verified passages:`,
    aiInsufficient: 'The verified sources do not contain a full answer.',
    aiTrimmed: 'Part of the answer without a source reference was hidden.',
    aiNoNet: 'No connection to the assistant server.', aiNothing: 'Nothing found. Not enough data.',
    aiAboutChapter: (c) => `Question about the chapter “${c}”`, aiSourcesSee: 'verified passages (see the answer)',
    kind: { source: 'primary source', secondary: 'secondary overview', reconstruction: 'İzTime reconstruction' },
    badges: { fact: 'Fact', version: 'Source version', reconstruction: 'Reconstruction', assumption: 'Assumption' },
    contentNote: 'Subtitles and the AI assistant are in English. Marker cards are in Russian for now.',
  },
};

// названия историй и примеры вопросов к ИИ
export const STORY_I18N = {
  otrar: {
    title: { ru: 'Захват Отрара', kk: 'Отырардың алынуы', en: 'The Fall of Otrar' },
    years: { ru: '1219–1220', kk: '1219–1220', en: '1219–1220' },
    blurb: {
      ru: 'Пять месяцев осады, ночь у ворот Суфи-хане и последний бой в цитадели — по хронике Джувайни.',
      kk: 'Бес айлық қоршау, Сопыхана қақпасындағы түн және цитадельдегі соңғы шайқас — Жувайни шежіресі бойынша.',
      en: 'A five-month siege, a night at the Sufi-khana gate and the last stand in the citadel — after the chronicle of Juvayni.',
    },
    chapters: {
      ru: ['Море войска', 'Торговый город', 'Причина войны', 'Подготовка к обороне', 'Город в кольце', 'Войско делится', 'Пять месяцев', 'Совет', 'Ночь у ворот', 'Суд над Карачой', 'Изгнание жителей', 'Месяц в цитадели', 'Крыша дворца', 'После', 'Что мы знаем'],
      kk: ['Әскер теңізі', 'Сауда қаласы', 'Соғыстың себебі', 'Қорғанысқа дайындық', 'Қоршаудағы қала', 'Әскер бөлінеді', 'Бес ай', 'Кеңес', 'Қақпа алдындағы түн', 'Қарачаның сотталуы', 'Тұрғындарды қуу', 'Цитадельдегі бір ай', 'Сарай шатыры', 'Одан кейін', 'Біз не білеміз'],
      en: ['A Sea of Troops', 'A Trading City', 'The Cause of War', 'Preparing the Defence', 'The City Surrounded', 'The Army Divides', 'Five Months', 'The Council', 'Night at the Gate', 'The Judgement of Qaracha', 'The Expulsion', 'A Month in the Citadel', 'The Palace Roof', 'Aftermath', 'What We Know'],
    },
    draft: {
      ru: 'Ход событий — по Джувайни (пер. Абусеитовой). Облик города, лица и численность на экране — реконструкция.',
      kk: 'Оқиғалар барысы — Жувайни бойынша (Абусейітова аудармасы). Қаланың түрі, бет-бейнелер мен экрандағы адам саны — реконструкция.',
      en: 'Course of events after Juvayni (transl. Abuseitova). City, faces and on-screen numbers are a reconstruction.',
    },
    examples: {
      ru: ['Как монголы вошли в город?', 'Сколько длилась осада?', 'Что стало с Гайр-ханом?', 'Кто такой Карача?', 'Что случилось с жителями?'],
      kk: ['Моңғолдар қалаға қалай кірді?', 'Қоршау қанша уақытқа созылды?', 'Қайыр-ханның тағдыры не болды?', 'Қарача кім?', 'Тұрғындармен не болды?'],
      en: ['How did the Mongols enter the city?', 'How long did the siege last?', 'What happened to Ghayir Khan?', 'Who was Qaracha?', 'What happened to the inhabitants?'],
    },
  },
  anyrakay: { title: { ru: 'Аныракайская битва', kk: 'Аңырақай шайқасы', en: 'Battle of Anyrakay' }, years: { ru: 'XVIII в.', kk: 'XVIII ғ.', en: '18th c.' }, blurb: { ru: 'Сцена в разработке: сюжет появится после проверки источников.', kk: 'Көрініс әзірленуде: сюжет дереккөздер тексерілгеннен кейін қосылады.', en: 'Scene in development: the story will be added after the sources are checked.' }, examples: {} },
  silkroad: { title: { ru: 'Шёлковый путь', kk: 'Ұлы Жібек жолы', en: 'The Silk Road' }, years: { ru: 'VI–XIV вв.', kk: 'VI–XIV ғғ.', en: '6th–14th c.' }, blurb: { ru: 'Сцена в разработке: караваны, города и товары — после проверки источников.', kk: 'Көрініс әзірленуде: керуендер, қалалар мен тауарлар — дереккөздер тексерілгеннен кейін.', en: 'Scene in development: caravans, cities and goods — after the sources are checked.' }, examples: {} },
};

const get = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const set = (k, v) => { try { localStorage.setItem(k, v); } catch { /* приватный режим */ } };

// по умолчанию русский (язык демо); казахский — если браузер на казахском; выбор запоминается
let lang = get('iztime.lang') || ((navigator.language || '').startsWith('kk') ? 'kk' : 'ru');
if (!S[lang]) lang = 'ru';
const listeners = new Set();

export const getLang = () => lang;
export const tr = (key, ...a) => { const v = S[lang][key] ?? S.ru[key]; return typeof v === 'function' ? v(...a) : v; };
export const storyText = (id, field) => STORY_I18N[id]?.[field]?.[lang] ?? STORY_I18N[id]?.[field]?.ru;
export function setLang(l) {
  if (!S[l] || l === lang) return;
  lang = l; set('iztime.lang', l);
  applyStatic();
  listeners.forEach((f) => f(l));
}
export const onLang = (f) => listeners.add(f);

// элементы с data-i18n / data-i18n-ph / data-i18n-title
export function applyStatic(root = document) {
  document.documentElement.lang = lang;
  root.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = tr(el.dataset.i18n); });
  root.querySelectorAll('[data-i18n-ph]').forEach((el) => { el.placeholder = tr(el.dataset.i18nPh); });
  root.querySelectorAll('[data-i18n-title]').forEach((el) => { el.title = tr(el.dataset.i18nTitle); el.setAttribute('aria-label', tr(el.dataset.i18nTitle)); });
  root.querySelectorAll('[data-badge]').forEach((el) => { el.textContent = tr('badges')[el.dataset.badge]; });
}

// тема
let theme = get('iztime.theme') || (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark');
export const getTheme = () => theme;
export function setTheme(t) { theme = t; set('iztime.theme', t); document.documentElement.dataset.theme = t; }
document.documentElement.dataset.theme = theme;
