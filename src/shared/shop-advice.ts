/**
 * O conselho da loja do mercador: do que a loja mostra (src/shared/shop-vision.ts), da fila da build e do ouro,
 * diz o que comprar, quando guardar o ouro e quando pular. Função pura, sem tela.
 *
 * As regras são as que o painel já segue em "Itens da build": a ordem é a da fila (os fixados primeiro), item
 * inteiro vale mais que peça solta, e só se manda comprar o que o ouro paga inteiro; se não paga, guarda.
 * Uma exceção, pedida pelo Costa: o que é da build e está com desconto passa à frente da fila, quando o ouro paga
 * e o desconto deixa o preço abaixo do de tabela (peça com aprimoramento embutido e desconto pode sair mais cara
 * que a peça simples: aí o desconto só aparece, não fura a fila).
 *
 * Os preços são os que a loja escreve (o "TOTAL" de cada item, o preço de cada peça e o da oferta), lidos da foto.
 * Onde a leitura falhou, vale o da tabela (data/recipes.json e data/shop.json), e a linha avisa (`read`).
 *
 * Como a loja faz o preço (medido em 30 lojas de uma partida gravada e conferido nos arquivos do modo):
 * preço = (tabela + aprimoramento embutido) x (100% + maldição da loja - desconto). O aprimoramento soma um valor
 * fixo por raridade, o desconto é por peça (20%, e até 25% com a Troca Estranha) e a oferta por tempo limitado
 * tem sempre 20%. Com o preço lido, o de tabela e o selo de desconto, a conta diz quanto é aprimoramento e
 * quanto o jogador economiza.
 *
 * Os aprimoramentos que a foto mostra (o embutido em cada peça e o avulso da vitrine) vão numa lista à parte, com
 * a habilidade, a raridade, a maldição e se a dica de aprimoramentos da build cita aquela habilidade. Eles não
 * mudam o veredito: quem decide se o aprimoramento vale o ouro é o jogador.
 */
import { DATA, heroBuild } from './data';
import { ptText } from './data-i18n';
import { buildQueue, buildTree, cloneInv, hasItem, missingGold, queueRows } from './engine';
import type { TreeNode } from './engine';
import { AUGMENT_RARITY } from './shop-vision';
import type { ShopOffer, ShopSight } from './shop-vision';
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
  /** É uma peça com desconto, vendida na coluna deste item (e não um item oferecido). */
  column?: string;
  use: ShopUse;
  /** O item da fila a que ele serve (ele mesmo, se é da fila). */
  goal?: string;
  /** Posição desse item na fila (0 = o da vez). */
  rank?: number;
  /**
   * Ouro que a loja cobra agora por ele. Com `read`, é o número escrito na loja (já com aprimoramento, desconto e
   * peça comprada); sem, é o da tabela, descontando o que já está na mochila.
   */
  missing: number;
  /** O preço foi lido da loja. */
  read: boolean;
  /** O ouro paga o item inteiro. */
  affordable: boolean;
  /** Desconto dele mesmo, em % (oferta por tempo limitado ou peça com o selo). */
  off?: number;
  /** Com `off`: quanto o preço fica abaixo do de tabela, em ouro (só vem quando fica abaixo). */
  saving?: number;
  /** Num item oferecido: quanto os descontos das peças tiram do total, em ouro. */
  cut?: number;
  /** Ouro que os aprimoramentos embutidos (o dele ou os das peças dele) somam ao preço de tabela. */
  extra?: number;
  /** Quantas peças à venda vêm com maldição: as da coluna do item oferecido, ou 1 na linha de uma peça. */
  curse?: number;
}

/** Um aprimoramento visto na loja: o embutido numa peça ou o avulso da vitrine. */
export interface ShopAugment {
  /** A habilidade que ele melhora (nome interno, como em data/augments.json); texto vazio = não reconhecida. */
  ability: string;
  /** 1 comum, 2 incomum, 3 raro (`AUGMENT_RARITY` do leitor). */
  rarity: number;
  /** Vem com maldição. */
  curse: boolean;
  /** A peça que o traz (nome em inglês). Sem o campo, é o avulso da vitrine. */
  piece?: string;
  /** O preço escrito: o da peça, com o aprimoramento dentro, ou o do avulso da vitrine (0 = não lido). */
  cost: number;
  /** A dica de aprimoramentos da build cita esta habilidade. */
  wanted: boolean;
}

