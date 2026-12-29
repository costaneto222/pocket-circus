/**
 * Regras do painel, sem tela: receitas, mochila, itens mais próximos, dicas,
 * Engrenagens, composição e busca. Tudo função pura sobre os dados de data/.
 */
import { allSouvenirs, DATA, heroBuild, heroTips, pt } from './data';
import type { BuildKind, DamageRole, HeroRun, Inv, Tip, TipCondition, TipEntry } from './types';
import { ptBR, type UiText } from './ui-text/pt-BR';

const R = DATA.recipes;

export function cloneInv(inv: Inv): Inv {
  return { ...inv };
}

export function hasItem(inv: Inv, name: string): boolean {
  return (inv[name] ?? 0) > 0;
}

/**
 * Ouro que falta para montar `name`, gastando o que há em `inv`.
 * Altera `inv` (passe uma cópia): cada peça da mochila só conta uma vez.
 */
export function missingGold(name: string, inv: Inv): number {
  if (hasItem(inv, name)) {
    inv[name] = (inv[name] ?? 0) - 1;
    return 0;
  }
  const r = R[name];
  if (!r) return 0;
  if (!r.components) return r.cost;
  let sum = r.recipe ?? 0;
  for (const c of r.components) sum += missingGold(c, inv);
  return sum;
}

export interface ShopEntry {
  kind: 'item' | 'recipe';
  /** Nome em inglês do item; para receita, o item que ela monta. */
  name: string;
  cost: number;
}

/** O que falta comprar para montar `name`. Altera `inv` (passe uma cópia). */
export function shoppingList(name: string, inv: Inv, out: ShopEntry[] = []): ShopEntry[] {
  if (hasItem(inv, name)) {
    inv[name] = (inv[name] ?? 0) - 1;
    return out;
  }
  const r = R[name];
  if (!r) return out;
  if (!r.components) {
    out.push({ kind: 'item', name, cost: r.cost });
    return out;
  }
  for (const c of r.components) shoppingList(c, inv, out);
  if (r.recipe) out.push({ kind: 'recipe', name, cost: r.recipe });
  return out;
}

export function shopLabel(entry: ShopEntry, text: UiText = ptBR): string {
  return entry.kind === 'recipe' ? text.shop.recipeOf(pt(entry.name)) : pt(entry.name);
}

/** Põe um item na mochila; se for montado, as partes dele saem da mochila. */
export function addItem(inv: Inv, name: string): void {
  const r = R[name];
  if (!r) return;
  if (r.components) for (const c of r.components) missingGold(c, inv);
  for (const k of Object.keys(inv)) if ((inv[k] ?? 0) <= 0) delete inv[k];
  inv[name] = (inv[name] ?? 0) + 1;
}

export function removeItem(inv: Inv, name: string): void {
  const n = (inv[name] ?? 0) - 1;
  if (n > 0) inv[name] = n;
  else delete inv[name];
}

export interface ItemRow {
  name: string;
  note: string;
  index: number;
  total: number;
  missing: number;
  /** Progresso de 0 a 100, arredondado. */
  pct: number;
  done: boolean;
  /** Posição entre os fixados (0 = o primeiro que o jogador fixou). */
  pin?: number;
  /** Item de fora da build, que só está na fila porque foi fixado. */
  extra?: boolean;
}

function itemRow(name: string, note: string, index: number, inv: Inv): ItemRow {
  const total = R[name]?.cost ?? 0;
  const missing = missingGold(name, cloneInv(inv));
  return {
    name,
    note,
    index,
    total,
    missing,
    pct: total > 0 ? Math.round(((total - missing) / total) * 100) : 0,
    done: missing === 0,
  };
}

/** Situação de cada item-alvo do herói, na ordem da build. */
export function itemRows(heroId: string, kind: BuildKind, inv: Inv): ItemRow[] {
  const build = heroBuild(heroId, kind);
  if (!build) return [];
  return build.items.map((item, index) => itemRow(item.name, item.note, index, inv));
}

