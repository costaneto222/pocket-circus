// Contas do "npm run stats" (scripts/lib/stats.mjs): downloads novos, buracos entre leituras, tráfego da
// leitura mais nova, somas de 7 e 30 dias e o texto dos CSV.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { test } from 'node:test';
import {
  addDays,
  buildDays,
  csvCell,
  daysCsv,
  installerDownloads,
  isInside,
  localDate,
  newDownloads,
  referrerRows,
  referrersCsv,
  repoSlug,
  shortDate,
  toCsv,
  windowDownloads,
  type StatsSnapshot,
  type TrafficDay,
} from '../../scripts/lib/stats.mjs';

/** Uma leitura com downloads por versão: { 'v0.8.0': 5 } vira o instalador e a lista de somas da versão. */
function snap(date: string, downloads: Record<string, number>, extra: Partial<StatsSnapshot> = {}): StatsSnapshot {
  return {
    date,
    takenAt: `${date}T20:00:00.000Z`,
    counters: { stargazers_count: 1, forks_count: 0, subscribers_count: 2 },
    releases: Object.entries(downloads).map(([tag, n]) => ({
      tag_name: tag,
      published_at: `${date}T10:00:00Z`,
      assets: [
        { name: `Pocket-Circus-Setup-${tag.slice(1)}.exe`, download_count: n },
        { name: 'SHA256SUMS.txt', download_count: 100 },
      ],
    })),
    traffic: null,
    ...extra,
  };
}

const day = (date: string, count: number, uniques: number): TrafficDay => ({
  timestamp: `${date}T00:00:00Z`,
  count,
  uniques,
});

function traffic(views: TrafficDay[], clones: TrafficDay[] = []): StatsSnapshot['traffic'] {
  return { views: { views }, clones: { clones }, referrers: [], paths: [] };
}

test('só o instalador (.exe) conta como download, em todas as versões', () => {
  const s = snap('2026-12-17', { 'v0.8.0': 2, 'v0.7.0': 5 });
  s.releases!.push({
    tag_name: 'v0.6.0',
    published_at: null,
    assets: [
      { name: 'Pocket-Circus-Setup-0.6.0.EXE', download_count: 3 },
      { name: 'Pocket-Circus-Setup-0.6.0.exe.blockmap', download_count: 50 },
      { name: 'notes.zip', download_count: 9 },
    ],
  });
  assert.deepEqual(installerDownloads(s), {
    total: 10,
    byRelease: [
      { tag: 'v0.8.0', downloads: 2 },
      { tag: 'v0.7.0', downloads: 5 },
      { tag: 'v0.6.0', downloads: 3 },
    ],
  });
});

test('downloads novos: a diferença entre duas leituras, arquivo por arquivo', () => {
  const before = snap('2026-12-16', { 'v0.7.0': 5 });
  const after = snap('2026-12-17', { 'v0.8.0': 2, 'v0.7.0': 7 });
  // 2 da versão nova inteira + 2 a mais da 0.7.0; a lista de somas (SHA256SUMS) não entra.
  assert.equal(newDownloads(before, after), 4);
  // Versão apagada no GitHub não vira número negativo.
  assert.equal(newDownloads(after, snap('2026-12-18', { 'v0.8.0': 3 })), 1);
});

