import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DATA } from '../../src/shared/data';
import { shopAdvice, shopShift, TIGHT_GOLD, wantedAugments } from '../../src/shared/shop-advice';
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

/** Uma loja com os números lidos: cada item com o "TOTAL" e as peças (`[nome, preço, tem o selo de desconto]`). */
type Part = [name: string, cost: number, sale?: boolean];
const priced = (offers: [name: string, total: number | undefined, parts: Part[]][], deals: [name: string, cost: number][] = []): ShopSight => ({
  offers: offers.map(([name, total, parts]) => ({
    name,
    pieces: parts.map((part) => part[0]),
    ...(total ? { total } : {}),
    ...(parts.length ? { costs: parts.map((part) => part[1]) } : {}),
    ...(parts.some((part) => part[2]) ? { sales: parts.map((part) => Boolean(part[2])) } : {}),
  })),
  deals: deals.map((deal) => deal[0]),
  loose: [],
  ...(deals.length ? { dealCosts: deals.map((deal) => deal[1]) } : {}),
});

// Lojas de verdade, como o app as leu na partida gravada de 17/12/2026 e na captura do guia.
/** Sem maldição: aprimoramento em quatro peças, um Ogre Axe já comprado e um desconto que não barateia. */
const SHOP_AUGMENTS = priced(
  [
    ['Desolator', 4690, [['Mithril Hammer', 1850], ['Mithril Hammer', 2400], ['Orb of Blight', 440, true]]],
    ['Falcon Blade', 1125, [['Blades of Attack', 450], ['Fluffy Hat', 250], ["Sage's Mask", 175]]],
    ["Aghanim's Scepter", 3700, [['Point Booster', 1200], ['Staff of Wizardry', 1500], ['Ogre Axe', 0], ['Blade of Alacrity', 1000]]],
  ],
  [['Solar Crest', 2060]],
);
/** A captura do guia: Claymore com aprimoramento e 20% de desconto, mais barata que a simples. */
const SHOP_GUIDE = priced(
  [
    ['Maelstrom', 2950, [['Mithril Hammer', 1600], ['Gloves of Haste', 450]]],
    ['Perseverance', 1650, [['Ring of Health', 700], ['Void Stone', 950]]],
    ['Crystalys', 1930, [['Claymore', 1280, true], ['Blades of Attack', 450]]],
  ],
  [["Aghanim's Shard", 1120]],
);
/** Loja 5% mais cara (maldição). */
const SHOP_MARKUP = priced([
  ["Aghanim's Scepter", 4935, [['Point Booster', 1260], ['Staff of Wizardry', 1050], ['Ogre Axe', 1050], ['Blade of Alacrity', 1575]]],
  ['Swift Blink', 7215, [['Blink Dagger', 1913, true], ['Eaglesong', 3465]]],
  ['Broom Handle', 1470, [['Ring of Protection', 184], ['Quelling Blade', 945]]],
]);
/** Loja 2% mais cara. */
const SHOP_SMALL_MARKUP = priced(
  [
    ['Dragon Lance', 2045, [['Blade of Alacrity', 1025, true], ['Belt of Strength', 459]]],
    ['Crystalys', 1581, [['Claymore', 1377], ['Blades of Attack', 0]]],
    ['Wraith Band', 1025, [['Circlet', 158], ['Slippers of Agility', 653]]],
  ],
  [["Aghanim's Shard", 1148]],
);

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
  assert.deepEqual(a.pieces, { goal: 'Treads of Ermacor', names: ['Gloves of Haste'], costs: [0] });
  // Com o preço lido na loja, ele vai junto.
  const read = shopAdvice(priced([['Maelstrom', 2950, [['Mithril Hammer', 1600], ['Gloves of Haste', 450]]]]), 'kez', 'team', run({ gold: 500 }));
  assert.deepEqual(read.pieces, { goal: 'Treads of Ermacor', names: ['Gloves of Haste'], costs: [450] });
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

test('a maldição que encarece a loja inteira sai da conta dos preços lidos', () => {
  assert.equal(shopShift(SHOP_AUGMENTS), 0);
  assert.equal(shopShift(SHOP_GUIDE), 0);
  assert.equal(shopShift(SHOP_MARKUP), 5);
  assert.equal(shopShift(SHOP_SMALL_MARKUP), 2);
  assert.equal(shopShift(sight(['Crystalys'])), 0, 'sem preço lido, nada a supor');
});