/**
 * Linhas da fila: a build do herói, marcando os fixados, e depois os itens fixados de fora da build
 * (só enquanto estão fixados).
 */
export function queueRows(heroId: string, kind: BuildKind, run: Pick<HeroRun, 'inv' | 'pins'>): ItemRow[] {
  const rows = itemRows(heroId, kind, run.inv);
  const pins = (run.pins ?? []).filter((name) => R[name]);
  const inBuild = new Set(rows.map((r) => r.name));
  for (const name of pins) {
    if (!inBuild.has(name)) rows.push({ ...itemRow(name, '', rows.length, run.inv), extra: true });
  }
  for (const row of rows) {
    const at = pins.indexOf(row.name);
    if (at >= 0) row.pin = at;
  }
  return rows;
}

export type PinResult = 'pinned' | 'unpinned' | 'owned' | 'full' | 'unknown';

/**
 * Fixa o item no topo da fila (depois dos que já estavam fixados) ou, se já estava, desfixa.
 * Item que já está na mochila não se fixa: ele já está pronto.
 */
export function togglePin(run: HeroRun, name: string, limit: number): PinResult {
  if (!R[name]) return 'unknown';
  const pins = run.pins ?? [];
  if (pins.includes(name)) {
    const rest = pins.filter((n) => n !== name);
    if (rest.length) run.pins = rest;
    else delete run.pins;
    return 'unpinned';
  }
  if (hasItem(run.inv, name)) return 'owned';
  if (pins.length >= limit) return 'full';
  run.pins = [...pins, name];
  return 'pinned';
}

/** O item fixado que ficou pronto (chegou à mochila) sai da fixação. Devolve se mudou algo. */
export function settlePins(run: HeroRun): boolean {
  if (!run.pins) return false;
  const keep = run.pins.filter((name) => R[name] && !hasItem(run.inv, name));
  if (keep.length === run.pins.length) return false;
  if (keep.length) run.pins = keep;
  else delete run.pins;
  return true;
}

/** Os itens mais perto de ficar prontos: primeiro os já começados (menos ouro faltando), depois a ordem da build. */
export function nearest(rows: ItemRow[], count = 3): ItemRow[] {
  return rows
    .filter((x) => !x.done)
    .sort((a, b) => {
      const started = Number(b.pct > 0) - Number(a.pct > 0);
      if (started) return started;
      return a.pct > 0 ? a.missing - b.missing : a.index - b.index;
    })
    .slice(0, count);
}

/**
 * Fila da build: primeiro os itens que o jogador fixou (na ordem em que fixou), depois os itens-alvo na
 * ordem do guia. Os prontos saem da fila; o primeiro que falta é o da vez.
 */
export function buildQueue(rows: ItemRow[]): { done: ItemRow[]; queue: ItemRow[] } {
  // Os fixados vêm primeiro, na ordem em que o jogador fixou; o resto segue a build.
  const order = (r: ItemRow): number => r.pin ?? Number.MAX_SAFE_INTEGER;
  return {
    done: rows.filter((r) => r.done),
    queue: rows.filter((r) => !r.done).sort((a, b) => order(a) - order(b) || a.index - b.index),
  };
}

export interface BuyNow {
  /** Item da vez (nome em inglês). */
  target: string;
  /** Compras que o ouro já paga, na ordem em que entram na receita. */
  buy: ShopEntry[];
  /** Ouro que essas compras gastam. */
  spend: number;
  /** A compra seguinte, que o ouro ainda não paga. */
  next?: ShopEntry;
  /** Ouro que falta para a compra seguinte. */
  short: number;
  /** O ouro fecha o item da vez inteiro. */
  closes: boolean;
}

/**
 * O que comprar agora para o item da vez: percorre a árvore dele na ordem (peças e, por
 * último, a receita) e pega cada compra que o ouro que sobra ainda paga. A receita de uma
 * parte só entra quando todas as peças dela já estão compradas ou cabem no ouro. A
 * primeira compra que não cabe é a "próxima".
 */
