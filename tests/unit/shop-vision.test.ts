import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { DATA, itemIconFile } from '../../src/shared/data';
import { coversShop, findIcons, readAugment, readNumber, readPrices, readShop, readStage, resample, SCREEN_HEIGHT, seeShop, shopScale } from '../../src/shared/shop-vision';
import type { AbilityArt, Bitmap, IconBitmap, SeenIcon } from '../../src/shared/shop-vision';
import { readPng } from './png';

const root = process.cwd();

/** Os desenhos que o app carrega: os itens das builds e os que só a loja vende. */
const names = [...Object.keys(DATA.icons.items), ...Object.keys(DATA.shop.items)];
const icons: IconBitmap[] = names.map((name) => ({ name, ...readPng(join(root, 'assets', 'items', `${itemIconFile(name)}.png`)) }));
const iconOf = (name: string): IconBitmap => icons.find((i) => i.name === name)!;

/** Os desenhos das habilidades que recebem aprimoramento: as de um herói e, para não confundir, as de todos. */
const allAbilities: IconBitmap[] = Object.keys(DATA.augments.abilities).map((name) => ({ name, ...readPng(join(root, 'assets', 'abilities', `${name}.png`)) }));
const abilitiesOf = (hero: string): AbilityArt => ({
  hero: (DATA.augments.heroes[hero] ?? []).map((name) => allAbilities.find((a) => a.name === name)!),
  all: allAbilities,
});

/** Uma tela lisa (o fundo escuro da loja), com 4 bytes por ponto. */
function blank(width: number, height: number): Bitmap {
  const data = new Uint8Array(width * height * 4);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = 38;
    data[i + 1] = 30;
    data[i + 2] = 40;
    data[i + 3] = 255;
  }
  return { width, height, data };
}

/** Cola `src` em `frame`, com o canto em (x, y). */
function paste(frame: Bitmap, src: Bitmap, x: number, y: number): void {
  for (let row = 0; row < src.height; row++) {
    const from = row * src.width * 4;
    frame.data.set(src.data.subarray(from, from + src.width * 4), ((y + row) * frame.width + x) * 4);
  }
}

/** Desenha um ícone na tela como a loja desenha: `size` do tamanho do arquivo, na escala da tela. */
function draw(frame: Bitmap, name: string, size: number, x: number, y: number): void {
  const scale = frame.height / 1080;
  const width = Math.round(88 * size * scale);
  const height = Math.round(64 * size * scale);
  const rgb = resample(iconOf(name), width, height);
  const data = new Uint8Array(width * height * 4).fill(255);
  for (let i = 0; i < width * height; i++) for (let c = 0; c < 3; c++) data[i * 4 + c] = Math.round(rgb[i * 3 + c]!);
  paste(frame, { width, height, data }, Math.round(x * scale), Math.round(y * scale));
}

/**
 * A captura do guia do projeto (site/src/assets/guide/game-shop.jpg, 1600x900), só o miolo da loja, sem nomes de
 * jogadores: Maelstrom, Perseverança e Crystalys com as peças, e o Fragmento de Aghanim na oferta por tempo
 * limitado. O recorte começa no ponto (258, 100) da tela.
 */
function guideShop(): Bitmap {
  const frame = blank(1600, 900);
  paste(frame, readPng(join(root, 'tests', 'fixtures', 'shop-1600x900.png')), 258, 100);
  return frame;
}

/**
 * Dois quadros de uma partida gravada em 1920x1080, só o miolo da loja (sem nomes de jogadores); o recorte começa
 * no ponto (360, 100) da tela. `augments`: peças com aprimoramento embutido (preço maior), uma com desconto, uma
 * já comprada e o balão do jogo aberto sobre um item. `markup`: preços com o acréscimo de "custo dos itens da
 * loja" (números quebrados), setas de preço que subiu e que desceu.
 */
function recordedShop(which: 'augments' | 'markup'): Bitmap {
  const frame = blank(1920, 1080);
  paste(frame, readPng(join(root, 'tests', 'fixtures', `shop-1920x1080-${which}.png`)), 360, 100);
  return frame;
}

/** A mesma imagem em outro tamanho de tela. */
function resized(src: Bitmap, height: number): Bitmap {
  const width = Math.round((src.width * height) / src.height);
  const rgb = resample(src, width, height);
  const data = new Uint8Array(width * height * 4).fill(255);
  for (let i = 0; i < width * height; i++) for (let c = 0; c < 3; c++) data[i * 4 + c] = Math.round(rgb[i * 3 + c]!);
  return { width, height, data };
}

/** A mesma imagem com azul e vermelho trocados de lugar: a ordem em que o Electron entrega os pontos no Windows. */
function blueFirst<T extends Bitmap>(src: T): T {
  const data = new Uint8Array(src.data);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = src.data[i + 2]!;
    data[i + 2] = src.data[i]!;
  }
  return { ...src, data };
}

test('todo desenho que o app carrega existe e tem o tamanho de um ícone de item', () => {
  assert.ok(icons.length > 200, `desenhos: ${icons.length}`);
  for (const icon of icons) {
    assert.ok(icon.width >= 80 && icon.width <= 96 && icon.height >= 58 && icon.height <= 70, `${icon.name}: ${icon.width}x${icon.height}`);
  }
});