test('o preço é o que a loja escreve: com aprimoramento embutido, a tabela mandava comprar o que o ouro não paga', () => {
  assert.equal(cost('Desolator'), 3500);
  const pinned = run({ gold: 4000, pins: ['Desolator'] });
  // Pela tabela (a loja sem os números), 4.000 pagavam o Desolator de 3.500.
  const table = shopAdvice(sight(['Desolator', 'Falcon Blade', "Aghanim's Scepter"], ['Solar Crest']), 'kez', 'team', pinned);
  assert.equal(table.verdict, 'buy');
  assert.equal(table.pick?.read, false);
  // A loja cobra 4.690: três aprimoramentos (250 + 800 + 250) e 110 de desconto no Orb of Blight.
  const a = shopAdvice(SHOP_AUGMENTS, 'kez', 'team', pinned);
  assert.equal(a.verdict, 'save');
  assert.equal(a.tight, false);
  const { name, missing, read, affordable, extra, cut, saving, off } = a.pick!;
  assert.deepEqual({ name, missing, read, affordable, extra, cut, saving, off }, {
    name: 'Desolator', missing: 4690, read: true, affordable: false, extra: 1300, cut: 110, saving: undefined, off: undefined,
  });
  // O Orb of Blight com "-20%" custa 440, mais que o simples (300): o desconto aparece no item, mas não vira compra à parte.
  assert.deepEqual(a.lines.map((l) => l.name), ['Desolator', 'Falcon Blade', "Aghanim's Scepter", 'Solar Crest']);
  // O Aghanim's Scepter já teve uma peça comprada: o total da loja (3.700) fica abaixo da tabela (4.200) e leva 500 de aprimoramento.
  const scepter = a.lines[2]!;
  assert.deepEqual([scepter.missing, scepter.read, scepter.extra, scepter.cut], [3700, true, 500, undefined]);
  // A oferta por tempo limitado: 20% a menos que a tabela.
  const crest = a.lines[3]!;
  assert.deepEqual([crest.deal, crest.missing, crest.read, crest.off, crest.saving, crest.use], [true, 2060, true, 20, 515, 'none']);
});

test('peça da build com desconto de verdade fura a fila quando o ouro paga; se paga o item inteiro, vale o item', () => {
  // Claymore: (1.350 + 250 de aprimoramento) com 20% de desconto = 1.280, 70 abaixo da simples.
  const short = shopAdvice(SHOP_GUIDE, 'kez', 'team', run({ gold: 967 }));
  assert.equal(short.verdict, 'save');
  assert.deepEqual([short.pick?.name, short.pick?.missing, short.pick?.read, short.pick?.extra, short.pick?.cut], ['Crystalys', 1930, true, 250, 320]);
  assert.deepEqual(
    short.lines.map((l) => [l.name, l.column ?? '', l.use, l.off ?? 0, l.saving ?? 0]),
    [
      ['Maelstrom', '', 'none', 0, 0],
      ['Perseverance', '', 'none', 0, 0],
      ['Crystalys', '', 'part', 0, 0],
      ['Claymore', 'Crystalys', 'part', 20, 70],
      ["Aghanim's Shard", '', 'none', 20, 280],
    ],
  );
  const piece = shopAdvice(SHOP_GUIDE, 'kez', 'team', run({ gold: 1500 }));
  assert.equal(piece.verdict, 'buy');
  assert.deepEqual([piece.pick?.name, piece.pick?.column, piece.pick?.missing, piece.pick?.goal, piece.pick?.extra], ['Claymore', 'Crystalys', 1280, 'Daedalus', 250]);
  assert.equal(piece.also, undefined);
  const whole = shopAdvice(SHOP_GUIDE, 'kez', 'team', run({ gold: 1930 }));
  assert.equal(whole.verdict, 'buy');
  assert.deepEqual([whole.pick?.name, whole.pick?.column, whole.pick?.missing], ['Crystalys', undefined, 1930]);
  assert.equal(whole.tight, false, 'o preço foi lido: não há o que conferir');
});

