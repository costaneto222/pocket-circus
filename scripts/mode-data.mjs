// Lê os arquivos do modo Circo da Loucura instalados com o Dota (só leitura) e mantém
// data/game-names.json: o nome interno de cada item, herói e habilidade que o jogo manda pelo
// Game State Integration, e o nome oficial em português de cada item do painel.
//
//   npm run mode -- check [--dota "<pasta do Dota 2>"]   mostra o que mudou e o que falta (não grava nada)
//   npm run mode -- write [--dota "<pasta do Dota 2>"]   grava data/game-names.json, data/game-names-i18n.json
//                                                         (os mesmos nomes e os termos do modo nas 5 línguas do
//                                                         app), data/tree.json (a árvore da Troca Estranha, com
//                                                         os textos nas línguas do app) e data/mode-source.json
//                                                         (e acrescenta a data/recipes.json o que as builds usam)
//                                                         e os ícones dos itens e das lembranças: data/icons.json
//                                                         e assets/items/*.png (arte da Valve: assets/items/NOTICE.md)
//                                                         e data/shop.json (os itens da loja que nenhuma build usa)
//                                                         e data/item-info.json (o que cada item faz)
//   npm run mode -- shop  [--dota "<pasta do Dota 2>"]   grava só data/shop.json e os ícones dele: o desenho e o
//                                                         nome dos itens que a loja do mercador pode oferecer e
//                                                         nenhuma build usa (o app reconhece a loja por eles)
//   npm run mode -- abilities [--dota "<pasta do Dota 2>"]  grava só data/augments.json e assets/abilities/*.png: as
//                                                         habilidades de cada herói que recebem aprimoramento e
//                                                         o desenho de cada uma ("Olhar a loja" reconhece por
//                                                         ele de qual habilidade é o aprimoramento)
//   npm run mode -- info  [--dota "<pasta do Dota 2>"]   grava só data/item-info.json: o que cada item faz (as
//                                                         linhas de atributo e a descrição, com os números do
//                                                         modo), nas 5 línguas do app. Texto da Valve, montado
//                                                         por scripts/mode/item-info.mjs
//   npm run mode -- dump  [--dota "<pasta do Dota 2>"]   imprime tudo o que foi lido (JSON grande)
//   npm run mode -- acts [--write]   quanto o palpite de ato pelo mapa acertou nas partidas guardadas (o painel
//                                    não usa mais o palpite; o ato vem da foto da loja); com --write, junta em
//                                    data/acts.json os pontos em que o ato veio da foto
//
// O check também lê os trajetos que o app guardou (%APPDATA%\Pocket Circus\trajetos) e lista
// itens e habilidades que o jogo mandou e a tabela não conhece. Item que uma build ou dica usa e
// data/recipes.json ainda não tem entra pelo write, com peças e custo tirados do modo. As receitas
// que já existem, as dicas e as lembranças continuam escritas à mão: o check só aponta as
// diferenças. Roteiro completo para patch novo: .claude/skills/dota-patch-update/SKILL.md.
//
// Nada aqui grava na pasta do jogo, e nada em src/ conhece a pasta do jogo.
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { extractMode, openItemImages } from './mode/extract.mjs';
import { ABILITY_DIR, buildAbilityIcons } from './mode/abilities.mjs';
import { buildIcons, ICON_DIR } from './mode/icons.mjs';
import { buildItemInfo, infoCoverage } from './mode/item-info.mjs';

// Mesma regra do app (src/main/data-dir.ts): a pasta nova, a não ser que só exista a do nome antigo.
function appDataDir() {
  const base = process.env.APPDATA ?? '';
  const current = join(base, 'Pocket Circus');
  const legacy = join(base, 'Circo de Bolso');
  return !existsSync(current) && existsSync(legacy) ? legacy : current;
}

const DEFAULT_DOTA = 'C:\\Program Files (x86)\\Steam\\steamapps\\common\\dota 2 beta';
const root = resolve(import.meta.dirname, '..');
const dataDir = join(root, 'data');
const namesFile = join(dataDir, 'game-names.json');
const sourceFile = join(dataDir, 'mode-source.json');
const treeFile = join(dataDir, 'tree.json');
const i18nFile = join(dataDir, 'game-names-i18n.json');
const iconsFile = join(dataDir, 'icons.json');
const shopFile = join(dataDir, 'shop.json');
const infoFile = join(dataDir, 'item-info.json');
const iconDir = join(root, ...ICON_DIR.split('/'));
const augmentsFile = join(dataDir, 'augments.json');
const abilityDir = join(root, ...ABILITY_DIR.split('/'));
const userDir = resolve(process.env.CIRCO_USER_DATA ?? appDataDir());

const [command, ...rest] = process.argv.slice(2);
const option = (name) => {
  const i = rest.indexOf(name);
  return i >= 0 ? rest[i + 1] : undefined;
};

function fail(message) {
  console.error(message);
  process.exit(2);
}

const readJson = (file, fallback) => {
  try {
    return JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
  } catch {
    if (fallback !== undefined) return fallback;
    fail(`Não consegui ler ${file}.`);
  }
};

/** Aceita a pasta do Dota 2, a pasta game ou a pasta do modo. */
function gameFolders(input) {
  const start = resolve(input);
  for (const game of [join(start, 'game'), start, resolve(start, '..'), resolve(start, '..', '..')]) {
    const mode = join(game, 'dota_addons', 'dark_carnival');
    if (existsSync(join(mode, 'scripts', 'npc'))) return { mode, base: join(game, 'dota') };
  }
  return undefined;
}

