/** Tela do overlay: modo compacto e modo completo sobre o mesmo estado. */
import { DATA, STAGES, fmt, pt } from '../shared/data';
import {
  addItem,
  buildTree,
  cloneInv,
  evalTips,
  hasItem,
  itemRows,
  nearest,
  perkCost,
  perkPoints,
  removeItem,
  search,
  shoppingList,
  teamChecks,
} from '../shared/engine';
import type { ItemRow, TreeNode } from '../shared/engine';
import { currentRun, emptyRun, LIMITS } from '../shared/state';
import type {
  AppState,
  BootInfo,
  CircoApi,
  HeroData,
  HeroRun,
  ProbeStatus,
  ResizeEdge,
  Stage,
  UiSettings,
} from '../shared/types';
import { $, digits, h, isTextInput, rich } from './dom';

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
const openTrees = new Set<string>();
const foldOpen: Record<string, boolean> = {};
let toastTimer = 0;
let toastAction: (() => void) | undefined;

const run = (): HeroRun => currentRun(state);
const hero = (): HeroData => DATA.heroes.heroes[state.hero] as HeroData;
const input = (id: string): HTMLInputElement => $<HTMLInputElement>(id);

function commit(): void {
  api.saveState(state);
  render();
}

/* ------------------------------------------------------------------ telas */

function renderPick(): void {
  const compact = ui.mode === 'compact';
  $('heroes').replaceChildren(
    ...DATA.heroes.order.map((id) => {
      const d = DATA.heroes.heroes[id] as HeroData;
      return h(
        'button',
        { type: 'button', class: 'segb', 'data-act': 'hero', 'data-id': id, 'aria-pressed': String(id === state.hero), title: d.name },
        compact ? d.short : d.name,
      );
    }),
  );
  $('stages').replaceChildren(
    ...STAGES.map((s) =>
      h(
        'button',
        { type: 'button', class: 'segb', 'data-act': 'stage', 'data-id': String(s.value), 'aria-pressed': String(run().stage === s.value) },
        s.label,
      ),
    ),
  );
}

function renderTabs(): void {
  $('tabs').replaceChildren(
    ...TABS.map((t) =>
      h('button', { type: 'button', class: 'tab', 'data-act': 'tab', 'data-id': t.id, 'aria-current': t.id === tab ? 'page' : null }, t.label),
    ),
  );
  for (const t of TABS) $(`v-${t.id}`).classList.toggle('on', t.id === tab);
}