export type ShopVerdict = 'buy' | 'save' | 'skip';

export interface ShopAdvice {
  verdict: ShopVerdict;
  /** O item a comprar (`buy`) ou para o qual guardar o ouro (`save`). */
  pick?: ShopLine;
  /** Com `buy` de algo com desconto: o ouro que sobra ainda paga este, o que a fila pedia. */
  also?: ShopLine;
  /** Com `buy`: o preço é o da tabela e o ouro passa por pouco; um aprimoramento na peça pode faltar. */
  tight: boolean;
  /**
   * Tudo o que a loja oferece, na ordem da tela: os itens, cada um seguido das peças dele que servem à build e
   * estão com desconto de verdade (abaixo da tabela), e no fim a oferta por tempo limitado.
   */
  lines: ShopLine[];
  /**
   * Peças do item da vez que estão à venda soltas nesta loja (quando o próprio item não foi oferecido), com o
   * preço de cada uma (0 = não lido).
   */
  pieces: { goal: string; names: string[]; costs: number[] };
  /**
   * Os aprimoramentos à venda, na ordem da tela: os das peças, coluna por coluna, e no fim o da vitrine. A peça
   * sem preço escrito fica de fora: é a que o jogador já tem (o jogo mostra a caixa dela apagada).
   */
  augments: ShopAugment[];
  /** As peças à venda que vêm só com maldição (a caixa vermelha, sem aprimoramento), na ordem da tela. */
  cursed: string[];
}

/** Folga de ouro abaixo da qual o conselho de comprar pelo preço de tabela avisa para conferir o total na loja. */
export const TIGHT_GOLD = 300;

/** Quanto um aprimoramento embutido soma ao preço, por raridade: nenhum, comum, incomum, raro e lendário. */
const AUGMENT_ADDS = [0, 250, 500, 800, 1200] as const;
/** Os descontos de uma peça, em %: 20, e até 5 pontos a mais pela Troca Estranha. */
const SALE_OFFS = [20, 21, 22, 23, 24, 25] as const;
/** O desconto da oferta por tempo limitado e o que se supõe quando a conta não diz qual é. */
const USUAL_OFF = 20;
/** O quanto a loja inteira pode estar mais barata (lembrança) ou mais cara (maldições), em pontos percentuais. */
const SHOP_SHIFT = { min: -10, max: 12 };
/** Folga da conta, em ouro: o jogo arredonda. */
const NEAR = 1.5;

/** A letra faz parte de uma palavra (serve para não achar um nome dentro de outro). */
const isLetter = (ch: string | undefined): boolean => ch !== undefined && ch.toLowerCase() !== ch.toUpperCase();

/**
 * As habilidades do herói cujo aprimoramento a build pede: as que a dica de aprimoramentos da build (o texto de
 * `augments` em data/heroes.json) cita pelo nome. A procura é no texto em português, seja qual for a língua da
 * tela, e sem o que vem entre parênteses no nome ("Machados Giratórios (Longo Alcance)").
 */
export function wantedAugments(heroId: string, kind: BuildKind): string[] {
  const build = heroBuild(heroId, kind);
  if (!build) return [];
  const solo = kind === 'solo' && DATA.heroes.heroes[heroId]?.solo?.augments !== undefined;
  const text = ptText(`heroes.${heroId}${solo ? '.solo' : ''}.augments`, build.augments).toLowerCase();
  return (DATA.augments.heroes[heroId] ?? []).filter((ability) => {
    const name = (DATA.augments.abilities[ability]?.names['pt-BR'] ?? '').replace(/\s*\(.*?\)\s*$/, '').toLowerCase();
    if (!name) return false;
    for (let at = text.indexOf(name); at >= 0; at = text.indexOf(name, at + 1)) {
      if (!isLetter(text[at - 1]) && !isLetter(text[at + name.length])) return true;
    }
    return false;
  });
}

/** O preço de tabela do item inteiro (0 = o painel não conhece). */
function listCost(name: string): number {
  return DATA.recipes[name]?.cost ?? DATA.shop.items[name]?.cost ?? 0;
}

