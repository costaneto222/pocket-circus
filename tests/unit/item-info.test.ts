// O que cada item faz (data/item-info.json, gerado por "npm run mode -- write" ou "npm run mode -- info"): a forma
// do arquivo, a cobertura e nenhum resto da marcação do jogo. O texto é da Valve, tirado dos arquivos do jogo:
// aqui não se confere o que ele diz, só que chegou inteiro e limpo para a tela. No fim, a montagem
// (scripts/mode/item-info.mjs) com textos de mentira: o que fazer com variável sem número e tradução velha.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import heroesJson from '../../data/heroes.json';
import infoJson from '../../data/item-info.json';
import recipesJson from '../../data/recipes.json';
import shopJson from '../../data/shop.json';
import { buildItemInfo, describe, formatValue, statLine, type ItemTexts } from '../../scripts/mode/item-info.mjs';

type Lang = 'en' | 'pt-BR' | 'es-ES' | 'es-419' | 'ru';
interface ItemInfo {
  stats?: Partial<Record<Lang, string[]>>;
  desc?: Partial<Record<Lang, string>>;
}
interface InfoFile {
  note: string;
  langs: Lang[];
  items: Record<string, ItemInfo>;
}
interface BuildItems {
  items?: { name: string }[];
}

const info = infoJson as unknown as InfoFile;
const heroes = heroesJson as unknown as { order: string[]; heroes: Record<string, BuildItems & { solo?: BuildItems }> };
const recipes = Object.keys(recipesJson as unknown as Record<string, unknown>);
const shop = Object.keys((shopJson as unknown as { items: Record<string, unknown> }).items);
const LANGS: Lang[] = ['en', 'pt-BR', 'es-ES', 'es-419', 'ru'];
const entries = Object.entries(info.items);

/** Cada texto do arquivo (linha de atributo ou linha da descrição), com onde ele está. */
function* lines(): Generator<{ where: string; field: 'stats' | 'desc'; text: string }> {
  for (const [name, item] of entries) {
    for (const lang of LANGS) {
      for (const text of item.stats?.[lang] ?? []) yield { where: `${name}, atributos em ${lang}`, field: 'stats', text };
      const desc = item.desc?.[lang];
      if (desc !== undefined) for (const text of desc.split('\n')) yield { where: `${name}, descrição em ${lang}`, field: 'desc', text };
    }
  }
}

const item = (name: string): ItemInfo => {
  const found = info.items[name];
  assert.ok(found, `${name} sem entrada (rode "npm run mode -- info")`);
  return found;
};

test('o que cada item faz: as 5 línguas, só atributos e descrição, inglês sempre, nada vazio', () => {
  assert.deepEqual(info.langs, LANGS);
  assert.ok(info.note.trim(), 'sem a nota de que o arquivo é gerado');
  assert.ok(entries.length > 0, 'arquivo vazio (rode "npm run mode -- info")');
  for (const [name, entry] of entries) {
    const fields = Object.keys(entry);
    assert.ok(fields.length > 0, `${name} sem nada: item assim fica fora do arquivo`);
    for (const field of fields) assert.ok(field === 'stats' || field === 'desc', `${name}: campo ${field}`);
    for (const field of ['stats', 'desc'] as const) {
      const byLang = entry[field];
      if (!byLang) continue;
      for (const lang of Object.keys(byLang)) assert.ok(LANGS.includes(lang as Lang), `${name}: ${field} em ${lang}`);
      assert.ok(byLang.en !== undefined, `${name}: ${field} sem inglês`);
    }
    for (const lang of LANGS) {
      const stats = entry.stats?.[lang];
      if (stats) {
        assert.ok(Array.isArray(stats) && stats.length > 0, `${name}: atributos vazios em ${lang}`);
        // A língua só entra com todas as linhas do inglês, e o número de cada linha é o mesmo.
        assert.equal(stats.length, entry.stats!.en!.length, `${name}: atributos em ${lang} com outra quantidade de linhas`);
        stats.forEach((line, i) => {
          const english = entry.stats!.en![i]!;
          if (/^[+-]/.test(english)) assert.equal(line.split(' ')[0], english.split(' ')[0], `${name}: número diferente em ${lang}`);
        });
      }
      const desc = entry.desc?.[lang];
      if (desc !== undefined) assert.ok(typeof desc === 'string' && desc.trim(), `${name}: descrição vazia em ${lang}`);
    }
  }
});

