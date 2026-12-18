// Árvore da Troca Estranha (data/tree.json, lida do jogo) e a sugestão por herói (treePlan).
import assert from 'node:assert/strict';
import test from 'node:test';
import { DATA } from '../../src/shared/data';
import { heroTreeRows, maxPerkPoints, perkCost, treeOrder, treePlan } from '../../src/shared/engine';

const { tree } = DATA;
const rowCost = (id: string, count: number): number =>
  tree.rows.find((r) => r.id === id)!.nodes.slice(0, count).reduce((s, n) => s + n.cost, 0);

test('árvore do jogo: 8 linhas de 8 nós, 146 pontos, limite de 80 e textos nas 5 línguas', () => {
  assert.equal(tree.rows.length, 8);
  assert.deepEqual(
    tree.rows.map((r) => r.id).sort(),
    ['attack', 'discounts', 'fortune', 'power', 'resources', 'shop', 'spells', 'survival'],
  );
  for (const row of tree.rows) assert.equal(row.nodes.length, 8, row.id);
  assert.equal(tree.rows.reduce((s, r) => s + rowCost(r.id, 8), 0), 146);
  assert.equal(maxPerkPoints(), 80);
  // O custo dos pontos que o app usa é o do jogo.
  assert.equal(tree.pointCost.first, DATA.perks.firstCost);
  assert.equal(tree.pointCost.step, DATA.perks.costStep);
  for (const row of tree.rows) {
    for (const text of [row.names, ...row.nodes.flatMap((n) => [n.names, n.desc])]) {
      for (const lang of ['en', 'pt-BR', 'es-ES', 'es-419', 'ru'] as const) {
        assert.ok(text[lang] && !/[{}]/.test(text[lang]!), `${row.id}: texto ${lang} vazio ou com valor sem preencher`);
      }
    }
  }
  const extraLife = tree.rows.find((r) => r.id === 'resources')!.nodes[3]!;
  assert.equal(extraLife.type, 'starting_life');
  assert.equal(extraLife.names['pt-BR'], '❤ Adicional');
});

test('cada herói prioriza 3 linhas diferentes que existem na árvore', () => {
  for (const id of DATA.heroes.order) {
    const rows = heroTreeRows(id, 'team');
    assert.equal(rows.length, 3, `${id}: ${DATA.heroes.heroes[id]?.exchange.join(', ')}`);
    assert.equal(new Set(rows).size, 3, id);
  }
});

test('a ordem de compra passa por cada nó uma vez, sempre depois do anterior da linha', () => {
  for (const id of DATA.heroes.order) {
    const order = treeOrder(id, 'team');
    assert.equal(order.length, 64, id);
    const seen: Record<string, number> = {};
    for (const s of order) {
      assert.equal(s.index, seen[s.row] ?? 0, `${id}: ${s.row} ${s.index + 1} fora de ordem`);
      seen[s.row] = s.index + 1;
    }
  }
});

test('sugestão válida para todo herói e todo número de pontos, sem sobrar ponto', () => {
  for (const id of DATA.heroes.order) {
    for (let p = 0; p <= maxPerkPoints(); p++) {
      const plan = treePlan(id, 'team', p);
      const used = Object.entries(plan.counts).reduce((s, [row, n]) => s + rowCost(row, n), 0);
      assert.equal(plan.used, used, `${id} ${p}`);
      assert.equal(plan.used, p, `${id} com ${p} pontos deixou ${p - plan.used} parado`);
      if (plan.next) {
        assert.ok(plan.next.points > p && plan.next.points <= maxPerkPoints(), `${id} ${p}`);
        assert.ok(plan.next.step.cost >= 3);
        // A meta aparece na sugestão quando o jogador chega aos pontos dela.
        assert.ok(treePlan(id, 'team', plan.next.points).counts[plan.next.step.row]! > plan.next.step.index, `${id} ${p}`);
      }
    }
  }
});

test('marcos dos guias: ❤ Adicional com 6, "antes do Bobo da Corte" com 15, linha da função com 40', () => {
  for (const id of DATA.heroes.order) {
    assert.equal(treePlan(id, 'team', 6).counts.resources, 4, `${id}: ❤ Adicional com 6 pontos`);
    const at15 = treePlan(id, 'team', 15).counts;
    assert.deepEqual(
      { resources: at15.resources, power: at15.power, survival: at15.survival, shop: at15.shop },
      { resources: 4, power: 4, survival: 2, shop: 1 },
      id,
    );
    const main = heroTreeRows(id, 'team')[0]!;
    assert.equal(treePlan(id, 'team', 40).counts[main], 8, `${id}: ${main} completa com 40 pontos`);
  }
  assert.deepEqual(treePlan('largo', 'team', 0).next, { step: { row: 'resources', index: 3, cost: 3 }, points: 6 });
  assert.equal(perkCost(6), 150);
  assert.equal(treePlan('lc', 'team', 40).counts.survival, 8);
  assert.equal(treePlan('gyro', 'team', 40).counts.attack, 8);
  assert.equal(treePlan('largo', 'team', 40).counts.spells, 8);
});
