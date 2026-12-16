import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buildQueue,
  buyNow,
  addItem,
  buildTree,
  evalTips,
  findItem,
  itemRows,
  missingGold,
  nearest,
  normalize,
  perkCost,
  perkPoints,
  removeItem,
  search,
  shopLabel,
  shoppingList,
  splitBold,
  teamChecks,
} from '../../src/shared/engine';
import { DATA } from '../../src/shared/data';
import { emptyRun } from '../../src/shared/state';

const DATA_RECIPES = DATA.recipes;
import type { HeroRun } from '../../src/shared/types';

const run = (over: Partial<HeroRun> = {}): HeroRun => ({ ...emptyRun(), ...over });

test('ouro que falta: mochila vazia custa o item inteiro', () => {
  assert.equal(missingGold('Sange', {}), 2000);
  assert.equal(missingGold('Sabatons of Mordiggian', {}), 5950);
});

test('ouro que falta: desconta peças e não conta a mesma peça duas vezes', () => {
  assert.equal(missingGold('Sange', { 'Ogre Axe': 1 }), 1000);
  // Desoladora pede dois Martelos de Mítrio: um só na mochila desconta um.
  assert.equal(missingGold('Desolator', { 'Mithril Hammer': 1 }), 1900);
  assert.equal(missingGold('Desolator', { 'Mithril Hammer': 2 }), 300);
  // Peça montada vale pela árvore inteira dela.
  assert.equal(missingGold('Paladin Sword', { Sange: 1 }), 2850);
  assert.equal(missingGold('Paladin Sword', { 'Paladin Sword': 1 }), 0);
});

test('lista de compras mostra peças básicas e receitas com custo', () => {
  const list = shoppingList('Sange', { 'Ogre Axe': 1 });
  assert.deepEqual(list, [
    { kind: 'item', name: 'Belt of Strength', cost: 450 },
    { kind: 'recipe', name: 'Sange', cost: 550 },
  ]);
  assert.deepEqual(list.map(shopLabel), ['Cinturão da Força', 'receita de Sange']);
  assert.equal(
    list.reduce((s, e) => s + e.cost, 0),
    missingGold('Sange', { 'Ogre Axe': 1 }),
  );
});

test('adicionar item montado tira as partes da mochila', () => {
  const inv = { 'Ogre Axe': 1, 'Belt of Strength': 1, 'Wind Lace': 1 };
  addItem(inv, 'Sange');
  assert.deepEqual(inv, { Sange: 1, 'Wind Lace': 1 });
  addItem(inv, 'Sange');
  assert.deepEqual(inv, { Sange: 2, 'Wind Lace': 1 });
  removeItem(inv, 'Sange');
  removeItem(inv, 'Sange');
  removeItem(inv, 'Sange');
  assert.deepEqual(inv, { 'Wind Lace': 1 });
  addItem(inv, 'Item Que Não Existe');
  assert.deepEqual(inv, { 'Wind Lace': 1 });
});

test('itens mais próximos: começados primeiro (menos ouro faltando), depois a ordem da build', () => {
  const none = nearest(itemRows('lc', {}));
  assert.deepEqual(
    none.map((r) => r.name),
    ['Sabatons of Mordiggian', 'Assault Cuirass', 'Minotaur Horn'],
  );
  const some = nearest(itemRows('lc', { Reaver: 1, Sange: 1 }));
  // Chifre de Minotauro (falta 1.925) vem antes de Satânico (falta 2.250) e Espada Paladina (2.850).
  assert.deepEqual(
    some.map((r) => [r.name, r.missing]),
    [
      ['Minotaur Horn', 1925],
      ['Satanic', 2250],
      ['Paladin Sword', 2850],
    ],
  );
  const rows = itemRows('lc', { 'Sabatons of Mordiggian': 1 });
  assert.equal(rows[0]?.done, true);
  assert.equal(rows[0]?.pct, 100);
  assert.ok(!nearest(rows).some((r) => r.name === 'Sabatons of Mordiggian'));
});

test('árvore marca o que já está na mochila', () => {
  const tree = buildTree('Sange', { 'Ogre Axe': 1 });
  assert.equal(tree.owned, false);
  assert.equal(tree.recipe, 550);
  assert.deepEqual(
    tree.children?.map((c) => [c.name, c.owned]),
    [
      ['Ogre Axe', true],
      ['Belt of Strength', false],
    ],
  );
  assert.equal(buildTree('Sange', { Sange: 1 }).owned, true);
});