test('a oferta com desconto de um item da build passa à frente do que a fila pedia, e diz se o ouro dá para os dois', () => {
  assert.equal(cost('Satanic'), 5050);
  const shop = priced([['Crystalys', 2000, [['Claymore', 1350], ['Blades of Attack', 450]]]], [['Satanic', 4040]]);
  // Crystalys (peça do 2º da fila) vem antes de Satanic (4º), mas Satanic está 1.010 mais barato.
  const a = shopAdvice(shop, 'kez', 'team', run({ gold: 4100 }));
  assert.equal(a.verdict, 'buy');
  assert.deepEqual([a.pick?.name, a.pick?.deal, a.pick?.off, a.pick?.saving, a.pick?.rank], ['Satanic', true, 20, 1010, 3]);
  assert.equal(a.also, undefined, 'não sobra ouro para Crystalys');
  const both = shopAdvice(shop, 'kez', 'team', run({ gold: 6040 }));
  assert.equal(both.pick?.name, 'Satanic');
  assert.equal(both.also?.name, 'Crystalys');
  // Sem ouro para a oferta, vale a fila.
  const poor = shopAdvice(shop, 'kez', 'team', run({ gold: 3000 }));
  assert.deepEqual([poor.verdict, poor.pick?.name], ['buy', 'Crystalys']);
  // Oferta de item que a build não usa é só informação.
  const other = shopAdvice(priced([['Crystalys', 2000, []]], [['Solar Crest', 2060]]), 'kez', 'team', run({ gold: 9000 }));
  assert.equal(other.pick?.name, 'Crystalys');
});

test('loja mais cara pela maldição: o desconto e o aprimoramento saem da conta certa', () => {
  // 5%: Blink Dagger 2.250 x 0,85 = 1.913; a simples custaria 2.363 nesta loja.
  const a = shopAdvice(SHOP_MARKUP, 'kez', 'team', run({ gold: 2000, pins: ['Swift Blink'] }));
  assert.equal(a.verdict, 'buy');
  assert.deepEqual([a.pick?.name, a.pick?.column, a.pick?.missing, a.pick?.off, a.pick?.saving], ['Blink Dagger', 'Swift Blink', 1913, 20, 450]);
  const blink = a.lines.find((l) => l.name === 'Swift Blink')!;
  assert.deepEqual([blink.missing, blink.extra, blink.cut], [7215, 500, 450]);
  // Broom Handle: Quelling Blade de 100 com um aprimoramento de 800.
  assert.equal(a.lines.find((l) => l.name === 'Broom Handle')!.extra, 800);
  // 2%: a Blade of Alacrity com aprimoramento e desconto (1.025) sai mais cara que a simples (1.020): não fura a fila.
  const b = shopAdvice(SHOP_SMALL_MARKUP, 'kez', 'team', run({ gold: 1100, pins: ['Dragon Lance'] }));
  assert.deepEqual([b.verdict, b.pick?.name, b.pick?.missing, b.pick?.extra, b.pick?.cut], ['save', 'Dragon Lance', 2045, 250, 250]);
  assert.ok(!b.lines.some((l) => l.column));
  const shard = b.lines.find((l) => l.name === "Aghanim's Shard")!;
  assert.deepEqual([shard.missing, shard.off, shard.saving], [1148, 20, 280]);
});

test('número que nenhuma loja cobraria vale como não lido; a coluna de um item só usa o preço do cartão', () => {
  // "19.300" pela Crystalys de 2.000: fica o preço de tabela, e a linha diz que não foi lido.
  const wrong = shopAdvice(priced([['Crystalys', 19300, [['Claymore', 13500], ['Blades of Attack', 450]]]]), 'kez', 'team', run({ gold: 0 }));
  assert.deepEqual([wrong.pick?.missing, wrong.pick?.read], [cost('Crystalys'), false]);
  // Um total menor que a soma das peças lidas (um algarismo perdido: "930" por 1.930) também não vale.
  const cut = shopAdvice(priced([['Crystalys', 930, [['Claymore', 1280, true], ['Blades of Attack', 450]]]]), 'kez', 'team', run({ gold: 1000 }));
  const head = cut.lines[0]!;
  assert.deepEqual([head.name, head.missing, head.read, head.affordable], ['Crystalys', cost('Crystalys'), false, false]);
  // Item sem peças: não há "TOTAL", o preço está no cartão dele.
  const single = shopAdvice(priced([['Blade of Alacrity', undefined, [['Blade of Alacrity', 1250]]]]), 'kez', 'team', run({ gold: 2000, pins: ['Yasha'] }));
  assert.deepEqual([single.pick?.name, single.pick?.missing, single.pick?.read, single.pick?.extra, single.pick?.goal], ['Blade of Alacrity', 1250, true, 250, 'Yasha']);
  assert.equal(single.lines.length, 1);
  // Sem o cartão lido, a tabela.
  const blind = shopAdvice(priced([['Blade of Alacrity', undefined, []]]), 'kez', 'team', run({ gold: 2000, pins: ['Yasha'] }));
  assert.deepEqual([blind.pick?.missing, blind.pick?.read], [1000, false]);
  // Oferta por tempo limitado sem o preço lido: a tabela com os 20% de sempre, marcada como não lida.
  const deal = shopAdvice(sight(['Maelstrom'], ['Satanic']), 'kez', 'team', run({ gold: 0 })).lines[1]!;
  assert.deepEqual([deal.missing, deal.read, deal.off, deal.saving], [4040, false, 20, 1010]);
});

