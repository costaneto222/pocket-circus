/**
 * O conselho da loja do mercador: do que a loja mostra (src/shared/shop-vision.ts), da fila da build e do ouro,
 * diz o que comprar, quando guardar o ouro e quando pular. Função pura, sem tela.
 *
 * As regras são as que o painel já segue em "Itens da build": a ordem é a da fila (os fixados primeiro), item
 * inteiro vale mais que peça solta, e só se manda comprar o que o ouro paga inteiro; se não paga, guarda.
 * Os preços são os da tabela (data/recipes.json): desconto e peça com aprimoramento mudam o valor na loja.
 */
import { DATA } from './data';
import { buildQueue, buildTree, cloneInv, hasItem, missingGold, queueRows } from './engine';
import type { TreeNode } from './engine';
import type { ShopSight } from './shop-vision';
import type { BuildKind, HeroRun } from './types';

/**
 * O que o item oferecido é para a build:
 * `target` = é um item da fila; `part` = é peça de um item da fila; `have` = é da build e já está pronto;
 * `none` = a build não usa.
 */
export type ShopUse = 'target' | 'part' | 'have' | 'none';

export interface ShopLine {
  /** Item oferecido (nome em inglês). */
  name: string;
  /** Veio da oferta por tempo limitado. */
  deal: boolean;
  use: ShopUse;
  /** O item da fila a que ele serve (ele mesmo, se é da fila). */
  goal?: string;
  /** Posição desse item na fila (0 = o da vez). */
  rank?: number;
  /** Ouro que falta para ter o item oferecido inteiro, contando o que já está na mochila (preço de tabela). */
  missing: number;
  /** O ouro paga o item inteiro. */
  affordable: boolean;
}

export type ShopVerdict = 'buy' | 'save' | 'skip';

export interface ShopAdvice {
  verdict: ShopVerdict;
  /** O item a comprar (`buy`) ou para o qual guardar o ouro (`save`). */
  pick?: ShopLine;
  /** Com `buy`: o ouro passa por pouco, e um aprimoramento na peça pode faltar. */
  tight: boolean;
  /** Tudo o que a loja oferece, na ordem da tela (itens e, no fim, a oferta por tempo limitado). */
  lines: ShopLine[];
  /** Peças do item da vez que estão à venda soltas nesta loja (quando o próprio item não foi oferecido). */
  pieces: { goal: string; names: string[] };
}

/** Folga de ouro abaixo da qual o conselho de comprar avisa para conferir o total na loja. */
export const TIGHT_GOLD = 300;

/** O item `name` ainda falta em algum ponto da árvore (um nó que não está na mochila). */
function stillNeeded(node: TreeNode, name: string): boolean {
  if (node.owned) return false;
  if (node.name === name) return true;
  return (node.children ?? []).some((child) => stillNeeded(child, name));
}

/** Conselho para a loja que `sight` descreve, com a run atual do herói. */
export function shopAdvice(sight: ShopSight, heroId: string, kind: BuildKind, run: Pick<HeroRun, 'inv' | 'pins' | 'gold'>): ShopAdvice {
  const rows = queueRows(heroId, kind, run);
  const { queue } = buildQueue(rows);
  const trees = queue.map((row) => buildTree(row.name, cloneInv(run.inv)));
  const inBuild = new Set(rows.map((row) => row.name));

  const lineFor = (name: string, deal: boolean): ShopLine => {
    const known = Boolean(DATA.recipes[name]);
    const missing = known ? missingGold(name, cloneInv(run.inv)) : 0;
    const line: ShopLine = { name, deal, use: 'none', missing, affordable: false };
    if (!known) return line;
    const rank = trees.findIndex((tree) => stillNeeded(tree, name));
    if (rank < 0) {
      if (inBuild.has(name) || hasItem(run.inv, name)) line.use = 'have';
      return line;
    }
    const goal = queue[rank]!.name;
    line.use = goal === name ? 'target' : 'part';
    line.goal = goal;
    line.rank = rank;
    line.affordable = missing > 0 && run.gold >= missing;
    return line;
  };

  const seen = new Set<string>();
  const lines: ShopLine[] = [];
  for (const [name, deal] of [...sight.offers.map((o) => [o.name, false] as const), ...sight.deals.map((n) => [n, true] as const)]) {
    if (seen.has(name)) continue;
    seen.add(name);
    lines.push(lineFor(name, deal));
  }

  // O melhor: o que serve ao item mais à frente na fila; no empate, o item da fila antes da peça.
  const useful = lines
    .filter((l) => l.use === 'target' || l.use === 'part')
    .sort((a, b) => a.rank! - b.rank! || Number(b.use === 'target') - Number(a.use === 'target'));
  const pick = useful.find((l) => l.affordable) ?? useful[0];
  const verdict: ShopVerdict = !pick ? 'skip' : pick.affordable ? 'buy' : 'save';

  // Peças do item da vez à venda soltas (nas colunas de outros itens), quando o item da vez não foi oferecido.
  const current = queue[0];
  const names: string[] = [];
  if (current && !lines.some((l) => l.goal === current.name)) {
    const tree = trees[0]!;
    for (const piece of [...sight.offers.flatMap((o) => o.pieces), ...sight.loose]) {
      if (!names.includes(piece) && stillNeeded(tree, piece)) names.push(piece);
    }
  }

  return {
    verdict,
    ...(pick ? { pick } : {}),
    tight: verdict === 'buy' && pick !== undefined && run.gold - pick.missing < TIGHT_GOLD,
    lines,
    pieces: { goal: current?.name ?? '', names },
  };
}
