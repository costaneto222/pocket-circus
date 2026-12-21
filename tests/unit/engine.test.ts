import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buildQueue,
  buyNow,
  addItem,
  buildTree,
  damageAdvice,
  damageGaps,
  evalTips,
  findItem,
  itemRows,
  missingGold,
  nearest,
  normalize,
  perkCost,
  perkPoints,
  queueRows,
  removeItem,
  search,
  settlePins,
  shopLabel,
  shoppingList,
  splitBold,
  teamChecks,
  teamCovers,
  togglePin,
} from '../../src/shared/engine';
import { DATA, pt } from '../../src/shared/data';
import { emptyRun } from '../../src/shared/state';

const DATA_RECIPES = DATA.recipes;
import type { HeroRun } from '../../src/shared/types';

const run = (over: Partial<HeroRun> = {}): HeroRun => ({ ...emptyRun(), ...over });

test('dicas da run: papel do herói, item na mochila e ato', () => {
  const has = (tips: { text: string }[], start: string): boolean => tips.some((x) => x.text.startsWith(start));
  // Suporte (papel "Cura") no ato 3: manter vivo quem bate; quem não é suporte não vê.
  assert.ok(has(evalTips('oracle', 'team', run({ stage: 3 })), 'Suporte: no Cogliacci'));
  assert.ok(!has(evalTips('sniper', 'team', run({ stage: 3 })), 'Suporte: no Cogliacci'));
  assert.ok(!has(evalTips('oracle', 'team', run({ stage: 2 })), 'Suporte: no Cogliacci'), 'só a partir do ato 3');
  // Tanque ou suporte nos atos 1 e 2: combinar quem compra a Oferenda de Vladmir; some quando já tem.
  assert.ok(has(evalTips('axe', 'team', run({ stage: 1 })), 'Combine no time'));
  assert.ok(!has(evalTips('sniper', 'team', run({ stage: 1 })), 'Combine no time'));
  assert.ok(!has(evalTips('axe', 'team', run({ stage: 1, inv: { "Vladmir's Offering": 1 } })), 'Combine no time'));
  // Resplendor na mochila a partir do ato 3: vender antes do Cogliacci, em destaque.
  const sell = evalTips('kunkka', 'team', run({ stage: 3, inv: { Radiance: 1 } })).find((x) => x.text.startsWith('Venda o **Resplendor**'));
  assert.equal(sell?.warn, true);
  assert.ok(!has(evalTips('kunkka', 'team', run({ stage: 2, inv: { Radiance: 1 } })), 'Venda o'));
  // Cogliacci: as janelas de dano (Holofote e caixas) e o Eul só para quem ainda não tem.
  const cog = evalTips('sniper', 'team', run({ stage: 4 }));
  assert.ok(has(cog, 'Holofote:') && has(cog, 'Caixas:') && has(cog, 'Para o Cogliacci, um'));
  assert.ok(!has(evalTips('sniper', 'team', run({ stage: 4, inv: { 'Wind Waker': 1 } })), 'Para o Cogliacci, um'));
});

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
  assert.deepEqual(list.map((e) => shopLabel(e)), ['Cinturão da Força', 'receita de Sange']);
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
  const build = DATA.heroes.heroes.lc!.items.map((i) => i.name);
  assert.deepEqual(nearest(itemRows('lc', 'team', {})).map((r) => r.name), build.slice(0, 3), 'sem nada, a ordem da build');
  // Com um Sange na mochila, os itens da build que usam Sange já começaram: vêm antes, do que falta
  // menos para o que falta mais; o resto segue a ordem da build.
  const rows = itemRows('lc', 'team', { Sange: 1 });
  const started = rows.filter((r) => !r.done && r.pct > 0).sort((a, b) => a.missing - b.missing);
  const fresh = rows.filter((r) => !r.done && r.pct === 0).sort((a, b) => a.index - b.index);
  assert.ok(started.length >= 2, 'a build da Legion usa Sange em mais de um item');
  for (const r of started) assert.equal(r.missing, DATA.recipes[r.name]!.cost - DATA.recipes.Sange!.cost, r.name);
  assert.deepEqual(nearest(rows).map((r) => r.name), [...started, ...fresh].slice(0, 3).map((r) => r.name));
  const first = build[0]!;
  const done = itemRows('lc', 'team', { [first]: 1 });
  assert.equal(done[0]?.done, true);
  assert.equal(done[0]?.pct, 100);
  assert.ok(!nearest(done).some((r) => r.name === first));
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

