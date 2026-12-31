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
import survey from '../../data/survey.json';
import shop from '../../data/shop.json';
import itemInfo from '../../data/item-info.json';
import augments from '../../data/augments.json';
import type {
  ActsFile,
  AugmentsFile,
  BossesFile,
  BuildData,
  BuildKind,
  GameNamesFile,
  HeroesFile,
  IconsFile,
  ItemInfoFile,
  MetaFile,
  PerksFile,
  PtBrFile,
  Recipes,
  ShopFile,
  SkillPlan,
  SkillsFile,
  Souvenir,
  Stage,
  SurveyFile,
  TeamsFile,
  TipEntry,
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
  /** Levantamento próprio das partidas públicas (gerado por `npm run survey`): força, parceiros e times. */
  survey: survey as SurveyFile,
  /** Itens da loja do mercador que nenhuma build usa, com ícone e nome (gerado por `npm run mode -- write`). */
  shop: shop as ShopFile,
  /** O que cada item faz, como o jogo escreve em cada língua (gerado por `npm run mode -- write` ou `-- info`). */
  itemInfo: itemInfo as unknown as ItemInfoFile,
  /** Habilidades que recebem aprimoramento, por herói, com os nomes oficiais (gerado por `npm run mode -- abilities`). */
  augments: augments as AugmentsFile,
};

/** O ícone do item (arquivo em assets/items, sem o ".png"): o da build ou, para item só da loja, o da loja. */
export function itemIconFile(name: string): string | undefined {
  return DATA.icons.items[name] ?? DATA.shop.items[name]?.icon;
}

/** Posição do herói pela força no levantamento (1 = o mais forte); 0 se o herói não está nele. */
export function surveyRank(heroId: string): number {
  const heroes = DATA.survey.heroes;
  const mine = heroes[heroId];
  if (!mine) return 0;
  return 1 + Object.values(heroes).filter((h) => h.strength > mine.strength).length;
}

/** Momentos da run (o texto de cada um está nos textos da tela, em `stages`). */
export const STAGES: readonly Stage[] = [1, 2, 3, 4];

/** As builds, na ordem dos botões. "Forte sozinho" é a que o painel mostra de início. */
export const BUILDS: readonly BuildKind[] = ['solo', 'team'];

export function isBuildKind(v: unknown): v is BuildKind {
  return v === 'solo' || v === 'team';
}

export interface Build extends BuildData {
  kind: BuildKind;
  /** O que a build "Forte sozinho" muda (vazio na do time). */
  why: string;
  /** A build "Forte sozinho" deste herói é igual à do time. */
  same: boolean;
}

/**
 * A build do herói que o painel segue. A "Forte sozinho" guarda só o que muda: cada parte que ela não tem
 * vem da do time. Lê DATA na hora (a troca de língua mexe nos textos no lugar).
 */
export function heroBuild(heroId: string, kind: BuildKind): Build | undefined {
  const hero = DATA.heroes.heroes[heroId];
  if (!hero) return undefined;
  const team: BuildData = {
    souvenirs: hero.souvenirs,
    items: hero.items,
    skills: hero.skills,
    skillNote: hero.skillNote,
    exchange: hero.exchange,
    augments: hero.augments,
  };
  const solo = kind === 'solo' ? hero.solo : undefined;
  if (!solo) return { ...team, kind, why: '', same: true };
  const { why, ...parts } = solo;
  const changed = Object.values(parts).some((v) => v !== undefined);
  return { ...team, ...parts, kind, why, same: !changed && !DATA.tips.solo?.[heroId] && !DATA.skills.heroes[heroId]?.solo };
}

/** Todas as lembranças do herói nas duas builds (a mesma lembrança tem o mesmo id nas duas). */
export function allSouvenirs(heroId: string): Souvenir[] {
  const hero = DATA.heroes.heroes[heroId];
  if (!hero) return [];
  const ids = new Set(hero.souvenirs.map((s) => s.id));
  return [...hero.souvenirs, ...(hero.solo?.souvenirs ?? []).filter((s) => !ids.has(s.id))];
}

/**
 * O nome interno do herói no jogo, sem o "npc_dota_hero_" (legion_commander, shredder): é o nome que o
 * midwaymadness.org usa nos endereços dele. O app não usa hoje (o botão "Build" abre o Guia em Partida sem
 * herói); fica conferido para quando o site passar a ler herói e lembrança do endereço, como respondeu que vai
 * avaliar. Vazio se o herói não está na tabela do jogo.
 */
export function heroGameName(heroId: string): string {
  const entry = Object.entries(DATA.gameNames.heroes).find(([, h]) => h.id === heroId);
  return entry ? entry[0].replace(/^npc_dota_hero_/, '') : '';
}

/** Dicas da build: a "Forte sozinho" sem dicas próprias usa as do time (a build dela muda pouco). */
export function heroTips(heroId: string, kind: BuildKind): TipEntry[] {
  return (kind === 'solo' ? DATA.tips.solo?.[heroId] : undefined) ?? DATA.tips.heroes[heroId] ?? [];
}

/** Ordem de habilidades da build (o par `same` do Kez vale para as duas). */
export function heroSkills(heroId: string, kind: BuildKind): SkillPlan | undefined {
  const plan = DATA.skills.heroes[heroId];
  if (!plan) return undefined;
  const { solo, ...team } = plan;
  return kind === 'solo' && solo ? { ...team, ...solo } : team;
}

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
  const ptName = DATA.gameNames.ptBr[name] ?? DATA.ptBr.items[name] ?? DATA.shop.items[name]?.names['pt-BR'] ?? name;
  return itemNamer ? itemNamer(name, ptName) : ptName;
}

/** Número no formato da língua (no brasileiro: 1.250). */
export function fmt(n: number, locale = 'pt-BR'): string {
  return n.toLocaleString(locale);
}