test('dicas: Legion no começo pede o Warhorn e oferece o botão "Peguei"', () => {
  const tips = evalTips('lc', run());
  assert.match(tips[0]?.text ?? '', /Commander's Warhorn/);
  assert.equal(tips[0]?.warn, true);
  assert.equal(tips[0]?.mark, 'warhorn');
  assert.ok(tips.some((t) => t.text.startsWith('Primeiro item: **Escarpes de Mordiggian**')));
  assert.ok(tips.some((t) => t.text.startsWith('Ato 1:')));
});

test('dicas: mudam com lembranças, mochila e ato', () => {
  const tips = evalTips(
    'lc',
    run({ have: { warhorn: true, gauntlet: true }, inv: { 'Sabatons of Mordiggian': 1 }, stage: 2 }),
  );
  assert.match(tips[0]?.text ?? '', /^Com o Warhorn/);
  assert.equal(tips[0]?.mark, undefined);
  assert.ok(tips.some((t) => t.text === 'Próximo item: **Couraça de Combate**.'));
  assert.ok(tips.some((t) => t.text.includes('aprimoramento raro')));
  assert.ok(!tips.some((t) => t.text.startsWith('Ato 1:')));

  const cog = evalTips('mirana', run({ stage: 4 }));
  const jump = cog.find((t) => t.text.startsWith('Guarde sempre um Salto'));
  assert.equal(jump?.warn, true);
  assert.equal(evalTips('mirana', run({ stage: 2 })).find((t) => t.text.startsWith('Guarde sempre'))?.warn, false);
  assert.ok(cog.some((t) => t.text.startsWith('Cogliacci:') && t.warn));
});

test('dicas: avisa quando há duas ou mais lembranças extras antes do Ato 3', () => {
  const two = evalTips('lc', run({ have: { emblem: true }, extra: ['Outra'], stage: 2 }));
  assert.ok(two.some((t) => t.text.startsWith('Você tem 2 lembranças extras') && t.warn));
  const act3 = evalTips('lc', run({ have: { emblem: true }, extra: ['Outra'], stage: 3 }));
  assert.ok(!act3.some((t) => t.text.includes('lembranças extras')));
  // Lembrança núcleo não conta como extra.
  const core = evalTips('lc', run({ have: { warhorn: true, gauntlet: true }, stage: 1 }));
  assert.ok(!core.some((t) => t.text.includes('lembranças extras')));
});

test('negrito é separado sem virar HTML', () => {
  assert.deepEqual(splitBold('Pegue **isto** agora'), [
    { text: 'Pegue ', bold: false },
    { text: 'isto', bold: true },
    { text: ' agora', bold: false },
  ]);
  assert.deepEqual(splitBold('sem negrito'), [{ text: 'sem negrito', bold: false }]);
});

test('Engrenagens: custo e pontos', () => {
  assert.equal(perkCost(1), 20);
  assert.equal(perkCost(2), 42);
  assert.equal(perkCost(6), 150);
  assert.equal(perkCost(15), 510);
  assert.equal(perkCost(40), 2360);
  assert.equal(perkPoints(0), 0);
  assert.equal(perkPoints(19), 0);
  assert.equal(perkPoints(20), 1);
  assert.equal(perkPoints(149), 5);
  assert.equal(perkPoints(150), 6);
});

test('composição: conta papéis do time', () => {
  const checks = Object.fromEntries(teamChecks(['lc', 'largo', 'timber', 'gyro']).map((c) => [c.role, c]));
  assert.equal(checks.aoe?.count, 2);
  assert.equal(checks.aoe?.ok, true);
  assert.equal(checks.tank?.count, 2);
  assert.equal(checks.boss?.count, 2);
  assert.equal(checks.heal?.count, 1);
  const empty = teamChecks(['none', 'none', 'none', 'none']);
  assert.ok(empty.every((c) => c.count === 0 && !c.ok));
});

test('busca aceita português, inglês, sem acento e sem apóstrofo', () => {
  assert.equal(normalize("Túnica Élfica d'Água"), 'tunica elfica dagua');
  const first = (q: string, hero = 'lc') => search(q, hero, run())[0];
  assert.equal(first('tunica elf')?.key, 'Elven Tunic');
  assert.equal(first('elven')?.key, 'Elven Tunic');
  assert.equal(first('BALISTA')?.key, 'Ballista');
  assert.equal(first('watchers gaze')?.key, "Watcher's Gaze");
  assert.equal(first("watcher's gaze")?.key, "Watcher's Gaze");
  assert.equal(first('olhar do')?.key, "Watcher's Gaze");
  const horn = first('warhorn');
  assert.equal(horn?.kind, 'souvenir');
  assert.equal(horn?.key, 'warhorn');
  // Lembrança de outro herói não aparece.
  assert.ok(!search('rocket rig', 'lc', run()).some((h) => h.kind === 'souvenir'));
  assert.equal(search('rocket rig', 'gyro', run())[0]?.key, 'rig');
  assert.deepEqual(search('   ', 'lc', run()), []);
  assert.ok(search('a', 'lc', run()).length <= 6);
  assert.equal(search('sange', 'lc', run({ inv: { Sange: 1 } }))[0]?.owned, true);
});

test('achar item pelo nome exato', () => {
  assert.equal(findItem('escarpes de mordiggian'), 'Sabatons of Mordiggian');
  assert.equal(findItem('Sabatons of Mordiggian'), 'Sabatons of Mordiggian');
  assert.equal(findItem('nucleo octarina'), 'Octarine Core');
  assert.equal(findItem('escarpes'), undefined);
  assert.equal(findItem(''), undefined);
});

test('fila da build: na ordem do guia, prontos saem da fila', () => {
  const inv = { 'Sabatons of Mordiggian': 1 };
  const { done, queue } = buildQueue(itemRows('lc', inv));
  assert.deepEqual(done.map((r) => r.name), ['Sabatons of Mordiggian']);
  assert.equal(queue[0]?.name, 'Assault Cuirass', 'o da vez é o seguinte da lista');
  assert.deepEqual(
    queue.map((r) => r.index),
    [...queue.map((r) => r.index)].sort((a, b) => a - b),
    'na ordem da build',
  );
});

test('dá para comprar agora: pega o que o ouro paga, na ordem, e diz quanto falta para o resto', () => {
  // Cristális = Cláymore (1.350) + Garras de Ataque (450) + receita (200).
  const none = buyNow('Crystalys', {}, 0);
  assert.deepEqual(none.buy, []);
  assert.equal(none.next?.name, 'Claymore');
  assert.equal(none.short, 1350);

  const some = buyNow('Crystalys', {}, 500);
  assert.deepEqual(some.buy.map((e) => e.name), ['Blades of Attack'], 'a peça que cabe, mesmo fora da ordem');
  assert.equal(some.spend, 450);
  assert.equal(some.next?.name, 'Claymore');
  assert.equal(some.short, 1300);
  assert.equal(some.closes, false);

  const all = buyNow('Crystalys', { Claymore: 1 }, 700);
  assert.deepEqual(all.buy.map((e) => [e.kind, e.name]), [['item', 'Blades of Attack'], ['recipe', 'Crystalys']]);
  assert.equal(all.closes, true);
  assert.equal(all.next, undefined);
  assert.equal(all.short, 0);
});

test('dá para comprar agora: a receita de uma parte só entra com as peças dela', () => {
  // Um item com receita e só peças básicas: a receita não vem antes das peças.
  const [name, tree] = Object.entries(DATA_RECIPES).find(
    ([, r]) => (r.recipe ?? 0) > 0 && r.components?.length && r.components.every((c) => !DATA_RECIPES[c]?.components),
  )!;
  const plan = buyNow(name, {}, tree.recipe!);
  assert.ok(!plan.buy.some((e) => e.kind === 'recipe'), 'sem as peças, a receita espera');
  const pieces: Record<string, number> = {};
  for (const c of tree.components!) pieces[c] = (pieces[c] ?? 0) + 1;
  const withPieces = buyNow(name, pieces, tree.recipe!);
  assert.equal(withPieces.closes, true);
  assert.deepEqual(withPieces.buy.map((e) => e.kind), ['recipe']);
});

test('no Circo o Broquel e o Anel de Basílio não têm receita: o painel nunca manda comprar a receita deles', () => {
  // Os arquivos do modo desligam as duas receitas (npm run mode -- check).
  for (const name of ['Buckler', 'Ring of Basilius']) {
    assert.deepEqual(DATA_RECIPES[name], { cost: 425 }, name);
  }
  const plan = buyNow('Assault Cuirass', { 'Ring of Protection': 1 }, 1161);
  assert.ok(plan.buy.every((e) => e.kind !== 'recipe' || e.name === 'Assault Cuirass'), JSON.stringify(plan.buy));
  assert.ok(plan.buy.some((e) => e.name === 'Buckler'), 'compra o Broquel inteiro');
});