test('lê a loja de uma captura real: os três itens, as peças de cada um e a oferta', async () => {
  const sight = await seeShop(guideShop(), icons);
  assert.deepEqual(namesOf(sight), {
    offers: [
      { name: 'Maelstrom', pieces: ['Mithril Hammer', 'Gloves of Haste'] },
      { name: 'Perseverance', pieces: ['Ring of Health', 'Void Stone'] },
      { name: 'Crystalys', pieces: ['Claymore', 'Blades of Attack'] },
    ],
    deals: ["Aghanim's Shard"],
    loose: [],
  });
  // Os números desta captura (JPEG de 1600x900, algarismos de 9 pontos): os que a leitura dá estão certos, e o que
  // ela não lê com segurança fica em branco. O Void Stone traz um aprimoramento (950 em vez de 700) e o Claymore,
  // aprimoramento e desconto (1.280 em vez de 1.350).
  const truth = { totals: [2950, 1650, 1930], costs: [[1600, 450], [700, 950], [1280, 450]], deals: [1120] };
  let read = 0;
  sight!.offers.forEach((offer, i) => {
    if (offer.total !== undefined) assert.equal(offer.total, truth.totals[i], `total de ${offer.name}`);
    read += offer.total ? 1 : 0;
    (offer.costs ?? []).forEach((cost, k) => {
      if (cost) assert.equal(cost, truth.costs[i]![k], `${offer.pieces[k]} de ${offer.name}`);
      read += cost ? 1 : 0;
    });
  });
  assert.deepEqual(sight!.dealCosts, truth.deals);
  assert.ok(read >= 5, `números lidos: ${read}`);
  // O selo verde "-20% OFF" no canto do cartão: só o Claymore tem (a oferta por tempo limitado tem sempre).
  assert.deepEqual(sight!.offers.map((offer) => offer.sales), [undefined, undefined, [true, false]]);
});

/** Só os nomes de uma leitura, sem os números. */
function namesOf(sight: Awaited<ReturnType<typeof seeShop>>): unknown {
  return sight && { offers: sight.offers.map((o) => ({ name: o.name, pieces: o.pieces })), deals: sight.deals, loose: sight.loose };
}

test('lê os preços de verdade numa tela de 1080: aprimoramento embutido, desconto, peça comprada e o balão do jogo', async () => {
  const sight = await seeShop(recordedShop('augments'), icons);
  assert.deepEqual(sight, {
    offers: [
      // Dois Mithril Hammer de 1.600 com aprimoramento (+250 e +800) e o Orb of Blight de 300 com aprimoramento
      // e 20% de desconto: (300 + 250) x 0,8 = 440. O "TOTAL" é a soma.
      // O selo de desconto do Orb of Blight está meio coberto pelo balão do jogo, e mesmo assim é visto.
      // As caixas embaixo das peças: comum com maldição, raro com maldição e comum (1, 3, 1). Sem os desenhos das
      // habilidades, a leitura não diz de qual habilidade é cada um.
      {
        name: 'Desolator',
        pieces: ['Mithril Hammer', 'Mithril Hammer', 'Orb of Blight'],
        total: 4690,
        costs: [1850, 2400, 440],
        sales: [false, false, true],
        rarities: [1, 3, 1],
        augments: ['', '', ''],
        curses: [true, true, false],
      },
      { name: 'Falcon Blade', pieces: ['Blades of Attack', 'Fluffy Hat', "Sage's Mask"], total: 1125, costs: [450, 250, 175] },
      // O Ogre Axe já é do jogador ("OWNED", sem preço): o "TOTAL" já desconta ele. O Staff of Wizardry traz um
      // aprimoramento incomum com maldição.
      {
        name: "Aghanim's Scepter",
        pieces: ['Point Booster', 'Staff of Wizardry', 'Ogre Axe', 'Blade of Alacrity'],
        total: 3700,
        costs: [1200, 1500, 0, 1000],
        rarities: [0, 2, 0, 0],
        augments: ['', '', '', ''],
        curses: [false, true, false, false],
      },
    ],
    deals: ['Solar Crest'],
    // O ícone do balão que o jogo abriu sobre o Ogre Axe: não é oferta.
    loose: ['Ogre Axe'],
    dealCosts: [2060],
    // A vitrine do alto, à direita: um aprimoramento comum, sem maldição, a 500.
    shelfRarities: [1],
    shelfAugments: [''],
    shelfCurses: [false],
    shelfCosts: [500],
  });
});

test('lê preços quebrados (acréscimo de custo da loja) e não confunde a seta do preço que subiu com um algarismo', async () => {
  const sight = await seeShop(recordedShop('markup'), icons);
  assert.deepEqual(
    sight?.offers.map((o) => ({ name: o.name, pieces: o.pieces, total: o.total, costs: o.costs, ...(o.sales ? { sales: o.sales } : {}) })),
    [
      { name: "Aghanim's Scepter", pieces: ['Point Booster', 'Staff of Wizardry', 'Ogre Axe', 'Blade of Alacrity'], total: 4935, costs: [1260, 1050, 1050, 1575] },
      // 1.913 com a seta verde de desconto; 3.465 com a seta vermelha de "subiu" encostada no número.
      { name: 'Swift Blink', pieces: ['Blink Dagger', 'Eaglesong'], total: 7215, costs: [1913, 3465], sales: [true, false] },
      { name: 'Broom Handle', pieces: ['Ring of Protection', 'Quelling Blade'], total: 1470, costs: [184, 945] },
    ],
  );
});

