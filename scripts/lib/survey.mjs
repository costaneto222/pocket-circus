// Contas do "npm run survey" (scripts/survey.mjs), sem ler nem gravar nada: junta os dias de partidas públicas
// do modo (já somadas por time de quatro), tira o que não é partida de verdade e calcula a força de cada herói,
// os melhores parceiros e os melhores times. Só somas por time: nada aqui identifica jogador nem partida.
//
// Uma linha de um dia é [heróis, partidas, vitórias, segundos]: os heróis são os números que o jogo dá a cada
// herói, em qualquer ordem; "vitória" é a run que derrotou o chefe final.
// O jogo não informa a dificuldade de cada partida: todos os níveis entram juntos.

export const TEAM_SIZE = 4;

/** Time repetido muitas vezes no dia que quase nunca ganha: tem cara de robô juntando Engrenagens. */
export const BOT_RULE = { minRuns: 200, maxWinRate: 0.05 };

const pairKey = (a, b) => (a < b ? `${a}+${b}` : `${b}+${a}`);

/**
 * Limpa um dia: ficam só os times de quatro heróis diferentes do modo, com os ids do app. `known` leva o
 * número do herói no jogo ao id do app. Devolve as linhas boas e quantas partidas saíram, por motivo.
 */
export function cleanDay(rows, known, bot = BOT_RULE) {
  const kept = [];
  let other = 0;
  let bots = 0;
  for (const [team, runs, wins, secs] of rows) {
    const ids = Array.isArray(team) ? team.map((n) => known.get(n)) : [];
    if (ids.length !== TEAM_SIZE || ids.some((id) => !id) || new Set(ids).size !== TEAM_SIZE) {
      other += runs;
      continue;
    }
    if (runs >= bot.minRuns && wins / runs < bot.maxWinRate) {
      bots += runs;
      continue;
    }
    kept.push({ heroes: ids, runs, wins, secs: secs ?? 0 });
  }
  return { rows: kept, bots, other };
}

/** Soma as linhas (de vários dias) por time. `order` dá a ordem dos heróis dentro do time. */
export function mergeTeams(rows, order) {
  const at = new Map(order.map((id, i) => [id, i]));
  const byTeam = new Map();
  for (const row of rows) {
    const heroes = [...row.heroes].sort((a, b) => (at.get(a) ?? 999) - (at.get(b) ?? 999) || a.localeCompare(b));
    const key = heroes.join('+');
    const sum = byTeam.get(key);
    if (sum) {
      sum.runs += row.runs;
      sum.wins += row.wins;
      sum.secs += row.secs;
    } else byTeam.set(key, { heroes, runs: row.runs, wins: row.wins, secs: row.secs });
  }
  return [...byTeam.values()];
}

/** Partidas e vitórias de cada herói. */
export function heroTotals(teams) {
  const out = {};
  for (const t of teams) {
    for (const id of t.heroes) {
      const h = (out[id] ??= { runs: 0, wins: 0 });
      h.runs += t.runs;
      h.wins += t.wins;
    }
  }
  return out;
}

/** Partidas e vitórias de cada dupla (chave "a+b", ids em ordem alfabética). */
export function pairTotals(teams) {
  const out = new Map();
  for (const t of teams) {
    for (let i = 0; i < t.heroes.length; i++) {
      for (let j = i + 1; j < t.heroes.length; j++) {
        const key = pairKey(t.heroes[i], t.heroes[j]);
        const p = out.get(key);
        if (p) {
          p.runs += t.runs;
          p.wins += t.wins;
        } else out.set(key, { runs: t.runs, wins: t.wins });
      }
    }
  }
  return out;
}

const sigmoid = (x) => 1 / (1 + Math.exp(-x));

/** Resolve A·x = b (eliminação de Gauss com pivô); A e b são alterados. */
function solve(A, b) {
  const n = b.length;
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++) if (Math.abs(A[r][col]) > Math.abs(A[pivot][col])) pivot = r;
    if (Math.abs(A[pivot][col]) < 1e-12) continue;
    [A[col], A[pivot]] = [A[pivot], A[col]];
    [b[col], b[pivot]] = [b[pivot], b[col]];
    for (let r = col + 1; r < n; r++) {
      const f = A[r][col] / A[col][col];
      if (!f) continue;
      for (let c = col; c < n; c++) A[r][c] -= f * A[col][c];
      b[r] -= f * b[col];
    }
  }
  const x = new Array(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let s = b[r];
    for (let c = r + 1; c < n; c++) s -= A[r][c] * x[c];
    x[r] = Math.abs(A[r][r]) < 1e-12 ? 0 : s / A[r][r];
  }
  return x;
}