test('dicas: todo herói começa pedindo uma lembrança núcleo, com o botão "Peguei", e o primeiro item da build', () => {
  for (const id of DATA.heroes.order) {
    const hero = DATA.heroes.heroes[id]!;
    const tips = evalTips(id, 'team', run());
    const core = hero.souvenirs.find((s) => s.id === tips[0]?.mark);
    assert.ok(core?.tag === 'n', `${id}: a primeira dica pede uma lembrança núcleo`);
    assert.equal(tips[0]?.warn, true, `${id}: em destaque`);
    assert.ok(tips[0]?.text.includes(`**${core.name}**`), `${id}: com o nome dela em negrito`);
    assert.ok(tips.some((t) => t.text.includes(`**${pt(hero.items[0]!.name)}**`)), `${id}: pede o primeiro item da build`);
    assert.ok(tips.some((t) => t.text.startsWith('Ato 1:')), `${id}: e a dica geral do ato`);
  }
});

test('dicas: mudam com lembranças, mochila e ato', () => {
  const lc = DATA.heroes.heroes.lc!;
  const tips = evalTips('lc', 'team', run({ have: { warhorn: true, gauntlet: true }, inv: { [lc.items[0]!.name]: 1 }, stage: 2 }));
  assert.match(tips[0]?.text ?? '', /^Com a Manopla/, 'com a lembrança, a dica vira como usar');
  assert.ok(!tips.some((t) => t.mark), 'nada para marcar');
  assert.ok(tips.some((t) => t.text.includes(`**${pt(lc.items[1]!.name)}**`)), 'pede o item seguinte da build');
  assert.ok(!tips.some((t) => t.text.includes(`**${pt(lc.items[0]!.name)}**`)), 'o que já está na mochila sai');
  assert.ok(tips.some((t) => t.text.includes('aprimoramento raro')));
  assert.ok(!tips.some((t) => t.text.startsWith('Ato 1:')));

  const cog = evalTips('mirana', 'team', run({ stage: 4 }));
  const jump = cog.find((t) => t.text.startsWith('Guarde sempre um Salto'));
  assert.equal(jump?.warn, true);
  assert.equal(evalTips('mirana', 'team', run({ stage: 2 })).find((t) => t.text.startsWith('Guarde sempre'))?.warn, false);
  assert.ok(cog.some((t) => t.text.startsWith('Cogliacci:') && t.warn));
});

test('dicas: avisa quando há duas ou mais lembranças extras antes do Ato 3', () => {
  const two = evalTips('lc', 'team', run({ have: { emblem: true }, extra: ['Outra'], stage: 2 }));
  assert.ok(two.some((t) => t.text.startsWith('Você tem 2 lembranças extras') && t.warn));
  const act3 = evalTips('lc', 'team', run({ have: { emblem: true }, extra: ['Outra'], stage: 3 }));
  assert.ok(!act3.some((t) => t.text.includes('lembranças extras')));
  // Lembrança núcleo não conta como extra.
  const core = evalTips('lc', 'team', run({ have: { warhorn: true, gauntlet: true }, stage: 1 }));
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
  const first = (q: string, hero = 'lc') => search(q, hero, 'team', run())[0];
  assert.equal(first('tunica elf')?.key, 'Elven Tunic');
  assert.equal(first('elven')?.key, 'Elven Tunic');
  assert.equal(first('BALISTA')?.key, 'Ballista');
  assert.equal(first('watchers gaze')?.key, "Watcher's Gaze");
  assert.equal(first("watcher's gaze")?.key, "Watcher's Gaze");
  assert.equal(first('olhar do')?.key, "Watcher's Gaze");
  // Lembranças com o nome do jogo em português.
  const horn = first('chifre de guerra');
  assert.equal(horn?.kind, 'souvenir');
  assert.equal(horn?.key, 'warhorn');
  // Lembrança de outro herói não aparece.
  assert.ok(!search('plataforma de foguete', 'lc', 'team', run()).some((h) => h.kind === 'souvenir'));
  assert.equal(search('plataforma de foguete', 'gyro', 'team', run())[0]?.key, 'rig');
  assert.deepEqual(search('   ', 'lc', 'team', run()), []);
  assert.ok(search('a', 'lc', 'team', run()).length <= 6);
  assert.equal(search('sange', 'lc', 'team', run({ inv: { Sange: 1 } }))[0]?.owned, true);
});

