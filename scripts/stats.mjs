// Guarda os números do repositório no GitHub (downloads do instalador, estrelas, visitas e clones) numa pasta
// FORA do repositório e mostra um resumo. Só roda quando alguém chama:
//
//   npm run stats
//
// Onde grava: Documentos\Pocket Circus stats (a pasta Documentos de verdade do Windows, mesmo quando ela está
// no OneDrive). POCKET_STATS_DIR troca a pasta inteira. Uma pasta dentro do repositório é recusada.
//   raw\AAAA-MM-DD.json  a leitura do dia (rodar de novo no mesmo dia regrava a do dia)
//   days.csv             uma linha por dia, refeito a partir de todas as leituras
//   referrers.csv        de onde vieram as visitas, em cada leitura
//
// Lê pelo comando gh, já logado: repositório, versões e tráfego (o tráfego só o dono vê). Sem o gh, lê só o
// que é público (repositório e versões) e pula o tráfego. A chave do gh nunca é lida, mostrada nem guardada.
// Só números que o GitHub já dá somados: nada identifica quem baixou ou visitou. As contas ficam em
// scripts/lib/stats.mjs.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDays,
  daysCsv,
  installerDownloads,
  isInside,
  localDate,
  newDownloads,
  referrerRows,
  referrersCsv,
  repoSlug,
  shortDate,
  sortSnapshots,
  windowDownloads,
} from './lib/stats.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const FOLDER_NAME = 'Pocket Circus stats';

function fail(message) {
  console.error(message);
  process.exit(1);
}

const fmt = (n) => (Number.isInteger(n) ? n.toLocaleString('pt-BR') : '?');
const count = (n, one, many) => `${fmt(n)} ${n === 1 ? one : many}`;

/** A pasta Documentos de verdade (no Windows ela pode ter sido levada para o OneDrive). */
function documentsDir() {
  if (process.platform === 'win32') {
    try {
      const out = execFileSync(
        'powershell.exe',
        [
          '-NoProfile',
          '-NonInteractive',
          '-Command',
          "[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false); [Environment]::GetFolderPath('MyDocuments')",
        ],
        { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true, timeout: 30_000 },
      ).trim();
      if (out) return out;
    } catch {
      // cai no padrão abaixo
    }
  }
  return join(homedir(), 'Documents');
}

const real = (p) => {
  try {
    return realpathSync.native(p);
  } catch {
    return p;
  }
};

// ---------- onde gravar ----------
const dir = resolve(process.env.POCKET_STATS_DIR || join(documentsDir(), FOLDER_NAME));
if (isInside(root, dir) || isInside(real(root), real(dir))) {
  fail(
    `Recusado: a pasta ${dir} fica dentro do repositório, que é público.\n` +
      'Os números ficam fora dele: escolha outra pasta em POCKET_STATS_DIR.',
  );
}

const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const slug = repoSlug(pkg.repository?.url ?? pkg.repository);
if (!slug) fail('Não achei o endereço do repositório no package.json (repository.url).');
const pagesUrl = String(pkg.homepage ?? '').replace(/^https?:\/\//, '').replace(/\/$/, '');

// ---------- leitura no GitHub ----------
function gh(args) {
  return execFileSync('gh', ['api', ...args], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
    maxBuffer: 64 * 1024 * 1024,
    timeout: 60_000,
  });
}
const ghJson = (path) => JSON.parse(gh([path]));
function ghReleases() {
  // Uma versão por linha, já em JSON: junta as páginas sem depender da versão do gh.
  const out = gh(['--paginate', `repos/${slug}/releases?per_page=100`, '--jq', '.[] | tojson']);
  return out
    .split(/\r?\n/)
    .filter((line) => line.trim())
    .map((line) => JSON.parse(line));
}

function whyFailed(err) {
  if (err?.code === 'ENOENT') return 'o comando gh não está instalado';
  const line = String(err?.stderr ?? '')
    .split(/\r?\n/)
    .find((l) => l.trim());
  return line ? `o gh respondeu "${line.trim()}"` : 'o gh não respondeu';
}

async function publicJson(path) {
  const res = await fetch(`https://api.github.com/${path}`, {
    headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'pocket-circus-stats' },
  });
  if (!res.ok) throw new Error(`o GitHub respondeu ${res.status}`);
  return res.json();
}
async function publicReleases() {
  const all = [];
  for (let page = 1; page <= 50; page++) {
    const list = await publicJson(`repos/${slug}/releases?per_page=100&page=${page}`);
    all.push(...list);
    if (list.length < 100) break;
  }
  return all;
}

async function readGitHub() {
  try {
    const repo = ghJson(`repos/${slug}`);
    const releases = ghReleases();
    try {
      const traffic = {
        views: ghJson(`repos/${slug}/traffic/views`),
        clones: ghJson(`repos/${slug}/traffic/clones`),
        referrers: ghJson(`repos/${slug}/traffic/popular/referrers`),
        paths: ghJson(`repos/${slug}/traffic/popular/paths`),
      };
      return { source: 'gh', repo, releases, traffic };
    } catch (err) {
      return {
        source: 'gh',
        repo,
        releases,
        traffic: null,
        trafficNote: `${whyFailed(err)}. Só a conta dona do repositório vê esses números.`,
      };
    }
  } catch (err) {
    const reason = whyFailed(err);
    try {
      const repo = await publicJson(`repos/${slug}`);
      const releases = await publicReleases();
      return {
        source: 'public-api',
        repo,
        releases,
        traffic: null,
        trafficNote: `${reason}. Eles só saem pelo gh, logado na conta dona do repositório (gh auth login).`,
      };
    } catch (err2) {
      return fail(`Não consegui ler o GitHub: ${reason}, e a leitura pública também falhou (${err2.message}). Sem internet?`);
    }
  }
}