/**
 * Peso de cada herói na chance de vitória do time (regressão logística: a chance do time sai da soma dos pesos
 * dos quatro). Assim um herói não parece forte só por jogar muito ao lado de outro forte.
 */
export function heroWeights(teams, heroIds) {
  const index = new Map(heroIds.map((id, i) => [id, i]));
  const n = heroIds.length;
  const rows = teams.map((t) => ({ x: t.heroes.map((id) => index.get(id)), runs: t.runs, wins: t.wins })).filter((r) => r.x.every((i) => i !== undefined));
  const total = rows.reduce((a, r) => a + r.runs, 0);
  const wins = rows.reduce((a, r) => a + r.wins, 0);
  if (!total || !wins || wins === total) return Object.fromEntries(heroIds.map((id) => [id, 0]));
  // Começa com todos iguais, já na vitória média.
  const start = Math.log(wins / (total - wins)) / TEAM_SIZE;
  let w = new Array(n).fill(start);
  for (let step = 0; step < 50; step++) {
    const grad = new Array(n).fill(0);
    const hess = Array.from({ length: n }, () => new Array(n).fill(0));
    for (const r of rows) {
      const p = sigmoid(r.x.reduce((a, i) => a + w[i], 0));
      const g = r.wins - r.runs * p;
      const v = r.runs * p * (1 - p);
      for (const i of r.x) {
        grad[i] += g;
        for (const j of r.x) hess[i][j] += v;
      }
    }
    // Um freio pequeno segura o herói que quase não apareceu.
    for (let i = 0; i < n; i++) {
      hess[i][i] += 1e-6;
      grad[i] -= 1e-6 * (w[i] - start);
    }
    const delta = solve(hess, grad);
    w = w.map((v, i) => v + delta[i]);
    if (Math.max(...delta.map(Math.abs)) < 1e-9) break;
  }
  return Object.fromEntries(heroIds.map((id, i) => [id, w[i]]));
}

/**
 * Força de cada herói em pontos de vitória: quanto um time ganha a mais (ou a menos) com ele no lugar de um
 * herói médio, ao lado de três heróis médios. Uma casa decimal.
 */
export function strengths(teams, heroIds) {
  const w = heroWeights(teams, heroIds);
  const totals = heroTotals(teams);
  const picks = heroIds.reduce((a, id) => a + (totals[id]?.runs ?? 0), 0);
  if (!picks) return Object.fromEntries(heroIds.map((id) => [id, 0]));
  const mean = heroIds.reduce((a, id) => a + w[id] * (totals[id]?.runs ?? 0), 0) / picks;
  const base = sigmoid(TEAM_SIZE * mean);
  return Object.fromEntries(
    heroIds.map((id) => {
      const points = totals[id]?.runs ? 100 * (sigmoid(w[id] + (TEAM_SIZE - 1) * mean) - base) : 0;
      return [id, Math.round(points * 10) / 10 || 0];
    }),
  );
}

/** Os parceiros com que o herói mais ganha (vitória da dupla), entre as duplas com partidas bastantes. */
export function bestPartners(pairs, hero, heroIds, { minRuns, top = 3 }) {
  return heroIds
    .filter((id) => id !== hero)
    .map((id) => ({ id, ...(pairs.get(pairKey(hero, id)) ?? { runs: 0, wins: 0 }) }))
    .filter((p) => p.runs >= minRuns)
    .sort((a, b) => b.wins / b.runs - a.wins / a.runs || a.id.localeCompare(b.id))
    .slice(0, top);
}

/** Piso do intervalo de confiança da vitória (Wilson, 95%): time com poucas partidas não passa na frente por sorte. */
export function winFloor(wins, runs) {
  if (!runs) return 0;
  const z = 1.96;
  const p = wins / runs;
  return (p + (z * z) / (2 * runs) - z * Math.sqrt((p * (1 - p) + (z * z) / (4 * runs)) / runs)) / (1 + (z * z) / runs);
}

