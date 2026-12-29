/** Números crus de um item do jogo: AbilityValues na ordem do jogo e as chaves soltas (em minúsculas). */
export interface ItemSource {
  name: string;
  values: [key: string, value: string][];
  root: Record<string, string>;
}

/** O leitor do modo, como scripts/mode/extract.mjs entrega em `itemTexts`. */
export interface ItemTexts {
  source(name: string): ItemSource | null;
  /** level: 0 = arquivo do modo; números maiores = arquivos do jogo base. */
  text(lang: string, key: string): { text: string; level: number } | null;
}

/** data/item-info.json. */
export interface ItemInfoData {
  note: string;
  langs: string[];
  items: Record<string, { stats?: Record<string, string[]>; desc?: Record<string, string> }>;
}

export interface ItemInfoReport {
  total: number;
  /** Itens sem atributo nem descrição em inglês (ficam fora do arquivo). */
  empty: string[];
  /** Língua de fora num campo: o app mostra o inglês. */
  dropped: { item: string; field: 'stats' | 'desc'; lang: string; reason: 'missing' | 'older' | 'hole'; detail?: string }[];
  /** Inglês com buraco: a linha saiu. */
  holes: string[];
}

export const INFO_LANGS: string[];
export function formatValue(raw: unknown, options?: { abs?: boolean }): string | null;
export function statLine(token: string, raw: string, variable: (name: string) => string | null | undefined): string | null;
export function describe(
  raw: string,
  valueOf: (name: string) => string | undefined,
  options?: { dropHoles?: boolean },
): { text: string | null; holes: string[] };
export function buildItemInfo(input: { picks: Map<string, string | null>; texts: ItemTexts; langs?: string[] }): {
  info: ItemInfoData;
  report: ItemInfoReport;
};
export function infoCoverage(info: ItemInfoData): { stats: Record<string, number>; desc: Record<string, number> };
