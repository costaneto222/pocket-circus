/** Tela do overlay: modo compacto e modo completo sobre o mesmo estado. */
import { allSouvenirs, BUILDS, DATA, heroBuild, heroSkills, isBuildKind, itemIconFile, STAGES, fmt as formatNumber, pt, surveyRank } from '../shared/data';
import type { Build } from '../shared/data';
import {
  addItem,
  buildQueue,
  buildTree,
  buyNow,
  cloneInv,
  evalTips,
  hasItem,
  heroTreeRows,
  maxPerkPoints,
  perkCost,
  queueRows,
  removeItem,
  search,
  settlePins,
  shopLabel,
  teamChecks,
  teamCovers,
  togglePin,
  treePlan,
} from '../shared/engine';
import type { ItemRow, TipOut, TreeNode } from '../shared/engine';
import { applyDataLang, gameName, gameText, itemInfo, ptText } from '../shared/data-i18n';
import { actOfStage, inventoryOf, nextSkill } from '../shared/game';
import { isLangChoice, LANG_NAMES, LANGS, pickLang, type Lang, type LangChoice } from '../shared/i18n';
import { shopAdvice, type ShopLine } from '../shared/shop-advice';
import { currentRun, emptyRun, LIMITS, toggleRoshan } from '../shared/state';
import { uiText, type UiText } from '../shared/ui-text';
import type {
  AppState,
  BootInfo,
  CircoApi,
  GameInfo,
  HeroData,
  HeroRun,
  Inv,
  ProbeStatus,
  ResizeEdge,
  GameText,
  ShopNews,
  Stage,
  UiSettings,
  UpdateStatus,
} from '../shared/types';
import { $, abilityIcon, digits, h, icon, iconMark, isTextInput, pinIcon, rich } from './dom';
import type { Child } from './dom';
import { hideTip, refreshTip, wireTips } from './tooltip';

declare global {
  interface Window {
    circo: CircoApi;
  }
}

type Tab = 'run' | 'time' | 'perks' | 'chefes';
const TABS: { id: Tab; text: Exclude<keyof UiText['tabs'], 'aria'> }[] = [
  { id: 'run', text: 'run' },
  { id: 'time', text: 'team' },
  { id: 'perks', text: 'perks' },
  { id: 'chefes', text: 'bosses' },
];
/** Valor do campo "unlock" dos dados para os heróis que já vêm liberados. */
const FREE_UNLOCK = 'Grátis';
const FOLDS = ['f-souv', 'f-info'];
const UNDO_MS = 10_000;
/** O que mora no topo fixo do modo compacto (fora da rolagem); no completo, cada parte volta ao lugar dela. */
const TOP_PARTS = ['hero-seg', 'stages', 'search'];
/** Quanto tempo o cartão "Loja" fica na tela: o conselho, e um aviso (olhando, não achei, erro). */
const EYE_MS = { seen: 120_000, note: 12_000, intro: 45_000 };
/** O que o cartão "Loja" mostra: o que veio do processo principal ou a explicação de quando a opção é ligada. */
type EyeCard = ShopNews | { state: 'intro' };

const api = window.circo;
/** Textos da tela no idioma em uso. */
let t: UiText = uiText('pt-BR');
/** Idioma em uso e variante dos nomes do jogo ("" até a primeira configuração chegar). */
let langKey = '';
/** Língua da ordem alfabética (a variante dos nomes do jogo é uma etiqueta de língua válida). */
let locale = 'pt-BR';
/**
 * Língua dos números. Em espanhol, a regra de Espanha (5400, 12.500): os textos usam vírgula decimal
 * ("1,2s") e o "5,400" do espanhol do México pareceria 5,4.
 */
let numberLocale = 'pt-BR';
const fmt = (n: number): string => formatNumber(n, numberLocale);
const byText = (a: string, b: string): number => a.localeCompare(b, locale);
let boot: BootInfo;
let state: AppState;
let ui: UiSettings;
let probe: ProbeStatus;
let tab: Tab = 'run';
let query = '';
/** Onde o painel estava antes de a busca rolar até os resultados: ao fechar a busca, ele volta para lá. */
let scrollBeforeSearch: number | undefined;
let helpOpen = false;
let sliding = false;
/**
 * Itens abertos na lista: o da vez abre sozinho, a não ser que o jogador feche; os outros abrem com um toque
 * e ficam abertos até ele fechar. `cardsSeen` muda a cada toque, para a lista ser refeita.
 */
const openCards = new Set<string>();
const shutCards = new Set<string>();
let cardsSeen = 0;
/** Modo compacto: as dicas de "O que fazer agora" estão abertas (fechadas, fica só a linha da habilidade). */
let tipsExpanded = false;
/** Onde cada parte do topo fixo mora no modo completo (uma marca no lugar dela enquanto está no topo). */
const topHomes = new Map<string, Comment>();
/** A grade "Trocar herói" está aberta. */
let heroMenu = false;
/** Lista do Bebê Roshan: com o modo de marcar ligado, tocar num herói marca ou desmarca (não troca nem põe no time). */
let roshMarking = false;
/** Lista do Bebê Roshan: mostrar só os heróis que ainda faltam. */
let roshLeft = false;
/** As opções de idioma estão abertas no menu. */
let langOpen = false;
const foldOpen: Record<string, boolean> = {};
let toastTimer = 0;
let toastAction: (() => void) | undefined;
/** Último pacote do jogo, já traduzido. */
let game: GameInfo | undefined;
/** Partida nova vista, esperando saber o herói para zerar a run dele. */
let pendingReset = false;
/** O que "Olhar a loja" viu por último (nomes de itens, preços, a marca de desconto e a próxima fase), até fechar, trocar de herói ou passar o tempo. */
let eyeNews: EyeCard | undefined;
let eyeTimer = 0;
/** Versão nova: o que o processo principal contou por último, e se a explicação da primeira abertura está na tela. */
let update: UpdateStatus = { step: 'idle', percent: 0, later: false, standing: 'unknown', auto: true };
let updIntro = false;
/** Com o botão do mouse apertado, a tela não é refeita (o clique não se perde). */
let holding = false;
let renderPending = false;
/** Última "chave" de cada parte da tela: parte sem mudança não é refeita. */
const drawn: Record<string, string> = {};

const run = (): HeroRun => currentRun(state);
const hero = (): HeroData => DATA.heroes.heroes[state.hero] as HeroData;
/** A build que o painel segue para o herói atual ("Forte sozinho" ou "Para o time"). */
const build = (): Build => heroBuild(state.hero, state.build) as Build;
/** A lembrança é do herói (de qualquer uma das builds). */
const isSouvenir = (id: string | undefined): id is string => Boolean(id) && allSouvenirs(state.hero).some((s) => s.id === id);
const input = (id: string): HTMLInputElement => $<HTMLInputElement>(id);

/** Ícone do item (nome em inglês do painel), para reconhecer pelo desenho, como na loja do jogo. */
const itemIcon = (name: string, cls = 'ico'): HTMLImageElement | null => icon(itemIconFile(name), cls);
const recipeIcon = (cls = 'ico'): HTMLImageElement | null => icon(DATA.icons.recipe, cls);
/** Ícones de uma lembrança do herói (a linha "pule estas" tem vários). */
const souvenirIcons = (heroId: string, id: string): string[] => DATA.icons.souvenirs[heroId]?.[id] ?? [];
/** O ícone de uma lembrança só; a linha "pule estas" (várias) fica sem, para não parecer uma delas. */
const souvenirIcon = (heroId: string, id: string, cls: string): HTMLImageElement | null => {
  const files = souvenirIcons(heroId, id);
  return files.length === 1 ? icon(files[0], cls) : null;
};

/** O Dota está mandando dados de uma partida do Circo agora (e o preenchimento está ligado). */
function liveNow(): boolean {
  return Boolean(probe?.live && probe.state === 'receiving' && game?.circo && game.phase !== 'menu');
}

/** Herói, ouro e itens do painel vêm do jogo (o herói do jogo é o do painel). */
function liveRun(): boolean {
  return liveNow() && game?.hero !== undefined && game.hero === state.hero;
}

const liveItems = (): boolean => liveRun() && game?.items !== undefined && game.phase !== 'pick';
const liveGold = (): boolean => liveRun() && game?.gold !== undefined;

function commit(): void {
  // Item fixado que ficou pronto sai da fixação.
  settlePins(run());
  api.saveState(state);
  render();
}

/** Refaz uma parte da tela só se o que ela mostra mudou. */
function part(id: string, key: unknown, draw: () => void): void {
  const text = JSON.stringify(key);
  if (drawn[id] === text) return;
  drawn[id] = text;
  draw();
}

/* ------------------------------------------------------------------ telas */

/** Heróis em grupos pelo jeito de liberar ("Grátis" primeiro), cada grupo em ordem alfabética. */
function heroGroups(): { label: string; ids: string[] }[] {
  const groups = new Map<string, string[]>([[FREE_UNLOCK, []]]);
  for (const id of DATA.heroes.order) {
    // O grupo "Grátis" sai do texto em português: traduzido, ele vira "Free", "Gratis"...
    const unlock = DATA.heroes.heroes[id]?.unlock ?? '';
    const label = !unlock || ptText(`heroes.${id}.unlock`, unlock) === FREE_UNLOCK ? FREE_UNLOCK : unlock;
    if (!groups.has(label)) groups.set(label, []);
    groups.get(label)!.push(id);
  }
  const byName = (a: string, b: string): number =>
    byText(DATA.heroes.heroes[a]?.name ?? a, DATA.heroes.heroes[b]?.name ?? b);
  return [...groups].filter(([, ids]) => ids.length).map(([label, ids]) => ({ label, ids: ids.sort(byName) }));
}

/** Nome curto do papel (Chefe, Área, Tanque, Cura). */
const roleShort = (role: string): string => (t.roles as Record<string, string>)[role] ?? DATA.teams.roles[role] ?? role;

/** As marcas de papel de um herói; as que cobrem o que falta no time ficam em dourado. */
function roleMarks(roles: string[], gaps: Set<string>): Child[] {
  return roles.flatMap((role, i) => [i ? ' · ' : null, h('span', { class: gaps.has(role) ? 'gap' : null }, roleShort(role))]);
}

