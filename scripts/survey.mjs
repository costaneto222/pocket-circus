// Levantamento próprio das partidas públicas do modo: força de cada herói, parceiros e melhores times.
// Só roda quando alguém chama, fora do app (o app continua sem internet):
//
//   npm run survey              baixa os últimos 7 dias inteiros e grava data/survey.json
//   npm run survey -- --days 14 outro número de dias (1 a 30)
//   npm run survey -- --dry     só mostra o resumo, não grava
//
// De onde vem: a consulta pública do OpenDota (api.opendota.com/api/explorer), sem chave. Cada dia vem já somado
// por time de quatro: heróis, partidas, vitórias e duração. Nada identifica jogador nem partida, e nada disso
// é guardado. Os dias baixados ficam em .cache/survey (fora do git), para não baixar duas vezes.
// O jogo não informa a dificuldade de cada partida: todos os níveis entram juntos. As contas ficam em
// scripts/lib/survey.mjs. No fim, o resumo confere os conselhos da Composição com as partidas.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildSurvey, daySql, lastDays, roleReport } from './lib/survey.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const cache = join(root, '.cache', 'survey');
const API = 'https://api.opendota.com/api/explorer';
const SOURCE = { name: 'OpenDota', url: 'https://www.opendota.com' };
/** Partidas por dia para uma dupla ou um time entrar na lista (multiplicado pelos dias do levantamento). */
const PAIR_RUNS_PER_DAY = 700;
const TEAM_RUNS_PER_DAY = 200;

const args = process.argv.slice(2);
const dry = args.includes('--dry');
const daysArg = args.includes('--days') ? Number(args[args.indexOf('--days') + 1]) : 7;

function fail(message) {
  console.error(message);
  process.exit(1);
}

if (!Number.isInteger(daysArg) || daysArg < 1 || daysArg > 30) fail('Uso: npm run survey [-- --days <1 a 30>] [-- --dry]');

const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const fmt = (n) => Math.round(n).toLocaleString('pt-BR');
const pct = (wins, runs) => (runs ? `${((100 * wins) / runs).toFixed(1).replace('.', ',')}%` : '-');
const shortDate = (day) => `${day.slice(8, 10)}/${day.slice(5, 7)}`;

/** Uma consulta ao OpenDota, com nova tentativa se o servidor estiver ocupado. */
async function query(sql) {
  for (let attempt = 1; ; attempt++) {
    let problem;
    try {
      const res = await fetch(`${API}?sql=${encodeURIComponent(sql)}`);
      const body = await res.json().catch(() => null);
      if (res.ok && Array.isArray(body?.rows)) return body.rows;
      problem = body?.err ?? body?.error ?? `resposta ${res.status}`;
    } catch (err) {
      problem = err instanceof Error ? err.message : String(err);
    }
    if (attempt >= 3) fail(`O OpenDota não respondeu (${problem}). Tente de novo mais tarde; o que já veio ficou guardado.`);
    await sleep(15_000);
  }
}

/** Número do herói no jogo -> id do app (pelos nomes internos de data/game-names.json). */
async function heroNumbers() {
  const file = join(cache, 'heroes.json');
  const rows = existsSync(file) ? readJson(file) : await query('SELECT id, name FROM heroes');
  if (!existsSync(file)) writeFileSync(file, JSON.stringify(rows));
  const names = readJson(join(root, 'data', 'game-names.json')).heroes;
  const known = new Map();
  for (const { id, name } of rows) if (names[name]?.id) known.set(id, names[name].id);
  return known;
}

mkdirSync(cache, { recursive: true });
const order = readJson(join(root, 'data', 'heroes.json')).order;
const teamsFile = readJson(join(root, 'data', 'teams.json'));
const known = await heroNumbers();
const missing = order.filter((id) => ![...known.values()].includes(id));
if (missing.length) fail(`Não achei o número do jogo destes heróis: ${missing.join(', ')}. Rode "npm run mode -- write" e tente de novo.`);

const days = [];
for (const d of lastDays(new Date(), daysArg)) {
  const file = join(cache, `day-${d.day}.json`);
  if (existsSync(file)) {
    days.push(readJson(file));
    continue;
  }
  process.stdout.write(`Baixando ${shortDate(d.day)}... `);
  const rows = (await query(daySql(d.from, d.to))).map((r) => [r.team, Number(r.n), Number(r.wins), Number(r.secs)]);
  const day = { day: d.day, from: d.from, to: d.to, rows };
  // Dia sem partida nenhuma é sinal de consulta errada, não de modo vazio: não guarda.
  if (!rows.length) fail(`o OpenDota não tem partida do modo em ${d.day}.`);
  writeFileSync(file, JSON.stringify(day));
  console.log(`${fmt(rows.reduce((a, r) => a + r[1], 0))} partidas.`);
  days.push(day);
  await sleep(4_000);
}

const { survey, teams } = buildSurvey({
  days,
  known,
  order,
  source: SOURCE,
  minPairRuns: PAIR_RUNS_PER_DAY * daysArg,
  minTeamRuns: TEAM_RUNS_PER_DAY * daysArg,
});

const name = (id) => teamsFile.heroes[id]?.name ?? id;
console.log(`\nLevantamento de ${shortDate(survey.from)} a ${shortDate(survey.to)}: ${fmt(survey.runs)} partidas, ${pct(survey.wins, survey.runs)} de vitória.`);
console.log(`Fora da conta: ${fmt(survey.excluded.bots)} de times repetidos que quase nunca ganham (robôs) e ${fmt(survey.excluded.other)} incompletas.`);
console.log('\nForça (pontos de vitória contra um herói médio), vitória e partidas:');
for (const id of [...order].sort((a, b) => survey.heroes[b].strength - survey.heroes[a].strength)) {
  const h = survey.heroes[id];
  const sign = h.strength > 0 ? '+' : '';
  console.log(`  ${name(id).padEnd(22)} ${`${sign}${h.strength.toFixed(1)}`.padStart(6)}  ${pct(h.wins, h.runs).padStart(6)}  ${fmt(h.runs).padStart(10)}`);
}
console.log('\nMelhores times:');
for (const t of survey.teams) {
  console.log(`  ${pct(t.wins, t.runs).padStart(6)} em ${fmt(t.runs).padStart(6)}  ${t.heroes.map(name).join(' + ')}`);
}

// Os conselhos da Composição contra as partidas: quem decide mudar um conselho é o Costa.
const roles = Object.fromEntries(Object.entries(teamsFile.heroes).map(([id, h]) => [id, h.roles]));
const report = roleReport(teams, roles, teamsFile.needs);
console.log('\nConferência dos conselhos da Composição (vitória por quantos heróis do papel o time tem):');
for (const need of teamsFile.needs) {
  const cells = Object.entries(report.byRole[need.role] ?? {}).map(([n, c]) => `${n}: ${pct(c.wins, c.runs)}`);
  console.log(`  ${need.label.padEnd(18)} (pede ${need.min})  ${cells.join('  ')}`);
}
console.log(`  Time que segue todos os mínimos: ${pct(report.rule.follows.wins, report.rule.follows.runs)}; que não segue: ${pct(report.rule.misses.wins, report.rule.misses.runs)}.`);

if (dry) {
  console.log('\nNada foi gravado (--dry).');
} else {
  writeFileSync(join(root, 'data', 'survey.json'), `${JSON.stringify(survey, null, 2)}\n`);
  console.log('\nGravei data/survey.json. Agora: npm test.');
}