test('os números saem iguais quando a foto vem com azul e vermelho trocados (a ordem do Electron)', async () => {
  const sight = await seeShop(blueFirst(recordedShop('augments')), icons.map(blueFirst));
  assert.deepEqual(sight?.offers.map((o) => o.total), [4690, 1125, 3700]);
  assert.deepEqual(sight?.offers[0]?.costs, [1850, 2400, 440]);
  assert.deepEqual(sight?.dealCosts, [2060]);
  // O selo de desconto é verde: não depende da ordem das outras duas cores.
  assert.deepEqual(sight?.offers.map((o) => o.sales), [[false, false, true], undefined, undefined]);
});

test('em outros tamanhos de tela, o número lido está certo ou fica em branco: nunca sai um preço errado', async () => {
  const truth = { totals: [4690, 1125, 3700], costs: [[1850, 2400, 440], [450, 250, 175], [1200, 1500, 0, 1000]] };
  for (const height of [720, 768, 900, 1200, 1440, 2160]) {
    const sight = await seeShop(resized(recordedShop('augments'), height), icons);
    assert.deepEqual(sight?.offers.map((o) => o.name), ['Desolator', 'Falcon Blade', "Aghanim's Scepter"], `itens em ${height}`);
    let read = 0;
    sight!.offers.forEach((offer, i) => {
      if (offer.total !== undefined) assert.equal(offer.total, truth.totals[i], `total de ${offer.name} em ${height}`);
      read += offer.total ? 1 : 0;
      (offer.costs ?? []).forEach((cost, k) => {
        if (cost) assert.equal(cost, truth.costs[i]![k], `${offer.pieces[k]} de ${offer.name} em ${height}`);
        read += cost ? 1 : 0;
      });
    });
    // De 900 para cima quase tudo é lido; nas telas pequenas, os totais (a letra é maior).
    assert.ok(read >= (height >= 900 ? 9 : 3), `números lidos em ${height}: ${read}`);
    // O selo de desconto é visto em todos os tamanhos, e só no Orb of Blight.
    assert.deepEqual(sight!.offers.map((o) => o.sales), [[false, false, true], undefined, undefined], `selo em ${height}`);
  }
});

test('sem as moedas ao lado, ou com algo por cima de um algarismo, não há número', async () => {
  const frame = recordedShop('augments');
  const seen = await findIcons(frame, icons);
  const desolator = seen.find((s) => s.name === 'Desolator')!;
  const total = { x: desolator.x - 100, y: desolator.y + 65, width: 270, height: 26 };
  assert.equal(readNumber(frame, total, 1), 4690);
  // Uma área sem número, e a área do número cortada antes das moedas.
  assert.equal(readNumber(frame, { x: desolator.x - 100, y: desolator.y - 40, width: 270, height: 26 }, 1), 0);
  assert.equal(readNumber(blank(1920, 1080), total, 1), 0);
  assert.equal(readNumber(frame, { ...total, width: 180 }, 1), 0);
  // Um borrão da cor do preço por cima do segundo algarismo (como o cursor do jogo): a leitura desiste.
  const covered = { ...frame, data: new Uint8Array(frame.data) };
  for (let y = desolator.y + 69; y < desolator.y + 83; y++) {
    for (let x = desolator.x + 47; x < desolator.x + 57; x++) covered.data.set([232, 60, 40, 255], (y * covered.width + x) * 4);
  }
  assert.equal(readNumber(covered, total, 1), 0);
  // Os ícones voltam com o número ao lado: o total no grande, o preço no pequeno.
  const priced = readPrices(frame, seen, 1);
  assert.equal(priced.find((s) => s.name === 'Desolator')?.price, 4690);
  assert.equal(priced.find((s) => s.name === 'Solar Crest')?.under, 2060);
  assert.equal(priced.find((s) => s.name === 'Solar Crest')?.price, undefined);
  // O selo de desconto: no Orb of Blight e na oferta por tempo limitado, em mais nenhum cartão.
  assert.deepEqual(priced.filter((s) => s.sale).map((s) => s.name).sort(), ['Orb of Blight', 'Solar Crest']);
  // Sem o verde do selo (o cartão pintado de cinza), não há desconto.
  const orb = seen.find((s) => s.name === 'Orb of Blight')!;
  const plain = { ...frame, data: new Uint8Array(frame.data) };
  for (let y = orb.y - 24; y < orb.y + 2; y++) {
    for (let x = orb.x + 180; x < orb.x + 260; x++) plain.data.set([40, 40, 40, 255], (y * plain.width + x) * 4);
  }
  assert.equal(readPrices(plain, seen, 1).find((s) => s.name === 'Orb of Blight')?.sale, undefined);
  // Uma faixa verde bem maior que o selo (a caixa inteira verde) é outra coisa.
  const flood = { ...frame, data: new Uint8Array(frame.data) };
  for (let y = orb.y - 40; y < orb.y + 20; y++) {
    for (let x = orb.x + 150; x < orb.x + 260; x++) flood.data.set([38, 95, 51, 255], (y * flood.width + x) * 4);
  }
  assert.equal(readPrices(flood, seen, 1).find((s) => s.name === 'Orb of Blight')?.sale, undefined);
});

