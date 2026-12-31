/** Formato dos arquivos em data/ e do estado salvo. */
import type { Lang, LangChoice, NameLang } from './i18n';
import type { ShopSight } from './shop-vision';
import type { VersionStanding } from './update';

export type Tag = 'n' | 'b' | 't' | 'e';

export interface Souvenir {
  id: string;
  name: string;
  tag: Tag;
  note: string;
}

export interface TargetItem {
  name: string;
  note: string;
}

/**
 * Qual build o painel segue: "Forte sozinho" (o que deixa o próprio herói mais forte, sem contar com o
 * time) ou "Para o time" (a dos números de vitória, que conta com um time que aproveita).
 */
export type BuildKind = 'solo' | 'team';

/** As partes de uma build. */
export interface BuildData {
  souvenirs: Souvenir[];
  items: TargetItem[];
  skills: string[];
  skillNote: string;
  exchange: string[];
  augments: string;
}

/**
 * Build "Forte sozinho": só as partes que mudam em relação à do time (parte ausente = igual). A mesma
 * lembrança tem o mesmo id nas duas builds (o progresso salvo usa o id).
 */
export interface SoloBuild extends Partial<BuildData> {
  /** O que muda e por quê, numa frase (aparece embaixo da escolha da build). */
  why: string;
}

/** Herói: a build do time fica no próprio herói; a "Forte sozinho" em `solo`. */
export interface HeroData extends BuildData {
  name: string;
  short: string;
  rating: string;
  /** Como o herói é liberado no modo ("Grátis" ou o caminho até ele). */
  unlock: string;
  solo?: SoloBuild;
}

export interface HeroesFile {
  order: string[];
  tags: Record<Tag, string>;
  heroes: Record<string, HeroData>;
}

export interface Recipe {
  cost: number;
  components?: string[];
  recipe?: number;
}

export type Recipes = Record<string, Recipe>;

export interface PtBrFile {
  items: Record<string, string>;
}

export interface Boss {
  name: string;
  when: string;
  tips: string[];
}

/** Uma seção de "Dicas da run" (aba Chefes): o tema e as dicas, do vídeo e dos guias, conferidas no jogo. */
export interface GuideSection {
  title: string;
  tips: string[];
}

export interface BossesFile {
  intro: string;
  bosses: Boss[];
  final: Boss;
  guide: GuideSection[];
}

export interface TeamHero {
  name: string;
  roles: string[];
}

/** Partidas e vitórias de um herói, de uma dupla ou de um time no levantamento. */
export interface SurveyTally {
  runs: number;
  wins: number;
}

/**
 * Levantamento próprio das partidas públicas do modo (data/survey.json, gerado por `npm run survey`): força de
 * cada herói, parceiros e melhores times. Todos os níveis de dificuldade juntos: o jogo não informa o nível.
 */
export interface SurveyFile {
  source: { name: string; url: string };
  /** Primeiro e último dia das partidas (UTC), AAAA-MM-DD. */
  from: string;
  to: string;
  runs: number;
  wins: number;
  /** Partidas fora da conta: times repetidos que quase nunca ganham (robôs) e times incompletos. */
  excluded: { bots: number; other: number };
  /** `strength`: pontos de vitória a mais (ou a menos) que um herói médio, com três companheiros médios. */
  heroes: Record<string, SurveyTally & { strength: number }>;
  /** Com quem cada herói mais ganha (vitória da dupla). */
  partners: Record<string, (SurveyTally & { id: string })[]>;
  /** Os times de quatro que mais ganharam. */
  teams: (SurveyTally & { heroes: string[] })[];
}

export interface TeamsFile {
  rule: string;
  note: string;
  /** Dica de escolha na fila solo. */
  soloPick: string;
  /** Aviso do time completo sem matador de chefe. */
  noBoss: string;
  roles: Record<string, string>;
  needs: { role: string; min: number; label: string }[];
  heroes: Record<string, TeamHero>;
  defaultTeam: string[];
  /** Só nos dados do painel original (teste de migração): os times do app vêm de survey.json. */
  presets?: { heroes: string[]; name: string; winRate: number | null; note: string }[];
}

/** Um passo da ordem de compra: linha da árvore (ou "#1".."#3", as linhas que o herói prioriza) e até que nó. */
export type PlanStep = [row: string, upTo: number];

