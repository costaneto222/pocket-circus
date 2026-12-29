import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DATA } from '../../src/shared/data';
import { shopAdvice, TIGHT_GOLD } from '../../src/shared/shop-advice';
import type { ShopSight } from '../../src/shared/shop-vision';
import { emptyRun } from '../../src/shared/state';
import type { HeroRun } from '../../src/shared/types';

const run = (over: Partial<HeroRun> = {}): HeroRun => ({ ...emptyRun(), ...over });
const sight = (offers: string[], deals: string[] = [], pieces: Record<string, string[]> = {}): ShopSight => ({
  offers: offers.map((name) => ({ name, pieces: pieces[name] ?? [] })),
  deals,
  loose: [],
});
const cost = (name: string): number => DATA.recipes[name]!.cost;

// A build do Kez (as duas são iguais): Treads of Ermacor, Daedalus, Trident, Satanic...
const KEZ = DATA.heroes.heroes.kez!.items.map((i) => i.name);

test('os dados que estes testes usam continuam como eram', () => {
  assert.deepEqual(KEZ.slice(0, 3), ['Treads of Ermacor', 'Daedalus', 'Trident']);
  assert.ok(DATA.recipes.Daedalus!.components!.includes('Crystalys'));
  assert.ok(DATA.recipes.Trident!.components!.includes('Sange'));
  assert.equal(DATA.recipes.Maelstrom, undefined, 'Maelstrom não é de nenhuma build: vem de data/shop.json');
});

test('a loja da captura do guia (Maelstrom, Perseverança, Crystalys; oferta: Fragmento de Aghanim) com 967 de ouro: guardar para Crystalys', () => {
  const a = shopAdvice(sight(['Maelstrom', 'Perseverance', 'Crystalys'], ["Aghanim's Shard"]), 'kez', 'team', run({ gold: 967 }));
  assert.equal(a.verdict, 'save');
  assert.equal(a.pick?.name, 'Crystalys');
  assert.deepEqual(
    a.lines.map((l) => [l.name, l.use, l.deal]),
    [
      ['Maelstrom', 'none', false],
      ['Perseverance', 'none', false],
      ['Crystalys', 'part', false],
      ["Aghanim's Shard", 'none', true],
    ],
  );
  const crit = a.lines[2]!;
  assert.equal(crit.goal, 'Daedalus');
  assert.equal(crit.rank, 1, 'Daedalus é o segundo da fila');
  assert.equal(crit.missing, cost('Crystalys'));
  assert.equal(crit.affordable, false);
  assert.equal(a.tight, false);
});

test('com ouro que paga o item inteiro, manda comprar; se passa por pouco, avisa', () => {
  const offers = sight(['Maelstrom', 'Perseverance', 'Crystalys']);
  const plenty = shopAdvice(offers, 'kez', 'team', run({ gold: cost('Crystalys') + TIGHT_GOLD }));
  assert.equal(plenty.verdict, 'buy');
  assert.equal(plenty.pick?.name, 'Crystalys');
  assert.equal(plenty.tight, false);
  const barely = shopAdvice(offers, 'kez', 'team', run({ gold: cost('Crystalys') + TIGHT_GOLD - 1 }));
  assert.equal(barely.verdict, 'buy');
  assert.equal(barely.tight, true);
  // As peças que já estão na mochila descontam do que falta.
  const half = shopAdvice(offers, 'kez', 'team', run({ gold: 700, inv: { Claymore: 1 } }));
  assert.equal(half.pick?.missing, cost('Crystalys') - cost('Claymore'));
  assert.equal(half.verdict, 'buy');
});

test('nada da build na loja: pular', () => {
  const a = shopAdvice(sight(['Maelstrom', 'Perseverance'], ["Aghanim's Shard"]), 'kez', 'team', run({ gold: 9000 }));
  assert.equal(a.verdict, 'skip');
  assert.equal(a.pick, undefined);
  assert.ok(a.lines.every((l) => l.use === 'none'));
});

