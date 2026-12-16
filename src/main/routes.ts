/**
 * Trajeto de cada partida do Circo: a cada tanto, onde o herói estava, o palpite de ato e
 * o ato marcado no painel (por palpite ou pelo jogador). Serve para conferir e melhorar o
 * palpite de ato depois de jogar, e para listar itens que a tabela de nomes ainda não
 * conhece. Fica só na pasta de dados do app: as últimas partidas, sem nada pessoal.
 *
 * Sem Electron: recebe a pasta e devolve erros a quem chamou.
 */
import { mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { GameInfo, Stage } from '../shared/types';

export const ROUTE_LIMITS = {
  /** Partidas guardadas; as mais antigas saem. */
  keep: 10,
  /** Intervalo entre dois pontos, em segundos de jogo. */
  everySec: 15,
  /** Pontos por partida (uma partida longa tem uns 250). */
  maxSamples: 600,
};

/** [relógio, x, y, palpite (0 = nenhum), ato no painel, 1 se o ato veio do palpite] */
export type RouteSample = [number, number, number, number, number, number];

interface Route {
  match: string;
  hero: string;
  startedAt: string;
  samples: RouteSample[];
  /** Itens que o jogo mandou e a tabela de nomes não conhece (nome interno). */
  unknownItems: string[];
  /** Habilidades do herói que apareceram (nome interno), para conferir a tabela. */
  abilities: string[];
}

export class RouteLog {
  private route: Route | undefined;
  private lastClock = -Infinity;

  constructor(
    private readonly dir: string,
    private readonly onError: (where: string, err: unknown) => void = () => {},
    private readonly now: () => number = Date.now,
  ) {}

  /** Anota um pacote. `guess` é o palpite de ato agora; `stage` e `auto`, o que o painel mostra. */
  add(info: GameInfo, guess: Stage | undefined, stage: Stage, auto: boolean): void {
    if (!info.circo || !info.match || info.phase === 'menu') return;
    let changed = false;
    if (this.route?.match !== info.match) {
      this.route = {
        match: info.match,
        hero: info.heroName ?? '',
        startedAt: new Date(this.now()).toISOString(),
        samples: [],
        unknownItems: [],
        abilities: [],
      };
      this.lastClock = -Infinity;
      changed = true;
      this.prune();
    }
    const route = this.route;
    if (!route.hero && info.heroName) {
      route.hero = info.heroName;
      changed = true;
    }
    for (const key of info.unknown ?? []) {
      if (!route.unknownItems.includes(key) && route.unknownItems.length < 100) {
        route.unknownItems.push(key);
        changed = true;
      }
    }
    for (const { key } of info.abilities ?? []) {
      if (!route.abilities.includes(key) && route.abilities.length < 30) {
        route.abilities.push(key);
        changed = true;
      }
    }
    const clock = info.clock;
    if (
      info.phase === 'play' &&
      clock !== undefined &&
      info.x !== undefined &&
      info.y !== undefined &&
      clock - this.lastClock >= ROUTE_LIMITS.everySec &&
      route.samples.length < ROUTE_LIMITS.maxSamples
    ) {
      this.lastClock = clock;
      route.samples.push([Math.round(clock), Math.round(info.x), Math.round(info.y), guess ?? 0, stage, auto ? 1 : 0]);
      changed = true;
    }
    if (changed) this.write();
  }

  private file(match: string): string {
    return join(this.dir, `${match}.json`);
  }

  private write(): void {
    if (!this.route) return;
    try {
      mkdirSync(this.dir, { recursive: true });
      writeFileSync(this.file(this.route.match), JSON.stringify(this.route) + '\n');
    } catch (err) {
      this.onError('trajeto: gravação', err);
    }
  }

  /** Deixa só as partidas mais recentes. */
  private prune(): void {
    try {
      mkdirSync(this.dir, { recursive: true });
      const files = readdirSync(this.dir)
        .filter((f) => /^[0-9A-Za-z_-]+\.json$/.test(f))
        .map((f) => ({ f, at: statSync(join(this.dir, f)).mtimeMs }))
        .sort((a, b) => b.at - a.at);
      for (const { f } of files.slice(ROUTE_LIMITS.keep - 1)) rmSync(join(this.dir, f), { force: true });
    } catch (err) {
      this.onError('trajeto: limpeza', err);
    }
  }
}