/** Número com uma casa depois da vírgula (taxas de vitória e força do levantamento). */
const fmt1 = (n: number): string => n.toLocaleString(numberLocale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
/** Taxa de vitória em pontos percentuais, com uma casa. */
const winRate = (x: { runs: number; wins: number }): string => fmt1(x.runs ? (x.wins / x.runs) * 100 : 0);

/** O nível Rei Boneco como o jogo escreve na língua dos nomes do jogo. */
const puppetKing = (): string => gameName.term('difficultyPuppetKing', 'Rei Boneco');
const roshanDone = (id: string): boolean => state.roshan.includes(id);

/**
 * Barra da lista do Bebê Roshan (em cima da grade de heróis e da lista da Composição): quantos já foram,
 * o modo de marcar e o filtro "só os que faltam". O jogo não envia o nível da partida: a marca é à mão.
 */
function roshBar(shown: number, short = false): HTMLElement[] {
  const level = puppetKing();
  const parts: (HTMLElement | null)[] = [
    h('span', { class: 'rosh-n', title: t.roshan.help(level) }, t.roshan.count(state.roshan.length, DATA.heroes.order.length)),
    h('button', { type: 'button', class: 'btn ghost', 'data-act': 'rosh-mark', 'aria-pressed': String(roshMarking), title: t.roshan.marking(level) }, t.roshan.mark),
    h('button', { type: 'button', class: 'btn ghost', 'data-act': 'rosh-left', 'aria-pressed': String(roshLeft), title: t.roshan.leftTitle }, short ? t.roshan.leftShort : t.roshan.left),
    roshMarking ? h('p', { class: 'rosh-hint' }, t.roshan.marking(level)) : null,
    roshLeft && shown === 0 ? h('p', { class: 'rosh-hint' }, t.roshan.none) : null,
  ];
  return parts.filter((el): el is HTMLElement => el !== null);
}

function renderPick(): void {
  const compact = ui.mode === 'compact';
  // Com o jogo mandando o herói, trocar à mão não vale: o próximo pacote trocaria de volta.
  const locked = liveRun();
  if (locked) heroMenu = false;
  const d = hero();
  const btn = $('hero-btn');
  btn.replaceChildren(
    h('span', { class: 'hn' }, compact ? d.short : d.name),
    locked
      ? h('span', { class: 'live-tag' }, t.common.fromGame)
      : h('span', { class: 'chev' }, heroMenu ? t.pick.close : t.pick.change),
  );
  btn.setAttribute('aria-expanded', String(heroMenu));
  btn.classList.toggle('open', heroMenu);
  btn.title = locked ? t.pick.heroFromGameTitle(d.name) : t.pick.heroTitle(d.name);
  const grid = $('heroes');
  grid.hidden = !heroMenu;
  grid.classList.toggle('marking', roshMarking);
  const left = (id: string): boolean => !roshLeft || !roshanDone(id);
  const bar = $('rosh-pick');
  bar.hidden = !heroMenu;
  // No modo compacto a barra cabe numa linha com o nome curto do filtro.
  bar.replaceChildren(...roshBar(DATA.heroes.order.filter(left).length, compact));
  // Papéis que o resto do time marcado não cobre (só com o seu herói no time): ficam em dourado na grade.
  const rest = state.team.includes(state.hero) ? state.team.filter((id) => id !== state.hero) : [];
  const gaps = new Set(rest.length ? teamChecks(rest).filter((c) => !c.ok).map((c) => c.role) : []);
  grid.replaceChildren(
    ...heroGroups().flatMap((g) => {
      const ids = g.ids.filter(left);
      if (!ids.length) return [];
      return [
      h('p', { class: 'hg' }, g.label === FREE_UNLOCK ? t.pick.free : t.pick.unlock(g.label)),
      ...ids.map((id) => {
        const hd = DATA.heroes.heroes[id] as HeroData;
        const roles = DATA.teams.heroes[id]?.roles ?? [];
        const done = roshanDone(id);
        return h(
          'button',
          {
            type: 'button',
            class: done ? 'heroc done' : 'heroc',
            'data-act': 'hero',
            'data-id': id,
            'aria-pressed': String(id === state.hero),
            title: [hd.name, ...roles.map((role) => DATA.teams.roles[role] ?? role), done ? t.roshan.done : null].filter(Boolean).join(' · '),
          },
          compact ? hd.short : hd.name,
          roles.length ? h('small', { class: 'rl' }, ...roleMarks(roles, gaps)) : null,
        );
      }),
      ];
    }),
  );
  const b = build();
  $('builds').replaceChildren(
    ...BUILDS.map((kind) =>
      h(
        'button',
        {
          type: 'button',
          class: 'segb',
          'data-act': 'build',
          'data-id': kind,
          'aria-pressed': String(state.build === kind),
          title: kind === 'solo' ? t.build.soloTitle : t.build.teamTitle,
        },
        t.build[kind],
      ),
    ),
  );
  // Embaixo da escolha: o que a "Forte sozinho" muda neste herói, ou do que a do time depende.
  $('build-note').textContent = b.kind === 'team' ? t.build.teamTitle : b.why || t.build.soloMissing;
  const r = run();
  $('stages').replaceChildren(
    ...STAGES.map((s) =>
      h(
        'button',
        {
          type: 'button',
          class: r.stage === s && r.stageSeen ? 'segb seen' : 'segb',
          'data-act': 'stage',
          'data-id': String(s),
          'aria-pressed': String(r.stage === s),
        },
        t.stages[s],
      ),
    ),
  );
  const note = $('stage-note');
  note.hidden = !r.stageSeen;
  note.textContent = t.pick.stageSeen;
}

function renderTabs(): void {
  $('tabs').replaceChildren(
    ...TABS.map((x) =>
      h('button', { type: 'button', class: 'tab', 'data-act': 'tab', 'data-id': x.id, 'aria-current': x.id === tab ? 'page' : null }, t.tabs[x.text]),
    ),
  );
  for (const x of TABS) $(`v-${x.id}`).classList.toggle('on', x.id === tab);
}

/** Próxima habilidade a subir, pelo que o jogo envia (só com dados do jogo chegando). */
function skillTip(): TipOut | undefined {
  if (!liveRun() || !game) return undefined;
  const next = nextSkill(state.hero, game, DATA.skills, DATA.gameNames, state.build);
  if (!next) return undefined;
  return { text: t.tips.nextSkill(gameName.ability(next.key, next.name), next.ult, next.level, next.max), warn: false };
}

/**
 * Sem o jogo enviando dados, o painel não sabe o nível de cada habilidade: mostra a ordem da build numa linha
 * (os nomes como o jogo escreve). Vazio se o herói não tem ordem nos dados.
 */
function skillOrderText(): string {
  const plan = heroSkills(state.hero, state.build);
  if (!plan?.order.length) return '';
  const name = (key: string): string => `**${gameName.ability(key, DATA.gameNames.abilities[key]?.name ?? key)}**`;
  return t.tips.skillOrder(plan.order.map(name).join(' › '), Boolean(plan.ult));
}

/**
 * "O que fazer agora". No modo compacto o resumo é só a habilidade a subir (pelo que o jogo envia ou, sem ele,
 * a ordem da build) e o botão "Olhar a loja"; as dicas abrem com um toque. No completo, a lista inteira.
 */
function renderTips(): void {
  const compact = ui.mode === 'compact';
  const skill = skillTip();
  const tips = evalTips(state.hero, state.build, run(), state.team);
  const line = $('skill-next');
  const lineText = compact ? (skill?.text ?? skillOrderText()) : '';
  line.hidden = !lineText;
  line.className = skill ? 'skill-next live' : 'skill-next';
  line.replaceChildren(...rich(lineText));
  // No completo a habilidade continua sendo a primeira da lista.
  const all: TipOut[] = compact || !skill ? tips : [skill, ...tips];
  const shown = compact && !tipsExpanded ? [] : all;
  const list = $('tips');
  list.hidden = shown.length === 0;
  list.replaceChildren(
    ...shown.map((tip) =>
      h(
        'li',
        { class: tip === skill ? 'skill' : tip.warn ? 'warn' : tip.damage ? `dmg${tip.damage.gap ? ' gap' : ''}` : null },
        tip.mark ? souvenirIcon(state.hero, tip.mark, 'ico tip-ico') : null,
        // Dica de dano: a abertura diz se é o que falta no time ou o papel do próprio herói.
        tip.damage ? h('span', { class: 'lead' }, (tip.damage.gap ? t.tips.gap : t.tips.focus)[tip.damage.role]) : null,
        tip.damage ? ' ' : null,
        ...rich(tip.text),
        tip.mark ? h('button', { type: 'button', class: 'mini', 'data-act': 'mark', 'data-id': tip.mark }, t.tips.gotIt) : null,
      ),
    ),
  );
  const more = $('tips-more');
  more.hidden = !compact || tips.length === 0;
  more.textContent = tipsExpanded ? t.tips.showLess : t.tips.showAll(tips.length);
  more.setAttribute('aria-expanded', String(tipsExpanded));
}

/**
 * Guarda (ou apaga) o que "Olhar a loja" viu; o cartão some sozinho depois de um tempo. Com `stay`, fica até o
 * jogador fechar (a explicação da primeira abertura: a opção vem ligada e ele precisa saber o que ela faz).
 */
function setEye(news: EyeCard | undefined, stay = false): void {
  window.clearTimeout(eyeTimer);
  eyeNews = news;
  if (!news || stay) return;
  eyeTimer = window.setTimeout(
    () => {
      eyeNews = undefined;
      renderGame();
    },
    news.state === 'seen' ? EYE_MS.seen : news.state === 'intro' ? EYE_MS.intro : EYE_MS.note,
  );
}

/**
 * A versão instalada. Embaixo do nome, no alto do painel, vai a linha curta ("0.17.0 · é a mais nova"); na ajuda,
 * a frase inteira, de onde veio a montagem e o botão que abre a página de versões no navegador. "É a mais nova"
 * só aparece com a resposta do GitHub a esta abertura do app; montagem que não é a oficial se declara "de teste".
 */
function renderVer(): void {
  const version = boot.version;
  const mine = boot.official ? version : `${version} ${t.ver.test}`;
  const note = update.standing === 'behind' ? t.ver.hasNewer(update.latest ?? '') : update.standing === 'latest' ? t.ver.isLatest : '';
  const chip = $('ver');
  chip.textContent = note ? `${mine} · ${note}` : mine;
  chip.classList.toggle('new', update.standing === 'behind');
  const line =
    update.standing === 'behind'
      ? t.ver.behind(version, update.latest ?? '')
      : update.standing === 'latest'
        ? t.ver.latest(version, dayText(update.checkedOn ?? ''))
        : update.auto
          ? t.ver.unknown(version)
          : t.ver.off(version);
  const built = dayText(ui.update.builtOn);
  $('ver-box').replaceChildren(
    h('p', null, ...rich(line)),
    h('p', { class: 'mut' }, boot.official ? t.ver.official(version, built) : t.ver.local(version, built)),
    h('button', { type: 'button', class: 'link', 'data-act': 'releases' }, t.ver.open),
  );
}

/**
 * O cartão "Versão nova", no alto de "O que fazer agora", nos dois modos. Na primeira abertura explica que o app
 * passa a perguntar ao GitHub do projeto se saiu versão nova, e como desligar. Com versão nova, oferece
 * "Atualizar agora" e mostra o andamento. O "×" guarda o cartão ("Depois"): o ponto no ícone da bandeja continua.
 */
function renderUpd(): void {
  renderVer();
  const box = $('upd');
  const latest = update.latest ?? '';
  const busy = update.step === 'downloading' || update.step === 'installing';
  const offer = Boolean(update.latest) && (busy || update.step === 'failed' || !update.later);
  box.hidden = !offer && !updIntro;
  if (box.hidden) {
    box.replaceChildren();
    return;
  }
  const close = busy
    ? null
    : h('button', { type: 'button', class: 'eye-x', 'data-act': 'upd-close', 'aria-label': t.update.close, title: offer ? t.update.later : t.update.close }, '×');
  const parts: (HTMLElement | null)[] = [h('div', { class: 'eye-h' }, h('span', null, t.update.title), close)];
  box.className = offer && update.step === 'failed' ? 'eye v-bad' : offer ? 'eye v-save' : 'eye';
  if (offer && update.step === 'downloading') {
    parts.push(h('p', { class: 'eye-v' }, t.update.downloading(latest, update.percent)));
  } else if (offer && update.step === 'installing') {
    parts.push(h('p', { class: 'eye-v' }, t.update.installing(latest)));
  } else if (offer && update.step === 'failed') {
    parts.push(
      h('p', { class: 'eye-i' }, t.update.failed(latest)),
      h('button', { type: 'button', class: 'btn', 'data-act': 'update-now' }, t.update.retry),
      h('button', { type: 'button', class: 'btn ghost', 'data-act': 'releases' }, t.update.open),
    );
  } else if (offer) {
    parts.push(
      h('p', { class: 'eye-i' }, ...rich(t.update.available(latest, boot.version))),
      h('button', { type: 'button', class: 'btn', 'data-act': 'update-now' }, t.update.now),
    );
  }
  // A explicação da primeira abertura fica até ser fechada, mesmo se já houver versão nova para oferecer.
  if (updIntro) parts.push(h('p', { class: offer ? 'eye-p' : 'eye-i' }, ...rich(t.update.intro)));
  box.replaceChildren(...parts.filter((p): p is HTMLElement => p !== null));
}

/**
 * O cartão "Loja", no alto de "O que fazer agora": o que a loja do mercador oferece e o que fazer (comprar,
 * guardar o ouro ou pular). A conta é refeita quando o ouro, a mochila ou a fila mudam.
 */
function renderEye(): void {
  const box = $('eye');
  const news = ui.shopEye ? eyeNews : undefined;
  box.hidden = !news;
  if (!news) {
    box.replaceChildren();
    return;
  }
  const head = h(
    'div',
    { class: 'eye-h' },
    h('span', null, t.eye.title),
    h('button', { type: 'button', class: 'eye-x', 'data-act': 'eye-close', 'aria-label': t.eye.close, title: t.eye.close }, '×'),
  );
  if (news.state === 'intro') {
    const key = ui.shopKey.accelerator;
    box.className = 'eye';
    box.replaceChildren(head, h('p', { class: 'eye-i' }, ...rich(ui.shopKey.ok ? t.eye.intro(key) : t.eye.introNoKey(key))));
    return;
  }
  if (news.state !== 'seen') {
    box.className = news.state === 'looking' ? 'eye' : 'eye v-bad';
    box.replaceChildren(head, h('p', { class: 'eye-v' }, t.eye[news.state]));
    return;
  }
  const r = run();
  const advice = shopAdvice(news.sight, state.hero, state.build, r);
  // Cada nome leva o ícone dele (marca no texto que rich() troca pela imagem).
  const icons: (HTMLElement | null)[] = [];
  const named = (name: string): string => {
    const img = itemIcon(name, 'ico inl');
    return (img ? iconMark(icons.push(img) - 1) : '') + pt(name);
  };
  const pick = advice.pick;
  // O preço lido na loja vale como está; o de tabela (a leitura falhou) é "cerca de".
  const priceOf = (l: ShopLine): string => (l.read ? t.eye.inShop(fmt(l.missing)) : t.eye.approx(fmt(l.missing)));
  // O que o preço da loja já traz: aprimoramento embutido e desconto nas peças.
  const includes = (l: ShopLine): string => {
    const parts = [l.read && l.extra ? t.eye.withExtra(fmt(l.extra)) : '', l.read && l.cut ? t.eye.withCut(fmt(l.cut)) : ''].filter(Boolean);
    return parts.length ? t.eye.includes(t.common.list(parts)) : '';
  };
  let verdict = t.eye.skip;
  if (pick) {
    const goal = pick.use === 'part' && pick.goal ? pt(pick.goal) : '';
    if (advice.verdict === 'buy' && pick.off && pick.saving) {
      const saved = fmt(pick.saving);
      verdict = goal
        ? t.eye.salePart(named(pick.name), goal, pick.off, priceOf(pick), saved)
        : t.eye.sale(named(pick.name), pick.off, priceOf(pick), saved);
    } else if (advice.verdict === 'buy') {
      verdict = goal ? t.eye.buyPart(named(pick.name), goal, priceOf(pick)) : t.eye.buy(named(pick.name), priceOf(pick));
    } else {
      const gap = fmt(Math.max(0, pick.missing - r.gold));
      const short = pick.read ? gap : t.eye.approx(gap);
      verdict = goal ? t.eye.savePart(named(pick.name), goal, short) : t.eye.save(named(pick.name), short);
    }
  }
  const also = advice.also ? t.eye.also(named(advice.also.name), priceOf(advice.also)) : '';
  const tag = (l: ShopLine): { text: string; cls: string } =>
    l.use === 'target' ? { text: l.rank ? t.eye.place(l.rank + 1) : t.eye.current, cls: 't-n' }
    : l.use === 'part' ? { text: t.eye.partOf(pt(l.goal ?? '')), cls: 't-b' }
    : { text: l.use === 'have' ? t.eye.have : t.eye.outside, cls: 't-t' };
  const lines = advice.lines.map((l) => {
    const mark = tag(l);
    const cls = [l === pick ? 'pick' : l.use === 'have' || l.use === 'none' ? 'off' : '', l.column ? 'sub' : ''].filter(Boolean).join(' ');
    return h(
      'li',
      { class: cls || null, 'data-tip': l.name, 'data-tip-foot': includes(l) || null },
      itemIcon(l.name),
      h(
        'span',
        { class: 'eye-b' },
        h('span', { class: 'eye-n' }, pt(l.name)),
        l.deal ? h('span', { class: 'tag t-e' }, t.eye.deal) : null,
        l.off ? h('span', { class: 'tag t-s' }, t.eye.offTag(l.off)) : null,
        l.curse ? h('span', { class: 'tag t-c', title: t.eye.curseWhy }, t.eye.curse(l.curse)) : null,
        h('span', { class: `tag ${mark.cls}` }, mark.text),
      ),
      // O preço: o que a loja escreve ou, com "~", o de tabela. Dourado quando o ouro paga. O de um item que a
      // build não usa e não tem desconto (`dim`) só aparece no modo completo, onde há espaço.
      l.missing > 0
        ? h(
            'span',
            { class: `eye-c${l.affordable ? ' can' : ''}${mark.cls === 't-t' && !l.off ? ' dim' : ''}`, title: l.read ? null : t.eye.listPrice },
            (l.read ? '' : '~') + fmt(l.missing),
          )
        : null,
    );
  });
  const pieces = advice.pieces.names.map((n, i) => `**${pt(n)}**${advice.pieces.costs[i] ? ` (${fmt(advice.pieces.costs[i]!)})` : ''}`);
  // Os aprimoramentos à venda: o desenho e o nome da habilidade, a raridade, a maldição, se a dica da build cita a
  // habilidade (a dica inteira aparece ao parar o mouse) e onde ele vem: numa peça, ou avulso, na vitrine.
  const tip = heroBuild(state.hero, state.build)?.augments ?? null;
  const augments = advice.augments.map((a) =>
    h(
      'li',
      { class: a.wanted ? 'aug pick' : 'aug' },
      a.ability ? abilityIcon(a.ability) : h('span', { class: 'ico sq unk', title: t.eye.augUnknownWhy }, '?'),
      h(
        'span',
        { class: 'eye-b' },
        h('span', { class: 'eye-n', title: a.ability ? null : t.eye.augUnknownWhy }, a.ability ? gameName.augment(a.ability) : t.eye.augUnknown),
        h('span', { class: `tag rar r${a.rarity}` }, gameName.rarity(a.rarity)),
        a.curse ? h('span', { class: 'tag t-c', title: t.eye.curseWhy }, t.eye.curse(1)) : null,
        a.wanted ? h('span', { class: 'tag t-n', title: tip }, t.eye.augWanted) : null,
        a.piece
          ? h('span', { class: 'eye-w', 'data-tip': a.piece }, itemIcon(a.piece, 'ico sm'), pt(a.piece))
          : h('span', { class: 'eye-w', title: t.eye.augLooseWhy }, t.eye.augLoose),
      ),
      a.cost ? h('span', { class: `eye-c${a.cost <= r.gold ? ' can' : ''}` }, fmt(a.cost)) : null,
    ),
  );
  const wanted = advice.augments.filter((a) => a.wanted).length;
  const cursed = advice.cursed.map((n) => `**${pt(n)}**`);
  const extras = pick ? includes(pick) : '';
  // O prefixo evita esbarrar em classes que já existem (.buy é a linha de compra).
  box.className = `eye v-${advice.verdict}`;
  const body: (HTMLElement | null)[] = [
    head,
    h('p', { class: 'eye-v' }, ...rich(verdict, icons)),
    also ? h('p', { class: 'eye-p' }, ...rich(also, icons)) : null,
    extras ? h('p', { class: 'eye-p' }, extras) : null,
    advice.tight ? h('p', { class: 'eye-t' }, t.eye.tight) : null,
    news.covered ? h('p', { class: 'eye-t' }, t.eye.covered) : null,
    h('ul', { class: 'eye-l' }, ...lines),
    pieces.length ? h('p', { class: 'eye-p' }, ...rich(t.eye.pieces(pt(advice.pieces.goal), t.common.list(pieces)))) : null,
    augments.length ? h('p', { class: 'eye-s' }, t.eye.augTitle) : null,
    augments.length ? h('ul', { class: 'eye-l', id: 'eye-aug' }, ...augments) : null,
    // Sem nenhum que a dica peça, uma linha diz isso; com algum, o modo compacto mostra só esses e conta os outros.
    augments.length && !wanted ? h('p', { class: 'eye-p', id: 'eye-aug-none' }, t.eye.augNone(augments.length)) : null,
    wanted && augments.length > wanted ? h('p', { class: 'eye-p eye-m', id: 'eye-aug-more' }, t.eye.augMore(augments.length - wanted)) : null,
    cursed.length ? h('p', { class: 'eye-p', id: 'eye-cursed' }, ...rich(t.eye.augCursed(t.common.list(cursed)))) : null,
    // O aviso do "~" só aparece quando algum preço mostrado é o de tabela.
    advice.lines.some((l) => !l.read && l.missing > 0) ? h('p', { class: 'eye-f' }, t.eye.prices) : null,
  ];
  box.replaceChildren(...body.filter((el) => el !== null));
}

/**
 * O balão de um item (ao passar o mouse): nome, preço da tabela, atributos e o que ele faz, como o jogo escreve
 * na língua do jogador. `data-tip-foot` acrescenta uma linha do painel no fim (o porquê na build, o que o toque faz).
 */
function itemTip(name: string, el: HTMLElement): Node[] | null {
  const info = itemInfo(name);
  const foot = el.dataset.tipFoot;
  if (!info && !foot) return null;
  const cost = DATA.recipes[name]?.cost;
  const title = (line: string): string | undefined => line.match(/^\*\*(.+)\*\*$/)?.[1];
  const parts: (HTMLElement | null)[] = [
    h('div', { class: 'tt-h' }, itemIcon(name), h('span', null, pt(name)), cost ? h('span', { class: 'c' }, fmt(cost)) : null),
    info?.stats.length ? h('ul', { class: 'tt-s' }, ...info.stats.map((line) => h('li', null, line))) : null,
    info?.desc.length
      ? h('div', { class: 'tt-d' }, ...info.desc.map((line) => h('p', { class: title(line) ? 't' : null }, title(line) ?? line)))
      : null,
    foot ? h('p', { class: 'tt-f' }, foot) : null,
  ];
  return parts.filter((part): part is HTMLElement => part !== null);
}

/** Alfinete que fixa o item no topo da fila (ou desfixa). */
function pinButton(name: string, pinned: boolean, act = 'pin'): HTMLElement {
  return h(
    'button',
    {
      type: 'button',
      class: pinned ? 'pin on' : 'pin',
      'data-act': act,
      'data-name': name,
      'aria-pressed': String(pinned),
      'aria-label': t.queue.pin(pt(name)),
      title: pinned ? t.queue.unpin(pt(name)) : t.queue.pin(pt(name)),
    },
    pinIcon(),
  );
}

/** O item está aberto na lista: o da vez abre sozinho (se o jogador não fechou); os outros, com um toque. */
function cardOpen(name: string, first: boolean): boolean {
  return openCards.has(name) || (first && !shutCards.has(name));
}

/** Fecha todos os itens da lista: o da vez volta a abrir sozinho (outro herói, outra build, run nova). */
function resetCards(): void {
  openCards.clear();
  shutCards.clear();
  cardsSeen++;
}

/** Um item da lista: o resumo (falta, barra, alfinete) e, aberto, o porquê e a árvore de peças. */
function itemCard(row: ItemRow, gold: number, open: boolean, first: boolean): HTMLElement {
  const can = gold > 0 && gold >= row.missing;
  const goldPct = row.total > 0 ? Math.min(100 - row.pct, Math.round((Math.min(gold, row.missing) / row.total) * 100)) : 0;
  // Fechado, o item só diz "dá para fechar"; o quanto falta com o seu ouro aparece quando ele abre.
  const hint = can ? t.queue.canClose : gold > 0 && open ? t.queue.goldShort(fmt(row.missing - gold)) : '';
  const pinned = row.pin !== undefined;
  const head = h(
    'button',
    {
      type: 'button',
      class: 'nr-h',
      'data-act': 'near-toggle',
      'data-name': row.name,
      'aria-expanded': String(open),
      // O balão diz o que o item faz; fechado, também o porquê de ele estar na build (aberto, o porquê está à vista).
      'data-tip': row.name,
      'data-tip-foot': open ? null : row.note || null,
    },
    itemIcon(row.name, 'ico big'),
    // Item de fora da build (só está na lista porque foi fixado) não tem número na build.
    h('b', null, row.extra ? pt(row.name) : `${row.index + 1}. ${pt(row.name)}`),
    h(
      'span',
      { class: 'num' },
      [first ? t.queue.current : '', pinned ? t.queue.pinned : '', `${row.pct}%`, t.common.missing(fmt(row.missing))]
        .filter(Boolean)
        .join(' · '),
    ),
    h(
      'span',
      { class: 'pb', 'aria-hidden': 'true' },
      h('i', { style: { width: `${row.pct}%` } }),
      goldPct > 0 ? h('i', { class: 'g', style: { width: `${goldPct}%` } }) : null,
    ),
    hint ? h('span', { class: 'hint' }, hint) : null,
  );
  const card = h(
    'div',
    { class: `nr${can ? ' ok' : ''}${first ? ' cur' : ''}${open ? ' open' : ''}`, 'data-item': row.name },
    head,
    pinButton(row.name, pinned),
  );
  if (open) {
    const note = [row.note, t.items.total(fmt(row.total))].filter(Boolean).join(' ');
    card.append(
      h(
        'div',
        { class: 'nr-b' },
        h('p', { class: 'nr-note' }, note),
        // Peças em dourado só quando o ouro fecha o item inteiro: antes disso, a linha de compra manda guardar.
        h('div', { class: 'itree' }, h('ul', null, ...treeTop(buildTree(row.name, cloneInv(run().inv)), liveItems(), can ? gold : 0))),
      ),
    );
  }
  return card;
}

/**
 * A linha de compra do item da vez: com o ouro que fecha o item inteiro, o que comprar; antes disso, guarde
 * (peça por peça, o jogador perde os descontos da loja no item inteiro).
 */
function renderBuyNow(current: ItemRow | undefined, inv: Inv, gold: number): void {
  const box = $('buynow');
  if (!current) {
    box.hidden = true;
    return;
  }
  const plan = buyNow(current.name, inv, gold);
  // Cada nome leva o ícone dele (marca no texto que rich() troca pela imagem).
  const icons: (HTMLElement | null)[] = [];
  const mark = (img: HTMLElement | null): string => (img ? iconMark(icons.push(img) - 1) : '');
  const label = (e: (typeof plan.buy)[number]): string =>
    mark(e.kind === 'recipe' ? recipeIcon('ico inl') : itemIcon(e.name, 'ico inl')) + shopLabel(e, t);
  const names = t.common.list(plan.buy.map((e) => `**${label(e)}**`));
  const item = mark(itemIcon(current.name, 'ico inl')) + pt(current.name);
  const text = plan.closes
    ? t.queue.closes(item, names, fmt(plan.spend))
    : t.queue.save(item, fmt(Math.max(0, current.missing - gold)));
  box.hidden = false;
  box.classList.toggle('ok', plan.closes);
  box.replaceChildren(...rich(text, icons));
}

/**
 * Itens da build, numa lista só: os que estão com todas as peças, o da vez aberto com a árvore de peças, os
 * seguintes na ordem (os fixados primeiro) e, no fim, os prontos numa linha.
 */
function renderNear(rows: ItemRow[]): void {
  const r = run();
  const fromGame = liveItems();
  const out: HTMLElement[] = [];
  for (const row of rows) {
    if (row.done && !hasItem(r.inv, row.name)) {
      out.push(
        h(
          'div',
          { class: 'ready' },
          h('span', { 'data-tip': row.name }, itemIcon(row.name, 'ico inl'), ...rich(fromGame ? t.queue.allPiecesShop(pt(row.name)) : t.queue.allPieces(pt(row.name)))),
          fromGame ? null : h('button', { type: 'button', class: 'mini', 'data-act': 'add', 'data-name': row.name }, t.queue.built),
        ),
      );
    }
  }
  const { done, queue } = buildQueue(rows);
  // O fechado à mão volta a abrir sozinho quando deixa de ser o da vez e volta a ser.
  for (const name of [...shutCards]) if (queue[0]?.name !== name) shutCards.delete(name);
  queue.forEach((row, i) => out.push(itemCard(row, r.gold, cardOpen(row.name, i === 0), i === 0)));
  const build = rows.filter((row) => !row.extra);
  const ready = done.filter((row) => hasItem(r.inv, row.name));
  if (ready.length) {
    out.push(
      h(
        'div',
        { class: 'qdone' },
        h('span', { class: 'qd-h' }, t.queue.ready(ready.length, build.length)),
        ...ready.map((row) => h('span', { class: 'qd', 'data-tip': row.name }, '✓ ', itemIcon(row.name, 'ico sm'), pt(row.name))),
      ),
    );
  }
  if (queue.length === 0 && out.length === 0) out.push(h('p', { class: 'empty' }, t.queue.allDone));
  else if (queue.length === 0) out.push(h('p', { class: 'empty' }, t.queue.empty));
  renderBuyNow(queue[0], r.inv, r.gold);
  $('near').replaceChildren(...out);
  $('tree-count').textContent = `${build.filter((row) => row.done).length}/${build.length}`;
}

function renderBag(): void {
  const inv = run().inv;
  const fromGame = liveItems();
  const names = Object.keys(inv)
    .filter((k) => (inv[k] ?? 0) > 0)
    .sort((a, b) => byText(pt(a), pt(b)));
  $('bag-live').hidden = !fromGame;
  $('bag').replaceChildren(
    ...(names.length
      ? names.map((k) => {
          const qty = inv[k] ?? 0;
          const label = pt(k) + (qty > 1 ? ` ×${qty}` : '');
          if (fromGame) return h('span', { class: 'chip own', 'data-tip': k }, itemIcon(k), label);
          return h(
            'button',
            { type: 'button', class: 'chip own', 'data-act': 'del', 'data-name': k, 'data-tip': k, 'aria-label': t.bag.remove(pt(k)) },
            itemIcon(k),
            label,
            h('span', { class: 'c' }, '✕'),
          );
        })
      : [
          h('p', { class: 'empty' }, fromGame ? t.bag.emptyFromGame : t.bag.empty),
        ]),
  );
}

function renderHits(): void {
  const r = run();
  const fromGame = liveItems();
  const pins = r.pins ?? [];
  const rows = search(query, state.hero, state.build, r, 6, t).map((hit, i) => {
    const main = (status: string): HTMLElement =>
      h(
        'button',
        {
          type: 'button',
          class: i === 0 ? 'hit first' : 'hit',
          'data-act': 'hit',
          'data-kind': hit.kind,
          'data-key': hit.key,
          'data-tip': hit.kind === 'item' ? hit.key : null,
        },
        hit.kind === 'item' ? itemIcon(hit.key, 'ico hit-ico') : souvenirIcon(state.hero, hit.key, 'ico hit-ico sq'),
        h('b', null, hit.label),
        h('small', null, hit.sub),
        h('span', { class: 'hs' }, status),
      );
    if (hit.kind !== 'item') return main(hit.owned ? t.search.unmark : t.search.mark);
    const qty = r.inv[hit.key] ?? 0;
    const pinned = pins.includes(hit.key);
    // Com os itens vindo do jogo, a mochila vem do jogo: tocar no item fixa ele no topo da fila.
    if (fromGame) return main(qty > 0 ? t.items.have : pinned ? t.search.pinned : t.search.pin);
    // À mão: tocar adiciona à mochila; o alfinete ao lado fixa.
    return h('div', { class: 'hitw' }, main(qty > 0 ? t.search.haveMore(qty) : t.search.add), pinButton(hit.key, pinned, 'hit-pin'));
  });
  $('hits').replaceChildren(...(rows.length || !query.trim() ? rows : [h('p', { class: 'empty' }, t.search.nothing)]));
}

function renderSouvenirs(): void {
  const r = run();
  const d = build();
  const inBuild = new Set(d.souvenirs.map((s) => s.id));
  // Marcada numa build e ausente da outra: continua à vista (ocupa espaço e dá para desmarcar).
  const other = allSouvenirs(state.hero).filter((s) => r.have[s.id] && !inBuild.has(s.id));
  $('souv').replaceChildren(
    ...d.souvenirs.map((s) => {
      const on = Boolean(r.have[s.id]);
      const files = souvenirIcons(state.hero, s.id);
      // Uma lembrança: ícone ao lado do nome (o texto contorna). A linha "pule estas": os ícones de todas embaixo do nome.
      const one = files.length === 1 ? icon(files[0], 'ico souv-ico') : null;
      const many = files.length > 1 ? h('span', { class: 'souv-row' }, ...files.map((f) => icon(f, 'ico sq'))) : null;
      return h(
        'div',
        { class: `it${on ? ' have' : ''}${s.tag === 'e' ? ' bad' : ''}` },
        h(
          'button',
          { type: 'button', class: 'ck', 'data-act': 'souv', 'data-id': s.id, 'aria-pressed': String(on), 'aria-label': t.souvenirs.mark(s.name) },
          on ? '✓' : '',
        ),
        h('div', null, one, h('b', null, s.name), many, h('small', null, s.note)),
        h('span', { class: `tag t-${s.tag}` }, DATA.heroes.tags[s.tag]),
      );
    }),
  );
  $('extra').replaceChildren(
    ...other.map((s) =>
      h(
        'div',
        { class: 'it have' },
        h('button', { type: 'button', class: 'ck', 'data-act': 'souv', 'data-id': s.id, 'aria-pressed': 'true', 'aria-label': t.souvenirs.remove(s.name) }, '✓'),
        h('div', null, souvenirIcon(state.hero, s.id, 'ico souv-ico'), h('b', null, s.name), h('small', null, t.souvenirs.otherBuild)),
        h('span', { class: `tag t-${s.tag}` }, DATA.heroes.tags[s.tag]),
      ),
    ),
    ...r.extra.map((name, i) =>
      h(
        'div',
        { class: 'it have' },
        h('button', { type: 'button', class: 'ck', 'data-act': 'del-extra', 'data-i': String(i), 'aria-label': t.souvenirs.remove(name) }, '✓'),
        h('div', null, h('b', null, name), h('small', null, t.souvenirs.byYou)),
        h('span', { class: 'tag t-t' }, t.souvenirs.extraTag),
      ),
    ),
  );
  const marked = allSouvenirs(state.hero).filter((s) => r.have[s.id]).length + r.extra.length;
  $('souv-count').textContent = marked ? t.souvenirs.marked(marked) : '';
}

/**
 * O topo da árvore de um item. Com os itens vindo do jogo, a árvore começa pelas peças (o item já está no
 * título); à mão, o próprio item vem primeiro, para marcar que você já tem ele inteiro.
 */
function treeTop(n: TreeNode, fromGame: boolean, gold: number): HTMLElement[] {
  if (!fromGame || !n.children || n.owned) return [treeNode(n, fromGame, gold)];
  const top = treeNode(n, fromGame, gold).querySelector(':scope > ul');
  return top ? [...top.children].filter((el): el is HTMLElement => el instanceof HTMLElement) : [];
}

/**
 * Uma peça da árvore. Com o ouro que fecha o item inteiro (`gold` vem 0 se não fecha), as peças soltas e as
 * receitas que faltam ficam em dourado. Com os itens vindo do jogo, a
 * árvore só mostra; à mão, tocar numa peça marca ou desmarca que você tem.
 */
function treeNode(n: TreeNode, fromGame: boolean, gold: number): HTMLElement {
  const affordable = (cost: number): boolean => gold > 0 && cost <= gold;
  const leafCan = !n.owned && !n.children && affordable(n.cost);
  const recipe = (): HTMLElement | null =>
    n.recipe
      ? h('li', { class: affordable(n.recipe) ? 'rc can' : 'rc' }, recipeIcon('ico sm'), t.items.recipe(fmt(n.recipe)))
      : null;
  const cls = n.owned ? 'nd on' : leafCan ? 'nd can' : 'nd';
  const parts = [h('span', { class: 'b' }, n.owned ? '✓' : ''), itemIcon(n.name), pt(n.name), h('span', { class: 'c' }, n.owned ? t.items.have : fmt(n.cost))];
  let row: HTMLElement;
  if (fromGame) row = h('span', { class: cls, 'data-tip': n.name }, ...parts);
  else {
    // À mão, o balão do item termina com o que o toque faz (no lugar do aviso do Windows, que cobriria o balão).
    const foot = n.owned ? null : t.queue.pieceTitle;
    row = h(
      'button',
      { type: 'button', class: cls, 'data-act': n.owned ? 'del' : 'add', 'data-name': n.name, 'data-tip': n.name, 'data-tip-foot': foot },
      ...parts,
    );
  }
  if (n.owned || !n.children) return h('li', null, row);
  return h('li', null, row, h('ul', null, ...n.children.map((c) => treeNode(c, fromGame, gold)), recipe()));
}

function renderInfo(): void {
  const d = build();
  const who = hero();
  $('run-title').textContent = t.run.title(who.name);
  $('rating').textContent = who.rating;
  // Parceiros e números do herói: do levantamento de partidas públicas (data/survey.json), todos os níveis juntos.
  const survey = DATA.survey;
  const partners = (survey.partners[state.hero] ?? []).map((p) => t.run.partner(DATA.teams.heroes[p.id]?.name ?? p.id, winRate(p)));
  const with_ = $('partners');
  with_.hidden = partners.length === 0;
  with_.textContent = partners.length ? t.run.partners(t.common.list(partners)) : '';
  const mine = survey.heroes[state.hero];
  const numbers = $('survey');
  numbers.hidden = !mine;
  numbers.textContent = mine
    ? t.run.survey({
        runs: fmt(mine.runs),
        from: shortDay(survey.from),
        to: shortDay(survey.to),
        rate: winRate(mine),
        points: fmt1(Math.abs(mine.strength)),
        up: mine.strength >= 0,
        rank: surveyRank(state.hero),
        total: Object.keys(survey.heroes).length,
      })
    : '';
  // Marca do Bebê Roshan do herói atual: um toque depois de vencer (vale também com o herói vindo do jogo).
  const done = roshanDone(state.hero);
  const me = $('rosh-me');
  me.textContent = done ? t.roshan.meDone(who.short) : t.roshan.me(who.short);
  me.title = t.roshan.meTitle(who.name, puppetKing());
  me.setAttribute('aria-pressed', String(done));
  $('skills').replaceChildren(...d.skills.map((s) => h('li', null, s)));
  $('skill-note').textContent = d.skillNote;
  $('exch').replaceChildren(...d.exchange.map((x, i) => h('span', null, `${t.common.ordinal(i + 1)} ${exchangeRow(x)}`)));
  $('aug').textContent = d.augments;
}

function renderRun(): void {
  const r = run();
  const rows = queueRows(state.hero, state.build, r);
  const items = liveItems();
  const skill = skillTip()?.text;
  part('eye', [ui.shopEye ? eyeNews : null, state.hero, state.build, r.inv, r.gold, r.pins, langKey], renderEye);
  part('tips', [state.hero, state.build, r.have, r.extra, r.inv, r.stage, tipsExpanded, ui.mode, skill, state.team], renderTips);
  part('near', [state.hero, state.build, r.inv, r.gold, r.pins, cardsSeen, items], () => renderNear(rows));
  part('bag', [r.inv, items], renderBag);
  part('hits', [query, state.hero, state.build, r.inv, r.have, r.pins, items], renderHits);
  part('souv', [state.hero, state.build, r.have, r.extra], renderSouvenirs);
  part('info', [state.hero, state.build, state.roshan], renderInfo);
  const gold = input('gold');
  const fromGame = liveGold();
  gold.readOnly = fromGame;
  gold.classList.toggle('live', fromGame);
  gold.title = fromGame ? t.queue.goldFromGame : '';
  $('gold-live').hidden = !fromGame;
  if (document.activeElement !== gold || fromGame) gold.value = r.gold ? String(r.gold) : '';
  $('q').setAttribute('placeholder', t.search.placeholder);
  // A lista pode ter sido refeita debaixo do mouse: o balão acompanha o item ou some.
  refreshTip();
}

function renderTeam(): void {
  const heroes = DATA.teams.heroes;
  const full = state.team.every((id) => id !== 'none');
  $('slots').replaceChildren(
    ...state.team.map((id, i) => {
      const d = heroes[id];
      if (!d) return h('div', { class: 'slot empty' }, t.team.slot(i + 1));
      return h(
        'button',
        { type: 'button', class: 'slot', 'data-act': 'team-remove', 'data-i': String(i), 'aria-label': t.team.remove(d.name) },
        h('b', null, d.name),
        h('small', null, d.roles.map((role) => DATA.teams.roles[role] ?? role).join(' · ') || '—'),
        h('span', { class: 'x', 'aria-hidden': 'true' }, '✕'),
      );
    }),
  );
  // "Só os que faltam" esconde os já marcados no Bebê Roshan (quem está no time continua à vista).
  const pool = Object.entries(heroes)
    .filter(([id]) => !roshLeft || !roshanDone(id) || state.team.includes(id))
    .sort(([, a], [, b]) => byText(a.name, b.name));
  $('rosh-pool').replaceChildren(...roshBar(pool.length));
  $('pool').classList.toggle('marking', roshMarking);
  $('pool').replaceChildren(
    ...pool.map(([id, d]) => {
      const on = state.team.includes(id);
      const done = roshanDone(id);
      return h(
        'button',
        {
          type: 'button',
          class: done ? 'poolb done' : 'poolb',
          'data-act': 'team-toggle',
          'data-id': id,
          'aria-pressed': String(on),
          disabled: !on && full && !roshMarking,
          title: done ? t.roshan.done : null,
        },
        d.name,
      );
    }),
  );
  $('team-hint').hidden = !full;
  // Time fechado sem matador de chefe: a run costuma perder no Cogliacci (vale propor recomeçar).
  $('team-noboss').hidden = !(full && teamChecks(state.team).some((c) => c.role === 'boss' && !c.ok));
  // O seu herói no time: só assim as dicas de dano sabem o que falta nesta partida.
  const me = heroes[state.hero]?.name ?? hero().name;
  const meIn = state.team.includes(state.hero);
  const meParts: (HTMLElement | null)[] = [
    h('p', { class: meIn ? 'mut' : 'warn' }, meIn ? t.team.meIn : t.team.meMissing(me)),
    !meIn && !full && heroes[state.hero] ? h('button', { type: 'button', class: 'btn', 'data-act': 'team-me' }, t.team.addMe(me)) : null,
    heroes[state.hero] ? h('button', { type: 'button', class: 'btn ghost', 'data-act': 'team-clear' }, t.team.clear(me)) : null,
  ];
  $('team-me').replaceChildren(...meParts.filter((el): el is HTMLElement => el !== null));
  $('checks').replaceChildren(
    ...teamChecks(state.team).map((c) => {
      const covers = c.ok ? [] : teamCovers(state.team, c.role);
      return h(
        'div',
        { class: c.ok ? 'cbox ok' : 'cbox no' },
        h('strong', null, `${c.count} / ${c.min}`),
        c.label,
        covers.length
          ? h(
              'div',
              { class: 'covers' },
              h('small', null, t.team.covers),
              ...covers.map((id) =>
                h(
                  'button',
                  { type: 'button', class: 'poolb', 'data-act': 'team-toggle', 'data-id': id, disabled: full, title: t.team.add(heroes[id]!.name) },
                  heroes[id]!.name,
                ),
              ),
            )
          : null,
      );
    }),
  );
  // Os times que mais venceram no levantamento (nomes e números montados na hora: nada para traduzir).
  const survey = DATA.survey;
  $('team-survey').textContent = t.team.survey({
    runs: fmt(survey.runs),
    from: shortDay(survey.from),
    to: shortDay(survey.to),
    source: survey.source.name,
    level: puppetKing(),
  });
  $('presets').replaceChildren(
    ...survey.teams.map((p, i) =>
      h(
        'div',
        { class: 'pre' },
        h(
          'div',
          null,
          h('b', null, p.heroes.map((id) => heroes[id]?.name ?? id).join(' + ')),
          h('div', { class: 'mut' }, t.team.presetNote(winRate(p), fmt(p.runs))),
        ),
        h('div', { class: 'bar2', 'aria-hidden': 'true' }, h('i', { style: { width: `${p.runs ? (p.wins / p.runs) * 100 : 0}%` } })),
        h('button', { type: 'button', class: 'btn ghost', 'data-act': 'preset', 'data-i': String(i) }, t.team.use),
      ),
    ),
  );
}

/** Texto do jogo (a árvore vem dos arquivos do jogo) na língua dos nomes do jogo. */
const gt = (t: GameText): string => gameText(t);

/** Linha da árvore pelo nome em português (como em heroes.json, `exchange`), na língua dos nomes do jogo. */
function exchangeRow(ptName: string): string {
  const row = DATA.tree.rows.find((r) => r.names['pt-BR'] === ptName);
  return row ? gt(row.names) : ptName;
}

function renderPerks(): void {
  const points = state.points;
  const cogs = perkCost(points);
  $('pts-cogs').textContent = fmt(cogs);
  const field = input('pts');
  if (document.activeElement !== field) field.value = points ? String(points) : '';
  input('pts-range').value = String(points);

  const heroId = state.hero;
  const hero = DATA.heroes.heroes[heroId];
  const mine = heroTreeRows(heroId, state.build);
  const plan = treePlan(heroId, state.build, points);
  const rowName = (id: string): string => gt(DATA.tree.rows.find((r) => r.id === id)?.names ?? ({} as GameText));
  $('tree-hero').replaceChildren(
    ...rich(t.perks.suggestion(`${hero?.name ?? heroId} (${t.build[state.build]})`, mine.map((id, i) => `${t.common.ordinal(i + 1)} ${rowName(id)}`).join(', '))),
  );

  $('tree').replaceChildren(
    ...DATA.tree.rows.map((row) => {
      const taken = plan.counts[row.id] ?? 0;
      const spent = row.nodes.slice(0, taken).reduce((sum, n) => sum + n.cost, 0);
      const rank = mine.indexOf(row.id);
      return h(
        'div',
        { class: taken ? 'tr' : 'tr off', role: 'listitem', 'data-row': row.id, 'data-count': String(taken) },
        h('span', { class: 'tn' }, gt(row.names), rank >= 0 ? h('i', { class: 'rk' }, t.common.ordinal(rank + 1)) : null),
        h(
          'span',
          { class: 'tc' },
          ...row.nodes.map((n, i) => {
            const goal = plan.next && plan.next.step.row === row.id && plan.next.step.index === i;
            const cls = ['nd', i < taken ? 'on' : '', n.cost >= 3 ? 'key' : '', goal ? 'goal' : ''].filter(Boolean).join(' ');
            return h('i', { class: cls, title: `${gt(n.names)}: ${gt(n.desc)} (${t.perks.points(n.cost)})` }, String(n.cost));
          }),
        ),
        h('span', { class: 'ts' }, `${taken}/${row.nodes.length}`, h('small', null, ` · ${t.perks.spent(spent)}`)),
      );
    }),
  );

  const left = points - plan.used;
  const lines: Child[] = [];
  if (plan.next) {
    const row = DATA.tree.rows.find((r) => r.id === plan.next!.step.row)!;
    const node = row.nodes[plan.next.step.index]!;
    const more = plan.next.points - points;
    lines.push(
      h('b', null, t.perks.nextGoal),
      `${gt(node.names)} (${gt(row.names)} ${plan.next.step.index + 1}): ${gt(node.desc)} `,
      h('span', { class: 'qd' }, t.perks.goalAt(plan.next.points, more, fmt(perkCost(plan.next.points) - cogs))),
    );
  } else if (points >= maxPerkPoints()) {
    lines.push(...rich(t.perks.maxed));
  } else lines.push(t.perks.onlySmall);
  if (left > 0) lines.push(h('div', { class: 'mut' }, t.perks.left(left)));
  $('tree-next').replaceChildren(h('div', null, ...lines));

  $('steps').replaceChildren(
    ...DATA.perks.steps.map((s) => {
      const cost = perkCost(s.points);
      const pct = cost > 0 ? Math.min(100, (cogs / cost) * 100) : 100;
      return h(
        'div',
        { class: points >= s.points ? 'st done' : 'st' },
        h('div', null, h('b', null, s.title), ` · ${t.perks.points(s.points)}`, h('div', { class: 'mut' }, s.note)),
        h('b', null, t.perks.cogs(fmt(cost))),
        h('div', { class: 'bar2', 'aria-hidden': 'true' }, h('i', { style: { width: `${pct}%` } })),
      );
    }),
  );
}

/** Partes que não mudam com o estado. */
function renderStatic(): void {
  $('team-rule').textContent = DATA.teams.rule;
  $('team-note').textContent = DATA.teams.note;
  $('team-solo').textContent = DATA.teams.soloPick;
  $('team-noboss').textContent = DATA.teams.noBoss;
  $('perk-note').textContent = DATA.perks.note;
  $('tree-note').textContent = DATA.perks.plan.note;
  $('tree-src').textContent = t.perks.sources(DATA.perks.plan.sources);
  input('pts-range').max = String(maxPerkPoints());
  $('boss-intro').textContent = DATA.bosses.intro;
  const card = (b: { name: string; when: string; tips: string[] }, final: boolean): HTMLElement =>
    h(
      'div',
      { class: final ? 'bc final' : 'bc' },
      h('h3', null, b.name),
      h('div', { class: 'w' }, b.when),
      h('ul', null, ...b.tips.map((tip) => h('li', null, tip))),
    );
  $('boss').replaceChildren(...DATA.bosses.bosses.map((b) => card(b, false)), card(DATA.bosses.final, true));
  $('guide').replaceChildren(
    ...DATA.bosses.guide.map((g) => h('div', { class: 'bc' }, h('h3', null, g.title), h('ul', null, ...g.tips.map((tip) => h('li', null, tip))))),
  );

  const meta = DATA.meta;
  $('foot').replaceChildren(
    t.foot.sources,
    ...meta.sources.flatMap((s, i) => [
      h('button', { type: 'button', class: 'link', 'data-act': 'source', 'data-i': String(i), title: t.foot.open(s.url) }, s.name),
      ' · ',
    ]),
    t.foot.tail(meta.otherSources.join(' · '), meta.dataDate, boot.version),
  );

  renderKeys();

  // O aviso aparece uma vez, na abertura (init); aqui só o texto acompanha o idioma.
  if (boot.stateRecovered !== 'ok') $('notice').textContent = t.notice[boot.stateRecovered];
}

/** Atalhos na ajuda. A lista muda sem trocar de idioma: o de "Olhar a loja" só existe com a opção ligada. */
function renderKeys(): void {
  part('keys', [ui.shortcuts, langKey], () =>
    $('keys').replaceChildren(
      ...ui.shortcuts.map((s) =>
        h('li', null, h('kbd', null, s.accelerator), h('span', { class: s.ok ? null : 'bad' }, s.ok ? s.label : t.help.keyBusy(s.label))),
      ),
    ),
  );
}

/** Texto de uma chave do dicionário ("menu.opacity"). Chave que não existe fica vazia. */
function textAt(key: string): string {
  let v: unknown = t;
  for (const k of key.split('.')) v = typeof v === 'object' && v !== null ? (v as Record<string, unknown>)[k] : undefined;
  return typeof v === 'string' ? v : '';
}

/** Textos fixos da página (atributos data-t, data-t-aria, data-t-title e data-t-ph do index.html). */
function fillPage(): void {
  for (const el of document.querySelectorAll<HTMLElement>('[data-t]')) el.replaceChildren(...rich(textAt(el.dataset.t ?? '')));
  for (const el of document.querySelectorAll<HTMLElement>('[data-t-aria]')) el.setAttribute('aria-label', textAt(el.dataset.tAria ?? ''));
  for (const el of document.querySelectorAll<HTMLElement>('[data-t-title]')) el.title = textAt(el.dataset.tTitle ?? '');
  for (const el of document.querySelectorAll<HTMLInputElement>('[data-t-ph]')) el.placeholder = textAt(el.dataset.tPh ?? '');
}

/** Usa o idioma que veio do processo principal. Devolve se mudou (aí a tela toda é refeita). */
function applyLang(): boolean {
  const key = `${ui.uiLang} ${ui.nameLang}`;
  if (key === langKey) return false;
  langKey = key;
  t = uiText(ui.uiLang);
  locale = ui.nameLang;
  numberLocale = ui.uiLang === 'es' ? 'es-ES' : ui.nameLang;
  applyDataLang(ui.uiLang, ui.nameLang);
  document.documentElement.lang = ui.uiLang;
  fillPage();
  return true;
}

/** Idioma no menu: a linha mostra a escolha; aberta, o automático e cada língua escrita nela mesma. */
function renderLangMenu(): void {
  const cur = $('lang-cur');
  cur.textContent = ui.lang === 'auto' ? t.menu.languageAuto : LANG_NAMES[ui.lang];
  if (ui.lang === 'auto') cur.removeAttribute('lang');
  else cur.setAttribute('lang', ui.lang);
  $('mi-lang').setAttribute('aria-expanded', String(langOpen));
  $('lang-opts').hidden = !langOpen;
  const choices: { id: LangChoice; label: string; lang?: Lang }[] = [
    { id: 'auto', label: t.menu.languageAuto },
    ...LANGS.map((l) => ({ id: l, label: LANG_NAMES[l], lang: l })),
  ];
  $('lang-opts').replaceChildren(
    ...choices.map((c) =>
      h('button', { type: 'button', class: 'lo', 'data-act': 'lang', 'data-id': c.id, 'aria-pressed': String(ui.lang === c.id), lang: c.lang }, c.label),
    ),
  );
}

/** Refaz a tela inteira (depois de uma ação do jogador). */
function render(): void {
  for (const id of Object.keys(drawn)) delete drawn[id];
  renderPick();
  renderTabs();
  renderRun();
  renderTeam();
  renderPerks();
  renderLive();
}

/**
 * Atualiza a tela com um pacote novo do jogo: só as partes que mudaram, e nunca com o
 * botão do mouse apertado (um botão trocado no meio do clique perde o clique).
 */
function renderGame(): void {
  if (holding) {
    renderPending = true;
    return;
  }
  const r = run();
  part('pick', [state.hero, state.build, r.stage, r.stageSeen, liveRun(), ui.mode, heroMenu, state.roshan, roshMarking, roshLeft], renderPick);
  renderRun();
  renderLive();
}

/**
 * Modo compacto: herói, atos e busca saem da rolagem e ficam presos no topo. No completo, cada parte volta ao
 * lugar dela (a marca deixada no lugar guarda onde).
 */
function placeTop(): void {
  const top = $('top');
  const fixed = ui.mode === 'compact';
  if (fixed === top.childElementCount > 0) return;
  for (const id of TOP_PARTS) {
    const el = $(id);
    if (fixed) {
      const home = document.createComment(id);
      topHomes.set(id, home);
      el.replaceWith(home);
      top.append(el);
    } else {
      topHomes.get(id)?.replaceWith(el);
      topHomes.delete(id);
    }
  }
}

/** Aplica modo, opacidade e avisos vindos do processo principal. */
function applyUi(): void {
  const app = $('app');
  app.dataset.mode = ui.mode;
  placeTop();
  // A tela mudou de desenho ou parou de receber o mouse (clique atravessa): o balão de item não fica para trás.
  hideTip();
  app.style.setProperty('--a', String(ui.opacity));
  app.style.setProperty('--bar-a', String(Math.max(ui.opacity, 0.6)));
  app.classList.toggle('low', ui.opacity < 0.75);
  app.classList.toggle('through-on', ui.clickThrough);
  $('through').hidden = !ui.clickThrough;
  if (ui.clickThrough) setMenu(false);

  const pctText = `${Math.round(ui.opacity * 100)}%`;
  $('opacity-out').textContent = pctText;
  if (!sliding) input('opacity').value = String(Math.round(ui.opacity * 100));
  $('mi-focus').setAttribute('aria-checked', String(ui.keepGameFocus));
  // "Olhar a loja": a linha do menu diz o que a opção faz; o botão só existe com ela ligada.
  const key = ui.shopKey.accelerator;
  $('mi-eye').setAttribute('aria-checked', String(ui.shopEye));
  $('eye-line').textContent = !ui.shopEye ? t.eye.off : ui.shopKey.ok ? t.eye.on(key) : t.eye.onNoKey;
  $('mi-eye').title = t.eye.about;
  $('eye-look').hidden = !ui.shopEye;
  $('eye-look').title = t.eye.lookTitle(key);
  renderKeys();
  $('help').hidden = !(helpOpen || !ui.tipSeen);

  const full = ui.mode === 'full';
  for (const id of FOLDS) $<HTMLDetailsElement>(id).open = full || Boolean(foldOpen[id]);
  $('b-mode').title = full ? t.bar.toCompact : t.bar.toFull;
  renderLangMenu();

  // Aviso de versão nova pela idade (rodapé do modo completo): vale enquanto o app não tem resposta do GitHub.
  const aged = ui.update;
  $('update').hidden = !aged?.due;
  if (aged?.due) $('update-text').textContent = t.update.text(boot.version, dayText(aged.builtOn));
  renderUpd();
}

/** Um dia "AAAA-MM-DD" escrito na língua da tela (em russo, com números: o "г." da data longa brigaria com o ponto). */
function dayText(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  if (!y || !m || !d) return day;
  const style: Intl.DateTimeFormatOptions =
    ui.uiLang === 'ru' ? { day: '2-digit', month: '2-digit', year: 'numeric' } : { day: 'numeric', month: 'long', year: 'numeric' };
  const locale = ui.uiLang === 'en' ? 'en-GB' : ui.uiLang;
  return new Intl.DateTimeFormat(locale, { ...style, timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, d)));
}

