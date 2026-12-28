import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { allSouvenirs, DATA, heroGameName, pt } from '../../src/shared/data';
import type { Tip, TipEntry } from '../../src/shared/types';

const { heroes, recipes, ptBr, teams, perks, tips, bosses, meta, gameNames } = DATA;

test('heróis: os 31 do modo, Legion primeiro, campos e itens-alvo existem nas receitas', () => {
  assert.equal(heroes.order[0], 'lc', 'a Legion é o herói padrão');
  assert.equal(heroes.order.length, 31, 'todos os heróis jogáveis do modo');
  assert.equal(new Set(heroes.order).size, heroes.order.length, 'herói repetido');
  assert.deepEqual(Object.keys(heroes.heroes).sort(), [...heroes.order].sort());
  for (const id of heroes.order) {
    const h = heroes.heroes[id];
    assert.ok(h, `herói ${id} sem dados`);
    assert.ok(h.name && h.short && h.rating && h.augments && h.skillNote && h.unlock, `${id}: campo de texto vazio`);
    assert.ok(h.skills.length > 0 && h.exchange.length === 3, `${id}: skills ou Troca Estranha incompletas`);
    assert.ok(h.items.length > 0, `${id}: sem itens-alvo`);
    for (const item of h.items) assert.ok(recipes[item.name], `${id}: item-alvo sem receita "${item.name}"`);
    const ids = h.souvenirs.map((s) => s.id);
    assert.equal(new Set(ids).size, ids.length, `${id}: lembrança com id repetido`);
    for (const s of h.souvenirs) {
      assert.ok(heroes.tags[s.tag], `${id}: etiqueta desconhecida "${s.tag}"`);
      assert.ok(s.name && s.note, `${id}: lembrança ${s.id} sem nome ou nota`);
    }
    assert.ok(h.souvenirs.some((s) => s.tag === 'n'), `${id}: sem lembrança núcleo`);
  }
});

test('todo item tem nome em português e não sobra tradução órfã', () => {
  // O nome oficial vem da tabela do jogo; o do painel original fica para os itens antigos.
  for (const name of Object.keys(recipes)) assert.ok(gameNames.ptBr[name] ?? ptBr.items[name], `sem nome em português: ${name}`);
  for (const name of Object.keys(ptBr.items)) assert.ok(recipes[name], `tradução sem receita: ${name}`);
});

test('dicas só citam lembranças e itens que existem', () => {
  const flat = (entries: TipEntry[]): Tip[] => entries.flatMap((e) => ('firstOf' in e ? e.firstOf : [e]));
  for (const [id, entries] of Object.entries(tips.heroes)) {
    const hero = heroes.heroes[id];
    assert.ok(hero, `dicas para herói desconhecido: ${id}`);
    const souv = new Set(hero.souvenirs.map((s) => s.id));
    for (const tip of flat(entries)) {
      assert.ok(tip.text.trim(), `${id}: dica vazia`);
      assert.equal((tip.text.match(/\*\*/g) ?? []).length % 2, 0, `${id}: negrito sem fechar em "${tip.text}"`);
      for (const s of [...(tip.when?.have ?? []), ...(tip.when?.lack ?? [])]) {
        assert.ok(souv.has(s), `${id}: dica cita lembrança desconhecida "${s}"`);
      }
      for (const n of [...(tip.when?.bag ?? []), ...(tip.when?.noBag ?? [])]) {
        assert.ok(recipes[n], `${id}: dica cita item desconhecido "${n}"`);
      }
      if (tip.mark) {
        assert.ok(souv.has(tip.mark), `${id}: botão "Peguei" para lembrança desconhecida "${tip.mark}"`);
        assert.ok(tip.when?.lack?.includes(tip.mark), `${id}: "Peguei" sem a condição de não ter "${tip.mark}"`);
      }
    }
  }
  for (const id of heroes.order) assert.ok(tips.heroes[id]?.length, `herói sem dicas: ${id}`);
  const items = new Set(Object.keys(recipes).map(pt));
  for (const tip of flat(tips.general)) {
    assert.ok(!tip.when?.have && !tip.when?.lack && !tip.mark, 'dica geral não pode depender de lembrança');
    for (const n of [...(tip.when?.bag ?? []), ...(tip.when?.noBag ?? [])]) assert.ok(recipes[n], `dica geral cita item desconhecido "${n}"`);
    for (const role of tip.when?.role ?? []) assert.ok(teams.roles[role], `dica geral com papel desconhecido "${role}"`);
    for (const [, bold] of tip.text.matchAll(/\*\*(.+?)\*\*/g)) assert.ok(items.has(bold!), `dica geral: negrito que não é item do jogo: "${bold}"`);
  }
});

