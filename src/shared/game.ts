/**
 * Leitura do que o Dota envia pelo canal oficial (GSI), sem tela e sem rede: recebe o
 * pacote já limpo e devolve só o que o painel usa, com os nomes do painel. Também o
 * palpite de ato pelo lugar do mapa e a próxima habilidade a subir.
 */
import type { ActsFile, BuildKind, GameInfo, GameNamesFile, GamePhase, SkillsFile, Stage } from './types';

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function num(v: unknown): number | undefined {
  return typeof v === 'number' && Number.isFinite(v) ? v : undefined;
}

function text(v: unknown, max = 80): string | undefined {
  return typeof v === 'string' && v.length > 0 ? v.slice(0, max) : undefined;
}

/** Espaços que são do herói: os seis, a mochila e o estoque. Fora: neutro, lembrança e teleporte. */
const OWN_SLOT = /^(slot[0-8]|stash[0-5])$/;
/** Habilidades do evento e de cosméticos, iguais para todo herói. */
const NOT_HERO_ABILITY = /^(seasonal_|plus_|generic_hidden|ability_capture|abyssal_underlord_portal)/;

const PHASES: Record<string, GamePhase> = {
  DOTA_GAMERULES_STATE_INIT: 'pick',
  DOTA_GAMERULES_STATE_WAIT_FOR_PLAYERS_TO_LOAD: 'pick',
  DOTA_GAMERULES_STATE_CUSTOM_GAME_SETUP: 'pick',
  DOTA_GAMERULES_STATE_HERO_SELECTION: 'pick',
  DOTA_GAMERULES_STATE_STRATEGY_TIME: 'pick',
  DOTA_GAMERULES_STATE_TEAM_SHOWCASE: 'pick',
  DOTA_GAMERULES_STATE_WAIT_FOR_MAP_TO_LOAD: 'pick',
  DOTA_GAMERULES_STATE_PRE_GAME: 'play',
  DOTA_GAMERULES_STATE_GAME_IN_PROGRESS: 'play',
  DOTA_GAMERULES_STATE_POST_GAME: 'end',
  DOTA_GAMERULES_STATE_DISCONNECT: 'end',
};

/** O mapa e o modo do Circo da Loucura, como o jogo informa. */
export function isCirco(map: Record<string, unknown>): boolean {
  const custom = typeof map.customgamename === 'string' ? map.customgamename : '';
  return map.name === 'camp' || /(^|[\\/])dark_carnival$/i.test(custom);
}

/** Traduz um pacote do jogo para o que o painel usa. Nunca lança erro: pacote estranho vira "menu". */
export function readGame(payload: unknown, names: GameNamesFile): GameInfo {
  const info: GameInfo = { match: '', circo: false, phase: 'menu' };
  if (!isObject(payload)) return info;
  const map = isObject(payload.map) ? payload.map : undefined;
  if (!map) return info;

  info.match = (text(map.matchid, 40) ?? '').replace(/[^0-9A-Za-z_-]/g, '');
  info.circo = isCirco(map);
  info.phase = PHASES[typeof map.game_state === 'string' ? map.game_state : ''] ?? 'pick';
  info.clock = num(map.clock_time);

  const player = isObject(payload.player) ? payload.player : {};
  const gold = num(player.gold);
  if (gold !== undefined) info.gold = Math.max(0, Math.trunc(gold));

  const hero = isObject(payload.hero) ? payload.hero : {};
  const heroKey = text(hero.name);
  if (heroKey) {
    const known = names.heroes[heroKey];
    info.heroName = known?.name ?? prettyHero(heroKey);
    if (known?.id) info.hero = known.id;
  }
  info.level = num(hero.level);
  info.x = num(hero.xpos);
  info.y = num(hero.ypos);

  if (isObject(payload.items)) {
    const items: string[] = [];
    const unknown: string[] = [];
    for (const [slot, raw] of Object.entries(payload.items)) {
      if (!OWN_SLOT.test(slot) || !isObject(raw)) continue;
      const key = text(raw.name);
      if (!key || key === 'empty') continue;
      const name = names.items[key];
      if (name) items.push(name);
      else if (!unknown.includes(key)) unknown.push(key);
    }
    info.items = items;
    if (unknown.length) info.unknown = unknown;
  }

  if (isObject(payload.abilities)) {
    const abilities: { key: string; level: number }[] = [];
    for (const raw of Object.values(payload.abilities)) {
      if (!isObject(raw)) continue;
      const key = text(raw.name);
      const level = num(raw.level);
      if (!key || level === undefined || NOT_HERO_ABILITY.test(key)) continue;
      abilities.push({ key, level });
    }
    if (abilities.length) info.abilities = abilities;
  }
  return info;
}