test('dias sem leitura ficam com os contadores vazios e a leitura seguinte compara com a última que existe', () => {
  const rows = buildDays([
    snap('2026-12-20', { 'v0.8.0': 9 }),
    snap('2026-12-10', { 'v0.8.0': 1 }),
    snap('2026-12-11', { 'v0.8.0': 4 }),
  ]);
  assert.deepEqual(
    rows.map((r) => [r.date, r.installerTotal, r.installerNew, r.stars, r.watchers]),
    [
      ['2026-12-10', 1, undefined, 1, 2],
      ['2026-12-11', 4, 3, 1, 2],
      ['2026-12-20', 9, 5, 1, 2],
    ],
  );
  // Dias que só aparecem no tráfego entram, mas sem os contadores das leituras.
  const withTraffic = buildDays([
    snap('2026-12-10', { 'v0.8.0': 1 }),
    snap('2026-12-15', { 'v0.8.0': 6 }, { traffic: traffic([day('2026-12-12', 7, 3)]) }),
  ]);
  assert.deepEqual(
    withTraffic.map((r) => r.date),
    ['2026-12-10', '2026-12-12', '2026-12-15'],
  );
  const middle = withTraffic[1]!;
  assert.equal(middle.installerTotal, undefined);
  assert.equal(middle.installerNew, undefined);
  assert.equal(middle.stars, undefined);
  assert.equal(middle.views, 7);
  assert.equal(middle.viewers, 3);
  assert.equal(withTraffic[2]!.installerNew, 5);
});

test('o tráfego de cada dia vem da leitura mais nova que traz aquele dia', () => {
  const older = snap('2026-12-16', {}, {
    traffic: traffic(
      [day('2026-12-02', 4, 2), day('2026-12-15', 10, 5), day('2026-12-16', 1, 1)],
      [day('2026-12-16', 2, 1)],
    ),
  });
  // A leitura de 17/12 já não traz 02/12 (fora dos 14 dias) e traz o 16/12 completo.
  const newer = snap('2026-12-17', {}, {
    traffic: traffic([day('2026-12-15', 10, 5), day('2026-12-16', 8, 6), day('2026-12-17', 3, 2)], [
      day('2026-12-16', 5, 3),
    ]),
  });
  const byDate = new Map(buildDays([newer, older]).map((r) => [r.date, r]));
  assert.deepEqual([byDate.get('2026-12-02')?.views, byDate.get('2026-12-02')?.viewers], [4, 2]);
  assert.deepEqual([byDate.get('2026-12-16')?.views, byDate.get('2026-12-16')?.viewers], [8, 6]);
  assert.deepEqual([byDate.get('2026-12-16')?.clones, byDate.get('2026-12-16')?.cloners], [5, 3]);
  assert.equal(byDate.get('2026-12-17')?.views, 3);
  assert.equal(byDate.get('2026-12-02')?.clones, undefined);
});

test('últimos 7 e 30 dias: exatos com histórico, "desde" quando o histórico é curto', () => {
  // Só uma leitura: ainda não há o que comparar.
  assert.equal(windowDownloads([snap('2026-12-17', { 'v0.8.0': 3 })], 7), undefined);

  // Histórico curto (começa em 14/12): as duas somas contam desde a primeira leitura.
  const short = [
    snap('2026-12-14', { 'v0.8.0': 3 }),
    snap('2026-12-15', { 'v0.8.0': 4 }),
    snap('2026-12-17', { 'v0.8.0': 10 }),
  ];
  assert.deepEqual(windowDownloads(short, 7), { downloads: 7, since: '2026-12-14', exact: false });
  assert.deepEqual(windowDownloads(short, 30), { downloads: 7, since: '2026-12-14', exact: false });

  // Histórico longo: 7 dias a partir da leitura de exatamente 7 dias atrás; 30 dias idem.
  const long = [
    snap('2026-11-17', { 'v0.5.0': 1 }),
    snap('2026-11-20', { 'v0.5.0': 2 }),
    snap('2026-12-10', { 'v0.5.0': 20 }),
    snap('2026-12-17', { 'v0.5.0': 25, 'v0.8.0': 4 }),
  ];
  assert.deepEqual(windowDownloads(long, 7), { downloads: 9, since: '2026-12-10', exact: true });
  assert.deepEqual(windowDownloads(long, 30), { downloads: 28, since: '2026-11-17', exact: true });

  // Falta a leitura de 7 dias atrás: usa a mais velha dentro da janela e diz desde quando.
  const gap = [snap('2026-12-01', { 'v0.5.0': 1 }), snap('2026-12-12', { 'v0.5.0': 6 }), snap('2026-12-17', { 'v0.5.0': 8 })];
  assert.deepEqual(windowDownloads(gap, 7), { downloads: 2, since: '2026-12-12', exact: false });

  // Nenhuma leitura dentro da janela: a última antes dela, também com "desde".
  const sparse = [snap('2026-12-01', { 'v0.5.0': 1 }), snap('2026-12-17', { 'v0.5.0': 8 })];
  assert.deepEqual(windowDownloads(sparse, 7), { downloads: 7, since: '2026-12-01', exact: false });
});