/** Um dia "AAAA-MM-DD" curto, sem o ano: "22/12" (em russo, "22.12"); em inglês, "22 Dec", que não se lê ao contrário. */
function shortDay(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  if (!y || !m || !d) return day;
  const style: Intl.DateTimeFormatOptions = ui.uiLang === 'en' ? { day: 'numeric', month: 'short' } : { day: '2-digit', month: '2-digit' };
  const locale = ui.uiLang === 'en' ? 'en-GB' : ui.uiLang;
  return new Intl.DateTimeFormat(locale, { ...style, timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, d)));
}

type Tone = '' | 'live' | 'bad';

/** Problema na escuta (vale para as duas opções). */
function receiverProblem(p: ProbeStatus): string | undefined {
  if (p.state === 'missing') return t.live.missing;
  if (p.state === 'busy') return t.live.busy;
  if (p.state === 'error') return t.live.error;
  if (p.packets === 0 && p.refused > 0) return t.live.refused(fmt(p.refused));
  return undefined;
}

/** Linha do menu de "Preencher sozinho". */
function liveLine(p: ProbeStatus): string {
  if (!p.live) return t.live.off;
  const problem = receiverProblem(p);
  if (problem) return problem;
  if (p.state === 'receiving') return t.live.receiving;
  return t.live.on;
}

