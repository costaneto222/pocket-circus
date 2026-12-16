import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DATA } from '../../src/shared/data';
import type { Tip, TipEntry } from '../../src/shared/types';

const { heroes, recipes, ptBr, teams, perks, tips, bosses, meta } = DATA;

test('heróis: ordem, campos e itens-alvo existem nas receitas', () => {
  assert.deepEqual(heroes.order, ['lc', 'largo', 'gyro', 'mirana']);
  for (const id of heroes.order) {
    const h = heroes.heroes[id];
    assert.ok(h, `herói ${id} sem dados`);
    assert.ok(h.name && h.short && h.rating && h.augments && h.skillNote, `${id}: campo de texto vazio`);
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
  for (const name of Object.keys(recipes)) assert.ok(ptBr.items[name], `sem nome em português: ${name}`);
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
  for (const tip of flat(tips.general)) {
    assert.ok(!tip.when?.have && !tip.when?.lack && !tip.mark, 'dica geral não pode depender de lembrança');
  }
});

test('composição: papéis, time padrão e composições testadas são válidos', () => {
  for (const [id, h] of Object.entries(teams.heroes)) {
    assert.ok(h.name, `${id}: sem nome`);
    for (const role of h.roles) assert.ok(teams.roles[role], `${id}: papel desconhecido "${role}"`);
  }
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
});
