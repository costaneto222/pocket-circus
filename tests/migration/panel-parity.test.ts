// Prova de que a extração e o motor novo dão o mesmo resultado do painel original
// (circo-de-bolso.html). Heróis, dicas e composição foram revisados depois (31 heróis, em
// 16/12/2026): a prova usa a cópia congelada desses dados como saíram do painel, em
// tests/fixtures/legacy-data/, e o motor do app roda em cima dela. Receitas e nomes em português
// continuam os do app: item novo pode entrar, mas os do painel só mudam pelo CHANGED_BY_MODE.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { loadLegacyPanel } from '../../scripts/lib/legacy-panel.mjs';
import { DATA } from '../../src/shared/data';
import legacyHeroes from '../fixtures/legacy-data/heroes.json';
import legacyTeams from '../fixtures/legacy-data/teams.json';
import legacyTips from '../fixtures/legacy-data/tips.json';
import {
  addItem,
  cloneInv,
  evalTips,
  itemRows,
  missingGold,
  nearest,
  perkCost,
  removeItem,
  shopLabel,
  shoppingList,
  teamChecks,
} from '../../src/shared/engine';
import type { HeroesFile, HeroRun, Inv, Stage, TeamsFile, TipsFile } from '../../src/shared/types';

DATA.heroes = legacyHeroes as unknown as HeroesFile;
DATA.tips = legacyTips as unknown as TipsFile;
DATA.teams = legacyTeams as unknown as TeamsFile;

const panel = loadLegacyPanel(join(process.cwd(), 'circo-de-bolso.html'));
const { H, PT, R, TAG, TIER, HE, RN, PRE, STEPS, B, FIN } = panel.data;

/** Gerador pseudoaleatório com semente fixa, para o teste ser reproduzível. */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ALL_ITEMS = Object.keys(R);

/**
 * Receitas que os arquivos do modo mudaram depois do painel original ("npm run mode -- check"):
 * no Circo o Broquel e o Anel de Basílio são itens únicos, sem receita. Os dados do app seguem
 * o jogo; a comparação com o painel deixa de fora só o que passa por eles.
 */
const CHANGED_BY_MODE = new Set(['Buckler', 'Ring of Basilius']);
/** Os itens mudados e as peças antigas deles (o painel ainda conta o Anel de Proteção dentro do Broquel). */
const TOUCHED = new Set([...CHANGED_BY_MODE].flatMap((n) => closure(n)));

/**
 * Dicas do chefe final que o app corrigiu depois do painel (texto do painel -> texto do app): com 65 de armadura,
 * tirar 8 ou 10 (Olhar do Observador, Couraça de Combate) quase não muda o dano no Cogliacci (conta de 20/12/2026);
 * magia e dano puro, sim.
 */
const FINAL_TIPS_FIXED: Record<string, string> = {
  'Tem 65 de armadura: use Couraça de Combate, Olhar do Observador e dano puro ou mágico (Contraespiral).':
    'Tem 65 de armadura: magia e dano puro (como a Contraespiral) batem cerca de 3x mais que o ataque. Tirar armadura ajuda pouco aqui.',
};
/**
 * Plano do Cogliacci do vídeo de 9 dicas do yuhdoto (21/12/2026), conferido nos arquivos do jogo: a dica do
 * Holofote substitui a da névoa (a escuridão fora do círculo tira vida aos poucos, e quem tem roubo de vida pode
 * ficar fora batendo), e entram as das bolas, das rodas (nunca vêm de baixo) e das caixas.
 */
const FINAL_TIPS_GUIDE = ['Holofote:', 'Bolas quicando:', 'Rodas:', 'Caixas:'];
const FINAL_TIPS_DROPPED = ['Com névoa no chão, fique dentro do anel de holofote que se move.'];
const POOL = ALL_ITEMS.filter((n) => !closure(n).some((c) => TOUCHED.has(c)));

/**
 * O app mostra o nome oficial do jogo (data/game-names.json) onde o painel original escrevia
 * outro; "npm run mode -- check" lista esses casos. A comparação troca só o nome.
 */
const RENAMED = Object.entries(DATA.gameNames.ptBr)
  .filter(([en, official]) => DATA.ptBr.items[en] !== undefined && DATA.ptBr.items[en] !== official)
  .map(([en, official]) => [DATA.ptBr.items[en] as string, official] as const);