/** Linha do menu de "Gravar o que o jogo envia". */
function recordLine(p: ProbeStatus): string {
  if (!p.on) return t.live.recordOff;
  const problem = receiverProblem(p);
  if (problem) return problem;
  const n = t.live.packets(p.packets, fmt(p.packets));
  const saved = t.live.saved(p.saved, fmt(p.saved));
  const full = p.full ? t.live.full : '';
  if (p.state === 'receiving') return t.live.recording(n, saved, full);
  return t.live.recordOn(saved, full);
}

/** Faixa do topo do painel: o que está vindo do jogo agora. Vazia quando não há nada a dizer. */
function stripText(p: ProbeStatus): { text: string; tone: Tone } {
  if (!p.live && !p.on) return { text: '', tone: '' };
  const recording = p.on ? t.live.recordingTag : '';
  const problem = receiverProblem(p);
  if (problem) {
    // Sem a integração instalada, o preenchimento (ligado por padrão) fica quieto.
    if (p.state === 'missing' && !p.on) return { text: '', tone: '' };
    return { text: problem, tone: 'bad' };
  }
  if (p.state === 'receiving') {
    if (!p.live) return { text: t.live.onlyRecording(fmt(p.packets)), tone: 'live' };
    if (!game || game.phase === 'menu') return { text: `${t.live.menu}${recording}`, tone: '' };
    if (!game.circo) return { text: `${t.live.notCirco}${recording}`, tone: '' };
    if (game.heroName && !game.hero) return { text: `${t.live.unknownHero(game.heroName)}${recording}`, tone: 'bad' };
    if (!game.heroName) return { text: `${t.live.waitingPick}${recording}`, tone: 'live' };
    return { text: `${t.live.fromGame(hero().short)}${recording}`, tone: 'live' };
  }
  if (p.packets > 0) return { text: `${t.live.stopped}${recording}`, tone: '' };
  return p.on ? { text: t.live.recordWaiting, tone: '' } : { text: '', tone: '' };
}