/** "npc_dota_hero_dragon_knight" -> "Dragon Knight", para herói que a tabela não conhece. */
function prettyHero(key: string): string {
  return key
    .replace(/^npc_dota_hero_/, '')
    .split('_')
    .map((w) => (w ? w[0]!.toUpperCase() + w.slice(1) : w))
    .join(' ');
}

/** Itens do jogo como inventário do painel (nome -> quantidade). */
export function inventoryOf(items: string[]): Record<string, number> {
  const inv: Record<string, number> = {};
  for (const name of items) inv[name] = (inv[name] ?? 0) + 1;
  return inv;
}

/**
 * Palpite de ato pelo lugar do herói: o ato do ponto conhecido mais perto, se houver
 * algum a menos de `radius`. Longe de tudo, não arrisca.
 */
export function guessAct(x: number | undefined, y: number | undefined, acts: ActsFile): Stage | undefined {
  if (x === undefined || y === undefined) return undefined;
  let best: Stage | undefined;
  let bestDist = acts.radius * acts.radius;
  for (const [px, py, act] of acts.points) {
    const d = (px - x) * (px - x) + (py - y) * (py - y);
    if (d <= bestDist) {
      bestDist = d;
      best = act;
    }
  }
  return best;
}

/**
 * Acompanha o palpite ao longo da partida. O ato só muda quando o palpite fica igual por
 * `settle` segundos de jogo (passar por perto de outra arena não conta) e nunca volta para
 * trás. Devolve o ato a aplicar quando o palpite firma num ato maior que o atual.
 *
 * Quando o jogador corrige o ato, o palpite daquele lugar fica calado até o herói sair
 * dele: assim a correção não é desfeita logo em seguida.
 */
export class ActTracker {
  private candidate: Stage | undefined;
  private since = 0;
  private applied: Stage | undefined;
  private blocked: Stage | undefined;

  constructor(private readonly acts: ActsFile) {}

  reset(): void {
    this.candidate = undefined;
    this.since = 0;
    this.applied = undefined;
    this.blocked = undefined;
  }

  /** O jogador escolheu o ato à mão. */
  correct(stage: Stage): void {
    this.applied = stage;
    this.blocked = this.candidate;
  }

  update(info: GameInfo, current: Stage): Stage | undefined {
    if (!info.circo || info.phase !== 'play' || info.clock === undefined) return undefined;
    const guess = guessAct(info.x, info.y, this.acts);
    if (guess !== this.candidate) {
      this.candidate = guess;
      this.since = info.clock;
      if (guess !== this.blocked) this.blocked = undefined;
      return undefined;
    }
    if (guess === undefined || guess === this.blocked) return undefined;
    if (info.clock - this.since < this.acts.settle) return undefined;
    if (this.applied !== undefined && guess <= this.applied) return undefined;
    this.applied = guess;
    return guess > current ? guess : undefined;
  }
}

export interface SkillAdvice {
  /** Nome interno da habilidade a subir. */
  key: string;
  name: string;
  level: number;
  max: number;
  ult: boolean;
}

/**
 * Próxima habilidade a subir, pela ordem recomendada da build: a ult quando o nível do herói já
 * permite, senão a primeira da ordem que ainda não está no máximo.
 */
export function nextSkill(
  heroId: string,
  info: Pick<GameInfo, 'abilities' | 'level'>,
  skills: SkillsFile,
  names: GameNamesFile,
  kind: BuildKind,
): SkillAdvice | undefined {
  const base = skills.heroes[heroId];
  // A build "Forte sozinho" pode ter outra ordem; o par de nomes (Kez) vale para as duas.
  const plan = base && kind === 'solo' && base.solo ? { ...base, ...base.solo } : base;
  if (!plan || !info.abilities || info.level === undefined) return undefined;
  const heroLevel = info.level;
  const same = plan.same ?? {};
  const levelOf = (key: string): number | undefined =>
    info.abilities?.find((a) => a.key === key || same[a.key] === key)?.level;
  const advice = (key: string, ult: boolean): SkillAdvice | undefined => {
    const level = levelOf(key);
    const meta = names.abilities[key];
    // Lembranças e aprimoramentos passam do máximo: acima dele, a habilidade só não pede ponto.
    if (level === undefined || !meta || level >= meta.max) return undefined;
    // Regra padrão do Dota (os arquivos do modo não mudam): básicas a partir do nível 1, de 2 em
    // 2 níveis; a ult a partir do 6, de 6 em 6.
    const required = meta.required ?? (ult ? 6 : 1);
    const between = meta.between ?? (ult ? 6 : 2);
    if (heroLevel < required + level * between) return undefined;
    return { key, name: meta.name, level, max: meta.max, ult };
  };

  const ult = plan.ult ? advice(plan.ult, true) : undefined;
  if (ult) return ult;
  for (const key of plan.order) {
    const next = advice(key, false);
    if (next) return next;
  }
  return undefined;
}