const officialName = (label: string): string => RENAMED.reduce((text, [from, to]) => text.replace(from, to), label);

function randomInv(rand: () => number, pool: string[], max: number): Inv {
  const inv: Inv = {};
  const n = Math.floor(rand() * (max + 1));
  for (let i = 0; i < n; i++) {
    const name = pool[Math.floor(rand() * pool.length)] as string;
    inv[name] = (inv[name] ?? 0) + 1;
  }
  return inv;
}

test('dados: heróis, lembranças, itens, skills e avaliação iguais ao painel', () => {
  assert.deepEqual(DATA.heroes.order, Object.keys(H));
  for (const [id, h] of Object.entries(H)) {
    const d = DATA.heroes.heroes[id];
    assert.ok(d, id);
    assert.equal(d.name, h.name);
    assert.equal(d.rating, TIER[id]);
    assert.deepEqual(
      d.souvenirs.map((s) => [s.id, s.name, s.tag, s.note]),
      h.souv,
    );
    assert.deepEqual(
      d.items.map((i) => [i.name, i.note]),
      h.items,
    );
    assert.deepEqual(d.skills, h.skills);
    assert.equal(d.skillNote, h.skillNote);
    assert.deepEqual(d.exchange, h.exch);
    assert.equal(d.augments, h.aug);
  }
  assert.deepEqual(
    DATA.heroes.tags,
    Object.fromEntries(Object.entries(TAG).map(([k, v]) => [k, v[0]])),
  );
});

test('dados: receitas, nomes em português, chefes, composição e Troca Estranha iguais ao painel', () => {
  for (const [name, r] of Object.entries(R)) {
    const d = DATA.recipes[name];
    const expected = CHANGED_BY_MODE.has(name) ? [r[0], undefined, undefined] : [r[0], r[1], r[2]];
    assert.deepEqual([d?.cost, d?.components, d?.recipe], expected, name);
  }
  assert.deepEqual(DATA.ptBr.items, PT);
  assert.deepEqual(
    DATA.bosses.bosses.map((b) => [b.name, b.when, b.tips]),
    B,
  );
  const panelFinal = (FIN as string[]).map((t) => FINAL_TIPS_FIXED[t] ?? t).filter((t) => !FINAL_TIPS_DROPPED.includes(t));
  const fromGuide = (t: string): boolean => FINAL_TIPS_GUIDE.some((p) => t.startsWith(p));
  assert.deepEqual(DATA.bosses.final.tips.filter((t) => !fromGuide(t)).sort(), [...panelFinal].sort());
  assert.equal(DATA.bosses.final.tips.filter(fromGuide).length, FINAL_TIPS_GUIDE.length);
  assert.deepEqual(DATA.teams.roles, RN);
  for (const [id, [name, roles]] of Object.entries(HE)) {
    if (id === 'none') continue;
    assert.equal(DATA.teams.heroes[id]?.name, name);
    assert.equal(DATA.teams.heroes[id]?.roles.join(' '), roles);
  }
  assert.deepEqual(
    (DATA.teams.presets ?? []).map((p) => [p.heroes, p.name, p.winRate, p.note]),
    PRE,
  );
  assert.deepEqual(
    DATA.perks.steps.map((s) => [s.points, s.title, s.note]),
    STEPS,
  );
  for (const n of [0, 1, 2, 6, 15, 40, 99]) assert.equal(perkCost(n), panel.cost(n), `custo de ${n} pontos`);
});

test('motor: ouro que falta e lista de compras iguais ao painel (inventários aleatórios)', () => {
  const rand = rng(20261216);
  for (let i = 0; i < 4000; i++) {
    const target = POOL[Math.floor(rand() * POOL.length)] as string;
    const inv = randomInv(rand, POOL, 8);
    assert.equal(missingGold(target, cloneInv(inv)), panel.miss(target, inv), `${target} com ${JSON.stringify(inv)}`);
    assert.deepEqual(
      shoppingList(target, cloneInv(inv)).map((e) => shopLabel(e)),
      panel.shop(target, inv).map(officialName),
      `compras de ${target} com ${JSON.stringify(inv)}`,
    );
  }
});