function renderLive(): void {
  $('mi-live').setAttribute('aria-checked', String(probe.live));
  $('live-line').textContent = liveLine(probe);
  $('mi-probe').setAttribute('aria-checked', String(probe.on));
  $('probe-line').textContent = recordLine(probe);
  const { text, tone } = stripText(probe);
  const strip = $('probe');
  strip.hidden = text === '';
  strip.textContent = text;
  strip.classList.toggle('live', tone === 'live');
  strip.classList.toggle('bad', tone === 'bad');
}

/* ------------------------------------------------------------------ ações */

function setMenu(open: boolean): void {
  $('menu').hidden = !open;
  $('b-menu').setAttribute('aria-expanded', String(open));
  if (!open && langOpen) {
    langOpen = false;
    renderLangMenu();
  }
}

function hideToast(): void {
  window.clearTimeout(toastTimer);
  toastAction = undefined;
  $('toast').hidden = true;
}

function toast(text: string, action?: { label: string; run: () => void }, ms = 4000): void {
  const el = $('toast');
  hideToast();
  el.style.setProperty('--toast-ms', `${ms}ms`);
  el.replaceChildren(h('span', null, text));
  if (action) el.append(h('button', { type: 'button', class: 'mini', 'data-act': 'toast-action' }, action.label));
  toastAction = action?.run;
  el.hidden = false;
  toastTimer = window.setTimeout(hideToast, ms);
}