test('achar item pelo nome exato', () => {
  assert.equal(findItem('escarpes de mordiggian'), 'Sabatons of Mordiggian');
  assert.equal(findItem('Sabatons of Mordiggian'), 'Sabatons of Mordiggian');
  assert.equal(findItem('nucleo octarina'), 'Octarine Core');
  assert.equal(findItem('escarpes'), undefined);
  assert.equal(findItem(''), undefined);
});

test('fila da build: na ordem do guia, prontos saem da fila', () => {
  const build = DATA.heroes.heroes.lc!.items.map((i) => i.name);
  const { done, queue } = buildQueue(itemRows('lc', 'team', { [build[0]!]: 1 }));
  assert.deepEqual(done.map((r) => r.name), [build[0]]);
  assert.equal(queue[0]?.name, build[1], 'o da vez é o seguinte da lista');
  assert.deepEqual(
    queue.map((r) => r.index),
    [...queue.map((r) => r.index)].sort((a, b) => a - b),
    'na ordem da build',
  );
});

test('fixar: os fixados passam à frente da build, na ordem em que foram fixados; desfixar devolve o lugar', () => {
  const build = DATA.heroes.heroes.lc!.items.map((i) => i.name);
  const r = run();
  assert.equal(togglePin(r, build[3]!, 10), 'pinned');
  assert.equal(togglePin(r, build[1]!, 10), 'pinned');
  const { queue } = buildQueue(queueRows('lc', 'team', r));
  assert.deepEqual(queue.slice(0, 3).map((x) => x.name), [build[3], build[1], build[0]]);
  assert.deepEqual(queue.slice(0, 3).map((x) => x.pin), [0, 1, undefined]);
  assert.equal(queue.length, build.length, 'item da build fixado não aparece duas vezes');

  assert.equal(togglePin(r, build[3]!, 10), 'unpinned');
  assert.deepEqual(r.pins, [build[1]]);
  assert.equal(togglePin(r, build[1]!, 10), 'unpinned');
  assert.equal(r.pins, undefined, 'sem fixados, o campo some');
  assert.deepEqual(buildQueue(queueRows('lc', 'team', r)).queue.map((x) => x.name), build);
});

test('fixar item de fora da build: entra na fila sem lugar na build e sai sozinho quando fica pronto', () => {
  const build = DATA.heroes.heroes.lc!.items.map((i) => i.name);
  const outside = Object.keys(DATA_RECIPES).find((n) => !build.includes(n) && DATA_RECIPES[n]!.components?.length)!;
  const r = run();
  assert.equal(queueRows('lc', 'team', r).length, build.length, 'sem fixar, só a build');
  togglePin(r, outside, 10);
  const rows = queueRows('lc', 'team', r);
  assert.equal(rows.length, build.length + 1);
  assert.deepEqual({ name: rows.at(-1)!.name, extra: rows.at(-1)!.extra, pin: rows.at(-1)!.pin }, { name: outside, extra: true, pin: 0 });
  assert.equal(rows.filter((x) => x.extra).length, 1);
  assert.equal(buildQueue(rows).queue[0]?.name, outside, 'o da vez é o fixado');
  assert.equal(buyNow(buildQueue(rows).queue[0]!.name, r.inv, 0).closes, false);

  assert.equal(settlePins(r), false, 'ainda não ficou pronto');
  addItem(r.inv, outside);
  assert.equal(settlePins(r), true);
  assert.equal(r.pins, undefined);
  assert.equal(queueRows('lc', 'team', r).length, build.length, 'pronto, sai da fila');
  removeItem(r.inv, outside);
  assert.equal(r.pins, undefined, 'tirar da mochila não fixa de novo');
});

