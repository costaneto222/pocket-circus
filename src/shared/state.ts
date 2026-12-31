/**
 * Estado salvo do app. `sanitizeState` aceita qualquer coisa (arquivo antigo,
 * corrompido ou mexido à mão) e devolve sempre um estado válido.
 */
import { allSouvenirs, DATA, isBuildKind } from './data';
import type { AppState, HeroRun, Inv, Stage } from './types';

export const LIMITS = {
  gold: 999_999,
  /** Pontos da Troca Estranha: o jogo não deixa passar do limite da árvore. */
  points: DATA.tree.pointCost.max ?? 80,
  /** Engrenagens gastas, como a versão antiga guardava (só para converter em pontos). */
  cogs: 9_999_999,
  itemQty: 99,
  extraCount: 40,
  extraLength: 60,
  /** Itens fixados no topo da fila, por herói. */
  pins: 10,
};

export function emptyRun(): HeroRun {
  return { have: {}, extra: [], inv: {}, gold: 0, stage: 1 };
}

export function defaultState(): AppState {
  const runs: Record<string, HeroRun> = {};
  for (const id of DATA.heroes.order) runs[id] = emptyRun();
  return {
    v: 1,
    hero: DATA.heroes.order.includes('lc') ? 'lc' : (DATA.heroes.order[0] ?? 'lc'),
    // O painel começa na build "Forte sozinho" (decisão do Costa, 17/12/2026).
    build: 'solo',
    runs,
    team: [...DATA.teams.defaultTeam],
    points: 0,
    roshan: [],
  };
}

/** Marca ou desmarca um herói na lista do Baby Roshan (a lista fica na ordem dos heróis do app). */
export function toggleRoshan(state: AppState, heroId: string): void {
  if (!DATA.heroes.order.includes(heroId)) return;
  const done = new Set(state.roshan);
  if (!done.delete(heroId)) done.add(heroId);
  state.roshan = DATA.heroes.order.filter((id) => done.has(id));
}

function pointsFromCogs(cogs: number): number {
  const { firstCost, costStep } = DATA.perks;
  let n = 0;
  let spent = 0;
  while (n < LIMITS.points && spent + firstCost + costStep * n <= cogs) spent += firstCost + costStep * n++;
  return n;
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function int(v: unknown, min: number, max: number, fallback: number): number {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.trunc(n)));
}

export function sanitizeRun(heroId: string, raw: unknown): HeroRun {
  const run = emptyRun();
  if (!isObject(raw)) return run;
  // Lembranças das duas builds: a marcada numa continua marcada ao trocar de build.
  if (isObject(raw.have)) {
    for (const s of allSouvenirs(heroId)) if (raw.have[s.id] === true) run.have[s.id] = true;
  }

  if (Array.isArray(raw.extra)) {
    for (const e of raw.extra) {
      if (typeof e !== 'string') continue;
      const name = e.trim().slice(0, LIMITS.extraLength);
      if (name) run.extra.push(name);
      if (run.extra.length >= LIMITS.extraCount) break;
    }
  }

  if (isObject(raw.inv)) {
    const inv: Inv = {};
    for (const name of Object.keys(DATA.recipes)) {
      if (!Object.hasOwn(raw.inv, name)) continue;
      const qty = int(raw.inv[name], 0, LIMITS.itemQty, 0);
      if (qty > 0) inv[name] = qty;
    }
    run.inv = inv;
  }

  if (Array.isArray(raw.pins)) {
    const pins: string[] = [];
    for (const name of raw.pins) {
      if (typeof name !== 'string' || !Object.hasOwn(DATA.recipes, name) || pins.includes(name)) continue;
      if ((run.inv[name] ?? 0) > 0) continue; // já pronto: não fica fixado
      pins.push(name);
      if (pins.length >= LIMITS.pins) break;
    }
    if (pins.length) run.pins = pins;
  }

  run.gold = int(raw.gold, 0, LIMITS.gold, 0);
  run.stage = int(raw.stage, 1, 4, 1) as Stage;
  // `stageAuto` (o ato pelo palpite do mapa, até a 0.17.1) não é mais lido: o ato fica, a marca some.
  if (raw.stageSeen === true) run.stageSeen = true;
  return run;
}

export function sanitizeState(raw: unknown): AppState {
  const state = defaultState();
  if (!isObject(raw)) return state;

  if (typeof raw.hero === 'string' && DATA.heroes.order.includes(raw.hero)) state.hero = raw.hero;
  // Quem usava antes da escolha existir também passa a ver a build "Forte sozinho".
  if (isBuildKind(raw.build)) state.build = raw.build;

  if (isObject(raw.runs)) {
    for (const id of DATA.heroes.order) state.runs[id] = sanitizeRun(id, raw.runs[id]);
  }

  if (Array.isArray(raw.team)) {
    const seen = new Set<string>();
    state.team = [0, 1, 2, 3].map((i) => {
      const id = raw.team instanceof Array ? raw.team[i] : undefined;
      if (typeof id !== 'string' || !Object.hasOwn(DATA.teams.heroes, id) || seen.has(id)) return 'none';
      seen.add(id);
      return id;
    });
  }

  // Até a 0.5 o app guardava as Engrenagens gastas; vira o número de pontos que elas compram.
  state.points = int(raw.points, 0, LIMITS.points, pointsFromCogs(int(raw.cogs, 0, LIMITS.cogs, 0)));
  if (Array.isArray(raw.roshan)) {
    const done = new Set(raw.roshan.filter((id): id is string => typeof id === 'string'));
    state.roshan = DATA.heroes.order.filter((id) => done.has(id));
  }
  if (typeof raw.lastMatch === 'string' && /^[0-9A-Za-z_-]{1,40}$/.test(raw.lastMatch)) state.lastMatch = raw.lastMatch;
  return state;
}

/** Run do herói atual (sempre existe depois de sanitizeState). */
export function currentRun(state: AppState): HeroRun {
  let run = state.runs[state.hero];
  if (!run) {
    run = emptyRun();
    state.runs[state.hero] = run;
  }
  return run;
}
