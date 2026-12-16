/** Formato dos arquivos em data/ e do estado salvo. */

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

export interface HeroData {
  name: string;
  short: string;
  rating: string;
  souvenirs: Souvenir[];
  items: TargetItem[];
  skills: string[];
  skillNote: string;
  exchange: string[];
  augments: string;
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

export interface BossesFile {
  intro: string;
  bosses: Boss[];
  final: Boss;
}

export interface TeamHero {
  name: string;
  roles: string[];
}

export interface TeamsFile {
  rule: string;
  note: string;
  roles: Record<string, string>;
  needs: { role: string; min: number; label: string }[];
  heroes: Record<string, TeamHero>;
  defaultTeam: string[];
  presets: { heroes: string[]; name: string; winRate: number | null; note: string }[];
}

export interface PerksFile {
  firstCost: number;
  costStep: number;
  note: string;
  steps: { points: number; title: string; note: string }[];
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

export interface TipsFile {
  heroes: Record<string, TipEntry[]>;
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
  gold: number;
  stage: Stage;
}

export interface AppState {
  v: 1;
  hero: string;
  runs: Record<string, HeroRun>;
  /** Quatro posições; 'none' = vazio. */
  team: string[];
  cogs: number;
}

export type Mode = 'compact' | 'full';

/** O que a janela precisa saber do processo principal. */
export interface UiSettings {
  mode: Mode;
  opacity: number;
  clickThrough: boolean;
  keepGameFocus: boolean;
  tipSeen: boolean;
}

/**
 * Situação da gravação do que o jogo envia:
 * off = desligada; missing = a integração não está instalada neste PC; waiting = ligada,
 * sem dados chegando; receiving = dados chegando; busy = outro programa usa a porta;
 * error = não foi possível ligar.
 */
export type ProbeState = 'off' | 'missing' | 'waiting' | 'receiving' | 'busy' | 'error';

export interface ProbeStatus {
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

export interface BootInfo {
  version: string;
  state: AppState;
  settings: UiSettings;
  probe: ProbeStatus;
  shortcuts: ShortcutStatus[];
  /** true se o estado salvo estava corrompido e foi recuperado da cópia de segurança ou zerado. */
  stateRecovered: 'ok' | 'backup' | 'reset';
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
  dismissTip(): void;
  hide(): void;
  quit(): void;
  openSource(index: number): void;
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
}