/** O que a conta diz de um preço lido: o aprimoramento embutido, o desconto em % e o ouro que o desconto tira. */
interface Reading {
  extra: number;
  off: number;
  cut: number;
}

/** Explica `price` a partir do preço de tabela, com a loja `shift` pontos mais cara. Sem explicação, `undefined`. */
function explain(price: number, list: number, sale: boolean, shift: number): Reading | undefined {
  for (const off of sale ? SALE_OFFS : [0]) {
    for (const extra of AUGMENT_ADDS) {
      if (Math.abs(price - ((list + extra) * (100 + shift - off)) / 100) <= NEAR) {
        return { extra, off, cut: off ? Math.round(((list + extra) * (100 + shift)) / 100) - price : 0 };
      }
    }
  }
  return undefined;
}

/** Cada preço lido na loja, com o de tabela e o selo de desconto. */
function pricesOf(sight: ShopSight): { price: number; list: number; sale: boolean }[] {
  const out: { price: number; list: number; sale: boolean }[] = [];
  const add = (name: string, price: number | undefined, sale: boolean): void => {
    const list = listCost(name);
    if (price && list) out.push({ price, list, sale });
  };
  for (const offer of sight.offers) offer.pieces.forEach((name, i) => add(name, offer.costs?.[i], Boolean(offer.sales?.[i])));
  sight.deals.forEach((name, i) => add(name, sight.dealCosts?.[i], true));
  return out;
}

/**
 * Quantos pontos percentuais a loja inteira está mais cara (a maldição que encarece a loja) ou mais barata:
 * o valor que explica mais preços lidos; no empate, o mais perto de zero.
 */
export function shopShift(sight: ShopSight): number {
  const prices = pricesOf(sight);
  let best = 0;
  let most = 0;
  for (let step = 0; step <= Math.max(-SHOP_SHIFT.min, SHOP_SHIFT.max); step++) {
    for (const shift of step ? [step, -step] : [0]) {
      if (shift < SHOP_SHIFT.min || shift > SHOP_SHIFT.max) continue;
      const count = prices.filter((p) => explain(p.price, p.list, p.sale, shift)).length;
      if (count > most) {
        most = count;
        best = shift;
      }
    }
  }
  return best;
}

/** O item `name` ainda falta em algum ponto da árvore (um nó que não está na mochila). */
function stillNeeded(node: TreeNode, name: string): boolean {
  if (node.owned) return false;
  if (node.name === name) return true;
  return (node.children ?? []).some((child) => stillNeeded(child, name));
}

/** Uma coisa com preço próprio na loja (uma peça ou a oferta por tempo limitado), já com a conta feita. */
interface Priced {
  /** Ouro que a loja cobra; sem leitura, a estimativa pela tabela. */
  price: number;
  read: boolean;
  sale: boolean;
  off: number;
  /** Quanto o desconto tira do preço cheio (com o aprimoramento). */
  cut: number;
  /** Quanto o preço fica abaixo do de tabela (0 = não fica). */
  saving: number;
  extra: number;
}

