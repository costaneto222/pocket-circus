// Contas do "npm run survey" (scripts/lib/survey.mjs): limpeza de um dia, soma por time, força de cada herói,
// parceiros, melhores times, conferência dos papéis e o arquivo data/survey.json que o app lê.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  bestPartners,
  bestTeams,
  BOT_RULE,
  buildSurvey,
  cleanDay,
  daySql,
  heroTotals,
  lastDays,
  mergeTeams,
  pairTotals,
  roleReport,
  strengths,
  winFloor,
  type DayRow,
} from '../../scripts/lib/survey.mjs';
import { DATA, surveyRank } from '../../src/shared/data';

/** Seis heróis de mentira: o número do jogo e o id do app. */
const KNOWN = new Map([
  [1, 'a'],
  [2, 'b'],
  [3, 'c'],
  [4, 'd'],
  [5, 'e'],
  [6, 'f'],
]);
const ORDER = ['a', 'b', 'c', 'd', 'e', 'f'];

test('limpeza do dia: só times de quatro heróis diferentes do modo; time repetido que nunca ganha sai como robô', () => {
  const rows: DayRow[] = [
    [[1, 2, 3, 4], 100, 40, 9000],
    [[1, 2, 3], 7, 1, 100], // time incompleto
    [[1, 2, 3, 99], 5, 5, 100], // herói de fora do modo
    [[1, 1, 2, 3], 3, 0, 100], // herói repetido
    [[2, 3, 4, 5], 400, 4, 100], // 1% de vitória em 400 partidas: robô
    [[3, 4, 5, 6], 400, 40, 100], // 10%: time ruim, mas de gente
    [[1, 3, 5, 6], 150, 0], // poucas partidas para chamar de robô; sem duração
  ];
  const day = cleanDay(rows, KNOWN);
  assert.deepEqual(
    day.rows.map((r) => [r.heroes.join(''), r.runs, r.wins, r.secs]),
    [
      ['abcd', 100, 40, 9000],
      ['cdef', 400, 40, 100],
      ['acef', 150, 0, 0],
    ],
  );
  assert.equal(day.other, 15);
  assert.equal(day.bots, 400);
  assert.ok(BOT_RULE.minRuns >= 100 && BOT_RULE.maxWinRate <= 0.1, 'a regra de robô não pode pegar time ruim de gente');
});

test('soma por time: a ordem dos heróis não importa e fica a do app', () => {
  const teams = mergeTeams(
    [
      { heroes: ['d', 'c', 'b', 'a'], runs: 10, wins: 4, secs: 100 },
      { heroes: ['a', 'b', 'c', 'd'], runs: 5, wins: 1, secs: 50 },
      { heroes: ['a', 'b', 'c', 'e'], runs: 2, wins: 2, secs: 20 },
    ],
    ORDER,
  );
  assert.deepEqual(teams, [
    { heroes: ['a', 'b', 'c', 'd'], runs: 15, wins: 5, secs: 150 },
    { heroes: ['a', 'b', 'c', 'e'], runs: 2, wins: 2, secs: 20 },
  ]);
  assert.deepEqual(heroTotals(teams).a, { runs: 17, wins: 7 });
  assert.deepEqual(heroTotals(teams).e, { runs: 2, wins: 2 });
  assert.deepEqual(pairTotals(teams).get('a+b'), { runs: 17, wins: 7 });
  assert.deepEqual(pairTotals(teams).get('d+e'), undefined);
});

/** Todos os times de quatro entre seis heróis; cada herói soma `gain[id]` à chance de vitória (em logit). */
function world(gain: Record<string, number>, runs = 20_000): { heroes: string[]; runs: number; wins: number }[] {
  const out = [];
  for (let i = 0; i < ORDER.length; i++)
    for (let j = i + 1; j < ORDER.length; j++)
      for (let k = j + 1; k < ORDER.length; k++)
        for (let l = k + 1; l < ORDER.length; l++) {
          const heroes = [ORDER[i]!, ORDER[j]!, ORDER[k]!, ORDER[l]!];
          const logit = heroes.reduce((sum, id) => sum + (gain[id] ?? 0), 0);
          out.push({ heroes, runs, wins: Math.round(runs / (1 + Math.exp(-logit))) });
        }
  return out;
}

test('força: acha o herói que carrega o time mesmo quando ele joga com gente fraca', () => {
  const gain = { a: 0.8, b: 0.2, c: 0, d: 0, e: -0.2, f: -0.6 };
  const points = strengths(world(gain), ORDER);
  const ranked = [...ORDER].sort((x, y) => points[y]! - points[x]!);
  assert.deepEqual(ranked.slice(0, 2), ['a', 'b']);
  assert.deepEqual(ranked.slice(-2), ['e', 'f']);
  assert.ok(points.a! > 15 && points.a! < 25, `herói forte perto de +19 pontos (deu ${points.a})`);
  assert.ok(points.f! < -10, `herói fraco bem abaixo de zero (deu ${points.f})`);
  assert.ok(Math.abs(points.c! - points.d!) < 0.2, 'heróis iguais, força igual');
  for (const id of ORDER) assert.equal(points[id], Math.round(points[id]! * 10) / 10, 'uma casa decimal');
  // Sem partidas, ninguém tem força.
  assert.deepEqual(strengths([], ORDER), { a: 0, b: 0, c: 0, d: 0, e: 0, f: 0 });
});