test('fixar: item já na mochila não fixa, há limite de fixados e item desconhecido é recusado', () => {
  const r = run({ inv: { Sange: 1 } });
  assert.equal(togglePin(r, 'Sange', 10), 'owned');
  assert.equal(togglePin(r, 'Item Falso', 10), 'unknown');
  assert.equal(r.pins, undefined);
  assert.equal(togglePin(r, 'Kaya', 1), 'pinned');
  assert.equal(togglePin(r, 'Yasha', 1), 'full');
  assert.deepEqual(r.pins, ['Kaya']);
  // Item fixado com peça já na mochila: só sai quando o item inteiro estiver lá.
  r.inv = { Kaya: 0 };
  assert.equal(settlePins(r), false);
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

test('dano: sem o herói do jogador no time marcado, nada falta e a dica é do papel dele', () => {
  assert.deepEqual(damageGaps(['lc', 'none', 'none', 'none'], 'hood'), [], 'time sem a Hoodwink não diz nada desta partida');
  const advice = damageAdvice('hood', ['lc', 'none', 'none', 'none']);
  assert.ok(advice, 'a Hoodwink tem dica de dano');
  assert.equal(advice.gap, false);
  const roles = DATA.teams.heroes.hood!.roles;
  assert.equal(advice.role, roles.includes('boss') ? 'boss' : roles.includes('aoe') ? 'aoe' : 'boss', 'o papel de dano do próprio herói');
});

test('dano: o que falta no time manda na dica (chefe antes de área)', () => {
  const tankOnly = Object.keys(DATA.teams.heroes).find((id) => DATA.teams.heroes[id]!.roles.join() === 'tank')!;
  // Só o seu herói (de cura) e um tanque: faltam chefe e área; a dica é de chefe.
  const healer = Object.keys(DATA.teams.heroes).find((id) => DATA.teams.heroes[id]!.roles.join() === 'heal')!;
  const team = [healer, tankOnly, 'none', 'none'];
  assert.deepEqual(damageGaps(team, healer), ['boss', 'aoe']);
  assert.deepEqual(damageAdvice(healer, team), { role: 'boss', text: DATA.tips.damage![healer]!.boss, gap: true });
  // Com dois de área e um matador de chefe, nada de dano falta: volta ao papel do herói.
  const aoe = Object.keys(DATA.teams.heroes).filter((id) => DATA.teams.heroes[id]!.roles.includes('aoe') && !DATA.teams.heroes[id]!.roles.includes('boss'));
  const boss = Object.keys(DATA.teams.heroes).find((id) => DATA.teams.heroes[id]!.roles.join() === 'boss')!;
  const full = [healer, aoe[0]!, aoe[1]!, boss];
  assert.deepEqual(damageGaps(full, healer), []);
  assert.equal(damageAdvice(healer, full)!.gap, false);
  // Falta só área: a dica é de área.
  const noAoe = [boss, tankOnly, healer, 'none'];
  assert.deepEqual(damageGaps(noAoe, boss), ['aoe']);
  assert.equal(damageAdvice(boss, noAoe)!.role, 'aoe');
});

test('dano: a dica entra logo depois da primeira dica do herói, nas duas builds', () => {
  for (const kind of ['team', 'solo'] as const) {
    const tips = evalTips('hood', kind, emptyRun(), ['hood', 'none', 'none', 'none']);
    const at = tips.findIndex((t) => t.damage);
    assert.equal(at, 1, `${kind}: depois da primeira dica`);
    assert.equal(tips.filter((t) => t.damage).length, 1, `${kind}: uma dica de dano só`);
  }
});

test('composição: quem cobre o que falta vem do mais forte para o mais fraco, sem quem já está no time', () => {
  const covers = teamCovers(['lc', 'none', 'none', 'none'], 'boss', 31);
  assert.ok(covers.length >= 3);
  assert.ok(!covers.includes('lc'), 'quem já está no time não aparece');
  for (const id of covers) assert.ok(DATA.teams.heroes[id]!.roles.includes('boss'), `${id} cobre chefe`);
  const strength = covers.map((id) => DATA.teams.heroes[id]!.strength ?? 0);
  assert.deepEqual(strength, [...strength].sort((a, b) => b - a), 'do mais forte para o mais fraco');
  assert.equal(teamCovers([], 'aoe').length, 5, 'até 5 por papel');
});
