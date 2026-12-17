import heroes from '../../data/heroes.json';
import recipes from '../../data/recipes.json';
import ptBr from '../../data/pt-br.json';
import bosses from '../../data/bosses.json';
import teams from '../../data/teams.json';
import perks from '../../data/perks.json';
import tips from '../../data/tips.json';
import meta from '../../data/meta.json';
import gameNames from '../../data/game-names.json';
import skills from '../../data/skills.json';
import acts from '../../data/acts.json';
import tree from '../../data/tree.json';
import icons from '../../data/icons.json';
import type {
  ActsFile,
  BossesFile,
  GameNamesFile,
  HeroesFile,
  IconsFile,
  MetaFile,
  PerksFile,
  PtBrFile,
  Recipes,
  SkillsFile,
  Stage,
  TeamsFile,
  TipsFile,
  TreeFile,
} from './types';

/** Dados do modo, embutidos no app na hora do build. */
export const DATA = {
  heroes: heroes as HeroesFile,
  recipes: recipes as Recipes,
  ptBr: ptBr as PtBrFile,
  bosses: bosses as BossesFile,
  teams: teams as TeamsFile,
  perks: perks as unknown as PerksFile,
  tips: tips as unknown as TipsFile,
  meta: meta as MetaFile,
  /** Nomes que o jogo usa (gerado dos arquivos do modo por `npm run mode -- write`). */
  gameNames: gameNames as GameNamesFile,
  skills: skills as SkillsFile,
  acts: acts as unknown as ActsFile,
  /** Árvore da Troca Estranha (gerada dos arquivos do jogo por `npm run mode -- write`). */
  tree: tree as TreeFile,
  /** Ícones dos itens e das lembranças (gerados dos arquivos do jogo por `npm run mode -- write`). */
  icons: icons as IconsFile,
};

/** Momentos da run (o texto de cada um está nos textos da tela, em `stages`). */
export const STAGES: readonly Stage[] = [1, 2, 3, 4];

let itemNamer: ((en: string, ptName: string) => string) | null = null;

/** Liga o nome dos itens à língua do jogador (data-i18n.ts). Sem isso, o nome fica em português. */
export function setItemNamer(namer: (en: string, ptName: string) => string): void {
  itemNamer = namer;
}

/**
 * Nome do item para mostrar: o oficial do jogo em português, se a tabela de nomes tiver; senão o do
 * painel original; senão o próprio nome. Com outra língua escolhida, o nome oficial nela.
 */
export function pt(name: string): string {
  const ptName = DATA.gameNames.ptBr[name] ?? DATA.ptBr.items[name] ?? name;
  return itemNamer ? itemNamer(name, ptName) : ptName;
}

/** Número no formato da língua (no brasileiro: 1.250). */
export function fmt(n: number, locale = 'pt-BR'): string {
  return n.toLocaleString(locale);
}