function resetRun(message?: string): void {
  const id = state.hero;
  const backup = structuredClone(run());
  state.runs[id] = emptyRun();
  setEye(undefined);
  // Ouro e itens continuam vindo do jogo.
  if (liveRun() && game) applyGameToRun(game);
  resetCards();
  commit();
  toast(
    message ?? t.toast.runReset(hero().short),
    {
      label: t.toast.undo,
      run: () => {
        state.runs[id] = backup;
        commit();
      },
    },
    UNDO_MS,
  );
}

/** Troca o herói do painel (toque do jogador ou herói que o jogo mandou). */
function switchHero(id: string): void {
  state.hero = id;
  setEye(undefined);
  query = '';
  input('q').value = '';
  scrollBeforeSearch = undefined;
  resetCards();
}

/** Ouro e itens do pacote vão para a run do herói atual. Devolve se mudou algo. */
function applyGameToRun(info: GameInfo): boolean {
  const r = run();
  let changed = false;
  if (info.gold !== undefined) {
    const gold = Math.min(info.gold, LIMITS.gold);
    if (r.gold !== gold) {
      r.gold = gold;
      changed = true;
    }
  }
  if (info.items && info.phase !== 'pick') {
    const inv: Inv = {};
    for (const [name, qty] of Object.entries(inventoryOf(info.items))) {
      if (DATA.recipes[name]) inv[name] = Math.min(qty, LIMITS.itemQty);
    }
    if (JSON.stringify(inv) !== JSON.stringify(r.inv)) {
      r.inv = inv;
      settlePins(r);
      changed = true;
    }
  }
  return changed;
}

