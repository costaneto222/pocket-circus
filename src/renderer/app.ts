/** Tela do overlay: modo compacto e modo completo sobre o mesmo estado. */
import { DATA, STAGES, fmt, pt } from '../shared/data';
import {
  addItem,
  buildQueue,
  buildTree,
  buyNow,
  cloneInv,
  evalTips,
  hasItem,
  heroTreeRows,
  itemRows,
  maxPerkPoints,
  perkCost,
  removeItem,
  search,
  shopLabel,
  shoppingList,
  teamChecks,
  treePlan,
} from '../shared/engine';
import type { ItemRow, TipOut, TreeNode } from '../shared/engine';
import { ActTracker, inventoryOf, nextSkill } from '../shared/game';
import { currentRun, emptyRun, LIMITS } from '../shared/state';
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
  Stage,
  UiSettings,
} from '../shared/types';
import { $, digits, h, isTextInput, rich } from './dom';
import type { Child } from './dom';

declare global {
  interface Window {
    circo: CircoApi;
  }
}

type Tab = 'run' | 'time' | 'perks' | 'chefes';
const TABS: { id: Tab; label: string }[] = [
  { id: 'run', label: 'Run atual' },
  { id: 'time', label: 'Composição' },
  { id: 'perks', label: 'Troca Estranha' },
  { id: 'chefes', label: 'Chefes' },
];
const FOLDS = ['f-souv', 'f-tree', 'f-info'];
const UNDO_MS = 10_000;
/** No modo compacto aparecem só as dicas mais importantes; o resto abre com um toque. */
const TIP_LIMIT = 4;
/** Itens da fila à vista no modo compacto (o da vez e os seguintes). */
const QUEUE_LIMIT = 3;

const api = window.circo;
let boot: BootInfo;
let state: AppState;
let ui: UiSettings;
let probe: ProbeStatus;
let tab: Tab = 'run';
let query = '';
let helpOpen = false;
let sliding = false;
/** Cartão aberto em "Mais perto de concluir": undefined = o primeiro; null = nenhum. */
let nearChoice: string | null | undefined;
let nearOpenNow: string | null = null;
let tipsExpanded = false;
/** A grade "Trocar herói" está aberta. */
let heroMenu = false;
const openTrees = new Set<string>();
const foldOpen: Record<string, boolean> = {};
let toastTimer = 0;
let toastAction: (() => void) | undefined;
/** Último pacote do jogo, já traduzido. */
let game: GameInfo | undefined;
/** Partida nova vista, esperando saber o herói para zerar a run dele. */
let pendingReset = false;
const acts = new ActTracker(DATA.acts);
/** Com o botão do mouse apertado, a tela não é refeita (o clique não se perde). */
let holding = false;
let renderPending = false;
/** Última "chave" de cada parte da tela: parte sem mudança não é refeita. */
const drawn: Record<string, string> = {};

const run = (): HeroRun => currentRun(state);
const hero = (): HeroData => DATA.heroes.heroes[state.hero] as HeroData;
const input = (id: string): HTMLInputElement => $<HTMLInputElement>(id);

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
  const groups = new Map<string, string[]>([['Grátis', []]]);
  for (const id of DATA.heroes.order) {
    const label = DATA.heroes.heroes[id]?.unlock || 'Grátis';
    if (!groups.has(label)) groups.set(label, []);
    groups.get(label)!.push(id);
  }
  const byName = (a: string, b: string): number =>
    (DATA.heroes.heroes[a]?.name ?? a).localeCompare(DATA.heroes.heroes[b]?.name ?? b, 'pt-BR');
  return [...groups].filter(([, ids]) => ids.length).map(([label, ids]) => ({ label, ids: ids.sort(byName) }));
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
      ? h('span', { class: 'live-tag' }, 'do jogo')
      : h('span', { class: 'chev' }, heroMenu ? 'Fechar' : 'Trocar'),
  );
  btn.setAttribute('aria-expanded', String(heroMenu));
  btn.classList.toggle('open', heroMenu);
  btn.title = locked ? `${d.name}. O herói vem do jogo.` : `${d.name}. Toque para trocar de herói.`;
  const grid = $('heroes');
  grid.hidden = !heroMenu;
  grid.replaceChildren(
    ...heroGroups().flatMap((g) => [
      h('p', { class: 'hg' }, g.label === 'Grátis' ? 'Grátis' : `Para liberar: ${g.label}`),
      ...g.ids.map((id) => {
        const hd = DATA.heroes.heroes[id] as HeroData;
        return h(
          'button',
          {
            type: 'button',
            class: 'heroc',
            'data-act': 'hero',
            'data-id': id,
            'aria-pressed': String(id === state.hero),
            title: hd.name,
          },
          compact ? hd.short : hd.name,
        );
      }),
    ]),
  );
  const r = run();
  $('stages').replaceChildren(
    ...STAGES.map((s) =>
      h(
        'button',
        {
          type: 'button',
          class: r.stage === s.value && r.stageAuto ? 'segb guess' : 'segb',
          'data-act': 'stage',
          'data-id': String(s.value),
          'aria-pressed': String(r.stage === s.value),
        },
        s.label,
      ),
    ),
  );
  const note = $('stage-note');
  note.hidden = !r.stageAuto;
  note.textContent = 'Ato pelo lugar do mapa (palpite). Errou? Toque no certo.';
}

