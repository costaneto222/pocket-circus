// Contas do "npm run stats" (scripts/stats.mjs), sem ler nem gravar nada: junta as leituras diárias dos
// números do GitHub em linhas por dia, calcula os downloads novos e as somas de 7 e 30 dias e monta o texto
// dos CSV. Só números que o GitHub já dá somados; nada aqui identifica ninguém.
//
// Uma leitura ("snapshot") é o conteúdo de raw/AAAA-MM-DD.json:
//   { date, takenAt, slug, source, counters: { stargazers_count, forks_count, subscribers_count },
//     releases: [{ tag_name, published_at, assets: [{ name, download_count }] }],
//     traffic: { views, clones, referrers, paths } | null }
// "date" é a data local da leitura; os dias do tráfego vêm do GitHub em UTC.
import { isAbsolute, relative } from 'node:path';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Data local de um momento, no formato AAAA-MM-DD. */
export function localDate(when) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${when.getFullYear()}-${pad(when.getMonth() + 1)}-${pad(when.getDate())}`;
}

/** Soma (ou subtrai) dias de uma data AAAA-MM-DD. */
export function addDays(date, days) {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

/** AAAA-MM-DD vira DD/MM. */
export function shortDate(date) {
  const [, month, day] = date.split('-');
  return `${day}/${month}`;
}

/** "costaneto222/pocket-circus" a partir do repository.url do package.json. */
export function repoSlug(url) {
  const m = String(url ?? '').match(/github\.com[/:]([^/\s]+)\/([^/\s]+?)(?:\.git)?\/?$/i);
  return m ? `${m[1]}/${m[2]}` : undefined;
}

/** A pasta "child" é a própria "parent" ou fica dentro dela? */
export function isInside(parent, child) {
  const rel = relative(parent, child);
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel));
}

/** Só o instalador conta como download (não a lista de somas de verificação nem outros anexos). */
export function isInstaller(name) {
  return /\.exe$/i.test(String(name));
}

const int = (v) => (Number.isInteger(v) ? v : undefined);

/** Leituras em ordem: data e, no mesmo dia, hora da leitura. */
export function sortSnapshots(snapshots) {
  return [...snapshots].sort(
    (a, b) => a.date.localeCompare(b.date) || String(a.takenAt).localeCompare(String(b.takenAt)),
  );
}

function installerAssets(snapshot) {
  const out = new Map();
  for (const release of snapshot.releases ?? []) {
    for (const asset of release.assets ?? []) {
      if (!isInstaller(asset.name)) continue;
      out.set(`${release.tag_name}\u0000${asset.name}`, int(asset.download_count) ?? 0);
    }
  }
  return out;
}

/** Downloads do instalador numa leitura: o total (todas as versões) e por versão, na ordem do GitHub. */
export function installerDownloads(snapshot) {
  const byRelease = [];
  let total = 0;
  for (const release of snapshot.releases ?? []) {
    let downloads = 0;
    let hasInstaller = false;
    for (const asset of release.assets ?? []) {
      if (!isInstaller(asset.name)) continue;
      hasInstaller = true;
      downloads += int(asset.download_count) ?? 0;
    }
    if (hasInstaller) byRelease.push({ tag: release.tag_name, downloads });
    total += downloads;
  }
  return { total, byRelease };
}

/**
 * Downloads do instalador que aconteceram entre duas leituras. Conta arquivo por arquivo: versão nova entra
 * inteira, e versão apagada no GitHub não vira número negativo.
 */
export function newDownloads(previous, current) {
  const before = installerAssets(previous);
  let sum = 0;
  for (const [key, count] of installerAssets(current)) sum += Math.max(0, count - (before.get(key) ?? 0));
  return sum;
}

const trafficDay = (timestamp) => String(timestamp).slice(0, 10);

/**
 * Uma linha por data: as datas das leituras mais os dias do tráfego. Os contadores (downloads, estrelas...)
 * só existem nos dias com leitura; o tráfego de cada dia vem da leitura mais nova que traz aquele dia.
 */
export function buildDays(snapshots) {
  const sorted = sortSnapshots(snapshots);
  const rows = new Map();
  const row = (date) => {
    let r = rows.get(date);
    if (!r) {
      r = { date };
      rows.set(date, r);
    }
    return r;
  };
  sorted.forEach((snapshot, i) => {
    const r = row(snapshot.date);
    r.installerTotal = installerDownloads(snapshot).total;
    const previous = sorted.slice(0, i).findLast((s) => s.date < snapshot.date);
    r.installerNew = previous ? newDownloads(previous, snapshot) : undefined;
    r.stars = int(snapshot.counters?.stargazers_count);
    r.forks = int(snapshot.counters?.forks_count);
    r.watchers = int(snapshot.counters?.subscribers_count);
  });
  // Da mais velha para a mais nova: a mais nova passa por cima.
  for (const snapshot of sorted) {
    for (const day of snapshot.traffic?.views?.views ?? []) {
      const r = row(trafficDay(day.timestamp));
      r.views = int(day.count);
      r.viewers = int(day.uniques);
    }
    for (const day of snapshot.traffic?.clones?.clones ?? []) {
      const r = row(trafficDay(day.timestamp));
      r.clones = int(day.count);
      r.cloners = int(day.uniques);
    }
  }
  return [...rows.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Downloads do instalador nos últimos "days" dias, contados a partir da leitura mais nova. Usa a leitura
 * mais velha dentro da janela; sem nenhuma, a última antes dela. "exact" diz se a base é de exatamente
 * "days" dias atrás; senão o resumo mostra "desde". Sem leitura anterior, devolve undefined.
 */
export function windowDownloads(snapshots, days) {
  const sorted = sortSnapshots(snapshots);
  const latest = sorted.at(-1);
  if (!latest) return undefined;
  const earlier = sorted.filter((s) => s.date < latest.date);
  if (earlier.length === 0) return undefined;
  const cutoff = addDays(latest.date, -days);
  const base = earlier.find((s) => s.date >= cutoff) ?? earlier.at(-1);
  return { downloads: newDownloads(base, latest), since: base.date, exact: base.date === cutoff };
}

/** Origens das visitas: os 14 dias de cada leitura, da mais usada para a menos usada. */
export function referrerRows(snapshots) {
  const out = [];
  for (const snapshot of sortSnapshots(snapshots)) {
    const list = [...(snapshot.traffic?.referrers ?? [])].sort(
      (a, b) => (b.count ?? 0) - (a.count ?? 0) || String(a.referrer).localeCompare(String(b.referrer)),
    );
    for (const r of list) {
      out.push({ date: snapshot.date, referrer: String(r.referrer), count: int(r.count), uniques: int(r.uniques) });
    }
  }
  return out;
}

/** Uma célula de CSV com ";" (Excel em português): aspas só quando precisa. */
export function csvCell(value) {
  if (value === undefined || value === null) return '';
  const s = String(value);
  return /[;"\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}

/** Texto do CSV, com a marca de UTF-8 no começo para o Excel acertar os acentos. */
export function toCsv(header, rows) {
  const lines = [header, ...rows].map((cells) => cells.map(csvCell).join(';'));
  return `﻿${lines.join('\r\n')}\r\n`;
}

export const DAY_HEADER = [
  'Data',
  'Downloads do instalador (total)',
  'Downloads novos desde a leitura anterior',
  'Estrelas',
  'Forks',
  'Acompanhando',
  'Visitas ao repositório',
  'Visitantes únicos',
  'Clones',
  'Clones únicos',
];

export function daysCsv(rows) {
  return toCsv(
    DAY_HEADER,
    rows.map((r) => [
      r.date,
      r.installerTotal,
      r.installerNew,
      r.stars,
      r.forks,
      r.watchers,
      r.views,
      r.viewers,
      r.clones,
      r.cloners,
    ]),
  );
}

export const REFERRER_HEADER = ['Data da leitura', 'Origem', 'Visitas (14 dias)', 'Visitantes únicos (14 dias)'];

export function referrersCsv(rows) {
  return toCsv(
    REFERRER_HEADER,
    rows.map((r) => [r.date, r.referrer, r.count, r.uniques]),
  );
}