/**
 * Um pacote novo do jogo. O jogo manda no herói, no ouro e nos itens; a partida nova zera
 * as lembranças e o ato do herói (com desfazer). O ato não vem do jogo: muda pela foto da loja (`applyShop`)
 * ou pelo toque do jogador.
 */
function applyGame(info: GameInfo): void {
  game = info;
  if (!probe.live || !info.circo || info.phase === 'menu' || probe.state !== 'receiving') {
    renderGame();
    return;
  }
  let changed = false;
  if (info.match && info.match !== state.lastMatch) {
    state.lastMatch = info.match;
    pendingReset = true;
    changed = true;
  }
  if (info.hero && info.hero !== state.hero && DATA.heroes.heroes[info.hero]) {
    switchHero(info.hero);
    changed = true;
  }
  if (pendingReset && info.heroName) {
    pendingReset = false;
    if (info.hero) {
      api.saveState(state);
      resetRun(t.toast.newMatch(hero().short));
      return;
    }
  }
  if (info.hero && info.hero === state.hero && applyGameToRun(info)) changed = true;
  if (changed) api.saveState(state);
  renderGame();
}

/**
 * O que "Olhar a loja" contou. Além do cartão, a foto traz a próxima fase, que o jogo escreve no alto da tela no
 * intervalo: ela diz o ato, para cima ou para baixo, e vale mais que o que estava marcado (o jogo não envia a
 * fase pelo canal oficial). Sem fase lida, o ato fica como está.
 */
function applyShop(news: ShopNews): void {
  setEye(news);
  const act = news.state === 'seen' ? actOfStage(news.sight.stage) : undefined;
  const r = run();
  if (act && (r.stage !== act || !r.stageSeen)) {
    r.stage = act;
    r.stageSeen = true;
    api.saveState(state);
  }
  renderGame();
}

function addCustom(): void {
  const field = input('custom');
  const name = field.value.trim().slice(0, LIMITS.extraLength);
  if (!name) return;
  const r = run();
  if (r.extra.length >= LIMITS.extraCount) {
    toast(t.souvenirs.limit);
    return;
  }
  r.extra.push(name);
  field.value = '';
  commit();
}

function applyHit(kind: string | undefined, key: string | undefined): void {
  if (!key) return;
  const r = run();
  if (kind === 'item') {
    if (liveItems()) {
      pinItem(key, true);
      return;
    }
    if (!DATA.recipes[key]) return;
    addItem(r.inv, key);
  }
  else if (kind === 'souvenir' && isSouvenir(key)) {
    if (r.have[key]) delete r.have[key];
    else r.have[key] = true;
  } else return;
  clearSearch();
  commit();
}

/** Limpa a busca e devolve o painel para onde estava antes dos resultados. */
function clearSearch(): void {
  query = '';
  input('q').value = '';
  renderHits();
  restoreScrollAfterSearch();
}

function restoreScrollAfterSearch(): void {
  if (scrollBeforeSearch !== undefined) $('scroll').scrollTop = scrollBeforeSearch;
  scrollBeforeSearch = undefined;
}

/** Fixa o item no topo da fila (ou desfixa) e avisa quando não dá. Da busca, limpa o campo. */
function pinItem(name: string, fromSearch: boolean): void {
  const result = togglePin(run(), name, LIMITS.pins);
  if (result === 'full') toast(t.queue.pinLimit(LIMITS.pins));
  else if (result === 'owned') toast(t.queue.pinOwned(pt(name)));
  if (result !== 'pinned' && result !== 'unpinned') return;
  // O da vez (que agora pode ser o fixado) volta a abrir sozinho.
  shutCards.clear();
  cardsSeen++;
  if (fromSearch) {
    clearSearch();
    if (result === 'pinned') toast(t.queue.pinDone(pt(name), run().pins?.length ?? 1));
  }
  commit();
}