test('a parte da tela que o próprio painel cobre fica de fora', async () => {
  // O painel por cima da coluna da direita (Crystalys e a oferta): só as duas primeiras colunas são lidas.
  const sight = await seeShop(guideShop(), icons, { ignore: { x: 800, y: 0, width: 800, height: 900 } });
  assert.deepEqual(sight?.offers.map((o) => o.name), ['Maelstrom', 'Perseverance']);
  assert.deepEqual(sight?.deals, []);
  // Coberta a loja toda, não há loja.
  assert.equal(await seeShop(guideShop(), icons, { ignore: { x: 0, y: 0, width: 1600, height: 900 } }), undefined);
});

test('só peças soltas, sem nenhum item oferecido, não é a loja (ou ela está encoberta)', async () => {
  const frame = blank(1920, 1080);
  draw(frame, 'Crystalys', 0.7, 384, 300);
  draw(frame, 'Demon Edge', 0.7, 384, 420);
  assert.equal((await findIcons(frame, icons)).length, 2);
  assert.equal(await seeShop(frame, icons), undefined);
});

test('sabe quando o painel está por cima dos itens da loja', () => {
  const screen = { width: 1920, height: 1080 };
  // O modo compacto no lugar de sempre (canto de cima à esquerda) e encostado à direita: fora dos itens.
  assert.equal(coversShop(screen, { x: 12, y: 96, width: 320, height: 645 }), false);
  assert.equal(coversShop(screen, { x: 1588, y: 96, width: 320, height: 645 }), false);
  // O modo completo no meio da tela, e o compacto arrastado para cima da primeira coluna: por cima.
  assert.equal(coversShop(screen, { x: 430, y: 170, width: 1060, height: 740 }), true);
  assert.equal(coversShop(screen, { x: 200, y: 96, width: 320, height: 645 }), true);
  // Embaixo da loja (a barra do herói) não cobre nada.
  assert.equal(coversShop(screen, { x: 500, y: 800, width: 900, height: 250 }), false);
  // A medida acompanha o tamanho da tela.
  assert.equal(coversShop({ width: 2560, height: 1440 }, { x: 16, y: 128, width: 427, height: 860 }), false);
  assert.equal(coversShop({ width: 800, height: 600 }, { x: 0, y: 0, width: 800, height: 600 }), false);
});

test('tela sem a loja não vira loja; tela pequena, grande ou em pé demais não é lida', async () => {
  assert.equal(await seeShop(blank(1920, 1080), icons), undefined);
  assert.equal(shopScale({ width: 1920, height: 1080 }), 1);
  assert.equal(shopScale({ width: 2560, height: 1440 }), 1440 / 1080);
  assert.equal(shopScale({ width: 1024, height: SCREEN_HEIGHT.min - 1 }), 0);
  assert.equal(shopScale({ width: 5120, height: SCREEN_HEIGHT.max + 1 }), 0);
  assert.equal(shopScale({ width: 1080, height: 1920 }), 0);
  assert.equal(await seeShop(blank(800, 600), icons), undefined);
});

test('acha os ícones em outros tamanhos de tela (1080 e 1440 de altura), nos lugares em que a loja os desenha', async () => {
  for (const [width, height] of [[1920, 1080], [2560, 1440]] as const) {
    const frame = blank(width, height);
    const shift = (width - (1920 * height) / 1080) / 2 / (height / 1080);
    // Medidas da loja numa tela de 1920x1080: ícone grande em y 184, peças 84 pontos à esquerda, de 294 para baixo.
    draw(frame, 'Daedalus', 0.875, shift + 468, 184);
    draw(frame, 'Crystalys', 0.7, shift + 384, 300);
    draw(frame, 'Demon Edge', 0.7, shift + 384, 420);
    draw(frame, 'Sange', 0.875, shift + 769, 184);
    draw(frame, 'Ogre Axe', 0.7, shift + 685, 300);
    draw(frame, 'Manta Style', 0.7, shift + 1297, 340);
    const sight = await seeShop(frame, icons);
    assert.deepEqual(
      sight,
      {
        offers: [
          { name: 'Daedalus', pieces: ['Crystalys', 'Demon Edge'] },
          { name: 'Sange', pieces: ['Ogre Axe'] },
        ],
        deals: ['Manta Style'],
        loose: [],
      },
      `${width}x${height}`,
    );
  }
});

test('a primeira peça de uma coluna não vira também um item oferecido (o mesmo desenho, visto no tamanho maior)', async () => {
  // Desenhos simples se parecem consigo mesmos um pouco maiores, e a primeira peça fica na ponta de baixo da
  // faixa dos ícones grandes: sem o desempate, cada uma destas virava uma coluna que a loja não tem.
  for (const piece of ['Blade of Alacrity', 'Claymore', 'Broadsword', 'Quarterstaff']) {
    for (const [width, height] of [[1920, 1080], [2560, 1440]] as const) {
      const frame = blank(width, height);
      draw(frame, 'Yasha', 0.875, 768, 184);
      draw(frame, piece, 0.7, 684, 293);
      draw(frame, 'Manta Style', 0.7, 1297, 340);
      const seen = await findIcons(frame, icons);
      assert.deepEqual(seen.map((s) => `${s.kind} ${s.name}`).sort(), ['offer Yasha', `piece ${piece}`, 'piece Manta Style'].sort(), `${piece}, ${width}x${height}`);
      assert.deepEqual((await seeShop(frame, icons))?.offers, [{ name: 'Yasha', pieces: [piece] }], `${piece}, ${width}x${height}`);
    }
  }
});