/** Conselho para a loja que `sight` descreve, com a run atual do herói. */
export function shopAdvice(sight: ShopSight, heroId: string, kind: BuildKind, run: Pick<HeroRun, 'inv' | 'pins' | 'gold'>): ShopAdvice {
  const rows = queueRows(heroId, kind, run);
  const { queue } = buildQueue(rows);
  const trees = queue.map((row) => buildTree(row.name, cloneInv(run.inv)));
  const inBuild = new Set(rows.map((row) => row.name));
  const shift = shopShift(sight);

  /** A conta de um preço próprio. Um número que nenhuma loja cobraria por aquilo vale como não lido. */
  const priced = (name: string, cost: number, sale: boolean): Priced => {
    const list = listCost(name);
    const fits = !list || (cost >= list * 0.6 && cost <= (list + AUGMENT_ADDS[4]) * 1.15);
    const read = cost > 0 && fits;
    if (!sale) {
      const price = read ? cost : list && DATA.recipes[name] ? missingGold(name, cloneInv(run.inv)) : list;
      return { price, read, sale, off: 0, cut: 0, saving: 0, extra: (read && list ? explain(cost, list, false, shift)?.extra : 0) ?? 0 };
    }
    // Com desconto e sem leitura, a estimativa é a tabela com o desconto de sempre.
    const price = read ? cost : Math.round((list * (100 + shift - USUAL_OFF)) / 100);
    const reading = list ? explain(price, list, true, shift) : undefined;
    const off = reading?.off ?? USUAL_OFF;
    const cut = reading?.cut ?? Math.round((price * off) / (100 + shift - off));
    const saving = list ? Math.max(0, Math.round((list * (100 + shift)) / 100) - price) : 0;
    return { price, read, sale, off, cut, saving, extra: reading?.extra ?? 0 };
  };

  /** O lugar do item na build e se o ouro paga. */
  const placed = (line: ShopLine): ShopLine => {
    if (!DATA.recipes[line.name]) return line;
    const rank = trees.findIndex((tree) => stillNeeded(tree, line.name));
    if (rank < 0) {
      if (inBuild.has(line.name) || hasItem(run.inv, line.name)) line.use = 'have';
      return line;
    }
    const goal = queue[rank]!.name;
    line.use = goal === line.name ? 'target' : 'part';
    line.goal = goal;
    line.rank = rank;
    line.affordable = line.missing > 0 && run.gold >= line.missing;
    return line;
  };

  const ownLine = (name: string, deal: boolean, p: Priced & { curse?: boolean }, column?: string): ShopLine =>
    placed({
      name,
      deal,
      ...(column ? { column } : {}),
      ...(p.curse ? { curse: 1 } : {}),
      use: 'none',
      missing: p.price,
      read: p.read,
      affordable: false,
      ...(p.sale ? { off: p.off } : {}),
      ...(p.sale && p.saving ? { saving: p.saving } : {}),
      ...(p.extra ? { extra: p.extra } : {}),
    });

  /** Um item oferecido e as peças da coluna dele que servem à build e o desconto deixou abaixo da tabela. */
  const offerLines = (offer: ShopOffer): ShopLine[] => {
    // A maldição só conta na peça à venda (com preço escrito): a que o jogador já tem aparece apagada na loja.
    const parts = offer.pieces.map((name, i) => ({
      name,
      ...priced(name, offer.costs?.[i] ?? 0, Boolean(offer.sales?.[i])),
      curse: Boolean(offer.curses?.[i]) && (offer.costs?.[i] ?? 0) > 0,
    }));
    // A coluna de um item só (sem peças) não tem "TOTAL": o preço está no cartão dele.
    const own = parts.find((part) => part.name === offer.name);
    if (own && offer.total === undefined) return [ownLine(offer.name, false, own)];
    const list = listCost(offer.name);
    const total = offer.total ?? 0;
    // O "TOTAL" é a soma das peças à venda mais a receita: menor que as peças lidas, ou maior do que a loja
    // cobraria com o maior aprimoramento em cada peça, é leitura errada, e vale como não lido.
    const pieces = parts.reduce((sum, part) => sum + (part.read ? part.price : 0), 0);
    const read = total > 0 && total + NEAR >= pieces && (!list || total <= (list + AUGMENT_ADDS[4] * Math.max(1, parts.length)) * 1.15);
    const cut = parts.reduce((sum, part) => sum + (part.read ? part.cut : 0), 0);
    const extra = parts.reduce((sum, part) => sum + (part.read ? part.extra : 0), 0);
    const curse = parts.filter((part) => part.curse).length;
    const head = placed({
      name: offer.name,
      deal: false,
      ...(curse ? { curse } : {}),
      use: 'none',
      missing: read ? total : DATA.recipes[offer.name] ? missingGold(offer.name, cloneInv(run.inv)) : list,
      read,
      affordable: false,
      ...(read && cut ? { cut } : {}),
      ...(read && extra ? { extra } : {}),
    });
    const sales = parts
      .filter((part) => part.sale && part.saving > 0 && part.name !== offer.name)
      .map((part) => ownLine(part.name, false, part, offer.name))
      .filter((line) => line.use === 'target' || line.use === 'part');
    return [head, ...sales];
  };

  const seen = new Set<string>();
  const lines: ShopLine[] = [];
  const push = (line: ShopLine): void => {
    // O mesmo item em dois lugares aparece uma vez; a peça com desconto é outra coisa, com outro preço.
    const key = line.column ? `${line.column}>${line.name}` : line.name;
    if (seen.has(key)) return;
    seen.add(key);
    lines.push(line);
  };
  for (const offer of sight.offers) offerLines(offer).forEach(push);
  sight.deals.forEach((name, i) => push(ownLine(name, true, priced(name, sight.dealCosts?.[i] ?? 0, true))));

  const useful = lines.filter((l) => l.use === 'target' || l.use === 'part');
  // O da fila: o que serve ao item mais à frente; no empate, o item da fila antes da peça.
  const inOrder = useful
    .filter((l) => !l.column)
    .sort((a, b) => a.rank! - b.rank! || Number(b.use === 'target') - Number(a.use === 'target'));
  const queued = inOrder.find((l) => l.affordable) ?? inOrder[0];
  // O com desconto: o que mais poupa entre os que o ouro paga.
  const bargain = useful.filter((l) => l.saving && l.affordable).sort((a, b) => b.saving! - a.saving! || a.rank! - b.rank!)[0];
  let pick = queued;
  let also: ShopLine | undefined;
  // A peça com desconto da coluna de um item que o ouro paga inteiro já vai junto com ele: vale o item.
  if (bargain && bargain !== queued && !(queued?.affordable && bargain.column === queued.name)) {
    pick = bargain;
    if (queued?.affordable && bargain.column !== queued.name && run.gold - bargain.missing >= queued.missing) also = queued;
  }
  const verdict: ShopVerdict = !pick ? 'skip' : pick.affordable ? 'buy' : 'save';

  // Peças do item da vez à venda soltas (nas colunas de outros itens), quando o item da vez não foi oferecido.
  const current = queue[0];
  const names: string[] = [];
  const costs: number[] = [];
  if (current && !lines.some((l) => !l.column && l.goal === current.name)) {
    const tree = trees[0]!;
    const loose = [
      ...sight.offers.flatMap((o) => o.pieces.map((name, i) => [name, o.costs?.[i] ?? 0] as const)),
      ...sight.loose.map((name, i) => [name, sight.looseCosts?.[i] ?? 0] as const),
    ];
    for (const [piece, cost] of loose) {
      // A peça com desconto já tem a linha dela.
      if (names.includes(piece) || lines.some((l) => l.column && l.name === piece) || !stillNeeded(tree, piece)) continue;
      names.push(piece);
      costs.push(priced(piece, cost, false).read ? cost : 0);
    }
  }

  // Os aprimoramentos: o embutido em cada peça à venda e o avulso da vitrine. A caixa só de maldição vai em `cursed`.
  const wanted = new Set(wantedAugments(heroId, kind));
  const augments: ShopAugment[] = [];
  const cursed: string[] = [];
  for (const offer of sight.offers) {
    offer.pieces.forEach((piece, i) => {
      const rarity = offer.rarities?.[i] ?? AUGMENT_RARITY.none;
      const cost = offer.costs?.[i] ?? 0;
      if (rarity === AUGMENT_RARITY.none || cost === 0) return;
      if (rarity === AUGMENT_RARITY.cursed) cursed.push(piece);
      else {
        const ability = offer.augments?.[i] ?? '';
        augments.push({ ability, rarity, curse: Boolean(offer.curses?.[i]), piece, cost, wanted: wanted.has(ability) });
      }
    });
  }
  (sight.shelfRarities ?? []).forEach((rarity, i) => {
    if (rarity === AUGMENT_RARITY.none || rarity === AUGMENT_RARITY.cursed) return;
    const ability = sight.shelfAugments?.[i] ?? '';
    augments.push({ ability, rarity, curse: Boolean(sight.shelfCurses?.[i]), cost: sight.shelfCosts?.[i] ?? 0, wanted: wanted.has(ability) });
  });

  return {
    verdict,
    ...(pick ? { pick } : {}),
    ...(also ? { also } : {}),
    tight: verdict === 'buy' && pick !== undefined && !pick.read && run.gold - pick.missing < TIGHT_GOLD,
    lines,
    pieces: { goal: current?.name ?? '', names, costs },
    augments,
    cursed,
  };
}