function renderTabs(): void {
  $('tabs').replaceChildren(
    ...TABS.map((t) =>
      h('button', { type: 'button', class: 'tab', 'data-act': 'tab', 'data-id': t.id, 'aria-current': t.id === tab ? 'page' : null }, t.label),
    ),
  );
  for (const t of TABS) $(`v-${t.id}`).classList.toggle('on', t.id === tab);
}

/** Próxima habilidade a subir, pelo que o jogo envia (só com dados do jogo chegando). */
function skillTip(): TipOut | undefined {
  if (!liveRun() || !game) return undefined;
  const next = nextSkill(state.hero, game, DATA.skills, DATA.gameNames);
  if (!next) return undefined;
  const ult = next.ult ? 'ult, ' : '';
  return { text: `Próximo ponto de habilidade: **${next.name}** (${ult}${next.level}/${next.max}).`, warn: false };
}

function renderTips(): void {
  const skill = skillTip();
  const all: TipOut[] = [...(skill ? [skill] : []), ...evalTips(state.hero, run())];
  let shown = all;
  if (ui.mode === 'compact' && !tipsExpanded && all.length > TIP_LIMIT) {
    // Avisos (em destaque) sempre aparecem; o resto entra na ordem até completar o limite.
    const keep = new Set<number>();
    all.forEach((tip, i) => {
      if (tip.warn) keep.add(i);
    });
    for (let i = 0; i < all.length && keep.size < TIP_LIMIT; i++) keep.add(i);
    shown = all.filter((_, i) => keep.has(i));
  }
  $('tips').replaceChildren(
    ...shown.map((tip) =>
      h(
        'li',
        { class: tip === skill ? 'skill' : tip.warn ? 'warn' : null },
        ...rich(tip.text),
        tip.mark ? h('button', { type: 'button', class: 'mini', 'data-act': 'mark', 'data-id': tip.mark }, 'Peguei') : null,
      ),
    ),
  );
  const more = $('tips-more');
  const hidden = all.length - shown.length;
  more.hidden = ui.mode !== 'compact' || all.length <= TIP_LIMIT;
  more.textContent = hidden > 0 ? `Ver mais ${hidden} dica${hidden > 1 ? 's' : ''}` : 'Ver menos dicas';
  more.setAttribute('aria-expanded', String(hidden === 0));
}

function nearCard(row: ItemRow, gold: number, open: boolean, first: boolean): HTMLElement {
  const can = gold > 0 && gold >= row.missing;
  const fromGame = liveItems();
  const goldPct = row.total > 0 ? Math.min(100 - row.pct, Math.round((Math.min(gold, row.missing) / row.total) * 100)) : 0;
  const hint = can ? 'Dá para fechar agora.' : gold > 0 ? `Com seu ouro faltam ${fmt(row.missing - gold)}.` : '';
  const head = h(
    'button',
    { type: 'button', class: 'nr-h', 'data-act': 'near-toggle', 'data-name': row.name, 'aria-expanded': String(open) },
    h('b', null, `${row.index + 1}. ${pt(row.name)}`),
    h('span', { class: 'num' }, `${first ? 'Da vez · ' : ''}${row.pct}% · falta ${fmt(row.missing)}`),
    h(
      'span',
      { class: 'pb', 'aria-hidden': 'true' },
      h('i', { style: { width: `${row.pct}%` } }),
      goldPct > 0 ? h('i', { class: 'g', style: { width: `${goldPct}%` } }) : null,
    ),
    hint ? h('span', { class: 'hint' }, hint) : null,
  );
  const card = h('div', { class: `nr${can ? ' ok' : ''}${first ? ' cur' : ''}`, 'data-item': row.name }, head);
  if (open) {
    const buy = shoppingList(row.name, cloneInv(run().inv));
    card.append(
      h(
        'div',
        { class: 'nr-b' },
        h(
          'div',
          { class: 'buy' },
          ...buy.map((entry) => {
            const cls = gold > 0 && gold >= entry.cost ? 'chip can' : 'chip';
            if (entry.kind === 'recipe') {
              return h('span', { class: 'chip rec' }, `receita de ${pt(entry.name)}`, h('span', { class: 'c' }, fmt(entry.cost)));
            }
            // Com os itens vindo do jogo, a peça entra sozinha quando você compra.
            if (fromGame) return h('span', { class: cls }, pt(entry.name), h('span', { class: 'c' }, fmt(entry.cost)));
            return h(
              'button',
              { type: 'button', class: cls, 'data-act': 'add', 'data-name': entry.name, title: 'Toque quando comprar ou achar esta peça' },
              pt(entry.name),
              h('span', { class: 'c' }, fmt(entry.cost)),
            );
          }),
        ),
        fromGame ? null : h('button', { type: 'button', class: 'mini', 'data-act': 'add', 'data-name': row.name }, 'Já tenho este item'),
      ),
    );
  }
  return card;
}

