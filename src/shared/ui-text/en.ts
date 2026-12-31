import type { UiText } from './pt-BR';

/**
 * Inglês: as mesmas chaves de pt-BR.ts. Termos do modo como o jogo escreve em inglês (Cogs, Strange
 * Exchange, Souvenirs, Augments, Act).
 */

/** Junta nomes: "a", "a and b", "a, b and c". */
const list = (names: string[]): string =>
  names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;

const plural = (n: number, one: string, many: string): string => (n === 1 ? one : many);

/** Posição na ordem: 1st, 2nd, 3rd, 4th, 11th, 21st. */
const ordinal = (n: number): string => {
  const tens = n % 100;
  const suffix = tens >= 11 && tens <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
  return `${n}${suffix}`;
};

export const en: UiText = {
  common: {
    list,
    ordinal,
    fromGame: 'from game',
    missing: (gold: string) => `need ${gold}`,
  },

  bar: {
    options: 'Options',
    modeAria: 'Switch between compact and full mode',
    toCompact: 'Back to compact mode (Ctrl+Shift+M)',
    toFull: 'Open full mode (Ctrl+Shift+M)',
    hideAria: 'Hide the panel',
    hideTitle: 'Hide (Ctrl+Shift+O)',
  },

  menu: {
    opacity: 'Background opacity',
    clickThrough: 'Click-through',
    clickThroughHint: 'Click the game through the panel. To switch back: Ctrl+Shift+C',
    keepFocus: "Don't take focus from the game",
    keepFocusHint: 'The panel only takes the keyboard when you type in a field',
    live: 'Auto-fill',
    record: 'Record what the game sends',
    language: 'Language',
    languageAuto: 'Automatic',
    help: 'Help and shortcuts',
    donate: 'Support the project ❤',
    donateHint: 'Opens the donation page in your browser',
    quit: 'Quit the app',
  },

  through: 'Click-through on. **Ctrl+Shift+C** to click the panel again.',

  help: {
    title: 'Before you play',
    borderless:
      'For the panel to show on top of the game, put Dota in **Borderless window**: Settings, Video tab, check "Use advanced settings" and pick it under "Display mode". In "Exclusive fullscreen" no window shows on top.',
    safe: "This app is just a window on top: it doesn't touch Dota or read its memory. The icon in the Windows tray also shows, hides and closes the panel.",
    ok: 'Got it',
    keyBusy: (label: string) => `${label}. Shortcut taken by another program: use the tray icon.`,
  },

  notice: {
    backup: 'The data file was corrupted. I restored the last good copy.',
    reset:
      "The data file was corrupted and couldn't be recovered: the panel started over. The old file was kept as state.json.corrupt.",
  },

  pick: {
    aria: 'Hero and act',
    stagesAria: 'Where you are in the run',
    heroesAria: 'Choose your hero',
    change: 'Change',
    close: 'Close',
    heroTitle: (name: string) => `${name}. Click to change hero.`,
    heroFromGameTitle: (name: string) => `${name}. The hero comes from the game.`,
    free: 'Free',
    unlock: (how: string) => `To unlock: ${how}`,
    stageSeen: 'Act read from the shop photo. Wrong? Click the right one.',
  },

  build: {
    aria: 'Build',
    solo: 'Solo power',
    team: 'Team play',
    soloTitle: 'Items and souvenirs that make your own hero as strong as possible, without counting on the team.',
    teamTitle: 'The build from the win rates: it counts on a team that makes use of auras and support.',
    soloMissing: 'This hero has no solo build yet: this is the team build.',
  },

  stages: { 1: 'Act 1', 2: 'Act 2', 3: 'Act 3', 4: 'Cogliacci' },

  tabs: {
    aria: 'Sections',
    run: 'Current run',
    team: 'Team',
    perks: 'Strange Exchange',
    bosses: 'Bosses',
  },

  run: {
    title: (hero: string) => `Your ${hero} run`,
    reset: 'New run',
    partners: (names: string) => `Does better with ${names}.`,
    partner: (name: string, rate: string) => `${name} (${rate}%)`,
    survey: (p: { runs: string; from: string; to: string; rate: string; points: string; up: boolean; rank: number; total: number }) =>
      `In ${p.runs} public runs from ${p.from} to ${p.to}, all difficulties together: ${p.rate}% wins. The hero ${p.up ? 'adds' : 'takes'} ${p.points} points ${p.up ? 'to' : 'off'} the team's win chance (${ordinal(p.rank)} of ${p.total}).`,
    siteBuild: 'Build on midwaymadness.org ↗',
    siteBuildTitle: "Opens the site's Run Advisor in your browser. Pick your hero there and use its floating window.",
  },

  tips: {
    title: 'What to do now',
    nextSkill: (name: string, ult: boolean, level: number, max: number) =>
      `Next skill point: **${name}** (${ult ? 'ult, ' : ''}${level}/${max}).`,
    gotIt: 'Got it',
    skillOrder: (order: string, ult: boolean) => `Level in this order: ${order}.${ult ? ' Ult whenever you can.' : ''}`,
    showAll: (n: number) => `Show ${n} ${plural(n, 'tip', 'tips')}`,
    showLess: 'Hide the tips',
    gap: { boss: 'Your team has no boss killer.', aoe: 'Your team lacks area damage.' },
    focus: { boss: 'Boss damage:', aoe: 'Area damage:' },
  },

  queue: {
    gold: 'Gold now',
    goldFromGame: 'Gold comes from the game.',
    current: 'Next up',
    pinned: 'Pinned',
    pin: (item: string) => `Pin ${item} to the top of the list`,
    unpin: (item: string) => `Unpin ${item}`,
    pinDone: (item: string, place: number) =>
      place === 1 ? `${item} is now at the top of the list.` : `${item} is now ${ordinal(place)} on the list.`,
    pinOwned: (item: string) => `${item} is already in your bag.`,
    pinLimit: (n: number) => `You can pin up to ${n} items. Unpin one first.`,
    canClose: 'You can complete it now.',
    goldShort: (gold: string) => `With your gold you need ${gold} more.`,
    pieceTitle: 'Click when you buy or find this piece',
    allPieces: (item: string) => `**${item}** has all its pieces.`,
    allPiecesShop: (item: string) => `**${item}** has all its pieces: build it in the shop.`,
    built: 'Built it',
    ready: (n: number, total: number) => `Ready ${n}/${total}:`,
    allDone: 'Every item on the list is ready.',
    empty: 'Nothing missing: every item in the build is ready.',
    closes: (item: string, list: string, spend: string) => `You can complete **${item}** now: ${list} (${spend}).`,
    save: (item: string, short: string) =>
      `Save your gold to finish **${item}** at once: ${short} to go. The shop sometimes sells the whole item at a discount.`,
  },

  eye: {
    option: 'Look at the shop',
    on: (key: string) => `On. In the shop, press ${key}.`,
    onNoKey: 'On. Shortcut taken: use the panel button.',
    off: 'A screen picture, only when you ask.',
    about:
      "When on, the app takes a picture of the screen when you press the shortcut or the button, reads the merchant's shop and the next stage, written at the top of the screen, and throws the picture away: it is not saved and never leaves your PC. When off, the app never looks at the screen.",
    intro: (key: string) =>
      `**Look at the shop** is on. With the merchant's shop open, press **${key}** or the button above. The app takes a picture of the screen, tells you what to buy, sets the act on the panel and throws the picture away: it is not saved and never leaves your PC. Don't want it? Turn it off under the gear.`,
    introNoKey: (key: string) =>
      `**Look at the shop** is on, but another program is using ${key}: with the merchant's shop open, use the button above. The app takes a picture of the screen, tells you what to buy, sets the act on the panel and throws the picture away: it is not saved and never leaves your PC. Don't want it? Turn it off under the gear.`,
    lookTitle: (key: string) => `Takes a picture of the screen, tells you what to buy in the merchant's shop and sets the act (${key})`,
    title: 'Shop',
    close: 'Close',
    looking: 'Looking at the shop…',
    none: "I could not find the merchant's shop on the screen. Open the shop and press again. If the panel covers the shop items, drag it aside or use compact mode.",
    unsupported: 'I cannot read a screen of this size yet.',
    error: 'Windows did not hand over the picture of the screen. Try again.',
    buy: (item: string, price: string) => `Buy **${item}** now (${price}).`,
    buyPart: (item: string, goal: string, price: string) => `Buy **${item}** now: it is a piece of ${goal} (${price}).`,
    sale: (item: string, off: number, price: string, saved: string) =>
      `**${item}** is ${off}% off: buy it now (${price}, ${saved} below the usual price).`,
    salePart: (item: string, goal: string, off: number, price: string, saved: string) =>
      `**${item}**, a piece of ${goal}, is ${off}% off: buy it now (${price}, ${saved} below the usual price).`,
    also: (item: string, price: string) => `The gold you have left still pays for **${item}** (${price}).`,
    save: (item: string, short: string) => `Save your gold for **${item}**: ${short} short.`,
    savePart: (item: string, goal: string, short: string) => `Save your gold for **${item}**, a piece of ${goal}: ${short} short.`,
    inShop: (gold: string) => `${gold} in the shop`,
    approx: (gold: string) => `about ${gold}`,
    includes: (list: string) => `The shop price already includes ${list}.`,
    withExtra: (gold: string) => `${gold} for built-in Augments`,
    withCut: (gold: string) => `a discount of ${gold}`,
    skip: 'Nothing from your build in this shop. **Skip it.**',
    tight: 'Your gold barely covers it: check the price in the shop before you buy.',
    covered: 'The panel is over part of the shop: I may have missed some items.',
    pieces: (goal: string, list: string) => `Pieces of **${goal}** on sale in this shop: ${list}.`,
    current: 'next up',
    place: (place: number) => `${ordinal(place)} in line`,
    partOf: (goal: string) => `piece of ${goal}`,
    have: 'you have it',
    outside: 'not in the build',
    deal: 'offer',
    offTag: (off: number) => `−${off}%`,
    listPrice: 'list price',
    prices: '~ is the list price: I could not read the one in the shop. A discount or an Augment changes it.',
    augTitle: 'Augments for sale',
    augUnknown: 'Ability not recognized',
    augUnknownWhy: "I only recognize an Augment for one of your hero's abilities. This one is for a Souvenir or for two abilities, or something covers its picture.",
    curse: (n: number) => (n === 1 ? 'curse' : `${n} curses`),
    curseWhy: 'The red strip in the shop: the piece also takes something away.',
    augWanted: 'the tip wants it',
    augNone: (n: number) => (n === 1 ? "It is not for an ability your hero's tip asks for." : `None of the ${n} is for an ability your hero's tip asks for.`),
    augMore: (n: number) => (n === 1 ? "1 more outside your hero's tip (shown in full mode)." : `${n} more outside your hero's tip (shown in full mode).`),
    augLoose: 'on its own',
    augLooseWhy: 'Sold by itself, at the top of the shop: you choose which item it goes into.',
    augCursed: (list: string) => `Curse only, no Augment: ${list}.`,
  },

  shop: {
    recipeOf: (item: string) => `${item} recipe`,
  },

  search: {
    placeholder: 'Search item or souvenir',
    pin: 'pin',
    pinned: 'pinned · unpin',
    aria: 'Search an item or souvenir to add or pin. Enter uses the first result.',
    item: 'Item',
    itemEn: (en: string) => `Item · ${en}`,
    souvenir: (tag: string) => `Souvenir · ${tag}`,
    add: 'add',
    haveMore: (qty: number) => `have ${qty} · one more`,
    mark: 'mark',
    unmark: 'marked · unmark',
    nothing: 'Nothing found with that name.',
  },

  bag: {
    title: 'Bag',
    remove: (item: string) => `Remove ${item} from the bag`,
    empty: "Empty. Search by name or click the items' pieces.",
    emptyFromGame: 'No build items on the hero right now.',
  },

  souvenirs: {
    title: 'Souvenirs',
    namesNote:
      'Item, ability and boss names are as in Dota in English. Some souvenirs only have an English name in the game files, so they stay in English.',
    customPlaceholder: 'Found another? Type its name',
    customAria: 'Souvenir found',
    add: 'Add',
    mark: (name: string) => `Mark ${name}`,
    remove: (name: string) => `Remove ${name}`,
    byYou: 'Added by you',
    extraTag: 'Extra',
    otherBuild: 'Marked in the other build',
    marked: (n: number) => `${n} marked`,
    limit: 'Limit of added souvenirs reached.',
  },

  items: {
    title: 'Build items',
    help: 'The next item comes open, with its tree of pieces; click another one to open it. Pieces your gold can pay for are shown in gold. Without the game connected, click each piece you already have: the panel takes it off what you still need. The pin puts the item at the top of the list.',
    total: (gold: string) => `Total ${gold}.`,
    have: 'have',
    recipe: (gold: string) => `+ recipe ${gold}`,
  },

  info: {
    title: 'Skills and augments',
    skills: 'Skills',
    exchange: 'Strange Exchange',
    augments: 'Augments by phase',
  },

  team: {
    title: 'Build a team of four',
    poolAria: 'Available heroes',
    full: 'Team full. To swap, click a hero in the team to remove them.',
    presets: 'Teams that won the most',
    presetNote: (rate: string, runs: string) => `${rate}% wins in ${runs} runs`,
    survey: (p: { runs: string; from: string; to: string; source: string; level: string }) =>
      `Win numbers: ${p.runs} public runs from ${p.from} to ${p.to}, from ${p.source}, with all difficulties together (the game does not tell each run's difficulty). On ${p.level} the order may change.`,
    slot: (n: number) => `Slot ${n}`,
    remove: (name: string) => `Remove ${name} from the team`,
    use: 'Use',
    covers: 'Who covers it:',
    add: (name: string) => `Add ${name} to the team`,
    clear: (hero: string) => `Clear the team (keep ${hero})`,
    addMe: (hero: string) => `Add ${hero} to the team`,
    meMissing: (hero: string) => `${hero} is not on the team: the damage tips cannot tell what is missing.`,
    meIn: 'The damage tips in What to do now follow what this team is missing.',
  },

  roshan: {
    count: (done: number, total: number) => `Baby Roshan: ${done} of ${total}`,
    help: (level: string) =>
      `The Baby Roshan challenge asks you to defeat Cogliacci on ${level} or higher with every hero. The game does not tell the app: tick them yourself.`,
    mark: 'Tick',
    marking: (level: string) => `Click each hero you have already won with on ${level} or higher. Click again to untick.`,
    left: 'Only the ones left',
    leftShort: 'Left',
    leftTitle: 'Hides the heroes you have ticked.',
    done: 'Baby Roshan done',
    none: 'None left: every hero is ticked.',
    me: (hero: string) => `Baby Roshan: tick ${hero}`,
    meDone: (hero: string) => `✓ ${hero} done for Baby Roshan`,
    meTitle: (hero: string, level: string) => `Tick it when you defeat Cogliacci with ${hero} on ${level} or higher. Click again to untick.`,
  },

  roles: { tank: 'Tank', aoe: 'Area', boss: 'Boss', heal: 'Heal' },

  perks: {
    title: 'Strange Exchange: how to set up the tree',
    pointsQuestion: 'How many points do you have?',
    rangeAria: 'Points in the Strange Exchange',
    cogsFor: 'Cogs to get these points',
    treeAria: 'Suggested tree',
    goals: 'Goals for any hero',
    suggestion: (hero: string, rows: string) => `Suggestion for **${hero}**${rows ? `: ${rows}` : ''}.`,
    points: (n: number) => `${n} ${plural(n, 'point', 'points')}`,
    spent: (n: number) => `${n} pt`,
    nextGoal: 'Next goal: ',
    goalAt: (points: number, more: number, cogs: string) => `At ${points} points: ${more} to go (${cogs} Cogs).`,
    maxed: "**You've hit the points limit.** Now just redistribute them when you switch heroes.",
    onlySmall: 'From here to the points limit, the suggestion only fills small nodes.',
    left: (n: number) => `${n} ${plural(n, 'point', 'points')} left: the next node in the suggestion costs more.`,
    cogs: (cogs: string) => `${cogs} Cogs`,
    sources: (text: string) => `Sources: ${text}`,
  },

  bosses: {
    title: 'Bosses cheat sheet',
    guide: 'Run tips',
    guideSource: "From yuhdoto's 9-tips video and the midwaymadness.org guides, checked against the game files.",
  },

  foot: {
    sources: 'Sources: ',
    open: (url: string) => `Open ${url} in the browser`,
    tail: (others: string, date: string, version: string) =>
      `${others}. Data from ${date}; check again after each patch. Version ${version}.`,
  },

  update: {
    text: (version: string, date: string) =>
      `This version (${version}) is from ${date}. New versions come out when the mode or the builds change: see if there is one.`,
    open: 'See versions',
    later: 'Later',
    title: 'New version',
    close: 'Close',
    intro:
      '**New:** when it opens and once a day, the app asks the project\'s GitHub whether a new version is out. That question is all that leaves your PC: nothing about you, the game or the match. Every request is written to a log you can open. Don\'t want it? Right-click the app icon next to the Windows clock and untick **Check for new versions automatically**.',
    available: (latest: string, current: string) =>
      `Version **${latest}** is out (yours is ${current}). The app downloads it from the project's GitHub, checks the signature and installs it: it closes and comes back by itself in under a minute.`,
    now: 'Update now',
    downloading: (latest: string, percent: number) => `Downloading version ${latest}: ${percent}%`,
    installing: (latest: string) => `Version ${latest} checked. Installing: the panel closes and comes back by itself.`,
    failed: (latest: string) => `Could not install version ${latest} from here. Try again or download it from the versions page.`,
    retry: 'Try again',
    logHead:
      'Pocket Circus: everything the app asked the internet for. It only talks to the project\'s GitHub (github.com/costaneto222/pocket-circus and githubusercontent.com, where GitHub serves the files from), only to see whether a new version is out and, when you ask, to download the installer. It sends nothing about you, the game or the match. Each line: day, time, request and answer.',
  },

  live: {
    missing: 'The Dota integration is not installed on this PC.',
    busy: "Another program is using the same port. I'll keep trying on my own.",
    error: "I couldn't start listening to Dota.",
    refused: (n: string) => `A request came in with the wrong key (${n}). Nothing was used.`,
    off: 'Off: hero, gold and items by hand only.',
    receiving: 'On. Receiving from Dota now.',
    on: 'On. Hero, gold and items come from Dota when you play.',
    recordOff: 'For when a new patch comes out: saves on this PC everything Dota sends.',
    packets: (n: number, shown: string) => `${shown} ${plural(n, 'packet', 'packets')}`,
    saved: (n: number, shown: string) => `${shown} ${plural(n, 'snapshot saved', 'snapshots saved')}`,
    full: " Space limit reached: I'm not saving any more snapshots.",
    recording: (packets: string, saved: string, full: string) => `Recording: ${packets}, ${saved}.${full}`,
    recordOn: (saved: string, full: string) => `On. ${saved}.${full}`,
    recordingTag: ' · recording',
    onlyRecording: (n: string) => `Recording what Dota sends: ${n} packets.`,
    menu: 'Dota is open. Waiting for a Midway of Madness match.',
    notCirco: "Dota is sending, but the match isn't Midway of Madness.",
    unknownHero: (name: string) => `You're playing ${name}: the panel has no tips for this hero.`,
    waitingPick: 'Midway of Madness match: waiting for the hero pick.',
    fromGame: (hero: string) => `From the game: ${hero}, gold and items.`,
    stopped: 'Dota stopped sending. Gold and items can be edited again.',
    recordWaiting: 'Recording on. Waiting for Dota.',
  },

  toast: {
    undo: 'Undo',
    runReset: (hero: string) => `${hero} run reset.`,
    newMatch: (hero: string) => `New match: ${hero}'s souvenirs and act reset.`,
    heroFromGame: 'The hero comes from the game. To pick by hand, turn off "Auto-fill" in the menu.',
  },

  bootError: (err: string) => `Couldn't start the panel: ${err}`,

  ver: {
    short: (version: string) => `Version ${version}`,
    shortTest: (version: string) => `Version ${version}, test build`,
    test: 'test',
    isLatest: 'the latest',
    hasNewer: (latest: string) => `${latest} is out`,
    latest: (version: string, date: string) =>
      `You are on version **${version}**, the latest on the project's GitHub (checked on ${date}).`,
    behind: (version: string, latest: string) => `You are on version **${version}**. **${latest}** is already out.`,
    off: (version: string) =>
      `You are on version **${version}**. With **Check for new versions automatically** unticked (right-click the app icon next to the Windows clock), the app does not know whether it is the latest.`,
    unknown: (version: string) =>
      `You are on version **${version}**. The project's GitHub has not answered yet: the app does not know whether it is the latest.`,
    official: (version: string, date: string) =>
      `Official build from GitHub, made on ${date}: the same v${version} as on the versions page.`,
    local: (version: string, date: string) =>
      `Test build, made on ${date}: it is not the one GitHub published and may differ from v${version} on the versions page.`,
    open: 'See it on GitHub',
  },

  tray: {
    show: 'Show',
    hide: 'Hide',
    compact: 'Compact mode',
    clickThrough: 'Click-through',
    keepFocus: "Don't take focus from the game",
    recenter: 'Bring the window back on screen',
    help: 'Help and shortcuts',
    updates: 'Check for a new version',
    autoUpdates: 'Check for new versions automatically',
    updateLog: 'Open the connection log',
    available: (version: string) => `Version ${version} available`,
    updateNow: 'Update now',
    downloading: (version: string, percent: number) => `Downloading version ${version}: ${percent}%`,
    installing: (version: string) => `Installing version ${version}…`,
    quit: 'Quit',
  },

  shortcuts: {
    toggle: 'Show or hide',
    clickThrough: 'Click-through (click the game through the panel)',
    mode: 'Compact or full mode',
    shop: "Look at the shop (one picture of the screen to read the merchant's shop)",
  },
};