test('dicas citam itens e lembranças pelo nome que o jogo mostra', () => {
  const flat = (entries: TipEntry[]): Tip[] => entries.flatMap((e) => ('firstOf' in e ? e.firstOf : [e]));
  const items = new Set(Object.keys(recipes).map(pt));
  const abilities = new Set(Object.values(gameNames.abilities).map((a) => a.name));
  for (const [id, entries] of Object.entries(tips.heroes)) {
    const souvenirs = new Set(heroes.heroes[id]!.souvenirs.map((s) => s.name));
    for (const tip of flat(entries)) {
      // A dica de "próximo item" põe o nome em negrito, como na loja do jogo.
      for (const n of tip.when?.noBag ?? []) assert.ok(tip.text.includes(`**${pt(n)}**`), `${id}: "${tip.text}" sem **${pt(n)}**`);
      for (const [, bold] of tip.text.matchAll(/\*\*(.+?)\*\*/g)) {
        const known = items.has(bold!) || souvenirs.has(bold!) || abilities.has(bold!) || /^aprimoramento/.test(bold!);
        assert.ok(known, `${id}: negrito que não é nome do jogo: "${bold}"`);
      }
    }
  }
});

test('composição: papéis, time padrão e composições testadas são válidos', () => {
  for (const [id, h] of Object.entries(teams.heroes)) {
    assert.ok(h.name, `${id}: sem nome`);
    for (const role of h.roles) assert.ok(teams.roles[role], `${id}: papel desconhecido "${role}"`);
    assert.ok(h.roles.length > 0, `${id}: sem papel`);
    for (const p of h.partners ?? []) {
      assert.ok(teams.heroes[p.id] && p.id !== id, `${id}: parceiro inválido "${p.id}"`);
      assert.ok(p.winRate > 0 && p.winRate <= 100, `${id}: vitória inválida com ${p.id}`);
    }
  }
  assert.deepEqual(Object.keys(teams.heroes).sort(), [...heroes.order].sort(), 'a composição tem os mesmos heróis do painel');
  for (const need of teams.needs) assert.ok(teams.roles[need.role], `regra com papel desconhecido "${need.role}"`);
  assert.equal(teams.defaultTeam.length, 4);
  for (const id of teams.defaultTeam) assert.ok(teams.heroes[id], `time padrão com herói desconhecido "${id}"`);
  for (const p of teams.presets) {
    assert.ok(p.heroes.length >= 2 && p.heroes.length <= 4, `${p.name}: tamanho inválido`);
    for (const id of p.heroes) assert.ok(teams.heroes[id], `${p.name}: herói desconhecido "${id}"`);
    assert.ok(p.winRate === null || (p.winRate > 0 && p.winRate <= 100), `${p.name}: taxa inválida`);
  }
  for (const id of heroes.order) assert.ok(teams.heroes[id], `herói jogável fora da composição: ${id}`);
});