/** "Dá para comprar agora": o que o ouro já paga do item da vez. */
function renderBuyNow(current: ItemRow | undefined, inv: Inv, gold: number): void {
  const box = $('buynow');
  if (!current) {
    box.hidden = true;
    return;
  }
  const plan = buyNow(current.name, inv, gold);
  const names = (list: typeof plan.buy): (string | HTMLElement)[] =>
    list.flatMap((e, i) => [i === 0 ? '' : i === list.length - 1 ? ' e ' : ', ', h('b', null, shopLabel(e))]);
  let parts: (string | HTMLElement | null)[];
  if (plan.closes) {
    parts = ['Dá para fechar ', h('b', null, pt(current.name)), ` agora: `, ...names(plan.buy), ` (${fmt(plan.spend)}).`];
  } else if (plan.buy.length > 0) {
    parts = [
      'Dá para comprar agora: ',
      ...names(plan.buy),
      ` (${fmt(plan.spend)}).`,
      plan.next ? ` Depois, ${shopLabel(plan.next)}: faltam ${fmt(plan.short)}.` : null,
    ];
  } else if (plan.next) {
    parts = ['Próxima compra: ', h('b', null, shopLabel(plan.next)), ` (${fmt(plan.next.cost)}). Faltam ${fmt(plan.short)}.`];
  } else {
    box.hidden = true;
    return;
  }
  box.hidden = false;
  box.classList.toggle('ok', plan.buy.length > 0);
  box.replaceChildren(...parts.filter((x): x is string | HTMLElement => x !== null && x !== ''));
}

/** Fila da build: os prontos numa linha, o item da vez aberto e os seguintes. */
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
          h('span', null, h('b', null, pt(row.name)), fromGame ? ' está com todas as peças: monte na loja.' : ' está com todas as peças.'),
          fromGame ? null : h('button', { type: 'button', class: 'mini', 'data-act': 'add', 'data-name': row.name }, 'Montei'),
        ),
      );
    }
  }
  const { done, queue } = buildQueue(rows);
  const ready = done.filter((row) => hasItem(r.inv, row.name));
  if (ready.length) {
    out.push(
      h(
        'div',
        { class: 'qdone' },
        h('span', { class: 'qd-h' }, `Prontos ${ready.length}/${rows.length}:`),
        ...ready.map((row) => h('span', { class: 'qd' }, `✓ ${pt(row.name)}`)),
      ),
    );
  }
  const shown = ui.mode === 'compact' ? queue.slice(0, QUEUE_LIMIT) : queue;
  nearOpenNow = nearChoice === undefined ? (shown[0]?.name ?? null) : nearChoice;
  shown.forEach((row, i) => out.push(nearCard(row, r.gold, row.name === nearOpenNow, i === 0)));
  if (queue.length > shown.length) {
    out.push(h('p', { class: 'empty' }, `E mais ${queue.length - shown.length} na fila (veja em Itens da build).`));
  }
  if (queue.length === 0 && out.length === 0) out.push(h('p', { class: 'empty' }, 'Todos os itens da lista estão prontos.'));
  else if (queue.length === 0) out.push(h('p', { class: 'empty' }, 'Fila vazia: todos os itens da build estão prontos.'));
  renderBuyNow(queue[0], r.inv, r.gold);
  $('near').replaceChildren(...out);
}

function renderBag(): void {
  const inv = run().inv;
  const fromGame = liveItems();
  const names = Object.keys(inv)
    .filter((k) => (inv[k] ?? 0) > 0)
    .sort((a, b) => pt(a).localeCompare(pt(b), 'pt-BR'));
  $('bag-live').hidden = !fromGame;
  $('bag').replaceChildren(
    ...(names.length
      ? names.map((k) => {
          const qty = inv[k] ?? 0;
          const label = pt(k) + (qty > 1 ? ` ×${qty}` : '');
          if (fromGame) return h('span', { class: 'chip own' }, label);
          return h(
            'button',
            { type: 'button', class: 'chip own', 'data-act': 'del', 'data-name': k, 'aria-label': `Tirar ${pt(k)} da mochila` },
            label,
            h('span', { class: 'c' }, '✕'),
          );
        })
      : [
          h(
            'p',
            { class: 'empty' },
            fromGame ? 'Nenhum item da build com o herói agora.' : 'Vazia. Busque pelo nome ou toque nas peças dos itens.',
          ),
        ]),
  );
}