export function buyNow(target: string, inv: Inv, gold: number): BuyNow {
  const work = cloneInv(inv);
  const buy: ShopEntry[] = [];
  let spend = 0;
  let next: ShopEntry | undefined;
  let needed = 0;
  const take = (entry: ShopEntry): boolean => {
    needed++;
    if (spend + entry.cost <= gold) {
      buy.push(entry);
      spend += entry.cost;
      return true;
    }
    next ??= entry;
    return false;
  };
  /** Devolve se `name` fica pronto com o que já tem mais o que entrou na compra. */
  const walk = (name: string): boolean => {
    if (hasItem(work, name)) {
      work[name] = (work[name] ?? 0) - 1;
      return true;
    }
    const r = R[name];
    if (!r) return true;
    if (!r.components) return take({ kind: 'item', name, cost: r.cost });
    let complete = true;
    for (const c of r.components) if (!walk(c)) complete = false;
    if (!r.recipe) return complete;
    if (!complete) {
      needed++;
      next ??= { kind: 'recipe', name, cost: r.recipe };
      return false;
    }
    return take({ kind: 'recipe', name, cost: r.recipe });
  };
  const ready = walk(target);
  return {
    target,
    buy,
    spend,
    next,
    short: next ? Math.max(0, next.cost - (gold - spend)) : 0,
    closes: ready && needed > 0,
  };
}

export interface TreeNode {
  name: string;
  owned: boolean;
  cost: number;
  children?: TreeNode[];
  recipe?: number;
}

/** Árvore de componentes de `name`. Altera `inv` (passe uma cópia). */
export function buildTree(name: string, inv: Inv): TreeNode {
  const r = R[name];
  const cost = r?.cost ?? 0;
  if (hasItem(inv, name)) {
    inv[name] = (inv[name] ?? 0) - 1;
    return { name, owned: true, cost };
  }
  if (!r?.components) return { name, owned: false, cost };
  const node: TreeNode = {
    name,
    owned: false,
    cost,
    children: r.components.map((c) => buildTree(c, inv)),
  };
  if (r.recipe) node.recipe = r.recipe;
  return node;
}

/**
 * Lembranças marcadas que não são núcleo da build, mais as anotadas à mão. A marcada que só existe na outra
 * build também conta: ela ocupa um espaço como qualquer outra.
 */
export function extrasCount(heroId: string, kind: BuildKind, run: HeroRun): number {
  const build = heroBuild(heroId, kind);
  if (!build) return run.extra.length;
  const core = new Set(build.souvenirs.filter((s) => s.tag === 'n').map((s) => s.id));
  return allSouvenirs(heroId).filter((s) => run.have[s.id] && !core.has(s.id)).length + run.extra.length;
}

function matches(cond: TipCondition | undefined, heroId: string, run: HeroRun, extras: number): boolean {
  if (!cond) return true;
  if (cond.role && !cond.role.some((role) => DATA.teams.heroes[heroId]?.roles.includes(role))) return false;
  if (cond.have && !cond.have.every((id) => run.have[id])) return false;
  if (cond.lack && !cond.lack.every((id) => !run.have[id])) return false;
  if (cond.bag && !cond.bag.every((n) => hasItem(run.inv, n))) return false;
  if (cond.noBag && !cond.noBag.every((n) => !hasItem(run.inv, n))) return false;
  if (cond.stageMin !== undefined && run.stage < cond.stageMin) return false;
  if (cond.stageMax !== undefined && run.stage > cond.stageMax) return false;
  if (cond.extrasMin !== undefined && extras < cond.extrasMin) return false;
  return true;
}