test('cada ícone achado vem com o lugar e uma nota alta', async () => {
  const seen = await findIcons(guideShop(), icons);
  assert.equal(seen.length, 10);
  for (const icon of seen) assert.ok(icon.score >= 0.82 && icon.score <= 1, `${icon.name}: ${icon.score}`);
  const crystalys = seen.find((s) => s.name === 'Crystalys' && s.kind === 'offer')!;
  const claymore = seen.find((s) => s.name === 'Claymore')!;
  assert.ok(claymore.y > crystalys.y && claymore.x < crystalys.x, 'a peça fica embaixo e à esquerda do item');
});

test('monta a loja pelos lugares: peça embaixo do item, oferta sozinha, peças sem item em cima', () => {
  const at = (name: string, kind: SeenIcon['kind'], x: number, y: number): SeenIcon => ({ name, kind, score: 0.95, x, y });
  const sight = readShop(
    [
      at('Sange', 'offer', 769, 184),
      at('Daedalus', 'offer', 468, 184),
      at('Demon Edge', 'piece', 384, 420),
      at('Crystalys', 'piece', 384, 300),
      at('Ogre Axe', 'piece', 685, 300),
      at('Manta Style', 'piece', 1297, 340),
      // Coluna cujo item de cima não foi reconhecido: as peças ficam avulsas.
      at('Claymore', 'piece', 987, 300),
      at('Broadsword', 'piece', 987, 420),
    ],
    1,
  );
  assert.deepEqual(sight, {
    offers: [
      { name: 'Daedalus', pieces: ['Crystalys', 'Demon Edge'] },
      { name: 'Sange', pieces: ['Ogre Axe'] },
    ],
    deals: ['Manta Style'],
    loose: ['Claymore', 'Broadsword'],
  });
});

test('os números lidos ao lado dos ícones vão junto: total no item, preço em cada peça, o de baixo na oferta', () => {
  const at = (name: string, kind: SeenIcon['kind'], x: number, y: number, price?: number, under?: number, sale?: boolean): SeenIcon => ({
    name,
    kind,
    score: 0.95,
    x,
    y,
    ...(price ? { price } : {}),
    ...(under ? { under } : {}),
    ...(sale ? { sale } : {}),
  });
  const sight = readShop(
    [
      at('Daedalus', 'offer', 468, 184, 5000),
      at('Crystalys', 'piece', 384, 300, 2000),
      // Peça já comprada: sem preço.
      at('Demon Edge', 'piece', 384, 420),
      // Coluna com uma peça com o selo de desconto.
      at('Yasha', 'offer', 1070, 184, 1900),
      at('Blade of Alacrity', 'piece', 986, 300, 800, undefined, true),
      at('Band of Elvenskin', 'piece', 986, 372, 450),
      // Coluna sem nenhum número lido: fica como antes, só com os nomes.
      at('Sange', 'offer', 769, 184),
      at('Ogre Axe', 'piece', 685, 300),
      at('Manta Style', 'piece', 1297, 340, undefined, 3680, true),
      // Ícone pequeno sozinho no meio das colunas (o balão do jogo): não é oferta.
      at('Claymore', 'piece', 600, 500),
    ],
    1,
  );
  assert.deepEqual(sight, {
    offers: [
      { name: 'Daedalus', pieces: ['Crystalys', 'Demon Edge'], total: 5000, costs: [2000, 0] },
      { name: 'Sange', pieces: ['Ogre Axe'] },
      { name: 'Yasha', pieces: ['Blade of Alacrity', 'Band of Elvenskin'], total: 1900, costs: [800, 450], sales: [true, false] },
    ],
    deals: ['Manta Style'],
    loose: ['Claymore'],
    dealCosts: [3680],
  });
});

/**
 * Uma captura nítida de 1920x1080 em português (só o miolo da loja, sem nomes de jogadores; o recorte começa no
 * ponto (360, 100) da tela): duas ofertas por tempo limitado, em cartões menores que o de uma oferta só (o ícone
 * tem 48 pontos de largura, não 62), a segunda num cartão dourado, porque o ouro paga.
 */
function twoDeals(): Bitmap {
  const frame = blank(1920, 1080);
  paste(frame, readPng(join(root, 'tests', 'fixtures', 'shop-1920x1080-two-deals.png')), 360, 100);
  return frame;
}

