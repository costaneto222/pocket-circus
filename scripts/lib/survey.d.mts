/** Uma linha de um dia, como vem da consulta: heróis (números do jogo), partidas, vitórias, segundos. */
export type DayRow = [team: number[], runs: number, wins: number, secs?: number];

export interface TeamRow {
  heroes: string[];
  runs: number;
  wins: number;
  secs: number;
}

export interface Tally {
  runs: number;
  wins: number;
}

export interface SurveyData {
  source: { name: string; url: string };
  /** Primeiro e último dia (UTC), AAAA-MM-DD. */
  from: string;
  to: string;
  runs: number;
  wins: number;
  excluded: { bots: number; other: number };
  heroes: Record<string, Tally & { strength: number }>;
  partners: Record<string, (Tally & { id: string })[]>;
  teams: (Tally & { heroes: string[] })[];
}

export const TEAM_SIZE: number;
export const BOT_RULE: { minRuns: number; maxWinRate: number };
export function cleanDay(rows: DayRow[], known: Map<number, string>, bot?: { minRuns: number; maxWinRate: number }): { rows: TeamRow[]; bots: number; other: number };
export function mergeTeams(rows: TeamRow[], order: string[]): TeamRow[];
export function heroTotals(teams: Pick<TeamRow, 'heroes' | 'runs' | 'wins'>[]): Record<string, Tally>;
export function pairTotals(teams: Pick<TeamRow, 'heroes' | 'runs' | 'wins'>[]): Map<string, Tally>;
export function heroWeights(teams: Pick<TeamRow, 'heroes' | 'runs' | 'wins'>[], heroIds: string[]): Record<string, number>;
export function strengths(teams: Pick<TeamRow, 'heroes' | 'runs' | 'wins'>[], heroIds: string[]): Record<string, number>;
export function bestPartners(pairs: Map<string, Tally>, hero: string, heroIds: string[], options: { minRuns: number; top?: number }): (Tally & { id: string })[];
export function winFloor(wins: number, runs: number): number;
export function bestTeams(teams: Pick<TeamRow, 'heroes' | 'runs' | 'wins'>[], options: { minRuns: number; top?: number }): (Tally & { heroes: string[] })[];
export function roleReport(
  teams: Pick<TeamRow, 'heroes' | 'runs' | 'wins'>[],
  roles: Record<string, string[]>,
  needs: { role: string; min: number }[],
): { byRole: Record<string, Record<number, Tally>>; rule: { follows: Tally; misses: Tally } };
export function lastDays(now: Date, days: number): { day: string; from: number; to: number }[];
export function daySql(from: number, to: number): string;
export function buildSurvey(input: {
  days: { day: string; rows: DayRow[] }[];
  known: Map<number, string>;
  order: string[];
  source: { name: string; url: string };
  minPairRuns: number;
  minTeamRuns: number;
}): { survey: SurveyData; teams: TeamRow[] };