export interface TipOut {
  text: string;
  warn: boolean;
  /** Lembrança que a dica manda buscar (vira o botão "Peguei"). */
  mark?: string;
  /** Dica de dano: o papel e se ele falta no time (a tela escreve a abertura). */
  damage?: { role: DamageRole; gap: boolean };
}

function resolveTips(entries: TipEntry[], heroId: string, run: HeroRun, extras: number, out: TipOut[]): void {
  for (const entry of entries) {
    const tip: Tip | undefined =
      'firstOf' in entry
        ? entry.firstOf.find((t) => matches(t.when, heroId, run, extras))
        : matches(entry.when, heroId, run, extras)
          ? entry
          : undefined;
    if (!tip) continue;
    const warn = Boolean(tip.warn) || (tip.warnFromStage !== undefined && run.stage >= tip.warnFromStage);
    const res: TipOut = { text: tip.text.replaceAll('{extras}', String(extras)), warn };
    if (tip.mark && !run.have[tip.mark]) res.mark = tip.mark;
    out.push(res);
  }
}

/**
 * Lista "O que fazer agora" para o herói, a build e a run. A dica de dano (pelo que falta no time marcado, ou
 * pelo papel do herói) entra logo depois da primeira dica do herói, para aparecer também no modo compacto.
 */
export function evalTips(heroId: string, kind: BuildKind, run: HeroRun, team: string[] = []): TipOut[] {
  const extras = extrasCount(heroId, kind, run);
  const out: TipOut[] = [];
  resolveTips(heroTips(heroId, kind), heroId, run, extras, out);
  const advice = damageAdvice(heroId, team);
  if (advice) {
    out.splice(Math.min(1, out.length), 0, { text: advice.text, warn: false, damage: { role: advice.role, gap: advice.gap } });
  }
  resolveTips(DATA.tips.general, heroId, run, extras, out);
  return out;
}

/** Os papéis de dano, na ordem de prioridade (chefe primeiro: é o que decide a run). */
export const DAMAGE_ROLES: readonly DamageRole[] = ['boss', 'aoe'];

/**
 * Papéis de dano que faltam no time marcado. Só conta com o herói do jogador no time: sem ele, o time marcado
 * é de outra partida (ou o padrão) e não diz nada sobre esta.
 */
export function damageGaps(team: string[], heroId: string): DamageRole[] {
  if (!team.includes(heroId)) return [];
  const missing = new Set(teamChecks(team).filter((c) => !c.ok).map((c) => c.role));
  return DAMAGE_ROLES.filter((role) => missing.has(role));
}

export interface DamageAdvice {
  role: DamageRole;
  text: string;
  /** O papel falta no time marcado (senão é o papel do próprio herói). */
  gap: boolean;
}

/**
 * A dica de dano do herói: o papel que falta no time (chefe antes de área), ou, com o time completo ou sem o
 * herói nele, o papel de dano do próprio herói (chefe se ele não tem nenhum dos dois).
 */
export function damageAdvice(heroId: string, team: string[]): DamageAdvice | undefined {
  const d = DATA.tips.damage?.[heroId];
  if (!d) return undefined;
  const gap = damageGaps(team, heroId).find((role) => d[role]);
  if (gap) return { role: gap, text: d[gap]!, gap: true };
  const roles = DATA.teams.heroes[heroId]?.roles ?? [];
  const own = DAMAGE_ROLES.find((role) => roles.includes(role) && d[role]) ?? DAMAGE_ROLES.find((role) => d[role]);
  return own ? { role: own, text: d[own]!, gap: false } : undefined;
}

/** Separa "**negrito**" do texto comum, para montar a tela sem HTML solto. */
export function splitBold(text: string): { text: string; bold: boolean }[] {
  return text
    .split('**')
    .map((part, i) => ({ text: part, bold: i % 2 === 1 }))
    .filter((p) => p.text !== '');
}

/** Engrenagens necessárias para ter `points` pontos na Troca Estranha. */
export function perkCost(points: number): number {
  const { firstCost, costStep } = DATA.perks;
  return (points * (2 * firstCost + costStep * (points - 1))) / 2;
}

