/**
 * Troca os textos dos dados e os nomes do jogo pela língua do jogador. Os dados em português continuam
 * sendo a fonte (data/*.json); as traduções ficam em data/i18n/<língua>.json e os nomes oficiais do jogo
 * em cada língua em data/game-names-i18n.json (gerado dos arquivos do jogo).
 */
import en from '../../data/i18n/en.json';
import es from '../../data/i18n/es.json';
import ru from '../../data/i18n/ru.json';
import gameNamesI18n from '../../data/game-names-i18n.json';
import { DATA, setItemNamer } from './data';
import type { Lang, NameLang } from './i18n';
import { collectTexts, NAME_MARK, textHash } from './text-keys';
import type { GameText } from './types';

interface TextTable {
  texts: Record<string, { src: string; text: string }>;
}
type Names = Record<string, Partial<Record<NameLang, string>>>;
interface GameNamesI18n {
  items: Names;
  abilities: Names;
  heroes: Names;
  souvenirs: Names;
  bosses: Names;
  terms: Names;
  /** Habilidades de fora do modo que as dicas citam (a que uma lembrança copia, o golpe de um chefe). */
  mentioned?: Names;
}

const TABLES: Partial<Record<Lang, TextTable>> = { en: en as TextTable, es: es as TextTable, ru: ru as TextTable };
const NAMES = gameNamesI18n as unknown as GameNamesI18n;

let current: { lang: Lang; names: NameLang } = { lang: 'pt-BR', names: 'pt-BR' };
let original: Map<string, string> | null = null;

/** Língua dos nomes do jogo agora em uso. */
export function nameLang(): NameLang {
  return current.names;
}

const pick = (table: Names | undefined, key: string): string | undefined => table?.[key]?.[current.names] ?? table?.[key]?.en;

/** Nomes do jogo na língua do jogador; sem tradução, o nome em português (o que o app mostrava). */
export const gameName = {
  /** Item pelo nome em inglês do painel (como em recipes.json). */
  item: (en: string, ptName: string): string => {
    if (current.names === 'pt-BR') return ptName;
    // Item só da loja (nenhuma build usa): o nome vem de data/shop.json.
    const shop = DATA.shop.items[en]?.names;
    return pick(NAMES.items, en) ?? shop?.[current.names] ?? shop?.en ?? en;
  },
  /** Habilidade pelo nome interno. */
  ability: (internal: string, ptName: string): string =>
    current.names === 'pt-BR' ? ptName : (pick(NAMES.abilities, internal) ?? pick(NAMES.mentioned, internal) ?? ptName),
  /** Lembrança pelo nome em português (como em heroes.json). */
  souvenir: (ptName: string): string => (current.names === 'pt-BR' ? ptName : (pick(NAMES.souvenirs, ptName) ?? ptName)),
  /** Habilidade que recebe aprimoramento (data/augments.json), pelo nome interno: o nome na língua do jogador. */
  augment: (internal: string): string => {
    const names = DATA.augments.abilities[internal]?.names;
    return names?.[current.names] ?? names?.en ?? internal;
  },
  /** Raridade de um aprimoramento, pelo número do leitor da loja (1 comum, 2 incomum, 3 raro, 9 só maldição). */
  rarity: (rarity: number): string => {
    const names = DATA.augments.rarities[String(rarity)]?.names;
    return names?.[current.names] ?? names?.en ?? '';
  },
  /** Termo do modo (cogs, exchange, souvenirs...). */
  term: (id: string, ptName: string): string => (current.names === 'pt-BR' ? ptName : (pick(NAMES.terms, id) ?? ptName)),
};

/** Texto tirado do jogo (árvore da Troca Estranha) na língua do jogador. */
export function gameText(t: GameText | undefined): string {
  if (!t) return '';
  return t[current.names] ?? t.en ?? t['pt-BR'] ?? '';
}

/**
 * O que o item faz, como o jogo escreve na língua do jogador: as linhas de atributo e as da descrição (uma
 * linha inteira entre ** é um título). O que o jogo não tem nessa língua vem em inglês.
 */
export function itemInfo(en: string): { stats: string[]; desc: string[] } | undefined {
  const info = DATA.itemInfo.items[en];
  if (!info) return undefined;
  const stats = info.stats?.[current.names] ?? info.stats?.en ?? [];
  const desc = (info.desc?.[current.names] ?? info.desc?.en ?? '').split('\n').filter(Boolean);
  return stats.length || desc.length ? { stats, desc } : undefined;
}

/** Troca as marcas [[tipo:chave|English]] de um texto traduzido pelo nome do jogo na língua do jogador. */
export function resolveNames(text: string): string {
  return text.replace(NAME_MARK, (_all, kind: string, key: string, english: string) => {
    const found =
      kind === 'i' ? pick(NAMES.items, key)
      : kind === 'a' ? (pick(NAMES.abilities, key) ?? pick(NAMES.mentioned, key))
      : kind === 's' ? pick(NAMES.souvenirs, key)
      : kind === 'b' ? pick(NAMES.bosses, key)
      : kind === 't' ? pick(NAMES.terms, key)
      : undefined;
    return found || english || key;
  });
}

/**
 * Põe os textos dos dados na língua pedida (mexe em DATA no lugar, para todo o app enxergar). Tradução
 * que ficou velha (o texto em português mudou depois dela) volta para o português até ser refeita.
 */
export function applyDataLang(lang: Lang, names: NameLang): void {
  current = { lang, names };
  const slots = collectTexts(DATA);
  original ??= new Map(slots.map((s) => [s.key, s.text]));
  const table = TABLES[lang];
  for (const slot of slots) {
    const pt = original.get(slot.key) ?? slot.text;
    const t = table?.texts[slot.key];
    slot.set(t && t.src === textHash(pt) ? resolveNames(t.text) : pt);
  }
  // Nomes das lembranças de cada herói, nas duas builds: o nome oficial na língua do jogador.
  for (const [id, hero] of Object.entries(DATA.heroes.heroes)) {
    const lists = [
      { base: `heroes.${id}`, list: hero.souvenirs ?? [] },
      { base: `heroes.${id}.solo`, list: hero.solo?.souvenirs ?? [] },
    ];
    for (const { base, list } of lists) {
      for (const s of list) {
        const key = `${base}.souvenirs.${s.id}.name`;
        if (!souvenirNames.has(key)) souvenirNames.set(key, s.name);
        // Uma linha pode juntar várias lembranças ("pule estas": "Monociclo, Pedrinha Antiga, ...").
        const ptName = souvenirNames.get(key) ?? s.name;
        s.name = ptName.split(/\s*,\s*/).map((n) => gameName.souvenir(n)).join(', ');
      }
    }
  }
}

/** Nome em português de cada lembrança dos heróis (antes da troca de língua). */
const souvenirNames = new Map<string, string>();

/** O texto em português de um campo dos dados (chave como em text-keys.ts), mesmo depois da tradução. */
export function ptText(key: string, now: string): string {
  return original?.get(key) ?? now;
}

// O nome dos itens (data.ts, pt) passa a seguir a língua do jogador.
setItemNamer((en, ptName) => gameName.item(en, ptName));