export interface PerksFile {
  firstCost: number;
  costStep: number;
  note: string;
  steps: { points: number; title: string; note: string }[];
  /** Ordem de compra que monta a sugestão da árvore para cada herói. */
  plan: { note: string; sources: string; start: PlanStep[]; role: PlanStep[]; rest: PlanStep[] };
}

/** Línguas dos textos tirados do jogo. */
export type GameLang = 'en' | 'pt-BR' | 'es-ES' | 'es-419' | 'ru';
export type GameText = Record<GameLang, string | null>;

/**
 * O que cada item faz (data/item-info.json), como o jogo escreve em cada língua: gerado dos arquivos do jogo por
 * `npm run mode -- write` ou `-- info`. Língua que o jogo não tem fica de fora (o app mostra em inglês).
 */
export interface ItemInfoFile {
  note: string;
  langs: GameLang[];
  /** Nome do item no painel (inglês, como em recipes.json) -> atributos e descrição. */
  items: Record<
    string,
    {
      /** Linhas de atributo ("+10 de Força"). */
      stats?: Partial<Record<GameLang, string[]>>;
      /** Ativas e passivas: linhas separadas por "\n"; uma linha inteira entre ** é um título. */
      desc?: Partial<Record<GameLang, string>>;
    }
  >;
}

/** Árvore da Troca Estranha (data/tree.json), gerada dos arquivos do jogo por `npm run mode -- write`. */
export interface TreeFile {
  note: string;
  pointCost: { first: number; step: number; max: number | null };
  rows: {
    id: string;
    names: GameText;
    nodes: { cost: number; type: string; value: number; names: GameText; desc: GameText }[];
  }[];
}

export interface MetaFile {
  dataDate: string;
  note: string;
  sources: { name: string; url: string }[];
  otherSources: string[];
}

export interface TipCondition {
  have?: string[];
  lack?: string[];
  bag?: string[];
  noBag?: string[];
  stageMin?: number;
  stageMax?: number;
  extrasMin?: number;
  /** O herói tem pelo menos um destes papéis (teams.json: tank, aoe, boss, heal). */
  role?: string[];
}

export interface Tip {
  when?: TipCondition;
  text: string;
  warn?: boolean;
  warnFromStage?: number;
  mark?: string;
}

export interface TipGroup {
  firstOf: Tip[];
}

export type TipEntry = Tip | TipGroup;

/** Papéis de dano: matar chefe e dano em área. */
export type DamageRole = 'boss' | 'aoe';

export type DamageText = Partial<Record<DamageRole, string>>;

export interface TipsFile {
  heroes: Record<string, TipEntry[]>;
  /** Dicas da build "Forte sozinho" (herói sem elas usa as do time: a build dele muda pouco). */
  solo?: Record<string, TipEntry[]>;
  /** Como cada herói dá mais dano em chefe e em área (vale para as duas builds). */
  damage?: Record<string, DamageText>;
  general: TipEntry[];
}

/** Inventário: nome do item (em inglês) -> quantidade. */
export type Inv = Record<string, number>;

export type Stage = 1 | 2 | 3 | 4;

/** Estado de uma run, guardado por herói. */
export interface HeroRun {
  have: Record<string, boolean>;
  extra: string[];
  inv: Inv;
  /**
   * Itens que o jogador fixou no topo da fila (nome em inglês, como em recipes.json), na ordem em que
   * fixou. Pode ter item de fora da build. Sai sozinho quando o item fica pronto (vai para a mochila).
   */
  pins?: string[];
  gold: number;
  stage: Stage;
  /** O ato veio da foto da loja (a próxima fase, escrita no alto da tela), e não de um toque do jogador. */
  stageSeen?: boolean;
}

export interface AppState {
  v: 1;
  hero: string;
  /** Build que o painel segue (vale para todos os heróis). */
  build: BuildKind;
  runs: Record<string, HeroRun>;
  /** Quatro posições; 'none' = vazio. */
  team: string[];
  /** Pontos que o jogador tem na Troca Estranha (o planejador sugere onde pôr). */
  points: number;
  /**
   * Heróis com que o jogador já derrotou o Cogliacci no Rei Boneco ou acima (a conquista do Baby Roshan pede os
   * 31). Marcado à mão: o jogo não informa a dificuldade. Na ordem dos heróis do app.
   */
  roshan: string[];
  /** Última partida vista pelo preenchimento automático (para perceber partida nova). */
  lastMatch?: string;
}