function renderHits(): void {
  const r = run();
  // Com os itens vindo do jogo, a busca serve só para as lembranças.
  const fromGame = liveItems();
  const hits = search(query, state.hero, r, fromGame ? 12 : 6)
    .filter((hit) => !fromGame || hit.kind === 'souvenir')
    .slice(0, 6);
  const rows = hits.map((hit, i) => {
    const qty = hit.kind === 'item' ? (r.inv[hit.key] ?? 0) : 0;
    const status =
      hit.kind === 'item' ? (qty > 0 ? `tenho ${qty} · mais um` : 'adicionar') : hit.owned ? 'marcada · tirar' : 'marcar';
    return h(
      'button',
      { type: 'button', class: i === 0 ? 'hit first' : 'hit', 'data-act': 'hit', 'data-kind': hit.kind, 'data-key': hit.key },
      h('b', null, hit.label),
      h('small', null, hit.sub),
      h('span', { class: 'hs' }, status),
    );
  });
  $('hits').replaceChildren(...(rows.length || !query.trim() ? rows : [h('p', { class: 'empty' }, 'Nada encontrado com esse nome.')]));
}

function renderSouvenirs(): void {
  const r = run();
  const d = hero();
  $('souv').replaceChildren(
    ...d.souvenirs.map((s) => {
      const on = Boolean(r.have[s.id]);
      return h(
        'div',
        { class: `it${on ? ' have' : ''}${s.tag === 'e' ? ' bad' : ''}` },
        h(
          'button',
          { type: 'button', class: 'ck', 'data-act': 'souv', 'data-id': s.id, 'aria-pressed': String(on), 'aria-label': `Marcar ${s.name}` },
          on ? '✓' : '',
        ),
        h('div', null, h('b', null, s.name), h('small', null, s.note)),
        h('span', { class: `tag t-${s.tag}` }, DATA.heroes.tags[s.tag]),
      );
    }),
  );
  $('extra').replaceChildren(
    ...r.extra.map((name, i) =>
      h(
        'div',
        { class: 'it have' },
        h('button', { type: 'button', class: 'ck', 'data-act': 'del-extra', 'data-i': String(i), 'aria-label': `Remover ${name}` }, '✓'),
        h('div', null, h('b', null, name), h('small', null, 'Anotado por você')),
        h('span', { class: 'tag t-t' }, 'Extra'),
      ),
    ),
  );
  const marked = d.souvenirs.filter((s) => r.have[s.id]).length + r.extra.length;
  $('souv-count').textContent = marked ? `${marked} marcada${marked > 1 ? 's' : ''}` : '';
}

function treeNode(n: TreeNode, fromGame: boolean): HTMLElement {
  if (fromGame) {
    const row = h(
      'span',
      { class: n.owned ? 'nd on' : 'nd' },
      h('span', { class: 'b' }, n.owned ? '✓' : ''),
      pt(n.name),
      h('span', { class: 'c' }, n.owned ? 'tenho' : fmt(n.cost)),
    );
    if (n.owned || !n.children) return h('li', null, row);
    return h(
      'li',
      null,
      row,
      h('ul', null, ...n.children.map((c) => treeNode(c, true)), n.recipe ? h('li', { class: 'rc' }, `+ receita ${fmt(n.recipe)}`) : null),
    );
  }
  if (n.owned) {
    return h(
      'li',
      null,
      h(
        'button',
        { type: 'button', class: 'nd on', 'data-act': 'del', 'data-name': n.name },
        h('span', { class: 'b' }, '✓'),
        pt(n.name),
        h('span', { class: 'c' }, 'tenho'),
      ),
    );
  }
  const button = h(
    'button',
    { type: 'button', class: 'nd', 'data-act': 'add', 'data-name': n.name },
    h('span', { class: 'b' }),
    pt(n.name),
    h('span', { class: 'c' }, fmt(n.cost)),
  );
  if (!n.children) return h('li', null, button);
  return h(
    'li',
    null,
    button,
    h('ul', null, ...n.children.map((c) => treeNode(c, false)), n.recipe ? h('li', { class: 'rc' }, `+ receita ${fmt(n.recipe)}`) : null),
  );
}

function renderTree(rows: ItemRow[]): void {
  const inv = run().inv;
  $('items').replaceChildren(
    ...rows.map((x) => {
      const details = h(
        'details',
        { class: x.done ? 'tg done' : 'tg', 'data-t': x.name },
        h(
          'summary',
          null,
          h('span', null, h('b', null, `${x.index + 1}. ${pt(x.name)}`), h('small', null, `${x.note} Total ${fmt(x.total)}.`)),
          h('span', { class: 'm' }, x.done ? 'Pronto' : `falta ${fmt(x.missing)}`),
          h('span', { class: 'pb', 'aria-hidden': 'true' }, h('i', { style: { width: `${x.pct}%` } })),
        ),
        h('div', { class: 'tree' }, h('ul', null, treeNode(buildTree(x.name, cloneInv(inv)), liveItems()))),
      );
      details.open = openTrees.has(x.name);
      return details;
    }),
  );
  const done = rows.filter((x) => x.done).length;
  $('tree-count').textContent = `${done}/${rows.length}`;
}