test('o que cada item faz: só itens do painel e da loja, quase todos, e todos os que as builds usam', () => {
  const known = new Set([...recipes, ...shop]);
  for (const [name] of entries) assert.ok(known.has(name), `${name} não está em recipes.json nem em shop.json`);
  const covered = [...known].filter((name) => info.items[name]).length;
  assert.ok(covered >= known.size * 0.95, `só ${covered} de ${known.size} itens com entrada`);
  const missing = new Set<string>();
  for (const id of heroes.order) {
    const hero = heroes.heroes[id]!;
    for (const used of [...(hero.items ?? []), ...(hero.solo?.items ?? [])]) if (!info.items[used.name]) missing.add(used.name);
  }
  assert.deepEqual([...missing], [], 'item de build sem entrada');
  assert.deepEqual(Object.keys(info.items), [...Object.keys(info.items)].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)), 'chaves fora de ordem');
});

test('o que cada item faz: nenhum resto da marcação do jogo', () => {
  for (const { where, text } of lines()) {
    assert.doesNotMatch(text, /[<>]/, `tag: ${where}: ${text}`);
    assert.doesNotMatch(text, /%[A-Za-z_]\w*%/, `variável sem número: ${where}: ${text}`);
    assert.doesNotMatch(text, /\$[A-Za-z_]/, `nome de atributo sem texto: ${where}: ${text}`);
    assert.doesNotMatch(text, /[{}]/, `chave do jogo: ${where}: ${text}`);
    assert.doesNotMatch(text, /&[a-z]+;|&#\d+;/i, `entidade: ${where}: ${text}`);
    assert.doesNotMatch(text, /(Em inglês|En inglés)\s*:/i, `nome em inglês no fim da tradução: ${where}: ${text}`);
  }
});

test('o que cada item faz: linhas curtas de atributo, descrição sem linha vazia, título em linha própria', () => {
  for (const { where, field, text } of lines()) {
    assert.ok(text.length > 0, `linha vazia: ${where}`);
    assert.equal(text, text.trim(), `espaço na ponta: ${where}: "${text}"`);
    assert.doesNotMatch(text, /\s{2}|[\t\r\u00a0]/, `espaço repetido ou estranho: ${where}: "${text}"`);
    if (field === 'stats') {
      assert.ok(text.length <= 80, `linha de atributo longa (${text.length}): ${where}: ${text}`);
      assert.match(text, /^[+\-\p{L}\p{N}]/u, `começo estranho: ${where}: ${text}`);
      assert.match(text, /\d/, `linha de atributo sem número: ${where}: ${text}`);
      assert.doesNotMatch(text, /\*\*|\n/, `marca em linha de atributo: ${where}: ${text}`);
      // Sem espaço antes do % e um espaço só entre o número e o nome: "+25% Magic Resistance".
      if (/^[+-]/.test(text)) assert.match(text, /^[+-]\d[\d./]*%? \S/, `formato: ${where}: ${text}`);
    } else if (text.includes('**')) {
      assert.match(text, /^\*\*[^*]+\*\*$/, `** fora de um título inteiro: ${where}: ${text}`);
    }
  }
});

test('o que cada item faz: itens conhecidos saem como o jogo mostra', () => {
  const bkb = item('Black King Bar');
  // $str vira o nome do atributo na língua; o número é o do item.
  assert.ok(bkb.stats?.en?.includes('+10 Strength'), `Black King Bar: ${bkb.stats?.en?.join(' | ')}`);
  assert.ok(bkb.stats?.['pt-BR']?.some((line) => /^\+\d+ de Força$/.test(line)), `Black King Bar em pt-BR: ${bkb.stats?.['pt-BR']?.join(' | ')}`);
  const avatar = bkb.desc?.en?.split('\n') ?? [];
  assert.equal(avatar[0], '**Active: Avatar**');
  // Um valor por nível, e o <span> do jogo sem a marca.
  assert.ok(avatar.some((line) => /^Duration: 9\/8\/7s$/.test(line)), avatar.join(' | '));
  assert.ok(avatar.includes('Dispel Type: Basic Dispel'), avatar.join(' | '));
  assert.match(bkb.desc?.['pt-BR'] ?? '', /^\*\*Ativa: Avatar\*\*\n/);

  assert.match(item('Vanguard').desc?.en ?? '', /^\*\*Passive: Damage Block\*\*$/m);
  // O jogo guarda a perda de armadura como número negativo e mostra sem o sinal.
  const desolator = item('Desolator').desc?.en ?? '';
  assert.match(desolator, /^\*\*Passive: Corruption\*\*$/m);
  assert.match(desolator, /armor by \d+ for \d+ seconds/);
  // "%+$evasion": o % vai para depois do número.
  assert.ok(item('Butterfly').stats?.en?.some((line) => /^\+\d+% Evasion$/.test(line)), item('Butterfly').stats?.en?.join(' | '));
  // Item que só a loja vende, com um valor por nível; item próprio do modo.
  assert.ok(item('Dagon').stats?.en?.some((line) => /^\+\d+(\/\d+){4} /.test(line)), item('Dagon').stats?.en?.join(' | '));
  assert.match(item('Stygian Desolator').desc?.en ?? '', /^\*\*Greater Corruption\*\*\n/);
  assert.ok(item("Arcanist's Armor").desc?.en?.includes('**Passive: Consecrated**'));
});

/* ------------------------------------------------------------------ a montagem, com textos de mentira */

test('montagem: o número como o jogo mostra', () => {
  assert.equal(formatValue('9 8 7'), '9/8/7');
  assert.equal(formatValue('7.0'), '7');
  assert.equal(formatValue('.5'), '0.5');
  assert.equal(formatValue('5.000000 5.0'), '5', 'níveis iguais viram um só');
  assert.equal(formatValue('-6', { abs: true }), '6');
  assert.equal(formatValue('DOTA_UNIT_TARGET_HERO'), null);
  assert.equal(formatValue(undefined), null);
});

test('montagem: a linha de atributo', () => {
  const names: Record<string, string> = { str: 'de Força', spell_resist: 'Magic Resistance', attack_range: "Attack Range <font color='#7d7d7d'>(Ranged Only)</font>" };
  const variable = (name: string): string | null => names[name] ?? null;
  assert.equal(statLine('+$str', '10 15 20', variable), '+10/15/20 de Força');
  assert.equal(statLine('%+$spell_resist', '25', variable), '+25% Magic Resistance');
  assert.equal(statLine('+$attack_range', '140', variable), '+140 Attack Range (Ranged Only)');
  assert.equal(statLine('+Move Speed (Melee Heroes)', '55', variable), '+55 Move Speed (Melee Heroes)');
  assert.equal(statLine("-<font color='#e03e2e'>Mana</font>", '200', variable), '-200 Mana');
  assert.equal(statLine('+$str', '-5', variable), '-5 de Força');
  assert.equal(statLine('FADE TIME:', '1.25', variable), 'FADE TIME: 1.25');
  // Só a primeira linha: uma tradução traz o nome em inglês de outro item depois de uma quebra.
  assert.equal(statLine('+de maná\n\nEn inglés: <b>Keen Optic</b>.', '2.25', variable), '+2.25 de maná');
  assert.equal(statLine('+$unknown', '5', variable), null, 'atributo sem nome na língua');
  assert.equal(statLine('+$str', 'x', variable), null, 'valor que não é número');
});

test('montagem: a descrição, e o que sai quando sobra buraco', () => {
  const values: Record<string, string> = { resist: '60', duration: '9 8 7', armor: '-6', abilitycooldown: '95' };
  const valueOf = (name: string): string | undefined => values[name.toLowerCase()];
  const raw =
    '<h1>Active: Avatar</h1> Grants %resist%%% resistance.  <br><br>Duration: %duration%s <br>Type: <span class="GameplayValues">Basic</span>' +
    "\nEm inglês: <b><font color='#F2A93E'>Black King Bar</font></b>";
  assert.deepEqual(describe(raw, valueOf), { text: '**Active: Avatar**\nGrants 60% resistance.\nDuration: 9/8/7s\nType: Basic', holes: [] });
  assert.equal(describe('Reduces armor by %armor% (%AbilityCooldown%s).', valueOf).text, 'Reduces armor by 6 (95s).');
  assert.equal(describe('Un %resist% %% de daño.\n\nEn inglés: <b>X</b>.', valueOf).text, 'Un 60 % de daño.');
  assert.equal(describe('<h1>A ** B</h1>one ** two', valueOf).text, '**A B**\none * two', '** só nos títulos');
  // Variável sem número ou marcação que sobrou: a língua fica de fora; no inglês sai só a linha (e o título sem texto).
  const holed = '<h1>One</h1> fine %resist%.\n\n<h1>Two</h1> broken %missing%.<br>also {s:value}';
  assert.deepEqual(describe(holed, valueOf), { text: null, holes: ['%missing%', 'also {s:value}'] });
  assert.equal(describe(holed, valueOf, { dropHoles: true }).text, '**One**\nfine 60.');
  assert.equal(describe('if a < b then %resist%', valueOf).text, null, 'sinal de menor não é tag: fica de fora');
});

test('montagem: tradução mais velha que o inglês fica de fora, e a do item base só com o inglês igual', () => {
  const desc = (name: string): string => `DOTA_Tooltip_ability_${name}_Description`;
  const loc: Record<string, Record<string, [text: string, level: number]>> = {
    en: {
      [desc('item_a')]: ['<h1>P</h1> does %x%', 0],
      DOTA_Tooltip_ability_item_a_x: ['+$str', 2],
      dota_ability_variable_str: ['Strength', 2],
      [desc('item_dc_b')]: ['same %x%', 0],
      [desc('item_b')]: ['same %x%', 2],
      [desc('item_dc_c')]: ['mode text %x%', 0],
      [desc('item_c')]: ['base text %x%', 2],
      DOTA_Tooltip_ability_item_zero_x: ['+$str', 2],
    },
    'pt-BR': {
      [desc('item_a')]: ['texto do jogo base %x%', 2],
      DOTA_Tooltip_ability_item_a_x: ['+$str', 2],
      dota_ability_variable_str: ['de Força', 2],
      [desc('item_b')]: ['igual %x%', 2],
      [desc('item_c')]: ['texto base %x%', 2],
    },
  };
  const texts: ItemTexts = {
    source: (name) => ({ name, values: [['x', name === 'item_zero' ? '0' : '3']], root: {} }),
    text: (lang, key) => {
      const hit = loc[lang]?.[key];
      return hit ? { text: hit[0], level: hit[1] } : null;
    },
  };
  const picks = new Map<string, string | null>([['B', 'item_dc_b'], ['A', 'item_a'], ['C', 'item_dc_c'], ['Zero', 'item_zero'], ['Gone', null]]);
  const { info, report } = buildItemInfo({ picks, texts, langs: ['en', 'pt-BR'] });
  assert.deepEqual(Object.keys(info.items), ['A', 'B', 'C'], 'em ordem, e sem os itens sem texto');
  // A: o modo reescreveu o inglês (nível 0) e o português é o do jogo base (nível 2): descrição só em inglês.
  assert.deepEqual(info.items.A, { stats: { en: ['+3 Strength'], 'pt-BR': ['+3 de Força'] }, desc: { en: '**P**\ndoes 3' } });
  // B: item do modo sem tradução, com o mesmo inglês do item base: usa a tradução do base.
  assert.deepEqual(info.items.B, { desc: { en: 'same 3', 'pt-BR': 'igual 3' } });
  // C: o inglês do modo é outro texto: a tradução do base descreve outro item.
  assert.deepEqual(info.items.C, { desc: { en: 'mode text 3' } });
  assert.deepEqual(report.empty, ['Gone', 'Zero'], 'atributo com valor zero não é linha');
  assert.deepEqual(report.dropped, [
    { item: 'A', field: 'desc', lang: 'pt-BR', reason: 'older' },
    { item: 'C', field: 'desc', lang: 'pt-BR', reason: 'missing' },
  ]);
});