/** Tabela de nomes do jogo (data/game-names.json), gerada dos arquivos do modo por `npm run mode`. */
export interface GameNamesFile {
  source: string;
  /** Nome interno do item -> nome do item no painel (inglês, como em recipes.json). */
  items: Record<string, string>;
  /** Nome interno do herói -> nome para mostrar e, se o painel tiver dicas, o id dele. */
  heroes: Record<string, { name: string; id?: string }>;
  /** Nome interno da habilidade -> nome em português e nível máximo. */
  abilities: Record<string, { name: string; max: number; ultimate?: boolean; required?: number; between?: number }>;
  /** Nome do item no painel -> nome oficial em português, como no jogo. */
  ptBr: Record<string, string>;
}

/**
 * Ícones dos itens e das lembranças (data/icons.json), tirados dos arquivos do jogo por `npm run mode`.
 * Cada valor é o nome de um arquivo em assets/items, sem o ".png".
 */
export interface IconsFile {
  note: string;
  /** Pergaminho da receita. */
  recipe: string | null;
  /** Nome do item no painel (inglês, como em recipes.json) -> ícone. */
  items: Record<string, string>;
  /** Herói -> id da lembrança -> ícones (a linha "pule estas" tem vários). */
  souvenirs: Record<string, Record<string, string[]>>;
  /** Herói -> id da lembrança -> nome interno no jogo (item_dark_carnival_relic_...), o filtro do site de builds. */
  relics: Record<string, Record<string, string>>;
}

/**
 * Itens que a loja do mercador pode oferecer e nenhuma build usa (data/shop.json), tirados dos arquivos do jogo
 * por `npm run mode`. Servem para o app reconhecer a loja na foto ("Olhar a loja") e medir o desconto de uma oferta.
 */
export interface ShopFile {
  note: string;
  /**
   * Nome do item em inglês -> ícone (arquivo em assets/items, sem o ".png"), preço de tabela do item inteiro e
   * nome oficial em cada língua.
   */
  items: Record<string, { icon: string; cost?: number; names: Partial<Record<NameLang, string>> }>;
}

/** Ordem de habilidades de uma build. */
export interface SkillPlan {
  order: string[];
  /** A ult a subir. Herói sem ult de pontos (como o Invoker) não tem. */
  ult?: string;
  /** Habilidade que o jogo manda com outro nome e sobe junto (o par Sai de cada Katana do Kez). */
  same?: Record<string, string>;
}

/** Ordem de habilidades por herói (data/skills.json, escrito à mão a partir das dicas). */
export interface SkillsFile {
  heroes: Record<
    string,
    SkillPlan & {
      /** Ordem da build "Forte sozinho", quando é outra (o par `same` vale para as duas). */
      solo?: { order: string[]; ult?: string };
    }
  >;
}

/**
 * Mapa do palpite de ato (data/acts.json): pontos do caminho de partidas reais, com o ato de cada um. O painel não
 * muda mais o ato por ele (ver `guessAct`); fica anotado no trajeto de cada partida.
 */
export interface ActsFile {
  note: string;
  /** Distância máxima até um ponto conhecido para arriscar um palpite. */
  radius: number;
  /** Tempo, em segundos de jogo, que o palpite precisa ficar igual antes de mudar o ato. */
  settle: number;
  points: [number, number, Stage][];
}

export type GamePhase = 'menu' | 'pick' | 'play' | 'end';

/** O que o painel usa de um pacote do jogo, já traduzido para os nomes do painel. */
export interface GameInfo {
  /** Partida em andamento (vazio fora de partida). */
  match: string;
  /** A partida é do Circo da Loucura. */
  circo: boolean;
  phase: GamePhase;
  /** Herói do painel (lc, largo...), se o painel tiver dicas para ele. */
  hero?: string;
  /** Nome do herói para mostrar, mesmo sem dicas no painel. */
  heroName?: string;
  gold?: number;
  /** Itens do herói (espaços, mochila e estoque), com o nome do painel; repetidos contam. */
  items?: string[];
  /** Itens que a tabela de nomes não conhece (nome interno). */
  unknown?: string[];
  level?: number;
  /** Habilidades principais (nome interno e nível). */
  abilities?: { key: string; level: number }[];
  x?: number;
  y?: number;
  /** Relógio da partida, em segundos. */
  clock?: number;
}