// ---------- gravação ----------
/** Grava inteiro ou nada (arquivo temporário + troca). Devolve false se o arquivo estiver preso (Excel aberto). */
function writeWhole(file, text) {
  const tmp = `${file}.tmp`;
  try {
    writeFileSync(tmp, text, 'utf8');
    renameSync(tmp, file);
    return true;
  } catch (err) {
    rmSync(tmp, { force: true });
    console.error(`Não consegui gravar ${file} (${err.code ?? err.message}). Se ele estiver aberto no Excel, feche e rode de novo.`);
    return false;
  }
}

function loadSnapshots(rawDir) {
  const out = [];
  for (const name of readdirSync(rawDir).sort()) {
    const m = name.match(/^(\d{4}-\d{2}-\d{2})\.json$/);
    if (!m) continue;
    try {
      out.push({ ...JSON.parse(readFileSync(join(rawDir, name), 'utf8')), date: m[1] });
    } catch {
      console.error(`Aviso: ${name} está ilegível e ficou de fora das contas.`);
    }
  }
  return out;
}

// ---------- principal ----------
const now = new Date();
const { source, repo, releases, traffic, trafficNote } = await readGitHub();

const snapshot = {
  date: localDate(now),
  takenAt: now.toISOString(),
  slug,
  source,
  counters: {
    stargazers_count: repo.stargazers_count,
    forks_count: repo.forks_count,
    subscribers_count: repo.subscribers_count,
  },
  releases: releases
    .filter((r) => !r.draft)
    .map((r) => ({
      tag_name: r.tag_name,
      published_at: r.published_at ?? null,
      assets: (r.assets ?? []).map((a) => ({ name: a.name, download_count: a.download_count })),
    })),
  traffic,
};

const rawDir = join(dir, 'raw');
mkdirSync(rawDir, { recursive: true });
const rawFile = join(rawDir, `${snapshot.date}.json`);
const replaced = existsSync(rawFile);
if (!writeWhole(rawFile, `${JSON.stringify(snapshot, null, 2)}\n`)) process.exit(1);

const snapshots = sortSnapshots(loadSnapshots(rawDir));
const days = buildDays(snapshots);
const refs = referrerRows(snapshots);
const daysOk = writeWhole(join(dir, 'days.csv'), daysCsv(days));
const refsOk = writeWhole(join(dir, 'referrers.csv'), referrersCsv(refs));

// ---------- resumo ----------
const out = [];
const when = now.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
out.push(`Pocket Circus no GitHub (${slug}), leitura de ${when}`);
out.push('');

const downloads = installerDownloads(snapshot);
out.push(`Downloads do instalador: ${fmt(downloads.total)} no total`);
for (const r of downloads.byRelease) out.push(`  ${r.tag}: ${fmt(r.downloads)}`);

const previous = snapshots.filter((s) => s.date < snapshot.date).at(-1);
if (previous) {
  out.push(`Novos desde a leitura anterior (${shortDate(previous.date)}): ${fmt(newDownloads(previous, snapshot))}`);
  for (const n of [7, 30]) {
    const w = windowDownloads(snapshots, n);
    if (w) out.push(`Últimos ${n} dias: ${fmt(w.downloads)}${w.exact ? '' : ` (desde ${shortDate(w.since)})`}`);
  }
} else {
  out.push('Novos e últimos 7 e 30 dias: aparecem a partir da próxima leitura (esta é a primeira).');
}
out.push('');

if (traffic) {
  const v = traffic.views ?? {};
  const c = traffic.clones ?? {};
  out.push(`Visitas ao repositório (últimos 14 dias): ${fmt(v.count)}, de ${fmt(v.uniques)} visitantes diferentes`);
  out.push(`Cópias do código (git clone, últimos 14 dias): ${fmt(c.count)}, por ${fmt(c.uniques)} pessoas diferentes`);
  const top = refs.filter((r) => r.date === snapshot.date).slice(0, 10);
  if (top.length === 0) out.push('De onde vieram (últimos 14 dias): nenhum outro site trouxe visitas ainda');
  else {
    out.push('De onde vieram (últimos 14 dias):');
    for (const r of top) out.push(`  ${r.referrer}: ${fmt(r.count)} visitas, ${fmt(r.uniques)} visitantes`);
  }
} else {
  out.push(`Visitas e clones não lidos: ${trafficNote}`);
}
out.push(
  `Estrelas: ${fmt(snapshot.counters.stargazers_count)} | forks: ${fmt(snapshot.counters.forks_count)} | ` +
    `acompanhando: ${fmt(snapshot.counters.subscribers_count)}`,
);
out.push('');
out.push(
  `A página do projeto (${pagesUrl || 'GitHub Pages'}) não tem contador: o GitHub não informa as visitas das páginas ` +
    'e o projeto não rastreia ninguém.',
);
out.push('');
out.push(`Salvo fora do repositório, em ${dir}`);
out.push(`  ${join('raw', `${snapshot.date}.json`)} (${replaced ? 'leitura de hoje, regravada' : 'leitura de hoje'}; ${count(snapshots.length, 'leitura', 'leituras')} no total)`);
if (daysOk) out.push(`  days.csv (${count(days.length, 'dia', 'dias')})`);
if (refsOk) out.push(`  referrers.csv (${count(refs.length, 'linha', 'linhas')})`);

console.log(out.join('\n'));
if (!daysOk || !refsOk) process.exit(1);
