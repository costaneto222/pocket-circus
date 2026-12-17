export interface StatsAsset {
  name: string;
  download_count: number;
}

export interface StatsRelease {
  tag_name: string;
  published_at: string | null;
  assets: StatsAsset[];
}

export interface TrafficDay {
  timestamp: string;
  count: number;
  uniques: number;
}

export interface TrafficSource {
  referrer: string;
  count: number;
  uniques: number;
}

export interface StatsSnapshot {
  /** Data local da leitura, AAAA-MM-DD. */
  date: string;
  takenAt: string;
  slug?: string;
  source?: 'gh' | 'public-api';
  counters?: { stargazers_count?: number; forks_count?: number; subscribers_count?: number };
  releases?: StatsRelease[];
  traffic?: {
    views?: { count?: number; uniques?: number; views?: TrafficDay[] };
    clones?: { count?: number; uniques?: number; clones?: TrafficDay[] };
    referrers?: TrafficSource[];
    paths?: unknown[];
  } | null;
}

export interface DayRow {
  date: string;
  installerTotal?: number;
  installerNew?: number;
  stars?: number;
  forks?: number;
  watchers?: number;
  views?: number;
  viewers?: number;
  clones?: number;
  cloners?: number;
}

export interface ReferrerRow {
  date: string;
  referrer: string;
  count?: number;
  uniques?: number;
}

export interface WindowDownloads {
  downloads: number;
  since: string;
  exact: boolean;
}

export function localDate(when: Date): string;
export function addDays(date: string, days: number): string;
export function shortDate(date: string): string;
export function repoSlug(url: unknown): string | undefined;
export function isInside(parent: string, child: string): boolean;
export function isInstaller(name: string): boolean;
export function sortSnapshots(snapshots: StatsSnapshot[]): StatsSnapshot[];
export function installerDownloads(snapshot: StatsSnapshot): {
  total: number;
  byRelease: { tag: string; downloads: number }[];
};
export function newDownloads(previous: StatsSnapshot, current: StatsSnapshot): number;
export function buildDays(snapshots: StatsSnapshot[]): DayRow[];
export function windowDownloads(snapshots: StatsSnapshot[], days: number): WindowDownloads | undefined;
export function referrerRows(snapshots: StatsSnapshot[]): ReferrerRow[];
export function csvCell(value: unknown): string;
export function toCsv(header: string[], rows: unknown[][]): string;
export const DAY_HEADER: string[];
export function daysCsv(rows: DayRow[]): string;
export const REFERRER_HEADER: string[];
export function referrersCsv(rows: ReferrerRow[]): string;