test('lê as duas ofertas por tempo limitado dos cartões menores, com o preço de cada uma', async () => {
  assert.deepEqual(await seeShop(twoDeals(), icons), {
    offers: [
      // A Blade of Alacrity e as Boots of Speed já são do jogador ("NO INVENTÁRIO", sem preço).
      {
        name: "Aghanim's Scepter",
        pieces: ['Point Booster', 'Staff of Wizardry', 'Ogre Axe', 'Blade of Alacrity'],
        total: 3450,
        costs: [1200, 1250, 1000, 0],
        rarities: [0, 1, 0, 0],
        augments: ['', '', '', ''],
        curses: [false, false, false, false],
      },
      { name: 'Arcane Boots', pieces: ['Boots of Speed', 'Ring of Basilius', 'Wizard Hat'], total: 1000, costs: [0, 425, 250] },
      { name: 'Yasha', pieces: ['Blade of Alacrity', 'Band of Elvenskin'], total: 1250, costs: [0, 700], rarities: [0, 1], augments: ['', ''], curses: [false, true] },
    ],
    // De cima para baixo: 2.100 por 1.680 no cartão escuro, 1.400 por 1.120 no dourado.
    deals: ['Aether Lens', "Aghanim's Shard"],
    loose: [],
    dealCosts: [1680, 1120],
    // A vitrine: um aprimoramento raro com maldição, a 1.600.
    shelfRarities: [3],
    shelfAugments: [''],
    shelfCurses: [true],
    shelfCosts: [1600],
  });
  // Com azul e vermelho trocados (a ordem do Electron), tudo igual.
  const swapped = await seeShop(blueFirst(twoDeals()), icons.map(blueFirst));
  assert.deepEqual(swapped?.deals, ['Aether Lens', "Aghanim's Shard"]);
  assert.deepEqual(swapped?.dealCosts, [1680, 1120]);
});

test('as duas ofertas dos cartões menores saem em outros tamanhos de tela, com o preço certo ou em branco', async () => {
  for (const height of [720, 768, 900, 1200, 1440, 2160]) {
    const sight = await seeShop(resized(twoDeals(), height), icons);
    assert.deepEqual(sight?.offers.map((o) => o.name), ["Aghanim's Scepter", 'Arcane Boots', 'Yasha'], `itens em ${height}`);
    assert.deepEqual(sight?.deals, ['Aether Lens', "Aghanim's Shard"], `ofertas em ${height}`);
    (sight?.dealCosts ?? []).forEach((cost, i) => {
      if (cost) assert.equal(cost, [1680, 1120][i], `preço da oferta ${i + 1} em ${height}`);
    });
  }
});

test('a oferta por tempo limitado num cartão escuro (o ouro não paga) é vista pelo selo de desconto', async () => {
  // Recorte de 300x190 da partida gravada, a partir do ponto (1260, 290): o Assault Cuirass a 4.356, com o ícone
  // apagado pelo jogo. A semelhança fica um pouco abaixo do corte dos outros ícones; ali, o selo confirma.
  const frame = blank(1920, 1080);
  paste(frame, readPng(join(root, 'tests', 'fixtures', 'shop-1920x1080-dim-deal.png')), 1260, 290);
  const seen = readPrices(frame, await findIcons(frame, icons), 1);
  assert.deepEqual(seen.map((s) => [s.name, s.kind, s.under, s.sale]), [['Assault Cuirass', 'piece', 4356, true]]);
  assert.ok(seen[0]!.score >= 0.76 && seen[0]!.score < 0.82, `nota: ${seen[0]!.score}`);
  assert.deepEqual(readShop(seen, 1, 1920), { offers: [], deals: ['Assault Cuirass'], loose: [], dealCosts: [4356] });
  // Sem o verde do selo, um ícone tão apagado não entra.
  const plain = { ...frame, data: new Uint8Array(frame.data) };
  for (let y = 335; y < 365; y++) for (let x = 1460; x < 1560; x++) plain.data.set([40, 40, 40, 255], (y * plain.width + x) * 4);
  assert.deepEqual(await findIcons(plain, icons), []);
});

// --- A próxima fase ---

/**
 * A linha que o jogo escreve no meio do alto da tela no intervalo, em oito recortes de 480x40 empilhados num
 * arquivo só (sem nomes de jogadores); cada um começa no ponto (720, 56) de uma tela de 1920x1080. Sete saíram da
 * partida gravada em inglês (vídeo), o último de uma captura nítida em português.
 */
const STAGE_LINES = [
  { says: 'UP NEXT: STAGE 1-2', stage: 12 },
  { says: 'UP NEXT: STAGE 1: FINALE', stage: 14 },
  { says: 'UP NEXT: STAGE 2-1', stage: 21 },
  { says: 'UP NEXT: STAGE 2: FINALE', stage: 24 },
  { says: 'UP NEXT: STAGE 3-3', stage: 33 },
  { says: 'UP NEXT: GRAND FINALE', stage: 40 },
  // O mesmo texto com um efeito do jogo aceso por cima das últimas letras: não dá para confiar, fica sem leitura.
  { says: 'UP NEXT: GRAND FINALE (encoberto)', stage: 0 },
  { says: 'A SEGUIR: FASE 1-3', stage: 13 },
];
const STAGE_AT = { x: 720, y: 56, width: 480, height: 40 };
const stageSheet = readPng(join(root, 'tests', 'fixtures', 'stage-lines-1920x1080.png'));

/** Escreve em `frame` a linha `row` da fase, no lugar em que o jogo a escreve (ou `shift` pontos para o lado). */
function writeStage<T extends Bitmap>(frame: T, row: number, shift = 0): T {
  const bytes = STAGE_AT.width * STAGE_AT.height * 4;
  paste(frame, { width: STAGE_AT.width, height: STAGE_AT.height, data: stageSheet.data.slice(row * bytes, (row + 1) * bytes) }, STAGE_AT.x + shift, STAGE_AT.y);
  return frame;
}

/** Uma tela de 1920x1080 só com a linha da fase. */
function stageScreen(row: number, shift = 0): Bitmap {
  return writeStage(blank(1920, 1080), row, shift);
}

