import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { allSouvenirs, DATA } from '../../src/shared/data';

const dir = join(process.cwd(), 'assets', 'items');
const { icons, recipes, heroes, shop } = DATA;

/** Largura e altura de um PNG, pelo cabeçalho. */
function pngSize(file: string): { w: number; h: number } {
  const b = readFileSync(join(dir, `${file}.png`));
  assert.equal(b.toString('latin1', 1, 4), 'PNG', `${file}.png não é PNG`);
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
}

test('todo item do painel tem ícone, e a receita também', () => {
  for (const name of Object.keys(recipes)) assert.ok(icons.items[name], `sem ícone: ${name} (rode "npm run mode -- write")`);
  for (const name of Object.keys(icons.items)) assert.ok(recipes[name], `ícone de item que o painel não tem: ${name}`);
  assert.ok(icons.recipe, 'sem o ícone da receita');
});

test('toda lembrança das duas builds tem ícone (a linha "pule estas", um por lembrança)', () => {
  for (const id of heroes.order) {
    for (const s of allSouvenirs(id)) {
      const files = icons.souvenirs[id]?.[s.id] ?? [];
      const expected = /^skip(-|$)/.test(s.id) ? s.name.split(/\s*,\s*/).length : 1;
      assert.equal(files.length, expected, `${id}: "${s.name}" com ${files.length} ícone(s)`);
    }
  }
});

test('os itens que só a loja vende têm ícone e nome, e nenhum repete um item das builds', () => {
  const list = Object.entries(shop.items);
  assert.ok(list.length > 30, `itens da loja: ${list.length}`);
  for (const [name, item] of list) {
    assert.equal(recipes[name], undefined, `${name} já é um item das builds (rode "npm run mode -- shop")`);
    assert.match(item.icon, /^[a-z0-9_]+$/, name);
    assert.equal(item.names.en, name);
    for (const lang of ['pt-BR', 'es-ES', 'es-419', 'ru'] as const) assert.ok(item.names[lang], `${name} sem nome em ${lang}`);
  }
  const files = [...Object.values(icons.items), ...list.map(([, item]) => item.icon)];
  assert.equal(new Set(files).size, files.length, 'dois itens com o mesmo desenho: a loja não saberia qual é qual');
});

test('cada ícone citado existe, é pequeno, e não sobra imagem sem uso', () => {
  const used = new Set([
    icons.recipe!,
    ...Object.values(icons.items),
    ...Object.values(icons.souvenirs).flatMap((h) => Object.values(h).flat()),
    ...Object.values(shop.items).map((item) => item.icon),
  ]);
  for (const file of used) {
    assert.match(file, /^[a-z0-9_]+$/, `nome de arquivo estranho: ${file}`);
    assert.ok(existsSync(join(dir, `${file}.png`)), `falta ${file}.png`);
    const { w, h } = pngSize(file);
    assert.ok(w > 0 && w <= 96 && h > 0 && h <= 96, `${file}.png com ${w}x${h}`);
  }
  const extra = readdirSync(dir).filter((f) => f.endsWith('.png') && !used.has(f.slice(0, -4)));
  assert.deepEqual(extra, [], 'imagens sem uso em assets/items');
  assert.ok(existsSync(join(dir, 'NOTICE.md')), 'o aviso de que os ícones são da Valve fica junto deles');
});