export type Mode = 'compact' | 'full';

/** O que a janela precisa saber do processo principal. */
export interface UiSettings {
  mode: Mode;
  opacity: number;
  clickThrough: boolean;
  keepGameFocus: boolean;
  tipSeen: boolean;
  /** Idioma escolhido no menu ('auto' segue o Windows). */
  lang: LangChoice;
  /** Idioma da tela em uso (a escolha, ou o do Windows no automático). */
  uiLang: Lang;
  /** Variante dos nomes do jogo que combina com o idioma da tela. */
  nameLang: NameLang;
  /** Atalhos globais, com o texto no idioma da tela. */
  shortcuts: ShortcutStatus[];
  /**
   * Aviso de versão nova pela idade: o dia em que o app foi montado e se o aviso está na vez
   * (src/shared/update.ts). Com o GitHub respondendo, quem avisa é `UpdateStatus`.
   */
  update: { builtOn: string; due: boolean };
  /** "Olhar a loja" ligado: o app pode tirar uma foto da tela quando o jogador pede (vem ligado; a engrenagem desliga). */
  shopEye: boolean;
  /** O atalho de "Olhar a loja" (só existe com a opção ligada). */
  shopKey: { accelerator: string; ok: boolean };
}

/**
 * Aprimoramentos (data/augments.json, gerado por `npm run mode -- abilities`): as habilidades de cada herói que
 * recebem aprimoramento, na ordem do jogo, o nome oficial de cada uma e o das raridades. O desenho de cada
 * habilidade fica em assets/abilities/<nome interno>.png: "Olhar a loja" reconhece por ele de qual habilidade é o
 * aprimoramento de uma peça.
 */
export interface AugmentsFile {
  note: string;
  /** Número da raridade no leitor da loja (1 comum, 2 incomum, 3 raro, 4 lendário, 9 só maldição) -> nome oficial. */
  rarities: Record<string, { names: Partial<Record<NameLang, string>> }>;
  /** Id do herói -> nomes internos das habilidades. */
  heroes: Record<string, string[]>;
  /** Nome interno da habilidade -> nome oficial em cada língua. */
  abilities: Record<string, { names: Partial<Record<NameLang, string>> }>;
}

/**
 * O que "Olhar a loja" conta à tela. Só nomes de itens, os preços escritos ao lado deles, quais levam o selo de
 * desconto e o número da próxima fase: a foto fica no processo principal e é jogada fora.
 * looking = tirando e lendo a foto; seen = a loja e o que ela oferece (`covered`: o painel estava por cima de
 * parte dela, pode faltar item); none = a foto não mostra a loja; unsupported = tela de um tamanho que o app não
 * mede; error = o Windows não entregou a foto.
 */
export type ShopNews =
  | { state: 'looking' | 'none' | 'unsupported' | 'error' }
  | { state: 'seen'; sight: ShopSight; covered: boolean };

/**
 * Situação da gravação do que o jogo envia:
 * off = desligada; missing = a integração não está instalada neste PC; waiting = ligada,
 * sem dados chegando; receiving = dados chegando; busy = outro programa usa a porta;
 * error = não foi possível ligar.
 */
export type ProbeState = 'off' | 'missing' | 'waiting' | 'receiving' | 'busy' | 'error';

export interface ProbeStatus {
  /** "Preencher sozinho" ligado. */
  live: boolean;
  /** "Gravar o que o jogo envia" ligado. */
  on: boolean;
  state: ProbeState;
  /** Pacotes recebidos desde que a gravação foi ligada. */
  packets: number;
  /** Retratos completos guardados em arquivo. */
  saved: number;
  /** Pedidos recusados (chave errada ou pedido que não veio do jogo). */
  refused: number;
  /** O limite de espaço em disco da gravação foi atingido. */
  full: boolean;
}

export interface ShortcutStatus {
  accelerator: string;
  label: string;
  ok: boolean;
}

/** Em que pé está a atualização pelo app: parada, baixando, instalando (o app fecha em seguida) ou não deu. */
export type UpdateStep = 'idle' | 'downloading' | 'installing' | 'failed';