/** Pontos que cabem em `cogs` Engrenagens. */
export function perkPoints(cogs: number): number {
  let n = 0;
  while (n < 10_000 && perkCost(n + 1) <= cogs) n++;
  return n;
}

/** Limite de pontos da Troca Estranha (o jogo não deixa comprar mais). */
export function maxPerkPoints(): number {
  return DATA.tree.pointCost.max ?? 80;
}

/** Um nó da árvore na ordem de compra: linha, posição (0 = primeiro) e custo em pontos. */
export interface TreeStep {
  row: string;
  index: number;
  cost: number;
}

/** As três linhas que a build prioriza, como ids da árvore (data/heroes.json guarda o nome em português). */
export function heroTreeRows(heroId: string, kind: BuildKind): string[] {
  const byName = new Map(DATA.tree.rows.map((r) => [r.names['pt-BR'], r.id]));
  return (heroBuild(heroId, kind)?.exchange ?? []).flatMap((name) => byName.get(name) ?? []);
}

/** Ordem em que o herói deve comprar os 64 nós (cada nó depois do anterior da mesma linha). */
export function treeOrder(heroId: string, kind: BuildKind): TreeStep[] {
  const mine = heroTreeRows(heroId, kind);
  const rows = new Map(DATA.tree.rows.map((r) => [r.id, r]));
  const done: Record<string, number> = {};
  const out: TreeStep[] = [];
  const add = (id: string | undefined, upTo: number): void => {
    const row = id ? rows.get(id) : undefined;
    if (!row) return;
    const end = Math.min(upTo, row.nodes.length);
    for (let i = done[row.id] ?? 0; i < end; i++) out.push({ row: row.id, index: i, cost: row.nodes[i]!.cost });
    done[row.id] = Math.max(done[row.id] ?? 0, end);
  };
  const { start, role, rest } = DATA.perks.plan;
  for (const [ref, upTo] of [...start, ...role, ...rest]) {
    add(ref.startsWith('#') ? mine[Number(ref.slice(1)) - 1] : ref, upTo);
  }
  for (const row of DATA.tree.rows) add(row.id, row.nodes.length);
  return out;
}

export interface TreePlan {
  /** Quantos nós comprar em cada linha (sempre do primeiro em diante). */
  counts: Record<string, number>;
  /** Pontos usados (nunca passa dos que o jogador tem). */
  used: number;
  /** Próximo nó grande (de 3 pontos ou mais) da ordem e quantos pontos no total ele pede. */
  next: { step: TreeStep; points: number } | null;
}

/**
 * Como a árvore deve estar com `points` pontos: segue a ordem do herói; quando um nó não cabe, a linha
 * para ali e os pontos que sobram vão para nós mais baratos das linhas seguintes.
 */
export function treePlan(heroId: string, kind: BuildKind, points: number): TreePlan {
  const order = treeOrder(heroId, kind);
  const counts: Record<string, number> = Object.fromEntries(DATA.tree.rows.map((r) => [r.id, 0]));
  const stopped = new Set<string>();
  let used = 0;
  for (const s of order) {
    if (stopped.has(s.row) || counts[s.row] !== s.index) continue;
    if (used + s.cost <= points) {
      counts[s.row] = s.index + 1;
      used += s.cost;
    } else stopped.add(s.row);
  }
  let total = 0;
  let next: TreePlan['next'] = null;
  for (const s of order) {
    total += s.cost;
    if (s.cost >= 3 && (counts[s.row] ?? 0) <= s.index) {
      next = total <= maxPerkPoints() ? { step: s, points: total } : null;
      break;
    }
  }
  return { counts, used, next };
}

export interface TeamCheck {
  role: string;
  label: string;
  count: number;
  min: number;
  ok: boolean;
}