test('parceiros: as duplas que mais ganham, só com partidas bastantes', () => {
  const pairs = new Map([
    ['a+b', { runs: 1000, wins: 600 }],
    ['a+c', { runs: 1000, wins: 700 }],
    ['a+d', { runs: 50, wins: 50 }], // poucas partidas
    ['a+e', { runs: 2000, wins: 900 }],
    ['a+f', { runs: 900, wins: 100 }],
  ]);
  assert.deepEqual(
    bestPartners(pairs, 'a', ORDER, { minRuns: 500 }).map((p) => p.id),
    ['c', 'b', 'e'],
  );
  assert.deepEqual(bestPartners(pairs, 'a', ORDER, { minRuns: 500, top: 1 }), [{ id: 'c', runs: 1000, wins: 700 }]);
  // A dupla vale para os dois lados.
  assert.deepEqual(
    bestPartners(pairs, 'c', ORDER, { minRuns: 500 }).map((p) => p.id),
    ['a'],
  );
});

test('melhores times: poucas partidas não passam na frente por sorte', () => {
  assert.equal(winFloor(0, 0), 0);
  assert.ok(winFloor(10, 10) < winFloor(900, 1000), '10 de 10 vale menos que 900 de 1000');
  assert.ok(winFloor(600, 1000) > 0.56 && winFloor(600, 1000) < 0.6);
  const teams = [
    { heroes: ['a', 'b', 'c', 'd'], runs: 2000, wins: 1200 },
    { heroes: ['a', 'b', 'c', 'e'], runs: 100, wins: 65 }, // 65%, mas em poucas partidas: piso menor
    { heroes: ['a', 'b', 'c', 'f'], runs: 5000, wins: 2000 },
    { heroes: ['b', 'c', 'd', 'e'], runs: 40, wins: 40 }, // abaixo do mínimo
  ];
  assert.deepEqual(
    bestTeams(teams, { minRuns: 80 }).map((t) => t.heroes.join('')),
    ['abcd', 'abce', 'abcf'],
  );
  assert.deepEqual(bestTeams(teams, { minRuns: 80, top: 1 }), [{ heroes: ['a', 'b', 'c', 'd'], runs: 2000, wins: 1200 }]);
});

test('conferência dos papéis: vitória por quantidade de cada papel e de quem segue a regra', () => {
  const roles = { a: ['boss'], b: ['aoe'], c: ['aoe', 'tank'], d: [], e: ['boss'], f: ['aoe'] };
  const needs = [
    { role: 'boss', min: 1 },
    { role: 'aoe', min: 2 },
  ];
  const report = roleReport(
    [
      { heroes: ['a', 'b', 'c', 'd'], runs: 100, wins: 60 }, // 1 chefe, 2 área: segue
      { heroes: ['b', 'c', 'd', 'f'], runs: 100, wins: 20 }, // 0 chefe, 3 área
      { heroes: ['a', 'd', 'e', 'b'], runs: 50, wins: 25 }, // 2 chefe, 1 área
    ],
    roles,
    needs,
  );
  assert.deepEqual(report.byRole.boss, { 0: { runs: 100, wins: 20 }, 1: { runs: 100, wins: 60 }, 2: { runs: 50, wins: 25 } });
  assert.deepEqual(report.byRole.aoe, { 1: { runs: 50, wins: 25 }, 2: { runs: 100, wins: 60 }, 3: { runs: 100, wins: 20 } });
  assert.deepEqual(report.rule, { follows: { runs: 100, wins: 60 }, misses: { runs: 150, wins: 45 } });
});

test('dias: os últimos dias inteiros (UTC), sem o dia de hoje, e a consulta só soma por time', () => {
  const days = lastDays(new Date('2026-12-29T03:10:00Z'), 3);
  assert.deepEqual(
    days.map((d) => d.day),
    ['2026-12-26', '2026-12-27', '2026-12-28'],
  );
  for (const d of days) assert.equal(d.to - d.from, 86_400);
  assert.equal(days[2]!.to, Date.parse('2026-12-29T00:00:00Z') / 1000);
  const sql = daySql(100, 200);
  assert.match(sql, /game_mode=19 AND lobby_type=12/);
  assert.match(sql, /start_time >= 100 AND start_time < 200/);
  // Nada que identifique jogador ou partida sai da consulta.
  assert.doesNotMatch(sql, /account|player|steam|match_id|persona/i);
});

