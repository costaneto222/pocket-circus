import heroes from '../../data/heroes.json';
import recipes from '../../data/recipes.json';
import ptBr from '../../data/pt-br.json';
import bosses from '../../data/bosses.json';
import teams from '../../data/teams.json';
import perks from '../../data/perks.json';
import tips from '../../data/tips.json';
import meta from '../../data/meta.json';
import type {
  BossesFile,
  HeroesFile,
  MetaFile,
  PerksFile,
  PtBrFile,
  Recipes,
  TeamsFile,
  TipsFile,
} from './types';

/** Dados do modo, embutidos no app na hora do build. */
export const DATA = {
  heroes: heroes as HeroesFile,
  recipes: recipes as Recipes,
  ptBr: ptBr as PtBrFile,
  bosses: bosses as BossesFile,
  teams: teams as TeamsFile,
  perks: perks as PerksFile,
  tips: tips as unknown as TipsFile,
  meta: meta as MetaFile,
};

export const STAGES: { value: 1 | 2 | 3 | 4; label: string }[] = [
  { value: 1, label: 'Ato 1' },
  { value: 2, label: 'Ato 2' },
  { value: 3, label: 'Ato 3' },
  { value: 4, label: 'Cogliacci' },
];

/** Nome do item em português (ou o próprio nome, se não houver tradução). */
export function pt(name: string): string {
  return DATA.ptBr.items[name] ?? name;
}

/** Número no formato brasileiro: 1.250. */
export function fmt(n: number): string {
  return n.toLocaleString('pt-BR');
}