test('motor: adicionar e tirar da mochila iguais ao painel', () => {
  const rand = rng(7);
  for (let i = 0; i < 1500; i++) {
    const start = randomInv(rand, POOL, 6);
    const ops: ['add' | 'del', string][] = [];
    const mine = cloneInv(start);
    for (let k = 0; k < 6; k++) {
      const name = POOL[Math.floor(rand() * POOL.length)] as string;
      const op = rand() < 0.7 ? 'add' : 'del';
      ops.push([op, name]);
      if (op === 'add') addItem(mine, name);
      else removeItem(mine, name);
    }
    assert.deepEqual(mine, panel.applyInv('lc', start, ops), `${JSON.stringify(start)} + ${JSON.stringify(ops)}`);
  }
});

test('motor: "mais perto de concluir" na mesma ordem do painel', () => {
  // Reproduz a ordenação do painel a partir das funções originais miss() e R.
  const rand = rng(99);
  for (const hero of Object.keys(H)) {
    const targets = (H[hero]?.items ?? []).map((t) => t[0]);
    const pool = [...new Set(targets.flatMap((t) => closure(t)))].filter((n) => POOL.includes(n));
    for (let i = 0; i < 800; i++) {
      const inv = randomInv(rand, pool, 7);
      const legacy = targets
        .map((n, idx) => {
          const tot = (R[n] as [number])[0];
          const m = panel.miss(n, inv);
          return { n, i: idx, m, p: Math.round(((tot - m) / tot) * 100), done: m === 0 };
        })
        .filter((x) => !x.done)
        .sort((a, b) => Number(b.p > 0) - Number(a.p > 0) || (a.p > 0 ? a.m - b.m : a.i - b.i))
        .slice(0, 3)
        .map((x) => [x.n, x.m, x.p]);
      const mine = nearest(itemRows(hero, 'team', inv)).map((r) => [r.name, r.missing, r.pct]);
      assert.deepEqual(mine, legacy, `${hero} com ${JSON.stringify(inv)}`);
    }
  }
});

function closure(name: string): string[] {
  const r = R[name];
  return [name, ...((r && r[1]) || []).flatMap((c) => closure(c))];
}

test('dicas "O que fazer agora" idênticas ao painel (estados aleatórios)', () => {
  const rand = rng(424242);
  const toHtml = (hero: string, run: HeroRun) =>
    evalTips(hero, 'team', run)
      .map((t) => `<li${t.warn ? ' class="warn"' : ''}>${t.text.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')}</li>`)
      .join('');

  let cases = 0;
  for (const hero of Object.keys(H)) {
    const souv = (H[hero]?.souv ?? []).map((s) => s[0]);
    const targets = (H[hero]?.items ?? []).map((t) => t[0]);
    for (let i = 0; i < 3000; i++) {
      const have: Record<string, boolean> = {};
      const density = rand();
      for (const id of souv) if (rand() < density) have[id] = true;
      const extra = Array.from({ length: Math.floor(rand() * 4) }, (_, k) => `Extra ${k}`);
      const inv = randomInv(rand, rand() < 0.8 ? targets : ALL_ITEMS, 5);
      const stage = (1 + Math.floor(rand() * 4)) as Stage;
      const run: HeroRun = { have, extra, inv, gold: 0, stage };
      assert.equal(
        toHtml(hero, run),
        panel.todoHtml({ hero, stage, have, extra, inv }),
        `${hero} ato ${stage} ${JSON.stringify({ have, extra, inv })}`,
      );
      cases++;
    }
  }
  assert.equal(cases, 12000);
});

test('composição: contagem de papéis igual à do painel', () => {
  const ids = Object.keys(HE);
  const rand = rng(5);
  for (let i = 0; i < 500; i++) {
    const team = [0, 1, 2, 3].map(() => ids[Math.floor(rand() * ids.length)] as string);
    const c: Record<string, number> = { tank: 0, aoe: 0, boss: 0, heal: 0 };
    for (const k of team) for (const r of (HE[k]?.[1] ?? '').split(' ')) if (r) c[r] = (c[r] ?? 0) + 1;
    for (const check of teamChecks(team)) assert.equal(check.count, c[check.role], `${team} ${check.role}`);
  }
});
