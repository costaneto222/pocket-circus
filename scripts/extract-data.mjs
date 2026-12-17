// Extrai os dados do painel original para data/*.json.
// Uso: node scripts/extract-data.mjs [--force]
// Sem --force, não sobrescreve arquivos que já existem: depois da extração,
// os JSON passam a ser a fonte da verdade e podem ter sido editados à mão.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadLegacyPanel } from './lib/legacy-panel.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const force = process.argv.includes('--force');
const panel = loadLegacyPanel(join(root, 'circo-de-bolso.html'));
const { H, PT, R, TAG, TIER, HE, RN, PRE, STEPS, B, FIN } = panel.data;

/** Pega um trecho de texto fixo do HTML do painel (falha se não achar). */
function htmlText(re, what) {
  const m = panel.html.match(re);
  if (!m) throw new Error(`Não achei no painel: ${what}`);
  return m[1].replace(/\s+/g, ' ').trim();
}

const SHORT = { lc: 'Legion', largo: 'Largo', gyro: 'Gyro', mirana: 'Mirana' };

const heroes = {
  order: Object.keys(H),
  tags: Object.fromEntries(Object.entries(TAG).map(([k, v]) => [k, v[0]])),
  heroes: Object.fromEntries(
    Object.entries(H).map(([id, h]) => [
      id,
      {
        name: h.name,
        short: SHORT[id] ?? h.name,
        rating: TIER[id],
        souvenirs: h.souv.map(([sid, name, tag, note]) => ({ id: sid, name, tag, note })),
        items: h.items.map(([name, note]) => ({ name, note })),
        skills: h.skills,
        skillNote: h.skillNote,
        exchange: h.exch,
        augments: h.aug,
      },
    ]),
  ),
};

const recipes = Object.fromEntries(
  Object.entries(R).map(([name, r]) => [
    name,
    r[1] ? { cost: r[0], components: r[1], recipe: r[2] } : { cost: r[0] },
  ]),
);

const ptBr = { items: PT };

const bosses = {
  intro: htmlText(/<h2>Cola dos chefes<\/h2>\s*<p class="mut">([\s\S]*?)<\/p>/, 'introdução dos chefes'),
  bosses: B.map(([name, when, tips]) => ({ name, when, tips })),
  final: {
    name: 'Cogliacci',
    when: 'Chefe final. A partir do Arlequim tem a segunda fase, o Bis.',
    tips: FIN,
  },
};

const teams = {
  rule: htmlText(/<h2>Monte o time de quatro<\/h2>\s*<p class="mut">([\s\S]*?)<\/p>/, 'regra do time'),
  note: htmlText(/id="presets"><\/div>\s*<p class="mut">([\s\S]*?)<\/p>/, 'nota das composições'),
  roles: RN,
  needs: [
    { role: 'aoe', min: 2, label: 'Dano em área' },
    { role: 'tank', min: 1, label: 'Tanque ou disable' },
    { role: 'boss', min: 1, label: 'Matador de chefe' },
    { role: 'heal', min: 1, label: 'Cura (opcional)' },
  ],
  heroes: Object.fromEntries(
    Object.entries(HE)
      .filter(([id]) => id !== 'none')
      .map(([id, [name, roles]]) => [id, { name, roles: roles ? roles.split(' ') : [] }]),
  ),
  defaultTeam: ['lc', 'largo', 'timber', 'gyro'],
  presets: PRE.map(([ids, name, winRate, note]) => ({ heroes: ids, name, winRate, note })),
};

const perks = {
  firstCost: 20,
  costStep: 2,
  note: htmlText(/id="pts">0<\/div>[\s\S]*?<\/div>\s*<p class="mut">([\s\S]*?)<\/p>/, 'nota da Troca Estranha'),
  steps: STEPS.map(([points, title, note]) => ({ points, title, note })),
};

const meta = {
  dataDate: 'dezembro de 2026',
  note: 'Confira depois de cada patch.',
  sources: [...panel.html.matchAll(/<a href="(https:\/\/[^"]+)">([^<]+)<\/a>/g)].map((m) => ({
    name: m[2],
    url: m[1],
  })),
  otherSources: ['guia da Steam de Legion e Marci'],
};

// Confere que as constantes escritas à mão acima batem com o painel.
for (const need of teams.needs) {
  if (!panel.html.includes(`['${need.role}',${need.min},'${need.label}']`)) {
    throw new Error(`Regra de composição mudou no painel: ${need.role}`);
  }
}
if (!panel.html.includes('const cost=n=>n*(20+(20+2*(n-1)))/2;')) {
  throw new Error('Fórmula de custo das Engrenagens mudou no painel');
}
if (!panel.html.includes(`team:['lc','largo','timber','gyro']`)) {
  throw new Error('Time padrão mudou no painel');
}
if (!panel.html.includes(`<h3>Cogliacci</h3><div class="w">${bosses.final.when}</div>`)) {
  throw new Error('Texto do chefe final mudou no painel');
}
if (meta.sources.length !== 4) throw new Error('Esperava 4 fontes no rodapé do painel');

const files = {
  'heroes.json': heroes,
  'recipes.json': recipes,
  'pt-br.json': ptBr,
  'bosses.json': bosses,
  'teams.json': teams,
  'perks.json': perks,
  'meta.json': meta,
};

const dir = join(root, 'data');
mkdirSync(dir, { recursive: true });
// Os heróis foram revisados depois do painel (31 heróis, 16/12/2026): nem com --force o painel antigo,
// que só tem 4, passa por cima deles. Atualizar heróis: npm run heroes (roteiro na skill de patch).
const revised = new Set(['heroes.json', 'tips.json', 'teams.json', 'skills.json', 'recipes.json', 'meta.json', 'perks.json']);
const current = existsSync(join(dir, 'heroes.json')) ? JSON.parse(readFileSync(join(dir, 'heroes.json'), 'utf8')) : null;
const beyondPanel = (current?.order ?? []).some((id) => !H[id]);
for (const [file, value] of Object.entries(files)) {
  const path = join(dir, file);
  if (existsSync(path) && revised.has(file) && beyondPanel) {
    console.log(`mantido   data/${file} (os dados têm heróis que o painel não tem; use npm run heroes)`);
    continue;
  }
  if (existsSync(path) && !force) {
    console.log(`mantido   data/${file} (já existe; use --force para sobrescrever)`);
    continue;
  }
  writeFileSync(path, JSON.stringify(value, null, 2) + '\n', 'utf8');
  console.log(`gravado   data/${file}`);
}