/** O que o processo principal conta à tela sobre versão nova (src/main/updater.ts). */
export interface UpdateStatus {
  /** A versão mais nova no GitHub do projeto, quando é maior que a instalada. */
  latest?: string;
  step: UpdateStep;
  /** Baixando: de 0 a 100. */
  percent: number;
  /** O jogador pediu "Depois" há poucos dias: o cartão fica guardado (o ponto no ícone da bandeja continua). */
  later: boolean;
  /**
   * A versão instalada diante do GitHub do projeto: há uma mais nova, é a mais nova, ou o app não sabe (a
   * procura está desligada, ou o GitHub ainda não respondeu a esta abertura do app).
   */
  standing: VersionStanding;
  /** O dia da resposta do GitHub que sustenta `standing` ("AAAA-MM-DD"). */
  checkedOn?: string;
  /** "Procurar versão nova sozinho" está ligado. */
  auto: boolean;
}

export interface BootInfo {
  version: string;
  /**
   * Montagem oficial: feita pelo GitHub a partir da etiqueta `v<versão>` (scripts/build.mjs). Montagem feita em
   * outro lugar com o mesmo número pode ter outro código, e a tela avisa ("de teste").
   */
  official: boolean;
  state: AppState;
  settings: UiSettings;
  probe: ProbeStatus;
  /** true se o estado salvo estava corrompido e foi recuperado da cópia de segurança ou zerado. */
  stateRecovered: 'ok' | 'backup' | 'reset';
  /** Primeira abertura com "Olhar a loja" ligado: o cartão "Loja" explica a opção (uma vez só). */
  shopIntro: boolean;
  update: UpdateStatus;
  /**
   * Primeira abertura com "Procurar versão nova sozinho" ligado: o cartão "Versão nova" explica que o app
   * passa a perguntar ao GitHub e como desligar (uma vez só).
   */
  updateIntro: boolean;
}

export type ResizeEdge = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';

/** API exposta pelo preload em window.circo. */
export interface CircoApi {
  boot(): Promise<BootInfo>;
  saveState(state: AppState): void;
  setOpacity(value: number): void;
  setMode(mode: Mode): void;
  setClickThrough(on: boolean): void;
  setKeepGameFocus(on: boolean): void;
  /** Liga ou desliga a gravação do que o jogo envia. */
  setProbe(on: boolean): void;
  /** Liga ou desliga o preenchimento automático com o que o jogo envia. */
  setLive(on: boolean): void;
  /** Liga ou desliga "Olhar a loja" (a foto da tela a pedido). */
  setShopEye(on: boolean): void;
  /** Pede uma foto da tela para ler a loja do mercador (só faz algo com "Olhar a loja" ligado). */
  lookAtShop(): void;
  /** Troca o idioma da tela ('auto' segue o Windows). */
  setLang(lang: LangChoice): void;
  dismissTip(): void;
  /** Abre no navegador a página com a versão mais nova. */
  openReleases(): void;
  /** "Depois" no aviso de versão nova: some por alguns dias. */
  updateLater(): void;
  /** "Atualizar agora": baixa a versão nova do GitHub do projeto, confere e instala. */
  updateNow(): void;
  hide(): void;
  quit(): void;
  openSource(index: number): void;
  /** Abre no navegador o Guia em Partida do midwaymadness.org, na língua da tela (o botão "Build"). */
  openAdvisor(): void;
  /** Abre a página de doações do projeto no navegador, na língua da tela. */
  openDonate(): void;
  dragStart(): void;
  dragMove(): void;
  dragEnd(): void;
  resizeStart(edge: ResizeEdge): void;
  resizeMove(): void;
  resizeEnd(): void;
  /** Pede o teclado (a janela vira a janela ativa) ou devolve o foco ao que estava atrás. */
  keyboard(on: boolean): void;
  onSettings(cb: (settings: UiSettings) => void): void;
  onShowHelp(cb: () => void): void;
  onProbe(cb: (status: ProbeStatus) => void): void;
  /** O que o jogo enviou, já traduzido (só com "Preencher sozinho" ligado). */
  onGame(cb: (info: GameInfo) => void): void;
  /** O que "Olhar a loja" viu: só nomes de itens, os preços ao lado deles, a marca de desconto e o número da próxima fase. */
  onShop(cb: (news: ShopNews) => void): void;
  /** Versão nova: saiu uma, está baixando, instalando ou não deu. */
  onUpdate(cb: (status: UpdateStatus) => void): void;
}