function renderInfo(): void {
  const d = hero();
  $('run-title').textContent = `Sua run de ${d.name}`;
  $('rating').textContent = d.rating;
  const partners = (DATA.teams.heroes[state.hero]?.partners ?? []).map((p) => DATA.teams.heroes[p.id]?.name ?? p.id);
  const with_ = $('partners');
  with_.hidden = partners.length === 0;
  with_.textContent = partners.length
    ? `Ganha mais com ${partners.length > 1 ? `${partners.slice(0, -1).join(', ')} e ${partners.at(-1)}` : partners[0]}.`
    : '';
  $('skills').replaceChildren(...d.skills.map((s) => h('li', null, s)));
  $('skill-note').textContent = d.skillNote;
  $('exch').replaceChildren(...d.exchange.map((x, i) => h('span', null, `${i + 1}º ${x}`)));
  $('aug').textContent = d.augments;
}

function renderRun(): void {
  const r = run();
  const rows = itemRows(state.hero, r.inv);
  const items = liveItems();
  const skill = skillTip()?.text;
  part('tips', [state.hero, r.have, r.extra, r.inv, r.stage, tipsExpanded, ui.mode, skill], renderTips);
  part('near', [state.hero, r.inv, r.gold, nearChoice, ui.mode, items], () => renderNear(rows));
  part('bag', [r.inv, items], renderBag);
  part('hits', [query, state.hero, r.inv, r.have, items], renderHits);
  part('souv', [state.hero, r.have, r.extra], renderSouvenirs);
  part('tree', [state.hero, r.inv, items], () => renderTree(rows));
  part('info', [state.hero], renderInfo);
  const gold = input('gold');
  const fromGame = liveGold();
  gold.readOnly = fromGame;
  gold.classList.toggle('live', fromGame);
  gold.title = fromGame ? 'O ouro vem do jogo.' : '';
  $('gold-live').hidden = !fromGame;
  if (document.activeElement !== gold || fromGame) gold.value = r.gold ? String(r.gold) : '';
  $('q').setAttribute('placeholder', items ? 'Buscar lembrança' : 'Buscar item ou lembrança');
}

function renderTeam(): void {
  const heroes = DATA.teams.heroes;
  const full = state.team.every((id) => id !== 'none');
  $('slots').replaceChildren(
    ...state.team.map((id, i) => {
      const d = heroes[id];
      if (!d) return h('div', { class: 'slot empty' }, `Vaga ${i + 1}`);
      return h(
        'button',
        { type: 'button', class: 'slot', 'data-act': 'team-remove', 'data-i': String(i), 'aria-label': `Tirar ${d.name} do time` },
        h('b', null, d.name),
        h('small', null, d.roles.map((role) => DATA.teams.roles[role] ?? role).join(' · ') || '—'),
        h('span', { class: 'x', 'aria-hidden': 'true' }, '✕'),
      );
    }),
  );
  $('pool').replaceChildren(
    ...Object.entries(heroes)
      .sort(([, a], [, b]) => a.name.localeCompare(b.name, 'pt-BR'))
      .map(([id, d]) => {
        const on = state.team.includes(id);
        return h(
          'button',
          { type: 'button', class: 'poolb', 'data-act': 'team-toggle', 'data-id': id, 'aria-pressed': String(on), disabled: !on && full },
          d.name,
        );
      }),
  );
  $('team-hint').hidden = !full;
  $('checks').replaceChildren(
    ...teamChecks(state.team).map((c) =>
      h('div', { class: c.ok ? 'cbox ok' : 'cbox no' }, h('strong', null, `${c.count} / ${c.min}`), c.label),
    ),
  );
  $('presets').replaceChildren(
    ...DATA.teams.presets.map((p, i) =>
      h(
        'div',
        { class: 'pre' },
        h('div', null, h('b', null, p.name), h('div', { class: 'mut' }, p.note)),
        p.winRate ? h('div', { class: 'bar2', 'aria-hidden': 'true' }, h('i', { style: { width: `${p.winRate}%` } })) : null,
        h('button', { type: 'button', class: 'btn ghost', 'data-act': 'preset', 'data-i': String(i) }, 'Usar'),
      ),
    ),
  );
}

/** Texto do jogo em português (a árvore vem dos arquivos do jogo com as outras línguas também). */
const gt = (t: GameText): string => t['pt-BR'] ?? t.en ?? '';