/** Os melhores times de quatro entre os que têm partidas bastantes, pelo piso da vitória. */
export function bestTeams(teams, { minRuns, top = 6 }) {
  return teams
    .filter((t) => t.runs >= minRuns)
    .sort((a, b) => winFloor(b.wins, b.runs) - winFloor(a.wins, a.runs) || a.heroes.join().localeCompare(b.heroes.join()))
    .slice(0, top)
    .map(({ heroes, runs, wins }) => ({ heroes, runs, wins }));
}

/**
 * Quantos heróis de cada papel o time tem e como esses times se saíram: confere os conselhos da Composição
 * com as partidas. `roles` é o papel de cada herói (teams.json); `needs`, o mínimo de cada papel.
 */
export function roleReport(teams, roles, needs) {
  const byRole = {};
  const rule = { follows: { runs: 0, wins: 0 }, misses: { runs: 0, wins: 0 } };
  for (const t of teams) {
    const count = {};
    for (const id of t.heroes) for (const role of roles[id] ?? []) count[role] = (count[role] ?? 0) + 1;
    for (const { role } of needs) {
      const n = Math.min(count[role] ?? 0, TEAM_SIZE);
      const cell = ((byRole[role] ??= {})[n] ??= { runs: 0, wins: 0 });
      cell.runs += t.runs;
      cell.wins += t.wins;
    }
    const side = needs.every((n) => (count[n.role] ?? 0) >= n.min) ? rule.follows : rule.misses;
    side.runs += t.runs;
    side.wins += t.wins;
  }
  return { byRole, rule };
}

/** Os últimos `days` dias inteiros (UTC) antes de `now`, do mais antigo para o mais novo. */
export function lastDays(now, days) {
  const DAY = 86_400;
  const today = Math.floor(now.getTime() / 1000 / DAY) * DAY;
  return Array.from({ length: days }, (_, i) => {
    const from = today - (days - i) * DAY;
    return { day: new Date(from * 1000).toISOString().slice(0, 10), from, to: from + DAY };
  });
}

/** A consulta de um dia: partidas públicas do modo, somadas por time (só heróis, partidas, vitórias e duração). */
export function daySql(from, to) {
  return (
    'SELECT t.team, count(*) AS n, sum(CASE WHEN t.radiant_win THEN 1 ELSE 0 END) AS wins, sum(t.duration) AS secs ' +
    'FROM (SELECT radiant_win, duration, (SELECT array_agg(x ORDER BY x) FROM unnest(radiant_team) x) AS team ' +
    `FROM public_matches WHERE game_mode=19 AND lobby_type=12 AND start_time >= ${from} AND start_time < ${to}) t GROUP BY 1`
  );
}

/**
 * O arquivo data/survey.json a partir dos dias baixados. `days` são { day, rows } (rows como vêm da consulta),
 * `known` leva o número do herói ao id do app e `order` é a ordem dos heróis no app.
 */
export function buildSurvey({ days, known, order, source, minPairRuns, minTeamRuns }) {
  const kept = [];
  let bots = 0;
  let other = 0;
  for (const d of days) {
    const clean = cleanDay(d.rows, known);
    kept.push(...clean.rows);
    bots += clean.bots;
    other += clean.other;
  }
  const teams = mergeTeams(kept, order);
  const runs = teams.reduce((a, t) => a + t.runs, 0);
  const wins = teams.reduce((a, t) => a + t.wins, 0);
  const totals = heroTotals(teams);
  const points = strengths(teams, order);
  const pairs = pairTotals(teams);
  const heroes = {};
  const partners = {};
  for (const id of order) {
    heroes[id] = { runs: totals[id]?.runs ?? 0, wins: totals[id]?.wins ?? 0, strength: points[id] ?? 0 };
    const best = bestPartners(pairs, id, order, { minRuns: minPairRuns });
    if (best.length) partners[id] = best;
  }
  const sorted = days.map((d) => d.day).sort();
  return {
    survey: {
      source,
      from: sorted[0] ?? '',
      to: sorted[sorted.length - 1] ?? '',
      runs,
      wins,
      excluded: { bots, other },
      heroes,
      partners,
      teams: bestTeams(teams, { minRuns: minTeamRuns }),
    },
    teams,
  };
}
