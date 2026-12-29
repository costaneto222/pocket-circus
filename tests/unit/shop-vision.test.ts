import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { DATA, itemIconFile } from '../../src/shared/data';
import { coversShop, findIcons, readShop, resample, SCREEN_HEIGHT, seeShop, shopScale } from '../../src/shared/shop-vision';
import type { Bitmap, IconBitmap, SeenIcon } from '../../src/shared/shop-vision';
import { readPng } from './png';

const root = process.cwd();

/** Os desenhos que o app carrega: os itens das builds e os que só a loja vende. */
const names = [...Object.keys(DATA.icons.items), ...Object.keys(DATA.shop.items)];
const icons: IconBitmap[] = names.map((name) => ({ name, ...readPng(join(root, 'assets', 'items', `${itemIconFile(name)}.png`)) }));
const iconOf = (name: string): IconBitmap => icons.find((i) => i.name === name)!;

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

test('todo desenho que o app carrega existe e tem o tamanho de um ícone de item', () => {
  assert.ok(icons.length > 200, `desenhos: ${icons.length}`);
  for (const icon of icons) {
    assert.ok(icon.width >= 80 && icon.width <= 96 && icon.height >= 58 && icon.height <= 70, `${icon.name}: ${icon.width}x${icon.height}`);
  }
});

test('lê a loja de uma captura real: os três itens, as peças de cada um e a oferta', async () => {
  const sight = await seeShop(guideShop(), icons);
  assert.deepEqual(sight, {
    offers: [
      { name: 'Maelstrom', pieces: ['Mithril Hammer', 'Gloves of Haste'] },
      { name: 'Perseverance', pieces: ['Ring of Health', 'Void Stone'] },
      { name: 'Crystalys', pieces: ['Claymore', 'Blades of Attack'] },
    ],
    deals: ["Aghanim's Shard"],
    loose: [],
  });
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