test('CSV com ";", aspas só quando precisa e marca de UTF-8 para o Excel', () => {
  assert.equal(csvCell(undefined), '');
  assert.equal(csvCell(12), '12');
  assert.equal(csvCell('reddit.com'), 'reddit.com');
  assert.equal(csvCell('a;b'), '"a;b"');
  assert.equal(csvCell('diz "oi"'), '"diz ""oi"""');
  assert.equal(csvCell('duas\nlinhas'), '"duas\nlinhas"');
  assert.equal(toCsv(['A', 'B'], [[1, undefined], ['x;y', 2]]), '﻿A;B\r\n1;\r\n"x;y";2\r\n');

  const csv = daysCsv(buildDays([snap('2026-12-16', { 'v0.8.0': 2 }), snap('2026-12-17', { 'v0.8.0': 5 })]));
  const lines = csv.replace(/^﻿/, '').trimEnd().split('\r\n');
  assert.equal(lines.length, 3);
  assert.equal(lines[0]!.split(';').length, 10);
  assert.equal(lines[1], '2026-12-16;2;;1;0;2;;;;');
  assert.equal(lines[2], '2026-12-17;5;3;1;0;2;;;;');
});

test('origens das visitas: uma linha por origem em cada leitura, da mais usada para a menos usada', () => {
  const s = snap('2026-12-17', {}, {
    traffic: {
      views: { views: [] },
      clones: { clones: [] },
      referrers: [
        { referrer: 'github.com', count: 3, uniques: 2 },
        { referrer: 'reddit.com', count: 40, uniques: 25 },
        { referrer: 'weird;site', count: 1, uniques: 1 },
      ],
      paths: [],
    },
  });
  const rows = referrerRows([s, snap('2026-12-16', {})]);
  assert.deepEqual(
    rows.map((r) => r.referrer),
    ['reddit.com', 'github.com', 'weird;site'],
  );
  assert.equal(
    referrersCsv(rows).replace(/^﻿/, ''),
    'Data da leitura;Origem;Visitas (14 dias);Visitantes únicos (14 dias)\r\n' +
      '2026-12-17;reddit.com;40;25\r\n2026-12-17;github.com;3;2\r\n2026-12-17;"weird;site";1;1\r\n',
  );
});

test('datas, endereço do repositório e pasta dentro do repositório', () => {
  assert.equal(localDate(new Date(2026, 11, 17, 23, 59)), '2026-12-17');
  assert.equal(addDays('2026-12-17', -30), '2026-11-17');
  assert.equal(addDays('2026-03-01', -1), '2026-02-28');
  assert.equal(shortDate('2026-12-07'), '07/12');
  assert.equal(repoSlug('https://github.com/costaneto222/pocket-circus.git'), 'costaneto222/pocket-circus');
  assert.equal(repoSlug('git@github.com:someone/some-repo.git'), 'someone/some-repo');
  assert.equal(repoSlug('https://example.com/x/y'), undefined);
  const repo = resolve('/projetos/pocket-circus');
  assert.equal(isInside(repo, repo), true);
  assert.equal(isInside(repo, resolve(repo, 'docs', 'stats')), true);
  assert.equal(isInside(repo, resolve('/projetos/pocket-circus-stats')), false);
  assert.equal(isInside(repo, resolve('/Documentos/Pocket Circus stats')), false);
});