test('as habilidades que a dica de aprimoramentos cita: achadas pelo nome do jogo, em toda build de todo herói', () => {
  // "Fervor sempre": só o Fervor, e não as outras cinco habilidades do Troll.
  assert.deepEqual(wantedAugments('troll', 'solo'), ['troll_warlord_fervor']);
  assert.deepEqual(wantedAugments('troll', 'team'), ['troll_warlord_fervor']);
  assert.deepEqual(wantedAugments('void', 'solo'), ['void_spirit_intrinsic_edge_dc', 'void_spirit_astral_step']);
  // A build "Forte sozinho" tem a dica dela quando muda: a Dazzle sozinha quer três habilidades; a do time, uma.
  assert.deepEqual(wantedAugments('dazzle', 'team'), ['dazzle_shadow_wave_dc']);
  assert.equal(wantedAugments('dazzle', 'solo').length, 3);
  // O nome entre parênteses fica de fora da procura, e um nome não é achado dentro de outro.
  for (const hero of DATA.heroes.order) {
    for (const kind of ['solo', 'team'] as const) {
      const wanted = wantedAugments(hero, kind);
      assert.ok(wanted.length >= 1, `${hero} (${kind}): a dica não cita nenhuma habilidade do herói`);
      assert.ok(wanted.length < (DATA.augments.heroes[hero] ?? []).length, `${hero} (${kind}): a dica cita todas as habilidades`);
      for (const ability of wanted) assert.ok(DATA.augments.heroes[hero]!.includes(ability), `${hero}: ${ability}`);
    }
  }
  assert.deepEqual(wantedAugments('ninguem', 'solo'), []);
});

/** As duas lojas da partida gravada (Troll Warlord), como o leitor as vê com os desenhos das habilidades. */
const SEEN_AUGMENTS: ShopSight = {
  ...SHOP_AUGMENTS,
  offers: [
    { ...SHOP_AUGMENTS.offers[0]!, rarities: [1, 3, 1], augments: ['troll_warlord_battle_trance', '', 'troll_warlord_berserkers_rage'], curses: [true, true, false] },
    SHOP_AUGMENTS.offers[1]!,
    // O Ogre Axe (sem preço: já é do jogador) aparece na loja com a caixa apagada do aprimoramento que ele trouxe.
    { ...SHOP_AUGMENTS.offers[2]!, rarities: [0, 2, 1, 0], augments: ['', 'troll_warlord_fervor', 'troll_warlord_fervor', ''], curses: [false, true, true, false] },
  ],
  shelfRarities: [1],
  shelfAugments: ['troll_warlord_switch_stance'],
  shelfCurses: [false],
  shelfCosts: [500],
};
const SEEN_MARKUP: ShopSight = {
  ...SHOP_MARKUP,
  offers: [
    { ...SHOP_MARKUP.offers[0]!, rarities: [0, 0, 0, 2], augments: ['', '', '', 'troll_warlord_berserkers_rage'], curses: [false, false, false, false] },
    { ...SHOP_MARKUP.offers[1]!, rarities: [9, 2], augments: ['', 'troll_warlord_battle_trance'], curses: [true, false] },
    { ...SHOP_MARKUP.offers[2]!, rarities: [9, 3], augments: ['', 'troll_warlord_battle_trance'], curses: [true, false] },
  ],
  shelfRarities: [2],
  shelfAugments: ['troll_warlord_fervor'],
  shelfCurses: [true],
  shelfCosts: [0],
};