/** Só os aprimoramentos de uma leitura: por item, a raridade, a habilidade e a maldição de cada peça; e a vitrine. */
function augmentsOf(sight: Awaited<ReturnType<typeof seeShop>>): unknown {
  return {
    pieces: sight?.offers.map((o) => (o.rarities ? o.rarities.map((rarity, i) => (rarity ? `${rarity}${o.curses?.[i] ? ' maldição' : ''} ${o.augments?.[i] ?? ''}`.trim() : '')) : [])),
    shelf: (sight?.shelfRarities ?? []).map((rarity, i) => `${rarity}${sight?.shelfCurses?.[i] ? ' maldição' : ''} ${sight?.shelfAugments?.[i] ?? ''}`.trim()),
  };
}

test('vê os aprimoramentos: a raridade pela cor da caixa, a maldição pela faixa vermelha, a habilidade pela engrenagem', async () => {
  // A partida gravada era de Troll Warlord. No primeiro quadro, o segundo Mithril Hammer traz um aprimoramento de
  // lembrança ("Spectral Prowlers"): o desenho não é de habilidade do herói, e a habilidade fica em branco. A
  // caixa do Orb of Blight sai do recorte antes da faixa da maldição.
  const troll = abilitiesOf('troll');
  assert.deepEqual(augmentsOf(await seeShop(recordedShop('augments'), icons, { abilities: troll })), {
    pieces: [
      ['1 maldição troll_warlord_battle_trance', '3 maldição', '1 troll_warlord_berserkers_rage'],
      [],
      ['', '2 maldição troll_warlord_fervor', '', ''],
    ],
    shelf: ['1 troll_warlord_switch_stance'],
  });
  // No segundo, duas caixas só de maldição (9, "Eldritch": toda vermelha, sem habilidade) e a vitrine com maldição.
  const markup = await seeShop(recordedShop('markup'), icons, { abilities: troll });
  assert.deepEqual(augmentsOf(markup), {
    pieces: [
      ['', '', '', '2 troll_warlord_berserkers_rage'],
      ['9 maldição', '2 troll_warlord_battle_trance'],
      ['9 maldição', '3 troll_warlord_battle_trance'],
    ],
    shelf: ['2 maldição troll_warlord_berserkers_rage'],
  });
  assert.deepEqual(markup?.shelfCosts, [1000]);
  // A captura em português, de Void Spirit: os nomes internos não dependem da língua do jogo.
  const voidSpirit = await seeShop(twoDeals(), icons, { abilities: abilitiesOf('void') });
  assert.deepEqual(augmentsOf(voidSpirit), {
    pieces: [['', '1 void_spirit_resonant_pulse_dc', '', ''], [], ['', '1 maldição void_spirit_resonant_pulse_dc']],
    shelf: ['3 maldição void_spirit_astral_step'],
  });
  assert.deepEqual(voidSpirit?.shelfCosts, [1600]);
});

test('com o herói errado no painel, a habilidade fica em branco: o desenho se parece mais com o de outro herói', async () => {
  // O Fervor do Troll parece a Coroa de Fogo da Dawnbreaker (0,96 contra 0,91 na mesma engrenagem): sem os
  // desenhos de todos os heróis, o painel com a Dawnbreaker diria "Coroa de Fogo".
  for (const hero of ['dawn', 'void', 'mirana', 'sb', 'lc', 'ds', 'lina', 'sniper']) {
    for (const which of ['augments', 'markup'] as const) {
      const sight = await seeShop(recordedShop(which), icons, { abilities: abilitiesOf(hero) });
      const named = [...(sight?.offers.flatMap((o) => o.augments ?? []) ?? []), ...(sight?.shelfAugments ?? [])].filter(Boolean);
      assert.deepEqual(named, [], `${hero} no quadro ${which}`);
      // A raridade e a maldição não dependem do herói.
      assert.deepEqual(sight?.offers.map((o) => o.rarities), which === 'augments' ? [[1, 3, 1], undefined, [0, 2, 0, 0]] : [[0, 0, 0, 2], [9, 2], [9, 3]]);
    }
  }
});

test('os aprimoramentos saem iguais com azul e vermelho trocados e em outros tamanhos de tela', async () => {
  const troll = abilitiesOf('troll');
  const blue: AbilityArt = { hero: troll.hero.map(blueFirst), all: allAbilities.map(blueFirst) };
  const truth = {
    pieces: [
      ['', '', '', '2 troll_warlord_berserkers_rage'],
      ['9 maldição', '2 troll_warlord_battle_trance'],
      ['9 maldição', '3 troll_warlord_battle_trance'],
    ],
    shelf: ['2 maldição troll_warlord_berserkers_rage'],
  };
  // O azul do incomum e o vermelho da maldição dependem da ordem das cores: a leitura descobre a ordem sozinha.
  assert.deepEqual(augmentsOf(await seeShop(blueFirst(recordedShop('markup')), icons.map(blueFirst), { abilities: blue })), truth);
  // Em 768 de altura, a mistura do ícone verde da Blade of Alacrity com o cartão de baixo do Ogre Axe já foi lida
  // como um aprimoramento comum: a cor é conferida ponto a ponto.
  for (const height of [720, 768, 900, 1200, 1440, 2160]) {
    const sight = await seeShop(resized(recordedShop('markup'), height), icons, { abilities: troll });
    assert.deepEqual(augmentsOf(sight), truth, `aprimoramentos em ${height}`);
    const cost = sight?.shelfCosts?.[0];
    if (cost) assert.equal(cost, 1000, `preço da vitrine em ${height}`);
  }
});