function renderTips(): void {
  const all = evalTips(state.hero, run());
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
        { class: tip.warn ? 'warn' : null },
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

function nearCard(row: ItemRow, gold: number, open: boolean): HTMLElement {
  const can = gold > 0 && gold >= row.missing;
  const goldPct = row.total > 0 ? Math.min(100 - row.pct, Math.round((Math.min(gold, row.missing) / row.total) * 100)) : 0;
  const hint = can ? 'Dá para fechar agora.' : gold > 0 ? `Com seu ouro faltam ${fmt(row.missing - gold)}.` : '';
  const head = h(
    'button',
    { type: 'button', class: 'nr-h', 'data-act': 'near-toggle', 'data-name': row.name, 'aria-expanded': String(open) },
    h('b', null, pt(row.name)),
    h('span', { class: 'num' }, `${row.pct}% · falta ${fmt(row.missing)}`),
    h(
      'span',
      { class: 'pb', 'aria-hidden': 'true' },
      h('i', { style: { width: `${row.pct}%` } }),
      goldPct > 0 ? h('i', { class: 'g', style: { width: `${goldPct}%` } }) : null,
    ),
    hint ? h('span', { class: 'hint' }, hint) : null,
  );
  const card = h('div', { class: can ? 'nr ok' : 'nr', 'data-item': row.name }, head);
  if (open) {
    const buy = shoppingList(row.name, cloneInv(run().inv));
    card.append(
      h(
        'div',
        { class: 'nr-b' },
        h(
          'div',
          { class: 'buy' },
          ...buy.map((entry) =>
            entry.kind === 'item'
              ? h(
                  'button',
                  {
                    type: 'button',
                    class: gold > 0 && gold >= entry.cost ? 'chip can' : 'chip',
                    'data-act': 'add',
                    'data-name': entry.name,
                    title: 'Toque quando comprar ou achar esta peça',
                  },
                  pt(entry.name),
                  h('span', { class: 'c' }, fmt(entry.cost)),
                )
              : h('span', { class: 'chip rec' }, `receita de ${pt(entry.name)}`, h('span', { class: 'c' }, fmt(entry.cost))),
          ),
        ),
        h('button', { type: 'button', class: 'mini', 'data-act': 'add', 'data-name': row.name }, 'Já tenho este item'),
      ),
    );
  }
  return card;
}

function renderNear(rows: ItemRow[]): void {
  const r = run();
  const out: HTMLElement[] = [];
  for (const row of rows) {
    if (row.done && !hasItem(r.inv, row.name)) {
      out.push(
        h(
          'div',
          { class: 'ready' },
          h('span', null, h('b', null, pt(row.name)), ' está com todas as peças.'),
          h('button', { type: 'button', class: 'mini', 'data-act': 'add', 'data-name': row.name }, 'Montei'),
        ),
      );
    }
  }
  const near = nearest(rows);
  nearOpenNow = nearChoice === undefined ? (near[0]?.name ?? null) : nearChoice;
  for (const row of near) out.push(nearCard(row, r.gold, row.name === nearOpenNow));
  if (out.length === 0) out.push(h('p', { class: 'empty' }, 'Todos os itens da lista estão prontos.'));
  $('near').replaceChildren(...out);
}

function renderBag(): void {
  const inv = run().inv;
  const names = Object.keys(inv)
    .filter((k) => (inv[k] ?? 0) > 0)
    .sort((a, b) => pt(a).localeCompare(pt(b), 'pt-BR'));
  $('bag').replaceChildren(
    ...(names.length
      ? names.map((k) => {
          const qty = inv[k] ?? 0;
          return h(
            'button',
            { type: 'button', class: 'chip own', 'data-act': 'del', 'data-name': k, 'aria-label': `Tirar ${pt(k)} da mochila` },
            pt(k) + (qty > 1 ? ` ×${qty}` : ''),
            h('span', { class: 'c' }, '✕'),
          );
        })
      : [h('p', { class: 'empty' }, 'Vazia. Busque pelo nome ou toque nas peças dos itens.')]),
  );
}

function renderHits(): void {
  const r = run();
  const hits = search(query, state.hero, r);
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

function treeNode(n: TreeNode): HTMLElement {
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
    h('ul', null, ...n.children.map(treeNode), n.recipe ? h('li', { class: 'rc' }, `+ receita ${fmt(n.recipe)}`) : null),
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
        h('div', { class: 'tree' }, h('ul', null, treeNode(buildTree(x.name, cloneInv(inv))))),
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
  $('skills').replaceChildren(...d.skills.map((s) => h('li', null, s)));
  $('skill-note').textContent = d.skillNote;
  $('exch').replaceChildren(...d.exchange.map((x, i) => h('span', null, `${i + 1}º ${x}`)));
  $('aug').textContent = d.augments;
}

function renderRun(): void {
  const r = run();
  const rows = itemRows(state.hero, r.inv);
  renderTips();
  renderNear(rows);
  renderBag();
  renderHits();
  renderSouvenirs();
  renderTree(rows);
  renderInfo();
  const gold = input('gold');
  if (document.activeElement !== gold) gold.value = r.gold ? String(r.gold) : '';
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
    ...Object.entries(heroes).map(([id, d]) => {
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

function renderPerks(): void {
  const cogs = state.cogs;
  const points = perkPoints(cogs);
  $('pts').textContent = String(points);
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
  const field = input('cogs');
  if (document.activeElement !== field) field.value = cogs ? String(cogs) : '';
}

/** Partes que não mudam com o estado. */
function renderStatic(): void {
  $('team-rule').textContent = DATA.teams.rule;
  $('team-note').textContent = DATA.teams.note;
  $('perk-note').textContent = DATA.perks.note;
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

function render(): void {
  renderPick();
  renderTabs();
  renderRun();
  renderTeam();
  renderPerks();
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

/** Texto da gravação do que o jogo envia: uma linha no menu e uma faixa no painel. */
function probeText(p: ProbeStatus): { line: string; strip: string; tone: '' | 'live' | 'bad' } {
  const n = `${fmt(p.packets)} ${p.packets === 1 ? 'pacote' : 'pacotes'}`;
  const saved = `${fmt(p.saved)} ${p.saved === 1 ? 'retrato guardado' : 'retratos guardados'}`;
  if (!p.on) {
    return {
      line: 'Guarda neste PC o que o Dota informa durante a partida. Serve para preparar o preenchimento automático.',
      strip: '',
      tone: '',
    };
  }
  if (p.state === 'missing') {
    const text = 'A ligação com o Dota não está instalada neste PC.';
    return { line: text, strip: `Gravação ligada, mas sem efeito. ${text}`, tone: 'bad' };
  }
  if (p.state === 'busy') {
    const text = 'Outro programa está usando a mesma porta. Tento de novo sozinho.';
    return { line: text, strip: `Gravação parada. ${text}`, tone: 'bad' };
  }
  if (p.state === 'error') {
    const text = 'Não consegui ligar a gravação.';
    return { line: text, strip: text, tone: 'bad' };
  }
  const full = p.full ? ' Limite de espaço atingido: não guardo mais retratos.' : '';
  if (p.state === 'receiving') {
    return {
      line: `Recebendo do Dota: ${n}, ${saved}.${full}`,
      strip: `Gravando o que o Dota envia: ${n}.${full}`,
      tone: 'live',
    };
  }
  if (p.packets === 0 && p.refused > 0) {
    const text = `Chegou pedido com a chave errada (${fmt(p.refused)}). Nada foi gravado.`;
    return { line: text, strip: text, tone: 'bad' };
  }
  if (p.state === 'waiting' && p.packets > 0) {
    const text = `O Dota parou de enviar. ${n} até agora.${full}`;
    return { line: text, strip: `Gravação ligada. ${text}`, tone: '' };
  }
  return { line: 'Ligada. Esperando o Dota enviar dados.', strip: 'Gravação ligada. Esperando o Dota.', tone: '' };
}

function renderProbe(): void {
  const text = probeText(probe);
  $('mi-probe').setAttribute('aria-checked', String(probe.on));
  $('probe-line').textContent = text.line;
  const strip = $('probe');
  strip.hidden = !probe.on;
  strip.textContent = text.strip;
  strip.classList.toggle('live', text.tone === 'live');
  strip.classList.toggle('bad', text.tone === 'bad');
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

function resetRun(): void {
  const id = state.hero;
  const backup = structuredClone(run());
  state.runs[id] = emptyRun();
  nearChoice = undefined;
  commit();
  toast(
    `Run de ${hero().short} zerada.`,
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
  if (kind === 'item') addItem(r.inv, key);
  else if (kind === 'souvenir' && hero().souvenirs.some((s) => s.id === key)) {
    if (r.have[key]) delete r.have[key];
    else r.have[key] = true;
  } else return;
  query = '';
  input('q').value = '';
  commit();
}

const actions: Record<string, (d: DOMStringMap) => void> = {
  hero: (d) => {
    if (!d.id || !DATA.heroes.heroes[d.id] || d.id === state.hero) return;
    state.hero = d.id;
    query = '';
    input('q').value = '';
    nearChoice = undefined;
    openTrees.clear();
    commit();
  },
  stage: (d) => {
    const stage = Number(d.id);
    if (stage >= 1 && stage <= 4) {
      run().stage = stage as Stage;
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
    if (d.name) {
      addItem(run().inv, d.name);
      commit();
    }
  },
  del: (d) => {
    if (d.name) {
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
  reset: resetRun,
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
    run().gold = digits(gold, LIMITS.gold);
    commit();
  });
  const cogs = input('cogs');
  cogs.addEventListener('input', () => {
    state.cogs = digits(cogs, LIMITS.cogs);
    commit();
  });
  for (const field of [gold, cogs]) {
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
}

async function init(): Promise<void> {
  boot = await api.boot();
  state = boot.state;
  ui = boot.settings;
  probe = boot.probe;
  renderStatic();
  wire();
  applyUi();
  renderProbe();
  render();
  api.onProbe((next) => {
    probe = next;
    renderProbe();
  });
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