test('os aprimoramentos à venda vão numa lista à parte: habilidade, raridade, maldição, onde vem e se a dica pede', () => {
  const a = shopAdvice(SEEN_AUGMENTS, 'troll', 'solo', run({ gold: 2500 }));
  assert.deepEqual(a.augments, [
    { ability: 'troll_warlord_battle_trance', rarity: 1, curse: true, piece: 'Mithril Hammer', cost: 1850, wanted: false },
    // Habilidade não reconhecida (aprimoramento de lembrança): fica na lista, sem nome.
    { ability: '', rarity: 3, curse: true, piece: 'Mithril Hammer', cost: 2400, wanted: false },
    { ability: 'troll_warlord_berserkers_rage', rarity: 1, curse: false, piece: 'Orb of Blight', cost: 440, wanted: false },
    // A dica do Troll pede o Fervor. O do Ogre Axe, que o jogador já tem, não está à venda: fica de fora.
    { ability: 'troll_warlord_fervor', rarity: 2, curse: true, piece: 'Staff of Wizardry', cost: 1500, wanted: true },
    // O avulso da vitrine, com o preço escrito embaixo.
    { ability: 'troll_warlord_switch_stance', rarity: 1, curse: false, cost: 500, wanted: false },
  ]);
  assert.deepEqual(a.cursed, []);
  // Na lista dos itens, quantas peças à venda de cada coluna vêm com maldição (a do Ogre Axe não conta).
  assert.deepEqual(a.lines.map((l) => [l.name, l.curse]), [['Desolator', 2], ['Falcon Blade', undefined], ["Aghanim's Scepter", 1], ['Solar Crest', undefined]]);

  const b = shopAdvice(SEEN_MARKUP, 'troll', 'solo', run({ gold: 2500 }));
  // As caixas só de maldição ("Eldritch") não são aprimoramento: vão em `cursed`.
  assert.deepEqual(b.cursed, ['Blink Dagger', 'Ring of Protection']);
  assert.deepEqual(b.augments.map((x) => [x.piece ?? 'vitrine', x.ability, x.rarity, x.curse, x.cost, x.wanted]), [
    ['Blade of Alacrity', 'troll_warlord_berserkers_rage', 2, false, 1575, false],
    ['Eaglesong', 'troll_warlord_battle_trance', 2, false, 3465, false],
    ['Quelling Blade', 'troll_warlord_battle_trance', 3, false, 945, false],
    // O preço da vitrine não foi lido (0): o aprimoramento aparece mesmo assim.
    ['vitrine', 'troll_warlord_fervor', 2, true, 0, true],
  ]);
  // A peça com desconto que fura a fila leva a marca da maldição dela.
  const dagger = b.lines.find((l) => l.name === 'Blink Dagger');
  if (dagger) assert.equal(dagger.curse, 1);
  assert.equal(b.lines.find((l) => l.name === 'Swift Blink')!.curse, 1);
});

test('os aprimoramentos não mudam o veredito, e a loja sem aprimoramento vem com as listas vazias', () => {
  for (const gold of [0, 500, 1200, 2500, 6000]) {
    for (const hero of ['troll', 'kez', 'void']) {
      for (const [plain, seen] of [[SHOP_AUGMENTS, SEEN_AUGMENTS], [SHOP_MARKUP, SEEN_MARKUP]] as const) {
        const before = shopAdvice(plain, hero, 'solo', run({ gold }));
        const after = shopAdvice(seen, hero, 'solo', run({ gold }));
        assert.deepEqual([after.verdict, after.pick?.name, after.pick?.missing, after.also?.name, after.tight], [before.verdict, before.pick?.name, before.pick?.missing, before.also?.name, before.tight], `${hero} com ${gold}`);
        assert.deepEqual([before.augments, before.cursed], [[], []]);
      }
    }
  }
  // Com outro herói no painel, nenhuma habilidade do Troll é "pedida".
  assert.ok(shopAdvice(SEEN_AUGMENTS, 'kez', 'solo', run()).augments.every((x) => !x.wanted));
});
