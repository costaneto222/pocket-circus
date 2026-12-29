// Ícones dos itens e das lembranças, tirados dos arquivos do jogo (só leitura) para o app mostrar ao lado
// dos nomes. Usado por scripts/mode-data.mjs: o check diz o que mudou, o write grava.
//
//   buildIcons({ mode, chosen, recipes, heroesData, findSouvenir, images, shopItems })
//     -> { manifest, files: Map<nome.png, Buffer>, problems: string[], shop: { nome em inglês -> arquivo } }
//
// manifest (data/icons.json): items { nome em inglês do painel -> arquivo }, recipe (o pergaminho da
// receita), souvenirs { herói -> { id da lembrança -> [arquivos] } } (a linha "pule estas" tem vários) e relics
// { herói -> { id da lembrança -> nome interno no jogo } } (o filtro de lembrança do midwaymadness.org usa; o
// app não usa hoje, fica pronto para o botão "Build").
// shop: os outros itens que a loja do mercador pode oferecer e nenhuma build usa (shopItems: nome em inglês ->
// registro do modo). O app compara esses desenhos com a foto da loja ("Olhar a loja"); vão para data/shop.json.
// Os PNGs vão para assets/items/. Lembranças vêm em 128x128 e ficam com 64x64 (o app mostra pequeno).
// Este arquivo fica fora de src/: o app só recebe os PNGs prontos.

import path from 'node:path';
import { decodeVtex, encodePng, halve } from './vtex.mjs';

const MAX_SIDE = 96;

export const ICON_DIR = 'assets/items';

function png(images, rel) {
  let img = decodeVtex(images.read(rel));
  while (img.width > MAX_SIDE && img.width % 2 === 0 && img.height % 2 === 0) img = halve(img.width, img.height, img.rgba);
  return encodePng(img.width, img.height, img.rgba);
}

export function buildIcons({ mode, chosen, recipes, heroesData, findSouvenir, images, shopItems = new Map() }) {
  const byName = new Map(mode.items.map((i) => [i.name, i]));
  const relicByName = new Map(mode.souvenirs.map((s) => [s.name, s]));
  const problems = [];
  const files = new Map();
  const fileOf = new Map(); // caminho no jogo -> nome do arquivo

  const take = (rel, what) => {
    if (fileOf.has(rel)) return fileOf.get(rel);
    let file = path.posix.basename(rel).replace(/_png\.vtex_c$/, '');
    // Dois ícones com o mesmo nome em pastas diferentes: o da pasta do modo ganha o prefixo dela.
    if (files.has(`${file}.png`)) file = rel.replace(/^panorama\/images\/items\//, '').replace(/_png\.vtex_c$/, '').replace(/\//g, '__');
    try {
      files.set(`${file}.png`, png(images, rel));
    } catch (e) {
      problems.push(`${what}: não consegui ler ${rel} (${e.message})`);
      return null;
    }
    fileOf.set(rel, file);
    return file;
  };

  const items = {};
  for (const en of Object.keys(recipes).sort()) {
    const internal = chosen[en];
    if (!internal) {
      problems.push(`${en}: sem nome interno no modo, sem ícone`);
      continue;
    }
    const plain = internal.replace(/^item_/, '');
    const rel = images.iconPath(byName.get(internal)?.texture) ?? images.iconPath(plain);
    if (!rel) {
      problems.push(`${en} (${internal}): o jogo não tem o ícone`);
      continue;
    }
    const file = take(rel, en);
    if (file) items[en] = file;
  }

  const recipeRel = images.iconPath('recipe');
  const recipe = recipeRel ? take(recipeRel, 'receita') : null;
  if (!recipeRel) problems.push('o jogo não tem o ícone da receita (recipe)');

  const souvenirs = {};
  const relics = {};
  for (const id of heroesData.order) {
    const out = {};
    const names = {};
    // As duas builds: a mesma lembrança tem o mesmo id; a linha "pule estas" da "Forte sozinho" é "skip-solo".
    const h = heroesData.heroes[id];
    const ids = new Set((h.souvenirs ?? []).map((s) => s.id));
    for (const s of [...(h.souvenirs ?? []), ...(h.solo?.souvenirs ?? []).filter((x) => !ids.has(x.id))]) {
      const parts = /^skip(-|$)/.test(s.id) ? s.name.split(/\s*,\s*/) : [s.name];
      const list = [];
      for (const part of parts) {
        const relic = [...findSouvenir(part)].sort()[0];
        if (!relic) continue; // o check já aponta lembrança que o modo não tem
        if (!/^skip(-|$)/.test(s.id)) names[s.id] = relic;
        const rec = relicByName.get(relic);
        const rel = images.iconPath(rec?.texture) ?? images.iconPath(relic);
        if (!rel) {
          problems.push(`${id}: "${part}" (${relic}): o jogo não tem o ícone`);
          continue;
        }
        const file = take(rel, `${id}: ${part}`);
        if (file) list.push(file);
      }
      if (list.length) out[s.id] = list;
    }
    souvenirs[id] = out;
    relics[id] = names;
  }

  // Itens da loja que nenhuma build usa. Sem ícone no jogo, o item só fica de fora (o app não o reconhece).
  const shop = {};
  for (const [en, item] of shopItems) {
    const rel = images.iconPath(item.texture) ?? images.iconPath(item.name.replace(/^item_/, ''));
    if (!rel) continue;
    const file = take(rel, `loja: ${en}`);
    if (file) shop[en] = file;
  }

  const manifest = {
    note: 'Ícones dos itens e das lembranças (arte da Valve, fora da licença MIT: assets/items/NOTICE.md). Gerado por "npm run mode -- write" a partir dos arquivos do jogo. Não edite à mão.',
    recipe,
    items,
    souvenirs,
    relics,
  };
  return { manifest, files, problems, shop };
}