test('arquivo do levantamento: junta os dias, conta o que saiu e guarda só somas', () => {
  const day = (name: string, rows: DayRow[]): { day: string; rows: DayRow[] } => ({ day: name, rows });
  const { survey, teams } = buildSurvey({
    days: [
      day('2026-12-02', [
        [[1, 2, 3, 4], 300, 180, 1],
        [[4, 3, 2, 5], 300, 90, 1],
        [[1, 2, 3], 9, 0, 1],
      ]),
      day('2026-12-01', [
        [[4, 3, 2, 1], 100, 60, 1],
        [[2, 3, 4, 6], 500, 5, 1],
      ]),
    ],
    known: KNOWN,
    order: ORDER,
    source: { name: 'Fonte', url: 'https://example.com' },
    minPairRuns: 350,
    minTeamRuns: 350,
  });
  assert.equal(survey.from, '2026-12-01');
  assert.equal(survey.to, '2026-12-02');
  assert.equal(survey.runs, 700);
  assert.equal(survey.wins, 330);
  assert.deepEqual(survey.excluded, { bots: 500, other: 9 });
  assert.deepEqual(Object.keys(survey.heroes), ORDER);
  assert.deepEqual({ runs: survey.heroes.a!.runs, wins: survey.heroes.a!.wins }, { runs: 400, wins: 240 });
  assert.deepEqual({ ...survey.heroes.f }, { runs: 0, wins: 0, strength: 0 });
  assert.ok(survey.heroes.a!.strength > survey.heroes.e!.strength, 'quem ganha mais tem mais força');
  assert.deepEqual(survey.teams, [{ heroes: ['a', 'b', 'c', 'd'], runs: 400, wins: 240 }]);
  assert.deepEqual(survey.partners.a?.map((p) => p.id), ['b', 'c', 'd']);
  assert.equal(survey.partners.e, undefined, 'dupla com poucas partidas não entra');
  assert.equal(teams.length, 2);
});

test('data/survey.json: os 31 heróis, datas, somas coerentes e nada além de somas', () => {
  const s = DATA.survey;
  assert.match(s.source.url, /^https:\/\//);
  assert.ok(s.source.name);
  assert.match(s.from, /^\d{4}-\d{2}-\d{2}$/);
  assert.match(s.to, /^\d{4}-\d{2}-\d{2}$/);
  assert.ok(s.from <= s.to);
  assert.ok(s.runs > 100_000, 'levantamento pequeno demais para mostrar no app');
  assert.ok(s.wins > 0 && s.wins < s.runs);
  assert.deepEqual(Object.keys(s.heroes).sort(), [...DATA.heroes.order].sort(), 'os mesmos heróis do app');
  // Cada partida tem quatro heróis.
  assert.equal(
    Object.values(s.heroes).reduce((sum, h) => sum + h.runs, 0),
    s.runs * 4,
  );
  assert.equal(
    Object.values(s.heroes).reduce((sum, h) => sum + h.wins, 0),
    s.wins * 4,
  );
  for (const [id, h] of Object.entries(s.heroes)) {
    assert.ok(h.runs > 0 && h.wins >= 0 && h.wins <= h.runs, `${id}: somas inválidas`);
    assert.ok(Number.isFinite(h.strength) && Math.abs(h.strength) < 50, `${id}: força inválida`);
    assert.ok(surveyRank(id) >= 1 && surveyRank(id) <= DATA.heroes.order.length, `${id}: posição inválida`);
  }
  assert.equal(surveyRank('herói-que-não-existe'), 0);
  for (const [id, list] of Object.entries(s.partners)) {
    assert.ok(DATA.heroes.heroes[id], `parceiros de herói desconhecido "${id}"`);
    assert.ok(list.length > 0 && list.length <= 3, `${id}: de 1 a 3 parceiros`);
    for (const p of list) {
      assert.ok(DATA.heroes.heroes[p.id] && p.id !== id, `${id}: parceiro inválido "${p.id}"`);
      assert.ok(p.runs > 0 && p.wins >= 0 && p.wins <= p.runs, `${id}: somas inválidas com ${p.id}`);
    }
  }
  assert.ok(s.teams.length > 0 && s.teams.length <= 6);
  for (const t of s.teams) {
    assert.equal(t.heroes.length, 4);
    assert.equal(new Set(t.heroes).size, 4, 'herói repetido no time');
    for (const id of t.heroes) assert.ok(DATA.heroes.heroes[id], `time com herói desconhecido "${id}"`);
    assert.ok(t.runs > 0 && t.wins >= 0 && t.wins <= t.runs);
  }
  // O arquivo só tem somas: nenhuma chave que lembre jogador ou partida.
  assert.doesNotMatch(JSON.stringify(s), /account|steam|match_id|persona|player/i);
});