test('vale a ordem da fila; entre dois que servem ao mesmo item, o item da fila vem antes da peça', () => {
  // Sange serve ao Trident (3º), Crystalys ao Daedalus (2º): Crystalys ganha.
  const a = shopAdvice(sight(['Sange', 'Crystalys']), 'kez', 'team', run({ gold: 9000 }));
  assert.equal(a.pick?.name, 'Crystalys');
  // O próprio Daedalus e a peça dele: o item inteiro.
  const b = shopAdvice(sight(['Crystalys', 'Daedalus']), 'kez', 'team', run({ gold: 9000 }));
  assert.equal(b.pick?.name, 'Daedalus');
  assert.equal(b.pick?.use, 'target');
  // O mais à frente não cabe no ouro, mas outro da build cabe: compra o que cabe.
  const c = shopAdvice(sight(['Daedalus', 'Sange']), 'kez', 'team', run({ gold: cost('Sange') + TIGHT_GOLD }));
  assert.equal(c.verdict, 'buy');
  assert.equal(c.pick?.name, 'Sange');
  // Nenhum cabe: guarda para o mais à frente.
  const d = shopAdvice(sight(['Daedalus', 'Sange']), 'kez', 'team', run({ gold: 100 }));
  assert.equal(d.verdict, 'save');
  assert.equal(d.pick?.name, 'Daedalus');
});

test('item fixado passa à frente da build', () => {
  const a = shopAdvice(sight(['Sange', 'Crystalys']), 'kez', 'team', run({ gold: 9000, pins: ['Trident'] }));
  assert.equal(a.pick?.name, 'Sange');
  assert.equal(a.pick?.rank, 0);
});

test('o que já está pronto ou já está na mochila não é para comprar de novo', () => {
  const a = shopAdvice(sight(['Crystalys']), 'kez', 'team', run({ gold: 9000, inv: { Crystalys: 1 } }));
  assert.equal(a.verdict, 'skip');
  assert.equal(a.lines[0]!.use, 'have');
  const b = shopAdvice(sight(['Daedalus']), 'kez', 'team', run({ gold: 9000, inv: { Daedalus: 1 } }));
  assert.equal(b.verdict, 'skip');
  assert.equal(b.lines[0]!.use, 'have');
});

test('a oferta por tempo limitado conta como item oferecido, e item repetido aparece uma vez', () => {
  const a = shopAdvice(sight(['Maelstrom', 'Crystalys'], ['Crystalys', 'Sange']), 'kez', 'team', run({ gold: 0 }));
  assert.deepEqual(a.lines.map((l) => l.name), ['Maelstrom', 'Crystalys', 'Sange']);
  assert.equal(a.lines[2]!.deal, true);
});

test('peças do item da vez à venda em colunas de outros itens', () => {
  // O da vez do Kez é Treads of Ermacor; a loja oferece Maelstrom, que traz Luvas da Rapidez entre as peças.
  const treads = DATA.recipes['Power Treads']!.components!;
  assert.ok(treads.includes('Gloves of Haste'));
  const offers = sight(['Maelstrom'], [], { Maelstrom: ['Mithril Hammer', 'Gloves of Haste'] });
  const a = shopAdvice(offers, 'kez', 'team', run({ gold: 500 }));
  assert.equal(a.verdict, 'skip');
  assert.deepEqual(a.pieces, { goal: 'Treads of Ermacor', names: ['Gloves of Haste'] });
  // Com a peça já na mochila, ela não aparece mais.
  const b = shopAdvice(offers, 'kez', 'team', run({ gold: 500, inv: { 'Gloves of Haste': 1 } }));
  assert.deepEqual(b.pieces.names, []);
  // Se a loja oferece algo que serve ao item da vez, a linha dele já diz: sem a lista de peças.
  const c = shopAdvice(sight(['Power Treads'], [], { 'Power Treads': treads }), 'kez', 'team', run({ gold: 500 }));
  assert.deepEqual(c.pieces.names, []);
});

test('herói sem dados ou run vazia não quebra', () => {
  const a = shopAdvice(sight(['Crystalys']), 'ninguém', 'team', run());
  assert.equal(a.verdict, 'skip');
  assert.equal(a.pieces.goal, '');
});