const norm = (s) =>
  String(s ?? '')
    .normalize('NFC')
    .toLowerCase()
    .replace(/[’‘`´]/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
const sortKeys = (o) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));

/* ------------------------------------------------------------- dados do painel */

const recipes = readJson(join(dataDir, 'recipes.json'));
const ptPanel = readJson(join(dataDir, 'pt-br.json')).items ?? {};
const heroesData = readJson(join(dataDir, 'heroes.json'));
const bossesData = readJson(join(dataDir, 'bosses.json'));
const skills = readJson(join(dataDir, 'skills.json'));
const tipsData = readJson(join(dataDir, 'tips.json'));
const recipesFile = join(dataDir, 'recipes.json');

/** A linha "pule estas" junta várias lembranças separadas por vírgula ("skip"; na "Forte sozinho", "skip-solo"). */
const isSkip = (id) => /^skip(-|$)/.test(id);
/** Lembranças do herói nas duas builds (a mesma lembrança tem o mesmo id nas duas). */
const heroSouvenirs = (h) => {
  const ids = new Set((h.souvenirs ?? []).map((s) => s.id));
  return [...(h.souvenirs ?? []), ...(h.solo?.souvenirs ?? []).filter((s) => !ids.has(s.id))];
};

/* --------------------------------------------------------- tabela a partir do modo */

/** Entre itens com o mesmo nome em inglês, qual é o do modo (o que a loja vende). */
function itemScore(i) {
  let s = 1;
  if (i.modeDefines && !i.obsolete) s += 8;
  if (i.inLevelsOverride) s += 4;
  if (i.purchasable) s += 2;
  if (i.recipe && !i.recipe.disabledInMode) s += 1;
  if (i.neutral) s -= 6;
  return s;
}

/** Nomes de item (em inglês) que as builds e as dicas usam. */
function usedItems() {
  const used = new Set();
  for (const id of heroesData.order) {
    const h = heroesData.heroes[id];
    for (const t of [...(h.items ?? []), ...(h.solo?.items ?? [])]) used.add(t.name);
  }
  const visit = (entries) => {
    for (const e of entries ?? []) {
      if (e.firstOf) visit(e.firstOf);
      for (const n of [...(e.when?.bag ?? []), ...(e.when?.noBag ?? [])]) used.add(n);
    }
  };
  for (const entries of Object.values(tipsData.heroes ?? {})) visit(entries);
  for (const entries of Object.values(tipsData.solo ?? {})) visit(entries);
  visit(tipsData.general);
  // As dicas de dano citam o item em negrito pelo nome oficial em português: volta para o nome em inglês.
  const enByPt = new Map(Object.entries(readJson(namesFile, { ptBr: {} }).ptBr ?? {}).map(([en, ptName]) => [ptName, en]));
  for (const d of Object.values(tipsData.damage ?? {})) {
    for (const text of Object.values(d)) {
      for (const [, bold] of String(text).matchAll(/\*\*(.+?)\*\*/g)) {
        const en = enByPt.get(bold);
        if (en) used.add(en);
      }
    }
  }
  return used;
}

/**
 * Receitas que faltam: item que uma build ou dica usa e recipes.json não tem, com as peças dele,
 * tirado do modo. O custo é a soma das peças mais a receita (o mesmo que o teste de receitas exige);
 * se o arquivo do modo declara outro preço, vai para os avisos.
 */
function recipeAdditions(mode) {
  const byName = new Map(mode.items.map((i) => [i.name, i]));
  const best = new Map();
  for (const i of mode.items) {
    if (!i.en || i.name.startsWith('item_recipe_') || i.neutral) continue;
    const k = norm(i.en);
    if (!best.has(k) || itemScore(i) > itemScore(best.get(k))) best.set(k, i);
  }
  const panelKey = new Map(Object.keys(recipes).map((en) => [norm(en), en]));
  const added = {};
  const notes = [];
  const add = (en, path) => {
    const key = panelKey.get(norm(en)) ?? en;
    if (recipes[key] || added[key]) return key;
    if (path.includes(key)) {
      notes.push(`${[...path, key].join(' → ')}: receita em círculo, ignorei`);
      return null;
    }
    const i = best.get(norm(key));
    if (!i) {
      notes.push(`${key}: não achei no modo (confira o nome na build)`);
      return null;
    }
    const pieces = i.recipe && !i.recipe.disabledInMode ? i.recipe.components : [];
    if (!pieces.length) {
      const cost = i.totalCost ?? i.cost;
      if (!cost) {
        notes.push(`${key}: o modo não diz o preço`);
        return null;
      }
      added[key] = { cost };
      return key;
    }
    const components = [];
    for (const c of pieces) {
      const ck = add(byName.get(c)?.en ?? c, [...path, key]);
      if (!ck) return null;
      components.push(ck);
    }
    const recipe = i.recipe.cost ?? 0;
    const cost = components.reduce((sum, c) => sum + (recipes[c] ?? added[c]).cost, 0) + recipe;
    if (i.costMismatch) notes.push(`${key}: o modo declara ${i.costMismatch.declared}, peças + receita somam ${cost} (usei a soma)`);
    added[key] = { cost, components, recipe };
    return key;
  };
  for (const en of usedItems()) add(en, []);
  return { added, notes };
}

function buildNames(mode) {
  const byName = new Map(mode.items.map((i) => [i.name, i]));
  const panelName = new Map(Object.keys(recipes).map((en) => [norm(en), en]));

  // Todo item com nome: o painel só usa os das receitas, mas um item conhecido não é "desconhecido".
  const items = {};
  for (const i of mode.items) if (!i.name.startsWith('item_recipe_') && i.en) items[i.name] = panelName.get(norm(i.en)) ?? i.en;
  for (const [n, en] of Object.entries(mode.otherBaseItems ?? {})) items[n] ??= panelName.get(norm(en)) ?? en;

  // Item do painel -> nome interno escolhido (o do modo, quando há dois com o mesmo nome).
  const chosen = {};
  for (const en of Object.keys(recipes)) {
    const cands = Object.keys(items).filter((n) => items[n] === en);
    cands.sort((a, b) => (byName.has(b) ? itemScore(byName.get(b)) : 0) - (byName.has(a) ? itemScore(byName.get(a)) : 0) || a.localeCompare(b));
    chosen[en] = cands[0] ?? null;
  }

  // Nome que o jogo em português mostra. Item sem tradução nos arquivos do modo aparece em inglês
  // no jogo, e assim fica aqui (a não ser que o painel original tenha um nome para ele).
  const ptBr = {};
  for (const [en, internal] of Object.entries(chosen)) {
    const item = internal && byName.get(internal);
    const official = item?.ptBr ?? (item && !ptPanel[en] ? item.en : undefined);
    if (official) ptBr[en] = official;
  }

  const panelHero = new Map(heroesData.order.map((id) => [norm(heroesData.heroes[id].name), id]));
  const heroes = {};
  for (const h of mode.heroes) {
    if (!h.en) continue;
    const id = panelHero.get(norm(h.en));
    heroes[h.name] = id ? { name: h.en, id } : { name: h.en };
  }

  // Escondida só entra quando a ordem de habilidades a usa como par de outra (o Sai do Kez).
  const paired = new Set(Object.values(skills.heroes ?? {}).flatMap((p) => Object.keys(p.same ?? {})));
  const abilities = {};
  for (const [hero, entry] of Object.entries(mode.abilities)) {
    if (!heroes[hero]?.id) continue;
    for (const a of entry.abilities) {
      if (a.innate || a.notLearnable || (a.hidden && !paired.has(a.name)) || !a.maxLevel) continue;
      const rec = { name: a.ptBr ?? a.en ?? a.name, max: a.maxLevel };
      if (a.ultimate) rec.ultimate = true;
      const required = Number(a.requiredLevel);
      const between = Number(a.levelsBetweenUpgrades);
      if (a.requiredLevel !== null && Number.isFinite(required)) rec.required = required;
      if (a.levelsBetweenUpgrades !== null && Number.isFinite(between)) rec.between = between;
      abilities[a.name] = rec;
    }
  }

  return {
    names: {
      source: 'Gerado por "npm run mode -- write" a partir dos arquivos do modo instalados com o Dota. Não edite à mão.',
      items: sortKeys(items),
      heroes: sortKeys(heroes),
      abilities: sortKeys(abilities),
      ptBr: sortKeys(ptBr),
    },
    chosen,
    byName,
  };
}

/** Línguas do app, na ordem em que cada nome aparece em data/game-names-i18n.json. */
const LANGS = ['en', 'pt-BR', 'es-ES', 'es-419', 'ru'];

/**
 * Nomes oficiais do jogo nas 5 línguas do app (data/game-names-i18n.json), com as mesmas chaves de
 * data/game-names.json. O pt-BR de cada nome é o que o app já mostra (a tabela em português), para as
 * duas tabelas nunca discordarem. Nome que o jogo não traduz numa língua fica em inglês, como no jogo.
 */
function buildI18n(mode, names, chosen, byName) {
  const fallbacks = Object.fromEntries(LANGS.map((l) => [l, 0]));
  const row = (rec, ptBr, fallback) => {
    const out = {};
    for (const l of LANGS) out[l] = l === 'pt-BR' && ptBr ? ptBr : rec?.names?.[l] ?? rec?.en ?? fallback;
    for (const l of rec?.namesFallback ?? []) fallbacks[l]++;
    return out;
  };

  const items = {};
  for (const [en, pt] of Object.entries(names.ptBr)) items[en] = row(byName.get(chosen[en]), pt, en);

  const abilityRec = new Map(Object.values(mode.abilities).flatMap((e) => e.abilities.map((a) => [a.name, a])));
  const abilities = {};
  for (const [internal, a] of Object.entries(names.abilities)) abilities[internal] = row(abilityRec.get(internal), a.name, a.name);

  const heroRec = new Map(mode.heroes.map((h) => [h.name, h]));
  const heroes = {};
  for (const [internal, h] of Object.entries(names.heroes)) heroes[internal] = row(heroRec.get(internal), h.name, h.name);

  // Lembranças e chefes pelo nome que o jogo em português escreve (em inglês quando ele não traduz).
  const byPtName = (list) => {
    const out = {};
    for (const r of list) {
      const key = r.ptBr ?? r.en;
      if (key && !out[key]) out[key] = row(r, key, key);
    }
    return out;
  };

  const terms = {};
  for (const [id, t] of Object.entries(mode.terms ?? {})) terms[id] = row(t, null, id);

  // Habilidades de fora do modo que as dicas citam (a que uma lembrança copia, o golpe de um chefe).
  // Fica de fora o nome que já é de um item, habilidade ou lembrança das outras tabelas.
  const souvenirs = byPtName(mode.souvenirs);
  const known = new Set([...Object.values(names.ptBr), ...Object.values(names.abilities).map((a) => a.name), ...Object.keys(souvenirs)]);
  const mentioned = {};
  for (const [internal, m] of Object.entries(mode.mentioned ?? {})) if (!known.has(m.ptBr)) mentioned[internal] = row(m, m.ptBr, internal);

  return {
    i18n: {
      note: 'Nomes oficiais do jogo nas 5 línguas do app. Gerado por "npm run mode -- write" a partir dos arquivos do modo instalados com o Dota. Não edite à mão.',
      langs: LANGS,
      items: sortKeys(items),
      abilities: sortKeys(abilities),
      heroes: sortKeys(heroes),
      souvenirs: sortKeys(souvenirs),
      bosses: sortKeys(byPtName(mode.bosses)),
      terms: sortKeys(terms),
      mentioned: sortKeys(mentioned),
    },
    fallbacks,
  };
}

/* ------------------------------------------------------------------ relatório */

const out = [];
const say = (line = '') => out.push(line);
const section = (title, lines, limit = 30) => {
  say(`\n${title}`);
  if (!lines.length) return say('  nada');
  for (const l of lines.slice(0, limit)) say(`  - ${l}`);
  if (lines.length > limit) say(`  … e mais ${lines.length - limit}`);
};

function diffNames(oldNames, names) {
  const lines = [];
  for (const part of ['items', 'heroes', 'abilities', 'ptBr']) {
    const a = oldNames?.[part] ?? {};
    const b = names[part];
    const added = Object.keys(b).filter((k) => !(k in a));
    const removed = Object.keys(a).filter((k) => !(k in b));
    const changed = Object.keys(b).filter((k) => k in a && JSON.stringify(a[k]) !== JSON.stringify(b[k]));
    const label = { items: 'itens', heroes: 'heróis', abilities: 'habilidades', ptBr: 'nomes em português' }[part];
    if (added.length) lines.push(`${label}: ${added.length} novo(s)${added.length <= 8 ? `: ${added.join(', ')}` : ''}`);
    if (removed.length) lines.push(`${label}: ${removed.length} saiu(saíram)${removed.length <= 8 ? `: ${removed.join(', ')}` : ''}`);
    for (const k of changed.slice(0, 12)) lines.push(`${label}: ${k}: ${JSON.stringify(a[k])} → ${JSON.stringify(b[k])}`);
    if (changed.length > 12) lines.push(`${label}: … e mais ${changed.length - 12} mudança(s)`);
  }
  return lines;
}

/** O que "write" muda em data/game-names-i18n.json. Vazio quando o arquivo já está igual. */
function diffI18n(old, i18n) {
  if (!old) return ['data/game-names-i18n.json ainda não existe ("write" grava).'];
  if (JSON.stringify(old) === JSON.stringify(i18n)) return [];
  const lines = [];
  for (const part of ['items', 'abilities', 'heroes', 'souvenirs', 'bosses', 'terms', 'mentioned']) {
    const a = old[part] ?? {};
    const b = i18n[part];
    const added = Object.keys(b).filter((k) => !(k in a));
    const removed = Object.keys(a).filter((k) => !(k in b));
    const changed = Object.keys(b).filter((k) => k in a && JSON.stringify(a[k]) !== JSON.stringify(b[k]));
    if (added.length) lines.push(`${part}: ${added.length} novo(s)${added.length <= 8 ? `: ${added.join(', ')}` : ''}`);
    if (removed.length) lines.push(`${part}: ${removed.length} saiu(saíram)${removed.length <= 8 ? `: ${removed.join(', ')}` : ''}`);
    for (const k of changed.slice(0, 8)) {
      const langs = LANGS.filter((l) => a[k]?.[l] !== b[k][l]).map((l) => `${l} ${JSON.stringify(a[k]?.[l])} → ${JSON.stringify(b[k][l])}`);
      lines.push(`${part}: ${k}: ${langs.join('; ')}`);
    }
    if (changed.length > 8) lines.push(`${part}: … e mais ${changed.length - 8} mudança(s)`);
  }
  if (!lines.length) lines.push('cabeçalho ou ordem das chaves mudou');
  return lines;
}

function recipeDiffs(chosen, byName) {
  const show = (internal) => Object.keys(recipes).find((en) => chosen[en] === internal) ?? byName.get(internal)?.en ?? internal;
  const lines = [];
  for (const [en, r] of Object.entries(recipes)) {
    const i = chosen[en] && byName.get(chosen[en]);
    if (!i) {
      lines.push(`${en}: não achei no modo`);
      continue;
    }
    const d = [];
    if (i.recipe?.disabledInMode) {
      if (r.components) d.push(`o modo desliga a receita: vira item único de ${i.cost ?? '?'} (no painel ainda tem peças)`);
    } else {
      const comps = i.recipe ? i.recipe.components.map(show) : [];
      const panel = r.components ?? [];
      if ([...comps].sort().join('+') !== [...panel].sort().join('+')) d.push(`peças: painel [${panel.join(' + ') || 'nenhuma'}], jogo [${comps.join(' + ') || 'nenhuma'}]`);
      const recipeCost = i.recipe ? i.recipe.cost : null;
      const panelRecipe = r.components ? (r.recipe ?? 0) : null;
      if (recipeCost !== panelRecipe) d.push(`receita: painel ${panelRecipe ?? '-'}, jogo ${recipeCost ?? '-'}`);
    }
    if (i.totalCost !== r.cost) d.push(`custo total: painel ${r.cost}, jogo ${i.totalCost}`);
    if (i.costMismatch) d.push(`o arquivo do modo declara ${i.costMismatch.declared}, mas peças + receita somam ${i.costMismatch.computed}`);
    if (i.recipe?.alternatives && !i.recipe.disabledInMode) d.push(`o jogo também aceita: ${i.recipe.alternatives.map((a) => a.map(show).join(' + ')).join(' | ')}`);
    if (d.length) lines.push(`${en}: ${d.join('; ')}`);
  }
  return lines;
}

/** Coisas do modo que o arquivo marca como compráveis e não são item de loja (tomos, poções, papel de aprimoramento...). */
const NOT_SHOP_ITEM = /tome|pickup|potion|bag_of_gold|socket_tool|enchantment_paper|egg|tombstone|stuffed/i;

function newShopItems(mode, chosen) {
  const used = new Set(Object.values(chosen).filter(Boolean));
  return mode.items
    .filter((i) => !used.has(i.name) && i.modeDefines && i.purchasable && !i.obsolete && !i.neutral && i.en)
    .filter((i) => !i.name.startsWith('item_recipe_') && !NOT_SHOP_ITEM.test(i.name))
    .map((i) => `${i.ptBr ?? i.en} (${i.en}, ${i.totalCost ?? i.cost ?? '?'} de ouro${i.antique ? ', antiguidade' : ''})`);
}

/**
 * Itens que a loja do mercador pode oferecer e nenhuma build usa: todo item comprável do modo que não está em
 * recipes.json. O app precisa do desenho e do nome deles para reconhecer a loja na foto ("Olhar a loja").
 * Devolve nome em inglês -> registro do modo, em ordem alfabética.
 */
function shopPool(mode) {
  const panel = new Set(Object.keys(recipes).map(norm));
  const best = new Map();
  for (const i of mode.items) {
    if (!i.en || i.name.startsWith('item_recipe_') || !i.purchasable || i.neutral || i.obsolete || NOT_SHOP_ITEM.test(i.name)) continue;
    const k = norm(i.en);
    if (panel.has(k)) continue;
    if (!best.has(k) || itemScore(i) > itemScore(best.get(k))) best.set(k, i);
  }
  return new Map([...best.values()].sort((a, b) => a.en.localeCompare(b.en)).map((i) => [i.en, i]));
}

/**
 * data/shop.json: o ícone, o nome nas 5 línguas do app e o preço de tabela (o item inteiro) de cada item da loja
 * que nenhuma build usa. O preço serve para o app dizer de quanto é o desconto de uma oferta.
 */
function buildShop(pool, iconOf) {
  const items = {};
  for (const [en, i] of pool) {
    if (!iconOf[en]) continue;
    const names = {};
    for (const l of LANGS) names[l] = (l === 'pt-BR' ? i.ptBr : null) ?? i.names?.[l] ?? i.en;
    const cost = i.totalCost ?? i.cost;
    items[en] = { icon: iconOf[en], ...(cost > 0 ? { cost } : {}), names };
  }
  return {
    note: 'Itens que a loja do mercador pode oferecer e nenhuma build do painel usa: o ícone (em assets/items), o preço de tabela do item inteiro e o nome oficial nas 5 línguas do app. Serve para o app reconhecer a loja na foto ("Olhar a loja") e medir o desconto de uma oferta. Gerado por "npm run mode -- write" (ou "npm run mode -- shop", que só grava isto) a partir dos arquivos do modo instalados com o Dota. Não edite à mão.',
    items,
  };
}

/** O que o write (ou o shop) muda em data/shop.json. */
function shopChanges(shop) {
  const old = readJson(shopFile, null);
  if (JSON.stringify(old) === JSON.stringify(shop)) return [];
  const o = old?.items ?? {};
  const n = shop.items;
  const lines = [];
  const added = Object.keys(n).filter((k) => !(k in o));
  const gone = Object.keys(o).filter((k) => !(k in n));
  if (added.length) lines.push(`${added.length} item(ns) novo(s): ${added.slice(0, 12).join(', ')}${added.length > 12 ? '…' : ''}`);
  if (gone.length) lines.push(`${gone.length} item(ns) saiu(saíram): ${gone.slice(0, 12).join(', ')}${gone.length > 12 ? '…' : ''}`);
  const changed = Object.keys(n).filter((k) => k in o && JSON.stringify(o[k]) !== JSON.stringify(n[k]));
  if (changed.length) lines.push(`${changed.length} item(ns) com nome ou ícone diferente: ${changed.slice(0, 12).join(', ')}${changed.length > 12 ? '…' : ''}`);
  if (!lines.length) lines.push('data/shop.json muda');
  return lines;
}

/**
 * Os itens de data/item-info.json: nome em inglês do app -> nome interno no jogo. O item das builds é o mesmo
 * que a tabela de nomes escolhe (chosen); o que só a loja vende, o mesmo de data/shop.json (shopPool).
 */
function infoPicks(mode, chosen, recipeNames, shopNames) {
  const pool = shopPool(mode);
  const picks = new Map();
  for (const en of recipeNames) picks.set(en, chosen[en] ?? null);
  for (const en of shopNames) if (!picks.has(en)) picks.set(en, pool.get(en)?.name ?? null);
  return picks;
}

/** O que o write (ou o info) muda em data/item-info.json. */
function infoChanges(info) {
  const old = readJson(infoFile, null);
  if (JSON.stringify(old) === JSON.stringify(info)) return [];
  const o = old?.items ?? {};
  const n = info.items;
  const lines = [];
  const list = (names) => `${names.slice(0, 12).join(', ')}${names.length > 12 ? '…' : ''}`;
  const added = Object.keys(n).filter((k) => !(k in o));
  const gone = Object.keys(o).filter((k) => !(k in n));
  const changed = Object.keys(n).filter((k) => k in o && JSON.stringify(o[k]) !== JSON.stringify(n[k]));
  if (added.length) lines.push(`${added.length} item(ns) novo(s): ${list(added)}`);
  if (gone.length) lines.push(`${gone.length} item(ns) saiu(saíram): ${list(gone)}`);
  for (const field of ['stats', 'desc']) {
    const label = field === 'stats' ? 'atributos' : 'descrição';
    for (const l of info.langs) {
      const hit = changed.filter((k) => JSON.stringify(o[k]?.[field]?.[l]) !== JSON.stringify(n[k][field]?.[l]));
      if (hit.length) lines.push(`${label} em ${l}: ${hit.length} item(ns) com texto diferente: ${list(hit)}`);
    }
  }
  if (!lines.length) lines.push('data/item-info.json muda (cabeçalho ou ordem)');
  return lines;
}

/** Quantos itens têm atributos e descrição em cada língua, e o que ficou de fora (para o fim do write e do info). */
function infoSummary({ info, report }) {
  const count = infoCoverage(info);
  const total = Object.keys(info.items).length;
  const per = (field) => info.langs.map((l) => `${l} ${count[field][l]}`).join(', ');
  const lines = [
    `${total} de ${report.total} itens: ${count.stats.en} com atributos, ${count.desc.en} com descrição.`,
    `Atributos por língua: ${per('stats')}.`,
    `Descrição por língua: ${per('desc')}.`,
  ];
  if (report.empty.length) lines.push(`Sem atributo nem descrição no jogo (ficam de fora): ${report.empty.join(', ')}.`);
  const REASON = {
    missing: 'o jogo não tem o texto nessa língua',
    older: 'o modo reescreveu o inglês e a língua só tem o texto do jogo base',
    hole: 'sobrou variável sem número ou marcação',
  };
  const FIELD = { stats: 'atributos', desc: 'descrição' };
  for (const field of ['stats', 'desc']) {
    for (const l of info.langs) {
      for (const reason of Object.keys(REASON)) {
        const hit = report.dropped.filter((d) => d.field === field && d.lang === l && d.reason === reason);
        if (!hit.length) continue;
        const names = hit.map((d) => (reason === 'hole' && d.detail ? `${d.item} (${d.detail})` : d.item));
        lines.push(`Fica em inglês, ${FIELD[field]} em ${l} (${REASON[reason]}): ${names.join(', ')}.`);
      }
    }
  }
  return lines;
}

/** Acha a lembrança do modo pelo nome que o painel usa (português, inglês, a habilidade que ela copia). */
function souvenirFinder(mode) {
  const index = new Map();
  const add = (text, s) => {
    if (!text) return;
    const k = norm(text);
    if (!index.has(k)) index.set(k, new Set());
    index.get(k).add(s.name);
  };
  for (const s of mode.souvenirs) {
    add(s.en, s);
    add(s.ptBr, s);
    for (const a of s.aliases) {
      add(a.en, s);
      add(a.ptBr, s);
    }
  }
  const slug = (t) => norm(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/'/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
  return (text) => index.get(norm(text)) ?? new Set(mode.souvenirs.filter((s) => s.name.endsWith(`_relic_${slug(text)}`)).map((s) => s.name));
}

function souvenirFindings(mode) {
  const find = souvenirFinder(mode);
  const lines = [];
  for (const id of heroesData.order) {
    const seen = new Map();
    for (const s of heroSouvenirs(heroesData.heroes[id])) {
      const parts = isSkip(s.id) ? s.name.split(/\s*,\s*/) : [s.name];
      for (const p of parts) {
        const hits = [...find(p)];
        if (!hits.length) lines.push(`${id}: "${p}" não existe no modo (nome mudou ou saiu?)`);
        else if (!isSkip(s.id)) {
          if (seen.has(hits[0])) lines.push(`${id}: "${seen.get(hits[0])}" e "${p}" são a mesma lembrança no jogo`);
          else seen.set(hits[0], p);
        }
      }
    }
  }
  return lines;
}

/** O que o write muda em data/icons.json e em assets/items. */
function iconChanges(icons) {
  const lines = [];
  const old = readJson(iconsFile, null);
  if (JSON.stringify(old) !== JSON.stringify(icons.manifest)) {
    const o = old?.items ?? {};
    const n = icons.manifest.items;
    for (const k of Object.keys(n)) if (o[k] !== n[k]) lines.push(`${k}: ${o[k] ?? '(sem ícone)'} → ${n[k]}`);
    for (const k of Object.keys(o)) if (!(k in n)) lines.push(`${k}: perde o ícone`);
    if (JSON.stringify(old?.souvenirs) !== JSON.stringify(icons.manifest.souvenirs)) lines.push('ícones das lembranças mudaram');
    if (old?.recipe !== icons.manifest.recipe) lines.push('ícone da receita mudou');
    if (!lines.length) lines.push('data/icons.json muda');
  }
  const onDisk = existsSync(iconDir) ? readdirSync(iconDir).filter((f) => f.endsWith('.png')) : [];
  let changed = 0;
  for (const [file, buf] of icons.files) {
    const p = join(iconDir, file);
    if (!existsSync(p) || !readFileSync(p).equals(buf)) changed++;
  }
  const extra = onDisk.filter((f) => !icons.files.has(f));
  if (changed) lines.push(`${changed} imagem(ns) nova(s) ou mudada(s) em ${ICON_DIR}`);
  if (extra.length) lines.push(`${extra.length} imagem(ns) sobrando em ${ICON_DIR} (o write apaga)`);
  return lines;
}

function bossFindings(mode) {
  const known = new Set(mode.bosses.flatMap((b) => [norm(b.ptBr), norm(b.en)]).filter(Boolean));
  const panel = [...bossesData.bosses.map((b) => b.name), bossesData.final.name];
  return panel
    .map((name) => name.replace(/\s*\(.*\)\s*$/, ''))
    .filter((name) => !known.has(norm(name)) && ![...known].some((k) => k.startsWith(norm(name))))
    .map((name) => `"${name}" não aparece entre os chefes do modo`);
}

function skillFindings(names) {
  const lines = [];
  for (const id of heroesData.order) {
    const plan = skills.heroes[id];
    if (!plan) {
      lines.push(`${id}: sem ordem de habilidades em data/skills.json`);
      continue;
    }
    const pairs = plan.same ?? {};
    const soloKeys = plan.solo ? [...plan.solo.order, plan.solo.ult] : [];
    for (const key of [...plan.order, plan.ult, ...soloKeys, ...Object.keys(pairs)].filter(Boolean)) if (!names.abilities[key]) lines.push(`${id}: "${key}" não existe mais no modo`);
    const hero = Object.keys(names.heroes).find((h) => names.heroes[h].id === id);
    const prefix = hero?.replace(/^npc_dota_hero_/, '');
    const learnable = Object.entries(names.abilities)
      .filter(([k]) => prefix && (k.startsWith(`${prefix}_`) || k.includes(`_${prefix}_`)))
      .map(([k, v]) => ({ k, ...v }));
    for (const a of learnable) {
      if (pairs[a.k]) continue;
      if (a.ultimate && a.k !== plan.ult) lines.push(`${id}: a ult agora é "${a.k}" (${a.name})`);
      if (!a.ultimate && !plan.order.includes(a.k)) lines.push(`${id}: habilidade nova fora da ordem: "${a.k}" (${a.name})`);
    }
  }
  return lines;
}

/** Itens e habilidades que o jogo mandou nas partidas guardadas e a tabela não conhece. */
function routeFindings(names, mode) {
  // Habilidade que o modo define para o herói (como as que o Invoker invoca) não é desconhecida.
  const inMode = new Set(Object.values(mode.abilities).flatMap((e) => e.abilities.map((a) => a.name)));
  const dir = join(userDir, 'trajetos');
  if (!existsSync(dir)) return { count: 0, lines: [] };
  const files = readdirSync(dir).filter((f) => f.endsWith('.json'));
  const items = new Map();
  const abilities = new Map();
  for (const f of files) {
    const route = readJson(join(dir, f), null);
    if (!route) continue;
    for (const it of route.unknownItems ?? []) items.set(it, (items.get(it) ?? 0) + 1);
    const hero = Object.keys(names.heroes).find((h) => names.heroes[h].name === route.hero);
    const prefix = hero?.replace(/^npc_dota_hero_/, '');
    for (const ab of route.abilities ?? []) {
      // Só as do próprio herói: minigames e o renascer do modo também chegam como habilidade.
      if (!prefix || !ab.startsWith(`${prefix}_`) || names.abilities[ab] || inMode.has(ab)) continue;
      abilities.set(ab, (abilities.get(ab) ?? 0) + 1);
    }
  }
  const lines = [
    ...[...items].map(([it, n]) => `item ${it} (${n} partida(s))${names.items[it] ? `: agora a tabela conhece, é "${names.items[it]}"` : ': o modo também não conhece'}`),
    ...[...abilities].map(([ab, n]) => `habilidade ${ab} (${n} partida(s)): não está na tabela`),
  ];
  return { count: files.length, lines };
}

function inputChanges(saved, mode) {
  const before = saved?.inputs ?? {};
  const now = Object.fromEntries(mode.inputs.map((i) => [i.file, i.sha1]));
  return [
    ...Object.keys(now).filter((f) => !(f in before)).map((f) => `novo: ${f}`),
    ...Object.keys(before).filter((f) => !(f in now)).map((f) => `sumiu: ${f}`),
    ...Object.keys(now).filter((f) => f in before && before[f] !== now[f]).map((f) => `mudou: ${f}`),
  ];
}

/* ------------------------------------------------------------ palpite de ato */

const ACT_SPACING = 400;

/**
 * Quanto o palpite de ato pelo lugar do mapa acertou em cada partida guardada. Cada ponto do trajeto tem o
 * palpite e o ato que o painel mostrava. Desde a 0.18.0 o painel não usa o palpite: o ato vem da foto da loja
 * (a fase escrita no alto da tela) ou do toque do jogador, e a comparação mede o palpite de verdade. Nos
 * trajetos mais antigos (sem `acts: 'photo'`), o ato do painel era o próprio palpite: aparecem marcados, e
 * `--write` não aprende nada com eles.
 */
function actsReport(write) {
  const dir = join(userDir, 'trajetos');
  const files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.json')).sort() : [];
  if (!files.length) fail(`Nenhuma partida guardada em ${dir}. Jogue uma partida com "Preencher sozinho" ligado.`);
  const actsFile = join(dataDir, 'acts.json');
  const acts = readJson(actsFile);
  const points = acts.points.map((p) => [...p]);
  let added = 0;
  let old = 0;
  for (const f of files) {
    const route = readJson(join(dir, f), null);
    if (!route?.samples?.length) continue;
    const trusted = route.acts === 'photo';
    if (!trusted) old++;
    const byAct = {};
    let other = 0;
    let none = 0;
    for (const [, x, y, guess, stage, seen] of route.samples) {
      const row = (byAct[stage] ??= { n: 0, same: 0, seen: 0 });
      row.n++;
      if (seen) row.seen++;
      if (!guess) none++;
      else if (guess === stage) row.same++;
      else other++;
      // Só entra ponto de trajeto novo, e só onde o ato veio da foto da loja.
      if (write && trusted && seen && !points.some(([px, py]) => Math.hypot(px - x, py - y) < ACT_SPACING)) {
        points.push([x, y, stage]);
        added++;
      }
    }
    say(`\n${f} (${route.hero ?? 'herói?'}, ${route.samples.length} pontos)${trusted ? '' : ' [antigo: o ato do painel era o próprio palpite]'}`);
    for (const [stage, r] of Object.entries(byAct)) {
      say(`  ato ${stage}: palpite igual ao painel em ${Math.round((100 * r.same) / r.n)}% (${r.same}/${r.n})${trusted ? `; ato pela foto da loja em ${r.seen} ponto(s)` : ''}`);
    }
    say(`  pontos sem palpite (longe de tudo o que é conhecido): ${none}`);
    say(`  pontos em que o palpite dizia outro ato: ${other}`);
  }
  if (old) say(`\n${old} trajeto(s) antigo(s): neles a conta acima compara o palpite com ele mesmo e não prova nada.`);
  if (write) {
    acts.points = points;
    writeFileSync(actsFile, `{${JSON.stringify({ note: acts.note, radius: acts.radius, settle: acts.settle }).slice(1, -1)},"points":[\n${points.map((p) => `  ${JSON.stringify(p)}`).join(',\n')}\n]}\n`);
    say(`\nGravei ${actsFile}: ${added} ponto(s) novo(s), ${points.length} no total. Só entram pontos de trajetos novos em que o ato veio da foto da loja.`);
  }
  console.log(out.join('\n'));
}

/* ------------------------------------------------------------------------ main */

if (command === 'acts') {
  actsReport(rest.includes('--write'));
  process.exit(0);
}
if (!['check', 'write', 'shop', 'info', 'abilities', 'dump'].includes(command)) {
  fail('Uso: npm run mode -- check | write | shop | info | abilities | dump [--dota "<pasta do Dota 2>"]  ou  npm run mode -- acts [--write]');
}
const dotaInput = option('--dota') ?? DEFAULT_DOTA;
const folders = gameFolders(dotaInput);
if (!folders) fail(`Não achei o modo Circo da Loucura em "${dotaInput}". Passe a pasta do Dota 2 com --dota "<pasta>".`);
// Os textos do app (dicas, notas dos heróis, chefes, metas) para achar as habilidades de fora do modo
// que eles citam. Nome de uma palavra só entra pela lista: palavra comum ("Força", "Escudo") não é nome.
const MENTION_FILES = ['heroes', 'tips', 'bosses', 'perks', 'teams'];
const MENTION_SINGLE_WORDS = [
  'Alacridade', 'Alvorada', 'Baluarte', 'Curiosidade', 'Devastar', 'Entrelaçar', 'Escapismo', 'Fervor',
  'Invocar', 'Lançamento!', 'Libertar', 'Luminosidade', 'Rebatiro', 'Rebote', 'Sobrefortalecer', 'Sumiço',
  'Surto', 'Torrente', 'Vácuo',
];
const mentionText = MENTION_FILES.map((f) => (existsSync(join(dataDir, `${f}.json`)) ? readFileSync(join(dataDir, `${f}.json`), 'utf8') : '')).join('\n');
const mode = extractMode(folders.mode, existsSync(join(folders.base, 'pak01_dir.vpk')) ? folders.base : null, {
  mentionText,
  mentionSingleWords: MENTION_SINGLE_WORDS,
});

if (command === 'dump') {
  process.stdout.write(`${JSON.stringify(mode, null, 1)}\n`);
  process.exit(0);
}

if (command === 'abilities') {
  // Só as habilidades com aprimoramento: grava data/augments.json e os desenhos delas, e não toca em mais nada.
  // Só os heróis que o app tem (os outros não têm id na tabela de nomes).
  const heroIds = Object.fromEntries(Object.entries(readJson(namesFile, { heroes: {} }).heroes ?? {}).flatMap(([npc, h]) => (h.id ? [[npc, h.id]] : [])));
  const built = buildAbilityIcons({ mode, heroIds, images: openItemImages(folders.mode, mode.baseGameUsed ? folders.base : null) });
  writeFileSync(augmentsFile, `${JSON.stringify(built.manifest, null, 2)}\n`);
  mkdirSync(abilityDir, { recursive: true });
  for (const f of readdirSync(abilityDir)) if (f.endsWith('.png') && !built.files.has(f)) rmSync(join(abilityDir, f));
  let written = 0;
  for (const [file, buf] of built.files) {
    const p = join(abilityDir, file);
    if (!existsSync(p) || !readFileSync(p).equals(buf)) {
      writeFileSync(p, buf);
      written++;
    }
  }
  console.log(`Modo lido de: ${folders.mode}`);
  for (const line of built.problems) console.log(`Aviso: ${line}`);
  console.log(`Gravei ${augmentsFile} (${Object.keys(built.manifest.heroes).length} heróis, ${built.files.size} habilidades) e ${written} desenho(s) em ${ABILITY_DIR}.`);
  console.log('Agora rode "npm test".');
  process.exit(0);
}

/** A árvore como fica em data/tree.json. */
function treeData(mode) {
  if (!mode.tree) return null;
  return {
    note: 'Árvore da Troca Estranha lida do jogo por "npm run mode -- write" (não edite à mão). Custo do ponto: first + step × pontos já comprados; max = limite de pontos.',
    pointCost: mode.tree.pointCost,
    rows: mode.tree.rows,
  };
}

/** O que mudou na árvore desde a última gravação. */
function treeFindings(tree) {
  if (!tree) return ['Não consegui ler a árvore (precisa do pacote do jogo base; veja os avisos do leitor).'];
  const old = readJson(treeFile, null);
  if (!old) return ['data/tree.json ainda não existe ("write" grava).'];
  const lines = [];
  for (const k of ['first', 'step', 'max']) {
    if (old.pointCost?.[k] !== tree.pointCost[k]) lines.push(`custo dos pontos, ${k}: ${old.pointCost?.[k]} -> ${tree.pointCost[k]}`);
  }
  const oldRows = new Map((old.rows ?? []).map((r) => [r.id, r]));
  for (const row of tree.rows) {
    const before = oldRows.get(row.id);
    if (!before) { lines.push(`linha nova: ${row.names['pt-BR'] ?? row.id}`); continue; }
    row.nodes.forEach((n, i) => {
      const b = before.nodes[i];
      const label = `${row.names['pt-BR'] ?? row.id} ${i + 1}`;
      if (!b) lines.push(`${label}: melhoria nova (${n.names['pt-BR']})`);
      else if (b.cost !== n.cost || b.type !== n.type || b.value !== n.value) {
        lines.push(`${label}: ${b.names['pt-BR']} ${b.value} (${b.cost} pt) -> ${n.names['pt-BR']} ${n.value} (${n.cost} pt)`);
      } else if (JSON.stringify(b.names) !== JSON.stringify(n.names) || JSON.stringify(b.desc) !== JSON.stringify(n.desc)) {
        lines.push(`${label}: texto mudou`);
      }
    });
    if (before.nodes.length > row.nodes.length) lines.push(`${row.names['pt-BR'] ?? row.id}: perdeu ${before.nodes.length - row.nodes.length} melhoria(s)`);
    oldRows.delete(row.id);
  }
  for (const r of oldRows.values()) lines.push(`linha sumiu: ${r.names?.['pt-BR'] ?? r.id}`);
  return lines;
}

/** "Liberar" de cada herói (data/heroes.json, escrito à mão) contra a lista de heróis pagos do jogo. */
function unlockFindings(mode) {
  if (!mode.tree?.heroUnlocks) return [];
  const paid = new Map(mode.tree.heroUnlocks.map((u) => [`npc_dota_hero_${u.hero.replace(/^npc_dota_hero_/, '')}`, u]));
  const names = readJson(namesFile, { heroes: {} }).heroes;
  const heroes = readJson(join(dataDir, 'heroes.json'), { heroes: {} }).heroes;
  const lines = [];
  for (const [internal, h] of Object.entries(names)) {
    const mine = h.id && heroes[h.id];
    if (!mine) continue;
    const u = paid.get(internal);
    const game = u ? `${u.cost} Engrenagens${u.afterAct2Chapter2 ? ', depois do capítulo 2 do Ato 2' : ''}` : 'grátis';
    const free = /grátis/i.test(mine.unlock ?? '');
    if (free === !!u || (u && !String(mine.unlock).includes(String(u.cost)))) lines.push(`${h.name}: dados "${mine.unlock}", jogo ${game}`);
  }
  return lines;
}

const tree = treeData(mode);
const treeChanges = treeFindings(tree);
const treeStale = !tree || treeChanges.length > 0;

const { added: newRecipes, notes: recipeNotes } = recipeAdditions(mode);
const recipesOnDisk = Object.keys(recipes);
Object.assign(recipes, newRecipes);
const { names, chosen, byName } = buildNames(mode);
const oldNames = readJson(namesFile, null);
const saved = readJson(sourceFile, null);
const nameChanges = diffNames(oldNames, names);
const missing = Object.entries(chosen).filter(([, v]) => !v).map(([en]) => en);
const { i18n, fallbacks: i18nFallbacks } = buildI18n(mode, names, chosen, byName);
const i18nChanges = diffI18n(readJson(i18nFile, null), i18n);
const icons = buildIcons({
  mode,
  chosen,
  recipes,
  heroesData,
  findSouvenir: souvenirFinder(mode),
  images: openItemImages(folders.mode, mode.baseGameUsed ? folders.base : null),
  shopItems: shopPool(mode),
});
const iconChangeLines = iconChanges(icons);
const shop = buildShop(shopPool(mode), icons.shop);
const shopChangeLines = shopChanges(shop);
const itemInfo = buildItemInfo({ picks: infoPicks(mode, chosen, Object.keys(recipes), Object.keys(shop.items)), texts: mode.itemTexts, langs: LANGS });
const infoChangeLines = infoChanges(itemInfo.info);
const staleTable =
  nameChanges.length || missing.length || Object.keys(newRecipes).length || treeStale || i18nChanges.length || iconChangeLines.length || shopChangeLines.length;
const stale = staleTable || infoChangeLines.length;

say(`Modo lido de: ${folders.mode}`);
say(`${mode.counts.items} itens, ${mode.counts.heroes} heróis, ${mode.counts.souvenirs} lembranças, ${mode.counts.bosses} chefes.`);
if (!mode.baseGameUsed) say('Aviso: sem o pacote do jogo base (pak01_dir.vpk): faltam nomes e custos dos itens básicos.');
for (const w of mode.warnings) say(`Aviso do leitor: ${w}`);

section('Arquivos do jogo que mudaram desde a última gravação', saved ? inputChanges(saved, mode) : ['(nunca gravado: rode "npm run mode -- write")']);
section('Tabela de nomes (data/game-names.json): o que "write" muda', nameChanges);
section('Itens do painel sem nome interno no modo', missing);
section(
  'Itens que as builds e dicas usam e data/recipes.json ainda não tem ("write" acrescenta, com as peças)',
  [...Object.entries(newRecipes).map(([en, r]) => `${en}: ${r.cost} de ouro${r.components ? ` = ${r.components.join(' + ')} + receita ${r.recipe}` : ''}`), ...recipeNotes],
);
section('Receitas e custos: painel × jogo (só aviso; recipes.json é escrito à mão)', recipeDiffs(chosen, byName));
section(
  'Nome em português: o painel original escreve diferente do jogo (o app já mostra o do jogo)',
  Object.entries(names.ptBr).filter(([en, pt]) => ptPanel[en] && ptPanel[en] !== pt).map(([en, pt]) => `${en}: painel "${ptPanel[en]}", jogo "${pt}"`),
);
section(
  'Heróis jogáveis sem dados no painel (patch trouxe herói novo: npm run heroes, roteiro na skill)',
  mode.heroes.filter((h) => h.inHeroList && h.en && !names.heroes[h.name]?.id).map((h) => `${h.en} (${h.name})`),
);
section('Habilidades e ordem (data/skills.json)', skillFindings(names));
section('Lembranças das dicas (data/heroes.json)', souvenirFindings(mode));
section('Chefes (data/bosses.json)', bossFindings(mode));
section('Árvore da Troca Estranha (data/tree.json): o que "write" muda', treeChanges);
section('Nomes nas 5 línguas do app (data/game-names-i18n.json): o que "write" muda', i18nChanges);
section(`Ícones (data/icons.json e ${ICON_DIR}): o que "write" muda`, iconChangeLines);
section('Ícones que faltam', icons.problems);
section('Itens da loja fora das builds (data/shop.json): o que "write" ou "shop" muda', shopChangeLines);
section('O que cada item faz (data/item-info.json): o que "write" ou "info" muda', infoChangeLines);
section('O que cada item faz: texto em inglês com buraco, a linha saiu (só aviso; confira o item no jogo)', itemInfo.report.holes);
{
  const count = (o) => LANGS.filter((l) => l !== 'en').map((l) => `${l} ${o[l] ?? 0}`).join(', ');
  section('Nomes que o jogo não traduz e ficam em inglês (só aviso)', [
    `no arquivo do app: ${count(i18nFallbacks)}`,
    `em tudo o que o leitor viu: ${count(mode.notes?.nameFallbacks ?? {})}`,
  ]);
}
section('Liberar heróis: data/heroes.json × jogo (só aviso; heroes.json é escrito à mão)', unlockFindings(mode));
const routes = routeFindings(names, mode);
section(`O que o jogo mandou nas partidas guardadas (${routes.count} trajeto(s)) e a tabela não conhece`, routes.lines);
section('Itens próprios do modo que nenhuma build do painel usa', newShopItems(mode, chosen), 60);

if (command === 'write') {
  writeFileSync(namesFile, `${JSON.stringify(names, null, 2)}\n`);
  writeFileSync(i18nFile, `${JSON.stringify(i18n, null, 2)}\n`);
  if (tree) writeFileSync(treeFile, `${JSON.stringify(tree, null, 2)}\n`);
  if (Object.keys(newRecipes).length) writeFileSync(recipesFile, `${JSON.stringify(recipes, null, 2)}\n`);
  writeFileSync(iconsFile, `${JSON.stringify(icons.manifest, null, 2)}\n`);
  mkdirSync(iconDir, { recursive: true });
  for (const f of readdirSync(iconDir)) if (f.endsWith('.png') && !icons.files.has(f)) rmSync(join(iconDir, f));
  for (const [file, buf] of icons.files) {
    const p = join(iconDir, file);
    if (!existsSync(p) || !readFileSync(p).equals(buf)) writeFileSync(p, buf);
  }
  const source = {
    note: 'Arquivos do modo lidos pela última vez por "npm run mode -- write", com o SHA-1 de cada um. Serve para o check dizer o que um patch mudou.',
    generatedAt: new Date().toISOString(),
    inputs: sortKeys(Object.fromEntries(mode.inputs.map((i) => [i.file, i.sha1]))),
  };
  writeFileSync(sourceFile, `${JSON.stringify(source, null, 2)}\n`);
  say(`\nGravei ${namesFile}, ${i18nFile}${tree ? `, ${treeFile}` : ''}, ${iconsFile} (${icons.files.size} ícones em ${ICON_DIR}) e ${sourceFile}${Object.keys(newRecipes).length ? ` e acrescentei ${Object.keys(newRecipes).length} item(ns) a ${recipesFile}` : ''}.`);
  writeFileSync(shopFile, `${JSON.stringify(shop, null, 2)}\n`);
  writeFileSync(infoFile, `${JSON.stringify(itemInfo.info, null, 2)}\n`);
  say(`Gravei ${infoFile}: ${infoSummary(itemInfo).join('\n  ')}`);
  say('Agora rode "npm test" e "npm run test:migration".');
} else if (command === 'shop') {
  // Só os itens da loja que nenhuma build usa: grava data/shop.json e os ícones deles, e não toca em mais nada
  // (nomes, árvore, receitas e os outros ícones ficam como estão, mesmo com patch novo à espera do write).
  writeFileSync(shopFile, `${JSON.stringify(shop, null, 2)}\n`);
  mkdirSync(iconDir, { recursive: true });
  let written = 0;
  for (const file of new Set(Object.values(icons.shop))) {
    const buf = icons.files.get(`${file}.png`);
    const p = join(iconDir, `${file}.png`);
    if (buf && (!existsSync(p) || !readFileSync(p).equals(buf))) {
      writeFileSync(p, buf);
      written++;
    }
  }
  say(`\nGravei ${shopFile} (${Object.keys(shop.items).length} itens) e ${written} ícone(s) em ${ICON_DIR}.`);
  say('Agora rode "npm test".');
} else if (command === 'info') {
  // Só o que cada item faz: grava data/item-info.json e não toca em mais nada. Com patch novo à espera do
  // write, fica nos itens que data/recipes.json e data/shop.json já têm no disco (o write acerta o resto).
  const shopOnDisk = Object.keys(readJson(shopFile, { items: {} }).items ?? {});
  const onDisk = buildItemInfo({ picks: infoPicks(mode, chosen, recipesOnDisk, shopOnDisk), texts: mode.itemTexts, langs: LANGS });
  const text = `${JSON.stringify(onDisk.info, null, 2)}\n`;
  writeFileSync(infoFile, text);
  say(`\nGravei ${infoFile} (${Math.round(Buffer.byteLength(text) / 1024)} KB): ${infoSummary(onDisk).join('\n  ')}`);
  say('Agora rode "npm test".');
} else if (staleTable) {
  say('\nA tabela está desatualizada: rode "npm run mode -- write".');
} else if (stale) {
  say('\nSó data/item-info.json está desatualizado: rode "npm run mode -- info" (ou "write").');
}

console.log(out.join('\n'));
if (command === 'check' && stale) process.exit(1);