/**
 * Heróis que cobrem o papel e ainda não estão no time, do mais forte para o mais fraco (força no nosso
 * levantamento, data/survey.json; empate, ordem alfabética).
 */
export function teamCovers(team: string[], role: string, limit = 5): string[] {
  const heroes = DATA.teams.heroes;
  const strength = (id: string): number => DATA.survey.heroes[id]?.strength ?? 0;
  return Object.keys(heroes)
    .filter((id) => !team.includes(id) && heroes[id]!.roles.includes(role))
    .sort((a, b) => strength(b) - strength(a) || heroes[a]!.name.localeCompare(heroes[b]!.name))
    .slice(0, limit);
}

export function teamChecks(team: string[]): TeamCheck[] {
  const count: Record<string, number> = {};
  for (const id of team) {
    for (const role of DATA.teams.heroes[id]?.roles ?? []) count[role] = (count[role] ?? 0) + 1;
  }
  return DATA.teams.needs.map((n) => {
    const c = count[n.role] ?? 0;
    return { role: n.role, label: n.label, count: c, min: n.min, ok: c >= n.min };
  });
}

/** Minúsculas, sem acento, sem apóstrofo e sem pontuação: "Watcher's Gaze" -> "watchers gaze". */
export function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export interface SearchHit {
  kind: 'item' | 'souvenir';
  /** Nome em inglês do item ou id da lembrança. */
  key: string;
  label: string;
  sub: string;
  owned: boolean;
}

function rank(query: string, candidates: string[]): number {
  let best = 0;
  for (const c of candidates) {
    if (c === query) best = Math.max(best, 4);
    else if (c.startsWith(query)) best = Math.max(best, 3);
    else if (c.includes(' ' + query)) best = Math.max(best, 2);
    else if (c.includes(query)) best = Math.max(best, 1);
  }
  return best;
}

/** Busca itens (nome em português ou inglês) e lembranças do herói (as da build primeiro). */
export function search(query: string, heroId: string, kind: BuildKind, run: HeroRun, limit = 6, text: UiText = ptBR): SearchHit[] {
  const q = normalize(query);
  if (!q) return [];
  const hits: { hit: SearchHit; score: number; order: number }[] = [];
  let order = 0;

  // A busca acha as lembranças das duas builds; a etiqueta é a da build escolhida.
  const build = heroBuild(heroId, kind);
  const inBuild = new Set(build?.souvenirs.map((s) => s.id));
  const souvenirs = [...(build?.souvenirs ?? []), ...allSouvenirs(heroId).filter((s) => !inBuild.has(s.id))];
  for (const s of souvenirs) {
    const score = rank(q, [normalize(s.name)]);
    if (score) {
      hits.push({
        hit: {
          kind: 'souvenir',
          key: s.id,
          label: s.name,
          sub: text.search.souvenir(DATA.heroes.tags[s.tag]),
          owned: Boolean(run.have[s.id]),
        },
        // Lembrança do herói vem antes de item com a mesma força de casamento.
        score: score + 0.5,
        order: order++,
      });
    }
  }

  for (const name of Object.keys(R)) {
    const ptName = pt(name);
    const score = rank(q, [normalize(ptName), normalize(name)]);
    if (score) {
      const qty = run.inv[name] ?? 0;
      hits.push({
        hit: {
          kind: 'item',
          key: name,
          label: ptName,
          sub: ptName === name ? text.search.item : text.search.itemEn(name),
          owned: qty > 0,
        },
        score,
        order: order++,
      });
    }
  }

  return hits
    .sort((a, b) => b.score - a.score || a.hit.label.length - b.hit.label.length || a.order - b.order)
    .slice(0, limit)
    .map((h) => h.hit);
}

/** Acha um item pelo nome exato, em português ou inglês (sem ligar para acento ou caixa). */
export function findItem(name: string): string | undefined {
  const q = normalize(name);
  if (!q) return undefined;
  return Object.keys(R).find((n) => normalize(n) === q || normalize(pt(n)) === q);
}