test('Troca Estranha, chefes e fontes têm o mínimo esperado', () => {
  assert.ok(perks.firstCost > 0 && perks.costStep >= 0);
  const points = perks.steps.map((s) => s.points);
  assert.deepEqual(points, [...points].sort((a, b) => a - b), 'etapas fora de ordem');
  assert.ok(bosses.bosses.length >= 6 && bosses.final.tips.length >= 5);
  for (const b of [...bosses.bosses, bosses.final]) assert.ok(b.name && b.when && b.tips.length > 0);
  for (const s of meta.sources) assert.match(s.url, /^https:\/\//, `fonte sem https: ${s.url}`);
  // Dicas da run (aba Chefes): as cinco seções do vídeo e dos guias, cada uma com tema e dicas.
  assert.deepEqual(
    bosses.guide.map((g) => g.title),
    ['Time', 'Ouro e loja', 'Itens', 'Durante a run', 'Rodadas bônus'],
  );
  for (const g of bosses.guide) for (const tip of g.tips) assert.ok(tip.trim() && !tip.includes('**'), `${g.title}: dica vazia ou com negrito`);
});

test('composição: cada herói e lembrança tem o nome que o midwaymadness.org usa, e os avisos do time existem', () => {
  // O site filtra pelo nome interno do herói no jogo (com sublinhado; com hífen, o filtro não pega). O botão
  // "Build" ainda não manda herói nem lembrança (o site não lê do endereço); os nomes ficam conferidos para isso.
  const names = heroes.order.map(heroGameName);
  for (const [i, name] of names.entries()) assert.match(name, /^[a-z]+(_[a-z]+)*$/, `${heroes.order[i]}: nome no jogo`);
  assert.equal(new Set(names).size, names.length, 'dois heróis com o mesmo nome no jogo');
  assert.deepEqual(['lc', 'timber', 'wr', 'kotl'].map(heroGameName), ['legion_commander', 'shredder', 'windrunner', 'keeper_of_the_light']);
  assert.equal(heroGameName('nobody'), '');
  // O nome interno no jogo de cada lembrança (menos "pule estas"): é o filtro de lembrança que o site usa.
  for (const id of heroes.order) {
    const relics = DATA.icons.relics[id] ?? {};
    for (const s of allSouvenirs(id)) {
      if (/^skip(-|$)/.test(s.id)) assert.equal(relics[s.id], undefined, `${id}: ${s.id}`);
      else assert.match(relics[s.id] ?? '', /^item_dark_carnival_relic_[a-z0-9_]+$/, `${id}: ${s.id} sem o nome interno no jogo`);
    }
  }
  assert.ok(teams.soloPick.trim() && teams.noBoss.trim());
});

test('dicas de dano: todo herói diz como dar dano em chefe e em área, com nomes do jogo em negrito', () => {
  const items = new Set(Object.keys(recipes).map(pt));
  const abilities = new Set(Object.values(gameNames.abilities).map((a) => a.name));
  // Lembranças com o nome oficial em português (a tabela tirada do jogo é indexada por ele).
  const official = new Set(Object.keys(JSON.parse(readFileSync('data/game-names-i18n.json', 'utf8')).souvenirs));
  for (const id of heroes.order) {
    const d = tips.damage?.[id];
    const h = heroes.heroes[id]!;
    const souvenirs = new Set([...h.souvenirs, ...(h.solo?.souvenirs ?? [])].map((x) => x.name));
    for (const role of ['boss', 'aoe'] as const) {
      const text = d?.[role] ?? '';
      assert.ok(text.trim(), `${id}: sem dica de dano de ${role}`);
      assert.ok(text.length <= 200, `${id}: dica de ${role} longa demais (${text.length})`);
      assert.equal((text.match(/\*\*/g) ?? []).length % 2, 0, `${id}: negrito sem fechar em "${text}"`);
      for (const [, bold] of text.matchAll(/\*\*(.+?)\*\*/g)) {
        const known = items.has(bold!) || abilities.has(bold!) || souvenirs.has(bold!) || official.has(bold!);
        assert.ok(known, `${id}: negrito que não é nome do jogo: "${bold}"`);
      }
    }
    assert.equal(typeof teams.heroes[id]?.strength, 'number', `${id}: sem força para ordenar "quem cobre"`);
  }
});
