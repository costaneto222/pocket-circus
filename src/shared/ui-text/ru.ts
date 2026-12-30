import type { UiText } from './pt-BR';

/**
 * Textos da tela em russo: mesmas chaves de pt-BR.ts. Termos do modo como o jogo escreve em russo
 * (Шестерни, Странный обмен, Сувениры, Примочки, Акт, Балаган безумия).
 */

/** Junta nomes: "a", "a и b", "a, b и c". */
const list = (names: string[]): string =>
  names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} и ${names.at(-1)}`;

const rules = new Intl.PluralRules('ru');

/** Plural russo: 1 очко, 2 очка, 5 очков (frações usam a forma de 2). */
const plural = (n: number, one: string, few: string, many: string): string => {
  const form = rules.select(n);
  return form === 'one' ? one : form === 'many' ? many : few;
};

const pointsWord = (n: number): string => plural(n, 'очко', 'очка', 'очков');

export const ru: UiText = {
  common: {
    list,
    // "№" não tem gênero (as linhas da árvore são de gêneros diferentes: Мощь, Выживание).
    ordinal: (n: number) => `№${n}`,
    fromGame: 'из игры',
    missing: (gold: string) => `не хватает ${gold}`,
  },

  bar: {
    options: 'Настройки',
    modeAria: 'Переключить компактный и полный режим',
    toCompact: 'Вернуться в компактный режим (Ctrl+Shift+M)',
    toFull: 'Открыть полный режим (Ctrl+Shift+M)',
    hideAria: 'Скрыть панель',
    hideTitle: 'Скрыть (Ctrl+Shift+O)',
  },

  menu: {
    opacity: 'Непрозрачность фона',
    clickThrough: 'Сквозные клики',
    clickThroughHint: 'Клики идут в игру сквозь панель. Вернуть: Ctrl+Shift+C',
    keepFocus: 'Не забирать фокус у игры',
    keepFocusHint: 'Панель берёт клавиатуру, только когда вы печатаете в поле',
    live: 'Автозаполнение',
    record: 'Записывать данные из игры',
    language: 'Язык',
    languageAuto: 'Автоматически',
    help: 'Справка и горячие клавиши',
    donate: 'Поддержать проект ❤',
    donateHint: 'Откроет страницу пожертвований в браузере',
    quit: 'Выйти из приложения',
  },

  through: 'Сквозные клики включены. **Ctrl+Shift+C** — снова кликать по панели.',

  help: {
    title: 'Перед игрой',
    borderless:
      'Чтобы панель была видна поверх игры, включите в Dota **Окно без рамки**: Настройки, вкладка Видео, отметьте «Расширенные настройки» и выберите его в пункте «Режим отображения». В эксклюзивном полноэкранном режиме поверх игры не видно ни одного окна.',
    safe: 'Это приложение — просто окно поверх игры: оно не трогает Dota и не читает её память. Значок в трее Windows тоже показывает, скрывает и закрывает панель.',
    ok: 'Понятно',
    keyBusy: (label: string) => `${label}. Сочетание занято другой программой: используйте значок в трее.`,
  },

  notice: {
    backup: 'Файл данных был повреждён. Восстановлена последняя исправная копия.',
    reset:
      'Файл данных был повреждён, восстановить его не удалось: панель сброшена. Старый файл сохранён как state.json.corrupt.',
  },

  pick: {
    aria: 'Герой и акт',
    stagesAria: 'Этап забега',
    heroesAria: 'Выберите героя',
    change: 'Сменить',
    close: 'Закрыть',
    heroTitle: (name: string) => `${name}. Нажмите, чтобы сменить героя.`,
    heroFromGameTitle: (name: string) => `${name}. Герой берётся из игры.`,
    free: 'Бесплатные',
    unlock: (how: string) => `Как открыть: ${how}`,
    stageGuess: 'Акт угадан по месту на карте. Не тот? Нажмите нужный.',
  },

  build: {
    aria: 'Билд',
    solo: 'Сильный соло',
    team: 'Для команды',
    soloTitle: 'Предметы и сувениры, которые делают вашего героя как можно сильнее, не рассчитывая на команду.',
    teamTitle: 'Билд по проценту побед: рассчитан на команду, которая пользуется аурами и помощью.',
    soloMissing: 'У этого героя пока нет соло-билда: это командный билд.',
  },

  stages: { 1: 'Акт 1', 2: 'Акт 2', 3: 'Акт 3', 4: 'Кольяччи' },

  tabs: {
    aria: 'Разделы',
    run: 'Текущий забег',
    team: 'Состав',
    perks: 'Странный обмен',
    bosses: 'Боссы',
  },

  run: {
    title: (hero: string) => `Ваш забег за ${hero}`,
    reset: 'Новый забег',
    partners: (names: string) => `Чаще побеждает с ${names}.`,
    partner: (name: string, rate: string) => `${name} (${rate} %)`,
    survey: (p: { runs: string; from: string; to: string; rate: string; points: string; up: boolean; rank: number; total: number }) =>
      `Публичные забеги с ${p.from} по ${p.to}, все сложности вместе: ${p.runs} забегов, ${p.rate} % побед. Герой ${p.up ? 'добавляет' : 'отнимает'} ${p.points} п. п. ${p.up ? 'к шансу' : 'от шанса'} команды на победу (место ${p.rank} из ${p.total}).`,
    siteBuild: 'Билд на midwaymadness.org ↗',
    siteBuildTitle: 'Откроет в браузере помощник по забегу на сайте. Выберите там героя и включите плавающее окно.',
  },

  tips: {
    title: 'Что делать сейчас',
    nextSkill: (name: string, ult: boolean, level: number, max: number) =>
      `Следующее очко навыка: **${name}** (${ult ? 'ульт, ' : ''}${level}/${max}).`,
    gotIt: 'Получено',
    skillOrder: (order: string, ult: boolean) => `Качайте в таком порядке: ${order}.${ult ? ' Ульт — при первой возможности.' : ''}`,
    showAll: (n: number) => `Показать ${n} ${plural(n, 'совет', 'совета', 'советов')}`,
    showLess: 'Свернуть советы',
    gap: { boss: 'В команде нет убийцы боссов.', aoe: 'Команде не хватает урона по области.' },
    focus: { boss: 'Урон по боссам:', aoe: 'Урон по области:' },
  },

  queue: {
    gold: 'Золото сейчас',
    goldFromGame: 'Золото берётся из игры.',
    current: 'Сейчас',
    pinned: 'Закреплён',
    pin: (item: string) => `Закрепить ${item} в начале списка`,
    unpin: (item: string) => `Открепить ${item}`,
    pinDone: (item: string, place: number) =>
      place === 1 ? `${item} теперь в начале списка.` : `${item} теперь ${place}-й в списке.`,
    pinOwned: (item: string) => `${item} уже в инвентаре.`,
    pinLimit: (n: number) => `Можно закрепить до ${n} предметов. Сначала открепите один.`,
    canClose: 'Можно собрать сейчас.',
    goldShort: (gold: string) => `С вашим золотом не хватает ${gold}.`,
    pieceTitle: 'Нажмите, когда купите или найдёте этот компонент',
    allPieces: (item: string) => `**${item}**: все компоненты есть.`,
    allPiecesShop: (item: string) => `**${item}**: все компоненты есть, соберите в лавке.`,
    built: 'Собрано',
    ready: (n: number, total: number) => `Готово ${n}/${total}:`,
    allDone: 'Все предметы из списка готовы.',
    empty: 'Ничего не осталось: все предметы билда готовы.',
    closes: (item: string, list: string, spend: string) => `Можно собрать **${item}** сейчас: ${list} (${spend}).`,
    save: (item: string, short: string) =>
      `Копите золото, чтобы собрать **${item}** целиком: не хватает ${short}. В магазине иногда бывает скидка на весь предмет.`,
  },

  eye: {
    option: 'Смотреть лавку',
    on: (key: string) => `Включено. В лавке: ${key}.`,
    onNoKey: 'Включено. Сочетание занято: жмите кнопку на панели.',
    off: 'Снимок экрана по вашей команде.',
    about:
      'Когда опция включена, приложение делает снимок экрана по нажатию сочетания клавиш или кнопки, читает лавку торговца и выбрасывает снимок: он не сохраняется и не покидает ваш ПК. Когда выключена, приложение никогда не смотрит на экран.',
    intro: (key: string) =>
      `**Смотреть лавку**: включено. Откройте лавку торговца и нажмите **${key}** или кнопку выше. Приложение сделает снимок экрана, подскажет, что купить, и выбросит снимок: он не сохраняется и не покидает ваш ПК. Не нужно? Выключите в шестерёнке.`,
    introNoKey: (key: string) =>
      `**Смотреть лавку**: включено, но сочетание ${key} занято другой программой: откройте лавку торговца и нажмите кнопку выше. Приложение сделает снимок экрана, подскажет, что купить, и выбросит снимок: он не сохраняется и не покидает ваш ПК. Не нужно? Выключите в шестерёнке.`,
    lookTitle: (key: string) => `Делает снимок экрана и подсказывает, что купить в лавке торговца (${key})`,
    title: 'Лавка',
    close: 'Закрыть',
    looking: 'Смотрю лавку…',
    none: 'Не нашёл на экране лавку торговца. Откройте лавку и нажмите ещё раз. Если панель закрывает предметы лавки, сдвиньте её в сторону или включите компактный режим.',
    unsupported: 'Экран такого размера я пока читать не умею.',
    error: 'Windows не отдала снимок экрана. Попробуйте ещё раз.',
    buy: (item: string, price: string) => `Купите **${item}** сейчас (${price}).`,
    buyPart: (item: string, goal: string, price: string) => `Купите **${item}** сейчас: это компонент для ${goal} (${price}).`,
    sale: (item: string, off: number, price: string, saved: string) =>
      `На **${item}** скидка ${off}%: купите сейчас (${price}, на ${saved} дешевле обычной цены).`,
    salePart: (item: string, goal: string, off: number, price: string, saved: string) =>
      `На **${item}**, компонент для ${goal}, скидка ${off}%: купите сейчас (${price}, на ${saved} дешевле обычной цены).`,
    also: (item: string, price: string) => `Оставшегося золота хватит ещё и на **${item}** (${price}).`,
    save: (item: string, short: string) => `Копите золото на **${item}**: не хватает ${short}.`,
    savePart: (item: string, goal: string, short: string) => `Копите золото на **${item}**, компонент для ${goal}: не хватает ${short}.`,
    inShop: (gold: string) => `${gold} в лавке`,
    approx: (gold: string) => `около ${gold}`,
    includes: (list: string) => `Цена в лавке уже включает ${list}.`,
    withExtra: (gold: string) => `${gold} за встроенные примочки`,
    withCut: (gold: string) => `скидку ${gold}`,
    skip: 'В этой лавке нет ничего из вашего билда. **Пропустите.**',
    tight: 'Золота хватает впритык: проверьте цену в лавке перед покупкой.',
    covered: 'Панель закрывает часть лавки: я мог увидеть не все предметы.',
    pieces: (goal: string, list: string) => `Компоненты для **${goal}** продаются в этой лавке: ${list}.`,
    current: 'следующий',
    place: (place: number) => `№${place} в очереди`,
    partOf: (goal: string) => `компонент для ${goal}`,
    have: 'уже есть',
    outside: 'не из билда',
    deal: 'предложение',
    offTag: (off: number) => `−${off}%`,
    listPrice: 'цена из таблицы',
    prices: '~ — цена из таблицы: цену в лавке прочитать не удалось. Скидка или примочка её меняют.',
  },

  shop: {
    recipeOf: (item: string) => `рецепт ${item}`,
  },

  search: {
    placeholder: 'Найти предмет или сувенир',
    pin: 'закрепить',
    pinned: 'закреплён · снять',
    aria: 'Найдите предмет или сувенир, чтобы добавить или закрепить. Enter выбирает первый результат.',
    item: 'Предмет',
    itemEn: (en: string) => `Предмет · ${en}`,
    souvenir: (tag: string) => `Сувенир · ${tag}`,
    add: 'добавить',
    haveMore: (qty: number) => `есть ${qty} · ещё один`,
    mark: 'отметить',
    unmark: 'отмечен · снять',
    nothing: 'С таким названием ничего не найдено.',
  },

  bag: {
    title: 'Инвентарь',
    remove: (item: string) => `Убрать ${item} из инвентаря`,
    empty: 'Пусто. Ищите по названию или нажимайте на компоненты предметов.',
    emptyFromGame: 'Сейчас у героя нет предметов из билда.',
  },

  souvenirs: {
    title: 'Сувениры',
    namesNote:
      'Названия предметов, способностей и боссов — как в Dota на русском. У некоторых сувениров в файлах игры есть только английское название, поэтому они на английском.',
    customPlaceholder: 'Нашли другой? Введите название',
    customAria: 'Найденный сувенир',
    add: 'Добавить',
    mark: (name: string) => `Отметить ${name}`,
    remove: (name: string) => `Удалить ${name}`,
    byYou: 'Добавлен вами',
    extraTag: 'Доп.',
    otherBuild: 'Отмечен в другом билде',
    marked: (n: number) => `${n} ${plural(n, 'отмечен', 'отмечены', 'отмечено')}`,
    limit: 'Достигнут предел добавленных сувениров.',
  },

  items: {
    title: 'Предметы билда',
    help: 'Следующий предмет уже открыт, с деревом компонентов; нажмите на другой, чтобы открыть его. Компоненты, на которые хватает золота, выделены золотым. Без подключённой игры нажимайте на каждый компонент, который у вас уже есть: панель вычтет его из недостающего. Кнопка-булавка закрепляет предмет в начале списка.',
    total: (gold: string) => `Всего ${gold}.`,
    have: 'есть',
    recipe: (gold: string) => `+ рецепт ${gold}`,
  },

  info: {
    title: 'Навыки и примочки',
    skills: 'Навыки',
    exchange: 'Странный обмен',
    augments: 'Примочки по этапам',
  },

  team: {
    title: 'Соберите команду из четырёх',
    poolAria: 'Доступные герои',
    full: 'Команда собрана. Для замены нажмите на героя в команде, чтобы убрать его.',
    presets: 'Самые побеждающие команды',
    presetNote: (rate: string, runs: string) => `${rate} % побед, забегов: ${runs}`,
    survey: (p: { runs: string; from: string; to: string; source: string; level: string }) =>
      `Цифры побед: публичные забеги с ${p.from} по ${p.to} (всего ${p.runs}), данные ${p.source}, все сложности вместе (игра не сообщает сложность забега). На сложности «${p.level}» порядок может быть другим.`,
    slot: (n: number) => `Место ${n}`,
    remove: (name: string) => `Убрать ${name} из команды`,
    use: 'Выбрать',
    covers: 'Кто закроет:',
    add: (name: string) => `Добавить ${name} в команду`,
    clear: (hero: string) => `Очистить команду (останется ${hero})`,
    addMe: (hero: string) => `Добавить ${hero} в команду`,
    meMissing: (hero: string) => `${hero} нет в команде: советы по урону не знают, чего не хватает.`,
    meIn: 'Советы по урону в «Что делать сейчас» учитывают, чего не хватает этой команде.',
  },

  roshan: {
    count: (done: number, total: number) => `Кроха Рошан: ${done} из ${total}`,
    help: (level: string) =>
      `Для Крохи Рошана нужно победить Кольяччи на сложности «${level}» или выше каждым героем. Игра не сообщает это приложению: отмечайте сами.`,
    mark: 'Отметить',
    marking: (level: string) => `Нажмите на каждого героя, которым уже победили на сложности «${level}» или выше. Нажмите ещё раз, чтобы снять отметку.`,
    left: 'Только оставшиеся',
    leftShort: 'Остались',
    leftTitle: 'Скрывает уже отмеченных героев.',
    done: 'Кроха Рошан: готово',
    none: 'Никого не осталось: все герои отмечены.',
    me: (hero: string) => `Кроха Рошан: отметить ${hero}`,
    meDone: (hero: string) => `✓ ${hero}: готово для Крохи Рошана`,
    meTitle: (hero: string, level: string) => `Отметьте, когда победите Кольяччи за ${hero} на сложности «${level}» или выше. Нажмите ещё раз, чтобы снять отметку.`,
  },

  roles: { tank: 'Танк', aoe: 'Площадь', boss: 'Босс', heal: 'Лечение' },

  perks: {
    title: 'Странный обмен: каким сделать дерево',
    pointsQuestion: 'Сколько у вас очков?',
    rangeAria: 'Очки Странного обмена',
    cogsFor: 'Шестерни на эти очки',
    treeAria: 'Рекомендуемое дерево',
    goals: 'Цели для любого героя',
    suggestion: (hero: string, rows: string) => `Рекомендация для **${hero}**${rows ? `: ${rows}` : ''}.`,
    points: (n: number) => `${n} ${pointsWord(n)}`,
    spent: (n: number) => `${n} оч.`,
    nextGoal: 'Следующая цель: ',
    goalAt: (points: number, more: number, cogs: string) =>
      `Нужно ${points} ${pointsWord(points)}: ещё ${more} (Шестерни: ${cogs}).`,
    maxed: '**Вы достигли предела очков.** Теперь остаётся только перераспределять их при смене героя.',
    onlySmall: 'Отсюда до предела очков рекомендация заполняет только мелкие узлы.',
    left: (n: number) => `Остаётся ${n} ${pointsWord(n)}: следующий узел рекомендации стоит больше.`,
    cogs: (cogs: string) => `Шестерни: ${cogs}`,
    sources: (text: string) => `Источники: ${text}`,
  },

  bosses: {
    title: 'Шпаргалка по боссам',
    guide: 'Советы на забег',
    guideSource: 'Из видео yuhdoto «9 советов» и гайдов midwaymadness.org, сверено с файлами игры.',
  },

  foot: {
    sources: 'Источники: ',
    open: (url: string) => `Открыть ${url} в браузере`,
    tail: (others: string, date: string, version: string) =>
      `${others}. Данные от ${date}; проверяйте после каждого патча. Версия ${version}.`,
  },

  update: {
    text: (version: string, date: string) =>
      `Эта версия (${version}) от ${date}. Новые версии выходят, когда меняется режим или билды: проверьте, нет ли новой.`,
    open: 'Посмотреть версии',
    later: 'Позже',
    title: 'Новая версия',
    close: 'Закрыть',
    intro:
      '**Новое:** при запуске и раз в день приложение спрашивает у GitHub проекта, не вышла ли новая версия. С вашего ПК уходит только этот вопрос: ничего о вас, игре или матче. Каждый запрос записывается в журнал, который можно открыть. Не нужно? Щёлкните правой кнопкой по значку приложения рядом с часами Windows и снимите галочку **Проверять новые версии автоматически**.',
    available: (latest: string, current: string) =>
      `Вышла версия **${latest}** (у вас ${current}). Приложение скачает её с GitHub проекта, проверит подпись и установит: оно закроется и само вернётся меньше чем через минуту.`,
    now: 'Обновить сейчас',
    downloading: (latest: string, percent: number) => `Скачивается версия ${latest}: ${percent}%`,
    installing: (latest: string) => `Версия ${latest} проверена. Установка: панель закроется и вернётся сама.`,
    failed: (latest: string) => `Не удалось установить версию ${latest} отсюда. Попробуйте ещё раз или скачайте её со страницы версий.`,
    retry: 'Попробовать ещё раз',
    logHead:
      'Pocket Circus: всё, что приложение запрашивало в интернете. Оно обращается только к GitHub проекта (github.com/costaneto222/pocket-circus и githubusercontent.com, откуда GitHub отдаёт файлы), только чтобы узнать, не вышла ли новая версия, и, когда вы попросите, скачать установщик. Ничего о вас, игре или матче не отправляется. Каждая строка: день, время, запрос и ответ.',
  },

  live: {
    missing: 'Интеграция с Dota не установлена на этом ПК.',
    busy: 'Другая программа использует тот же порт. Пробую снова автоматически.',
    error: 'Не удалось включить приём данных от Dota.',
    refused: (n: string) => `Пришёл запрос с неверным ключом (${n}). Ничего не использовано.`,
    off: 'Выключено: герой, золото и предметы — только вручную.',
    receiving: 'Включено. Сейчас идут данные из Dota.',
    on: 'Включено. Герой, золото и предметы берутся из Dota, когда вы играете.',
    recordOff: 'На случай нового патча: сохраняет на этом ПК всё, что присылает Dota.',
    packets: (n: number, shown: string) => `${shown} ${plural(n, 'пакет', 'пакета', 'пакетов')}`,
    saved: (n: number, shown: string) =>
      `${shown} ${plural(n, 'снимок сохранён', 'снимка сохранено', 'снимков сохранено')}`,
    full: ' Достигнут предел места: снимки больше не сохраняются.',
    recording: (packets: string, saved: string, full: string) => `Запись: ${packets}, ${saved}.${full}`,
    recordOn: (saved: string, full: string) => `Включена. ${saved}.${full}`,
    recordingTag: ' · запись',
    onlyRecording: (n: string) => `Запись того, что присылает Dota. Пакетов: ${n}.`,
    menu: 'Dota открыта. Ожидание матча Балагана безумия.',
    notCirco: 'Dota присылает данные, но это не матч Балагана безумия.',
    unknownHero: (name: string) => `Вы играете за ${name}: для этого героя в панели нет советов.`,
    waitingPick: 'Матч Балагана безумия: ожидание выбора героя.',
    fromGame: (hero: string) => `Из игры: ${hero}, золото и предметы.`,
    stopped: 'Dota перестала присылать данные. Золото и предметы снова можно менять.',
    recordWaiting: 'Запись включена. Ожидание Dota.',
  },

  toast: {
    undo: 'Отменить',
    runReset: (hero: string) => `Забег за ${hero} сброшен.`,
    newMatch: (hero: string) => `Новый матч: сувениры и акт для ${hero} сброшены.`,
    heroFromGame: 'Герой берётся из игры. Чтобы выбрать вручную, выключите «Автозаполнение» в меню.',
  },

  bootError: (err: string) => `Не удалось запустить панель: ${err}`,

  ver: {
    short: (version: string) => `Версия ${version}`,
    shortTest: (version: string) => `Версия ${version}, тестовая сборка`,
    test: 'тест',
    isLatest: 'самая новая',
    hasNewer: (latest: string) => `вышла ${latest}`,
    latest: (version: string, date: string) =>
      `У вас версия **${version}**, самая новая на GitHub проекта (проверено ${date}).`,
    behind: (version: string, latest: string) => `У вас версия **${version}**. Уже вышла **${latest}**.`,
    off: (version: string) =>
      `У вас версия **${version}**. Пока галочка **Проверять новые версии автоматически** снята (правый щелчок по значку приложения рядом с часами Windows), приложение не знает, самая ли она новая.`,
    unknown: (version: string) =>
      `У вас версия **${version}**. GitHub проекта пока не ответил: приложение не знает, самая ли она новая.`,
    official: (version: string, date: string) =>
      `Официальная сборка с GitHub от ${date}: та же v${version}, что на странице версий.`,
    local: (version: string, date: string) =>
      `Тестовая сборка от ${date}: это не та, что опубликована на GitHub, и она может отличаться от v${version} на странице версий.`,
    open: 'Открыть на GitHub',
  },

  tray: {
    show: 'Показать',
    hide: 'Скрыть',
    compact: 'Компактный режим',
    clickThrough: 'Сквозные клики',
    keepFocus: 'Не забирать фокус у игры',
    recenter: 'Вернуть окно на экран',
    help: 'Справка и горячие клавиши',
    updates: 'Проверить новую версию',
    autoUpdates: 'Проверять новые версии автоматически',
    updateLog: 'Открыть журнал подключений',
    available: (version: string) => `Доступна версия ${version}`,
    updateNow: 'Обновить сейчас',
    downloading: (version: string, percent: number) => `Скачивается версия ${version}: ${percent}%`,
    installing: (version: string) => `Устанавливается версия ${version}…`,
    quit: 'Выход',
  },

  shortcuts: {
    toggle: 'Показать или скрыть',
    clickThrough: 'Сквозные клики (клики идут в игру сквозь панель)',
    mode: 'Компактный или полный режим',
    shop: 'Смотреть лавку (один снимок экрана, чтобы прочитать лавку торговца)',
  },
};