test('na captura do guia (1600x900): a caixa escurecida de maldição, os comuns e a vitrine com maldição', async () => {
  const sight = await seeShop(guideShop(), icons, { abilities: abilitiesOf('troll') });
  assert.deepEqual(augmentsOf(sight), {
    pieces: [['9 maldição', ''], ['', '1 troll_warlord_battle_trance'], ['1 troll_warlord_battle_trance', '']],
    shelf: ['1 maldição troll_warlord_battle_trance'],
  });
});

test('a vitrine de aprimoramentos embaixo da janela do app fica de fora; sem caixa nenhuma, não há campo de aprimoramento', async () => {
  // A vitrine fica a partir de (1297, 104) numa tela de 1920x1080.
  const hidden = await seeShop(recordedShop('augments'), icons, { ignore: { x: 1290, y: 0, width: 630, height: 300 } });
  assert.equal(hidden?.shelfRarities, undefined);
  assert.equal(hidden?.shelfCosts, undefined);
  assert.deepEqual(hidden?.offers.map((o) => o.rarities), [[1, 3, 1], undefined, [0, 2, 0, 0]]);
  // Uma loja desenhada, sem caixa embaixo das peças nem vitrine.
  const frame = blank(1920, 1080);
  draw(frame, 'Maelstrom', 0.875, 468, 184);
  draw(frame, 'Mithril Hammer', 0.7, 384, 300);
  draw(frame, 'Gloves of Haste', 0.7, 384, 372);
  const plain = await seeShop(frame, icons, { abilities: abilitiesOf('troll') });
  assert.deepEqual(plain?.offers, [{ name: 'Maelstrom', pieces: ['Mithril Hammer', 'Gloves of Haste'] }]);
  assert.equal(plain?.shelfRarities, undefined);
  assert.equal(readAugment(frame, 384, 300, 1, 0), undefined);
});

test('lê a próxima fase na linha do alto da tela, em inglês e em português, sem conhecer letra nenhuma', () => {
  STAGE_LINES.forEach(({ says, stage }, row) => {
    assert.equal(readStage(stageScreen(row)), stage, says);
    assert.equal(readStage(blueFirst(stageScreen(row))), stage, `${says}, azul e vermelho trocados`);
  });
  // Tela sem a linha, e tela em que ela não está no meio (outro texto qualquer do jogo): sem leitura.
  assert.equal(readStage(blank(1920, 1080)), 0);
  assert.equal(readStage(stageScreen(7, 150)), 0);
  assert.equal(readStage(stageScreen(7, -150)), 0);
  // Com a janela do próprio app por cima da linha, não lê; ao lado dela, lê.
  assert.equal(readStage(stageScreen(7), { x: 900, y: 40, width: 320, height: 600 }), 0);
  assert.equal(readStage(stageScreen(7), { x: 1500, y: 40, width: 320, height: 600 }), 13);
  // Um borrão claro por cima do último algarismo (o cursor do jogo, um efeito): a leitura desiste.
  const covered = stageScreen(7);
  for (let y = 72; y < 83; y++) for (let x = 1008; x < 1015; x++) covered.data.set([200, 190, 160, 255], (y * covered.width + x) * 4);
  assert.equal(readStage(covered), 0);
});

test('em outros tamanhos de tela, a fase lida está certa ou fica em branco: nunca sai uma fase errada', () => {
  const read: Record<number, number> = {};
  for (const height of [720, 768, 900, 1200, 1440, 2160]) {
    read[height] = 0;
    STAGE_LINES.forEach(({ says, stage }, row) => {
      const got = readStage(resized(stageScreen(row), height));
      if (got) assert.equal(got, stage, `${says} em ${height}`);
      read[height]! += got ? 1 : 0;
    });
  }
  // Das 7 linhas legíveis: todas no dobro do tamanho e a maioria nas telas maiores. Nas menores, as letras têm
  // 5 ou 6 pontos de altura e a linha quase sempre fica sem leitura (o ato continua pelo toque do jogador).
  assert.equal(read[2160], 7);
  assert.ok(read[1440]! >= 5 && read[1200]! >= 4, JSON.stringify(read));
});

test('a fase vem junto com a loja, na mesma foto; sem a linha no alto, a loja vem sem fase', async () => {
  const sight = await seeShop(writeStage(twoDeals(), 7), icons);
  assert.equal(sight?.stage, 13);
  assert.deepEqual(sight?.deals, ['Aether Lens', "Aghanim's Shard"]);
  const plain = await seeShop(twoDeals(), icons);
  assert.equal(plain !== undefined && 'stage' in plain, false);
  // Com azul e vermelho trocados (a ordem do Electron), a mesma fase.
  assert.equal((await seeShop(blueFirst(writeStage(twoDeals(), 7)), icons.map(blueFirst)))?.stage, 13);
  // A janela do app por cima da linha (e fora dos itens): a loja é lida, a fase não.
  const under = await seeShop(writeStage(twoDeals(), 7), icons, { ignore: { x: 800, y: 0, width: 320, height: 90 } });
  assert.deepEqual(under?.deals, ['Aether Lens', "Aghanim's Shard"]);
  assert.equal(under !== undefined && 'stage' in under, false);
});
