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
import type {
  ActsFile,
  BossesFile,
  GameNamesFile,
  HeroesFile,
  MetaFile,
  PerksFile,
  PtBrFile,
  Recipes,
  SkillsFile,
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
};

export const STAGES: { value: 1 | 2 | 3 | 4; label: string }[] = [
  { value: 1, label: 'Ato 1' },
  { value: 2, label: 'Ato 2' },
  { value: 3, label: 'Ato 3' },
  { value: 4, label: 'Cogliacci' },
];

/**
 * Nome do item em português: o oficial do jogo, se a tabela de nomes tiver; senão o do
 * painel original; senão o próprio nome.
 */
export function pt(name: string): string {
  return DATA.gameNames.ptBr[name] ?? DATA.ptBr.items[name] ?? name;
}

/** Número no formato brasileiro: 1.250. */
export function fmt(n: number): string {
  return n.toLocaleString('pt-BR');
}