function renderPerks(): void {
  const points = state.points;
  const cogs = perkCost(points);
  $('pts-cogs').textContent = fmt(cogs);
  const field = input('pts');
  if (document.activeElement !== field) field.value = points ? String(points) : '';
  input('pts-range').value = String(points);

  const heroId = state.hero;
  const hero = DATA.heroes.heroes[heroId];
  const mine = heroTreeRows(heroId);
  const plan = treePlan(heroId, points);
  const rowName = (id: string): string => gt(DATA.tree.rows.find((r) => r.id === id)?.names ?? ({} as GameText));
  $('tree-hero').replaceChildren(
    'Sugestão para ',
    h('b', null, hero?.name ?? heroId),
    mine.length ? `: ${mine.map((id, i) => `${i + 1}º ${rowName(id)}`).join(', ')}.` : '.',
  );

  $('tree').replaceChildren(
    ...DATA.tree.rows.map((row) => {
      const taken = plan.counts[row.id] ?? 0;
      const spent = row.nodes.slice(0, taken).reduce((sum, n) => sum + n.cost, 0);
      const rank = mine.indexOf(row.id);
      return h(
        'div',
        { class: taken ? 'tr' : 'tr off', role: 'listitem', 'data-row': row.id, 'data-count': String(taken) },
        h('span', { class: 'tn' }, gt(row.names), rank >= 0 ? h('i', { class: 'rk' }, `${rank + 1}º`) : null),
        h(
          'span',
          { class: 'tc' },
          ...row.nodes.map((n, i) => {
            const goal = plan.next && plan.next.step.row === row.id && plan.next.step.index === i;
            const cls = ['nd', i < taken ? 'on' : '', n.cost >= 3 ? 'key' : '', goal ? 'goal' : ''].filter(Boolean).join(' ');
            return h('i', { class: cls, title: `${gt(n.names)}: ${gt(n.desc)} (${n.cost} ${n.cost === 1 ? 'ponto' : 'pontos'})` }, String(n.cost));
          }),
        ),
        h('span', { class: 'ts' }, `${taken}/${row.nodes.length}`, h('small', null, ` · ${spent} pt`)),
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
      h('b', null, 'Próxima meta: '),
      `${gt(node.names)} (${gt(row.names)} ${plan.next.step.index + 1}): ${gt(node.desc)} `,
      h(
        'span',
        { class: 'qd' },
        `Com ${plan.next.points} pontos: faltam ${more} (${fmt(perkCost(plan.next.points) - cogs)} Engrenagens).`,
      ),
    );
  } else if (points >= maxPerkPoints()) {
    lines.push(h('b', null, 'Você chegou ao limite de pontos.'), ' Agora é só redistribuir quando trocar de herói.');
  } else lines.push('Daqui até o limite de pontos, a sugestão só completa nós pequenos.');
  if (left > 0) lines.push(h('div', { class: 'mut' }, `Sobra ${left} ${left === 1 ? 'ponto' : 'pontos'}: o próximo nó da sugestão custa mais.`));
  $('tree-next').replaceChildren(h('div', null, ...lines));

  $('steps').replaceChildren(
    ...DATA.perks.steps.map((s) => {
      const cost = perkCost(s.points);
      const pct = cost > 0 ? Math.min(100, (cogs / cost) * 100) : 100;
      return h(
        'div',
        { class: points >= s.points ? 'st done' : 'st' },
        h('div', null, h('b', null, s.title), ` · ${s.points} pontos`, h('div', { class: 'mut' }, s.note)),
        h('b', null, `${fmt(cost)} Engrenagens`),
        h('div', { class: 'bar2', 'aria-hidden': 'true' }, h('i', { style: { width: `${pct}%` } })),
      );
    }),
  );
}

/** Partes que não mudam com o estado. */
function renderStatic(): void {
  $('team-rule').textContent = DATA.teams.rule;
  $('team-note').textContent = DATA.teams.note;
  $('perk-note').textContent = DATA.perks.note;
  $('tree-note').textContent = DATA.perks.plan.note;
  $('tree-src').textContent = `Fontes: ${DATA.perks.plan.sources}`;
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

  const meta = DATA.meta;
  $('foot').replaceChildren(
    'Fontes: ',
    ...meta.sources.flatMap((s, i) => [
      h('button', { type: 'button', class: 'link', 'data-act': 'source', 'data-i': String(i), title: `Abrir ${s.url} no navegador` }, s.name),
      ' · ',
    ]),
    `${meta.otherSources.join(' · ')}. Dados de ${meta.dataDate}; confira depois de cada patch. Versão ${boot.version}.`,
  );

  $('keys').replaceChildren(
    ...boot.shortcuts.map((s) =>
      h(
        'li',
        null,
        h('kbd', null, s.accelerator),
        h('span', { class: s.ok ? null : 'bad' }, s.ok ? s.label : `${s.label}. Atalho em uso por outro programa: use o ícone da bandeja.`),
      ),
    ),
  );

  const notice = $('notice');
  if (boot.stateRecovered === 'backup') {
    notice.textContent = 'O arquivo de dados estava corrompido. Recuperei a última cópia boa.';
    notice.hidden = false;
  } else if (boot.stateRecovered === 'reset') {
    notice.textContent =
      'O arquivo de dados estava corrompido e não deu para recuperar: o painel voltou ao zero. O arquivo antigo ficou guardado como state.json.corrupt.';
    notice.hidden = false;
  }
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
  part('pick', [state.hero, r.stage, r.stageAuto, liveRun(), ui.mode, heroMenu], renderPick);
  renderRun();
  renderLive();
}

/** Aplica modo, opacidade e avisos vindos do processo principal. */
function applyUi(): void {
  const app = $('app');
  app.dataset.mode = ui.mode;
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
  $('help').hidden = !(helpOpen || !ui.tipSeen);

  const full = ui.mode === 'full';
  for (const id of FOLDS) $<HTMLDetailsElement>(id).open = full || Boolean(foldOpen[id]);
  $('b-mode').title = full ? 'Voltar ao modo compacto (Ctrl+Shift+M)' : 'Abrir o modo completo (Ctrl+Shift+M)';
}

type Tone = '' | 'live' | 'bad';

/** Problema na escuta (vale para as duas opções). */
function receiverProblem(p: ProbeStatus): string | undefined {
  if (p.state === 'missing') return 'A ligação com o Dota não está instalada neste PC.';
  if (p.state === 'busy') return 'Outro programa está usando a mesma porta. Tento de novo sozinho.';
  if (p.state === 'error') return 'Não consegui ligar a escuta do Dota.';
  if (p.packets === 0 && p.refused > 0) return `Chegou pedido com a chave errada (${fmt(p.refused)}). Nada foi usado.`;
  return undefined;
}

/** Linha do menu de "Preencher sozinho". */
function liveLine(p: ProbeStatus): string {
  if (!p.live) return 'Desligado: herói, ouro e itens só à mão.';
  const problem = receiverProblem(p);
  if (problem) return problem;
  if (p.state === 'receiving') return 'Ligado. Recebendo do Dota agora.';
  return 'Ligado. Herói, ouro e itens vêm do Dota quando você joga.';
}

/** Linha do menu de "Gravar o que o jogo envia". */
function recordLine(p: ProbeStatus): string {
  if (!p.on) return 'Para quando sair patch novo: guarda neste PC tudo o que o Dota envia.';
  const problem = receiverProblem(p);
  if (problem) return problem;
  const n = `${fmt(p.packets)} ${p.packets === 1 ? 'pacote' : 'pacotes'}`;
  const saved = `${fmt(p.saved)} ${p.saved === 1 ? 'retrato guardado' : 'retratos guardados'}`;
  const full = p.full ? ' Limite de espaço atingido: não guardo mais retratos.' : '';
  if (p.state === 'receiving') return `Gravando: ${n}, ${saved}.${full}`;
  return `Ligada. ${saved}.${full}`;
}

/** Faixa do topo do painel: o que está vindo do jogo agora. Vazia quando não há nada a dizer. */
function stripText(p: ProbeStatus): { text: string; tone: Tone } {
  if (!p.live && !p.on) return { text: '', tone: '' };
  const recording = p.on ? ' · gravando' : '';
  const problem = receiverProblem(p);
  if (problem) {
    // Sem a integração instalada, o preenchimento (ligado por padrão) fica quieto.
    if (p.state === 'missing' && !p.on) return { text: '', tone: '' };
    return { text: problem, tone: 'bad' };
  }
  if (p.state === 'receiving') {
    if (!p.live) return { text: `Gravando o que o Dota envia: ${fmt(p.packets)} pacotes.`, tone: 'live' };
    if (!game || game.phase === 'menu') return { text: `Dota aberto. Esperando uma partida do Circo.${recording}`, tone: '' };
    if (!game.circo) return { text: `O Dota está enviando, mas a partida não é do Circo da Loucura.${recording}`, tone: '' };
    if (game.heroName && !game.hero) {
      return { text: `Você está de ${game.heroName}: o painel não tem dicas para esse herói.${recording}`, tone: 'bad' };
    }
    if (!game.heroName) return { text: `Partida do Circo: esperando a escolha de herói.${recording}`, tone: 'live' };
    return { text: `Do jogo: ${hero().short}, ouro e itens.${recording}`, tone: 'live' };
  }
  if (p.packets > 0) return { text: `O Dota parou de enviar. Ouro e itens voltam a ser editáveis.${recording}`, tone: '' };
  return p.on ? { text: 'Gravação ligada. Esperando o Dota.', tone: '' } : { text: '', tone: '' };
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
  // Ouro e itens continuam vindo do jogo.
  if (liveRun() && game) applyGameToRun(game);
  nearChoice = undefined;
  acts.reset();
  commit();
  toast(
    message ?? `Run de ${hero().short} zerada.`,
    {
      label: 'Desfazer',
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
  query = '';
  input('q').value = '';
  nearChoice = undefined;
  openTrees.clear();
  acts.reset();
}

/** Ouro, itens e palpite de ato do pacote vão para a run do herói atual. Devolve se mudou algo. */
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
      changed = true;
    }
  }
  const next = acts.update(info, r.stage);
  if (next) {
    r.stage = next;
    r.stageAuto = true;
    changed = true;
  }
  return changed;
}

/**
 * Um pacote novo do jogo. O jogo manda no herói, no ouro e nos itens; a partida nova zera
 * as lembranças e o ato do herói (com desfazer); o ato muda pelo palpite do mapa.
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
    acts.reset();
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
      resetRun(`Partida nova: lembranças e ato de ${hero().short} zerados.`);
      return;
    }
  }
  if (info.hero && info.hero === state.hero && applyGameToRun(info)) changed = true;
  if (changed) api.saveState(state);
  renderGame();
}

function addCustom(): void {
  const field = input('custom');
  const name = field.value.trim().slice(0, LIMITS.extraLength);
  if (!name) return;
  const r = run();
  if (r.extra.length >= LIMITS.extraCount) {
    toast('Limite de lembranças anotadas atingido.');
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
    if (liveItems()) return;
    addItem(r.inv, key);
  }
  else if (kind === 'souvenir' && hero().souvenirs.some((s) => s.id === key)) {
    if (r.have[key]) delete r.have[key];
    else r.have[key] = true;
  } else return;
  query = '';
  input('q').value = '';
  commit();
}

const actions: Record<string, (d: DOMStringMap) => void> = {
  'hero-menu': () => {
    if (liveRun()) {
      toast('O herói vem do jogo. Para escolher à mão, desligue "Preencher sozinho" no menu.');
      return;
    }
    heroMenu = !heroMenu;
    renderPick();
  },
  hero: (d) => {
    if (!d.id || !DATA.heroes.heroes[d.id] || liveRun()) return;
    heroMenu = false;
    if (d.id === state.hero) {
      renderPick();
      return;
    }
    switchHero(d.id);
    commit();
  },
  stage: (d) => {
    const stage = Number(d.id);
    if (stage >= 1 && stage <= 4) {
      const r = run();
      r.stage = stage as Stage;
      delete r.stageAuto;
      acts.correct(stage as Stage);
      commit();
    }
  },
  tab: (d) => {
    const next = TABS.find((t) => t.id === d.id);
    if (!next) return;
    tab = next.id;
    renderTabs();
    $('scroll').scrollTop = 0;
  },
  mark: (d) => {
    if (d.id && hero().souvenirs.some((s) => s.id === d.id)) {
      run().have[d.id] = true;
      commit();
    }
  },
  souv: (d) => {
    if (!d.id || !hero().souvenirs.some((s) => s.id === d.id)) return;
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
    nearChoice = d.name && d.name !== nearOpenNow ? d.name : null;
    renderNear(itemRows(state.hero, run().inv));
  },
  hit: (d) => applyHit(d.kind, d.key),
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
  'team-toggle': (d) => {
    if (!d.id || !DATA.teams.heroes[d.id]) return;
    const at = state.team.indexOf(d.id);
    if (at >= 0) state.team[at] = 'none';
    else {
      const free = state.team.indexOf('none');
      if (free < 0) return;
      state.team[free] = d.id;
    }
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
    const preset = DATA.teams.presets[Number(d.i)];
    if (!preset) return;
    state.team = [0, 1, 2, 3].map((i) => preset.heroes[i] ?? 'none');
    commit();
  },
  source: (d) => api.openSource(Number(d.i)),
  'click-through': () => {
    setMenu(false);
    api.setClickThrough(true);
  },
  'keep-focus': () => api.setKeepGameFocus(!ui.keepGameFocus),
  probe: () => api.setProbe(!probe.on),
  live: () => api.setLive(!probe.live),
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
  $('items').addEventListener(
    'toggle',
    (e) => {
      const el = e.target as HTMLDetailsElement;
      const name = el.dataset.t;
      if (!name) return;
      if (el.open) openTrees.add(name);
      else openTrees.delete(name);
    },
    true,
  );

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
      renderPick();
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
    renderHits();
    // Mantém os resultados à vista mesmo com o painel rolado.
    $('hits').scrollIntoView({ block: 'nearest' });
  });
  q.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      const first = $('hits').querySelector<HTMLElement>('.hit');
      // Enter adiciona o primeiro resultado e continua no campo; Enter com o campo vazio volta ao jogo.
      if (first) applyHit(first.dataset.kind, first.dataset.key);
      else if (!q.value.trim()) leaveField(q);
    } else if (e.key === 'Escape') {
      query = '';
      q.value = '';
      renderHits();
      leaveField(q);
    }
  });

  const custom = input('custom');
  custom.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') addCustom();
    else if (e.key === 'Escape') leaveField(custom);
  });

  $('notice').addEventListener('click', () => ($('notice').hidden = true));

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
  renderStatic();
  wire();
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
  api.onSettings((next) => {
    ui = next;
    applyUi();
    render();
  });
  api.onShowHelp(() => {
    helpOpen = true;
    applyUi();
    $('scroll').scrollTop = 0;
  });
}

init().catch((err: unknown) => {
  const box = $('scroll');
  box.replaceChildren(h('p', { class: 'notice' }, `Não consegui iniciar o painel: ${String(err)}`));
});