const actions: Record<string, (d: DOMStringMap) => void> = {
  'hero-menu': () => {
    if (liveRun()) {
      toast(t.toast.heroFromGame);
      return;
    }
    heroMenu = !heroMenu;
    // Fechou a grade: o modo de marcar não fica ligado escondido.
    if (!heroMenu) roshMarking = false;
    renderPick();
    renderTeam();
    // No modo compacto o botão fica no topo fixo e a grade abre no começo da rolagem: leva o painel até ela.
    if (heroMenu && ui.mode === 'compact') $('scroll').scrollTop = 0;
  },
  hero: (d) => {
    if (!d.id || !DATA.heroes.heroes[d.id]) return;
    if (roshMarking) {
      toggleRoshan(state, d.id);
      commit();
      return;
    }
    if (liveRun()) return;
    heroMenu = false;
    if (d.id === state.hero) {
      renderPick();
      return;
    }
    switchHero(d.id);
    commit();
  },
  build: (d) => {
    if (!isBuildKind(d.id) || d.id === state.build) return;
    state.build = d.id;
    // A lista é outra: só o item da vez fica aberto.
    resetCards();
    commit();
  },
  stage: (d) => {
    const stage = Number(d.id);
    if (stage >= 1 && stage <= 4) {
      const r = run();
      r.stage = stage as Stage;
      delete r.stageSeen;
      commit();
    }
  },
  tab: (d) => {
    const next = TABS.find((t) => t.id === d.id);
    if (!next) return;
    tab = next.id;
    if (roshMarking) {
      roshMarking = false;
      renderPick();
      renderTeam();
    }
    renderTabs();
    $('scroll').scrollTop = 0;
  },
  mark: (d) => {
    if (isSouvenir(d.id)) {
      run().have[d.id] = true;
      commit();
    }
  },
  souv: (d) => {
    if (!isSouvenir(d.id)) return;
    const r = run();
    if (r.have[d.id]) delete r.have[d.id];
    else r.have[d.id] = true;
    commit();
  },
  add: (d) => {
    if (d.name && !liveItems()) {
      addItem(run().inv, d.name);
      commit();
    }
  },
  del: (d) => {
    if (d.name && !liveItems()) {
      removeItem(run().inv, d.name);
      commit();
    }
  },
  'tips-more': () => {
    tipsExpanded = !tipsExpanded;
    renderTips();
  },
  'near-toggle': (d) => {
    const name = d.name;
    if (!name) return;
    const rows = queueRows(state.hero, state.build, run());
    const first = buildQueue(rows).queue[0]?.name === name;
    if (cardOpen(name, first)) {
      openCards.delete(name);
      if (first) shutCards.add(name);
    } else {
      openCards.add(name);
      shutCards.delete(name);
    }
    cardsSeen++;
    renderNear(rows);
  },
  hit: (d) => applyHit(d.kind, d.key),
  pin: (d) => {
    if (d.name) pinItem(d.name, false);
  },
  'hit-pin': (d) => {
    if (d.name) pinItem(d.name, true);
  },
  'add-custom': addCustom,
  'del-extra': (d) => {
    const i = Number(d.i);
    const r = run();
    if (Number.isInteger(i) && i >= 0 && i < r.extra.length) {
      r.extra.splice(i, 1);
      commit();
    }
  },
  reset: () => resetRun(),
  'toast-action': () => {
    const fn = toastAction;
    hideToast();
    fn?.();
  },
  'rosh-mark': () => {
    roshMarking = !roshMarking;
    renderPick();
    renderTeam();
  },
  'rosh-left': () => {
    roshLeft = !roshLeft;
    renderPick();
    renderTeam();
  },
  'rosh-me': () => {
    toggleRoshan(state, state.hero);
    commit();
  },
  'team-toggle': (d) => {
    if (!d.id || !DATA.teams.heroes[d.id]) return;
    if (roshMarking && DATA.heroes.heroes[d.id]) {
      toggleRoshan(state, d.id);
      commit();
      return;
    }
    const at = state.team.indexOf(d.id);
    if (at >= 0) state.team[at] = 'none';
    else {
      const free = state.team.indexOf('none');
      if (free < 0) return;
      state.team[free] = d.id;
    }
    commit();
  },
  'team-me': () => {
    const free = state.team.indexOf('none');
    if (free < 0 || state.team.includes(state.hero) || !DATA.teams.heroes[state.hero]) return;
    state.team[free] = state.hero;
    commit();
  },
  'team-clear': () => {
    if (!DATA.teams.heroes[state.hero]) return;
    state.team = [state.hero, 'none', 'none', 'none'];
    commit();
  },
  'team-remove': (d) => {
    const i = Number(d.i);
    if (Number.isInteger(i) && i >= 0 && i < 4) {
      state.team[i] = 'none';
      commit();
    }
  },
  preset: (d) => {
    const preset = DATA.survey.teams[Number(d.i)];
    if (!preset) return;
    state.team = [0, 1, 2, 3].map((i) => preset.heroes[i] ?? 'none');
    commit();
  },
  source: (d) => api.openSource(Number(d.i)),
  'site-build': () => api.openAdvisor(),
  'click-through': () => {
    setMenu(false);
    api.setClickThrough(true);
  },
  'keep-focus': () => api.setKeepGameFocus(!ui.keepGameFocus),
  probe: () => api.setProbe(!probe.on),
  live: () => api.setLive(!probe.live),
  eye: () => api.setShopEye(!ui.shopEye),
  'eye-look': () => api.lookAtShop(),
  'eye-close': () => {
    setEye(undefined);
    renderRun();
  },
  'lang-menu': () => {
    langOpen = !langOpen;
    renderLangMenu();
  },
  lang: (d) => {
    if (isLangChoice(d.id) && d.id !== ui.lang) api.setLang(d.id);
  },
  help: () => {
    helpOpen = true;
    setMenu(false);
    applyUi();
    $('scroll').scrollTop = 0;
  },
  'dismiss-help': () => {
    helpOpen = false;
    if (!ui.tipSeen) {
      ui.tipSeen = true;
      api.dismissTip();
    }
    applyUi();
  },
  donate: () => {
    setMenu(false);
    api.openDonate();
  },
  releases: () => {
    setMenu(false);
    api.openReleases();
  },
  'update-later': () => api.updateLater(),
  'update-now': () => api.updateNow(),
  'upd-close': () => {
    // Fechar o cartão: a explicação não volta; a oferta de versão nova fica guardada por alguns dias ("Depois").
    updIntro = false;
    if (update.latest && update.step !== 'downloading' && update.step !== 'installing') {
      update = { ...update, step: 'idle', later: true };
      api.updateLater();
    }
    renderUpd();
  },
  quit: () => api.quit(),
};

/* ------------------------------------------------------------------ eventos */

/** Depois de um clique fora de campo de texto, devolve o teclado ao jogo. */
function releaseIfIdle(): void {
  if (!isTextInput(document.activeElement)) api.keyboard(false);
}

function leaveField(field: HTMLInputElement): void {
  field.blur();
  api.keyboard(false);
}

function wireGesture(el: HTMLElement, start: () => void, move: () => void, end: () => void, activeClass?: string): void {
  let active = false;
  let frame = 0;
  const stop = (): void => {
    if (!active) return;
    active = false;
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    if (activeClass) el.classList.remove(activeClass);
    end();
  };
  el.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || (e.target as Element).closest('button')) return;
    e.preventDefault();
    el.setPointerCapture(e.pointerId);
    active = true;
    if (activeClass) el.classList.add(activeClass);
    start();
  });
  el.addEventListener('pointermove', () => {
    if (!active || frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      if (active) move();
    });
  });
  el.addEventListener('pointerup', stop);
  el.addEventListener('pointercancel', stop);
  el.addEventListener('lostpointercapture', stop);
}

function wire(): void {
  $('app').addEventListener('click', (e) => {
    const el = (e.target as Element).closest<HTMLElement>('[data-act]');
    // O alfinete fica no título de "Itens da build": tocar nele não abre nem fecha o item.
    if (el?.dataset.act === 'pin' && el.closest('summary')) e.preventDefault();
    if (el && !(el instanceof HTMLButtonElement && el.disabled)) actions[el.dataset.act ?? '']?.(el.dataset);
    if (!isTextInput(e.target as Element)) releaseIfIdle();
  });

  // Seções do modo compacto: lembra o que está aberto. No completo ficam sempre abertas.
  for (const id of FOLDS) {
    const fold = $<HTMLDetailsElement>(id);
    fold.addEventListener('toggle', () => {
      if (ui.mode === 'compact') foldOpen[id] = fold.open;
    });
  }
  // Barra de título: arrastar a janela.
  wireGesture($('bar'), api.dragStart, api.dragMove, api.dragEnd, 'dragging');
  document.querySelectorAll<HTMLElement>('.rz').forEach((handle) => {
    const edge = handle.dataset.edge as ResizeEdge;
    wireGesture(handle, () => api.resizeStart(edge), api.resizeMove, api.resizeEnd);
  });

  $('b-menu').addEventListener('click', () => setMenu(Boolean($('menu').hidden)));
  $('b-mode').addEventListener('click', () => api.setMode(ui.mode === 'compact' ? 'full' : 'compact'));
  $('b-hide').addEventListener('click', () => api.hide());
  document.addEventListener(
    'pointerdown',
    (e) => {
      const target = e.target as Element;
      if (!$('menu').hidden && !target.closest('#menu, #b-menu')) setMenu(false);
      // Campo de texto (ou o rótulo dele): a janela precisa virar a ativa para receber o teclado.
      const field = isTextInput(target) ? target : (target.closest('label')?.querySelector('input') ?? null);
      if (isTextInput(field)) api.keyboard(true);
    },
    true,
  );
  window.addEventListener('blur', () => {
    const el = document.activeElement;
    if (el instanceof HTMLElement && el !== document.body) el.blur();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !$('menu').hidden) setMenu(false);
    else if (e.key === 'Escape' && heroMenu) {
      heroMenu = false;
      roshMarking = false;
      renderPick();
      renderTeam();
    }
  });

  const opacity = input('opacity');
  opacity.addEventListener('pointerdown', () => (sliding = true));
  for (const type of ['pointerup', 'pointercancel', 'change']) opacity.addEventListener(type, () => (sliding = false));
  opacity.addEventListener('input', () => {
    ui.opacity = Number(opacity.value) / 100;
    applyUi();
    api.setOpacity(ui.opacity);
  });

  const gold = input('gold');
  gold.addEventListener('input', () => {
    if (liveGold()) return;
    run().gold = digits(gold, LIMITS.gold);
    commit();
  });
  const pts = input('pts');
  pts.addEventListener('input', () => {
    const typed = digits(pts, 999);
    state.points = Math.min(LIMITS.points, typed);
    // O jogo não deixa passar do limite: o campo mostra o limite em vez do número digitado.
    if (typed > LIMITS.points) pts.value = String(LIMITS.points);
    commit();
  });
  const range = input('pts-range');
  range.addEventListener('input', () => {
    state.points = Math.min(LIMITS.points, Math.max(0, Math.trunc(Number(range.value)) || 0));
    commit();
  });
  for (const field of [gold, pts]) {
    field.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === 'Escape') leaveField(field);
    });
  }

  const q = input('q');
  q.addEventListener('input', () => {
    query = q.value;
    if (!query.trim()) {
      renderHits();
      restoreScrollAfterSearch();
      return;
    }
    // No topo fixo (modo compacto) os resultados já estão à vista; dentro da rolagem, o painel vai até eles.
    const inScroll = Boolean(q.closest('#scroll'));
    if (inScroll) scrollBeforeSearch ??= $('scroll').scrollTop;
    renderHits();
    if (inScroll) $('hits').scrollIntoView({ block: 'nearest' });
  });
  q.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      const first = $('hits').querySelector<HTMLElement>('.hit');
      // Enter adiciona o primeiro resultado e continua no campo; Enter com o campo vazio volta ao jogo.
      if (first) applyHit(first.dataset.kind, first.dataset.key);
      else if (!q.value.trim()) leaveField(q);
    } else if (e.key === 'Escape') {
      clearSearch();
      leaveField(q);
    }
  });

  const custom = input('custom');
  custom.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') addCustom();
    else if (e.key === 'Escape') leaveField(custom);
  });

  $('notice').addEventListener('click', () => ($('notice').hidden = true));

  // Balão "o que este item faz", ao passar o mouse em qualquer item.
  wireTips(itemTip);

  // Com o botão apertado a tela não é refeita pelos pacotes do jogo; solta, refaz depois do clique.
  document.addEventListener('pointerdown', () => (holding = true), true);
  const release = (): void => {
    holding = false;
    if (!renderPending) return;
    renderPending = false;
    window.setTimeout(renderGame, 60);
  };
  document.addEventListener('pointerup', release, true);
  document.addEventListener('pointercancel', release, true);
  window.addEventListener('blur', release);
}

async function init(): Promise<void> {
  boot = await api.boot();
  state = boot.state;
  ui = boot.settings;
  probe = boot.probe;
  applyLang();
  renderStatic();
  $('notice').hidden = boot.stateRecovered === 'ok';
  wire();
  // Primeira abertura com "Olhar a loja" ligado: o cartão explica a opção e fica até ser fechado.
  if (boot.shopIntro && ui.shopEye) setEye({ state: 'intro' }, true);
  // Primeira abertura com "Procurar versão nova sozinho" ligado: o cartão "Versão nova" explica e fica até ser fechado.
  update = boot.update;
  updIntro = boot.updateIntro;
  applyUi();
  render();
  api.onProbe((next) => {
    const was = liveRun();
    probe = next;
    // Quando os dados param (ou voltam), os campos mudam entre "do jogo" e editáveis.
    if (liveRun() !== was) renderGame();
    else renderLive();
  });
  api.onGame(applyGame);
  api.onShop(applyShop);
  api.onSettings((next) => {
    const was = ui.shopEye;
    ui = next;
    // Opção desligada: o que foi visto some junto. Ligada agora: o cartão explica como usar.
    if (!ui.shopEye) setEye(undefined);
    else if (!was) setEye({ state: 'intro' });
    if (applyLang()) renderStatic();
    applyUi();
    render();
  });
  api.onUpdate((next) => {
    update = next;
    renderUpd();
  });
  api.onShowHelp(() => {
    helpOpen = true;
    applyUi();
    $('scroll').scrollTop = 0;
  });
}

init().catch((err: unknown) => {
  // Sem a configuração do processo principal, o idioma sai das línguas do navegador.
  const box = $('scroll');
  box.replaceChildren(h('p', { class: 'notice' }, uiText(pickLang(navigator.languages)).bootError(String(err))));
});
