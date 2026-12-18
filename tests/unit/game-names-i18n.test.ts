// Nomes oficiais do jogo nas 5 línguas do app (data/game-names-i18n.json, gerado por "npm run mode -- write").
import assert from 'node:assert/strict';
import test from 'node:test';
import i18nJson from '../../data/game-names-i18n.json';
import { allSouvenirs, DATA } from '../../src/shared/data';

type Lang = 'en' | 'pt-BR' | 'es-ES' | 'es-419' | 'ru';
type Names = Record<Lang, string>;
interface I18nFile {
  note: string;
  langs: Lang[];
  items: Record<string, Names>;
  abilities: Record<string, Names>;
  heroes: Record<string, Names>;
  souvenirs: Record<string, Names>;
  bosses: Record<string, Names>;
  terms: Record<string, Names>;
}

const i18n = i18nJson as unknown as I18nFile;
const { gameNames, heroes, bosses } = DATA;
const LANGS: Lang[] = ['en', 'pt-BR', 'es-ES', 'es-419', 'ru'];
const PARTS = ['items', 'abilities', 'heroes', 'souvenirs', 'bosses', 'terms'] as const;

// Nomes das dicas que não são o nome de uma lembrança no jogo em português.
const SOUVENIR_ALLOWLIST = new Set([
  // A lembrança "Unicycle" não tem tradução no jogo; "Monociclo" é o nome em português da habilidade
  // do Ringmaster que ela copia (o leitor guarda como apelido, e o check acha a lembrança por ele).
  'Monociclo',
]);
// Nomes de data/bosses.json que não são o nome de um chefe no jogo.
const BOSS_ALLOWLIST = new Set([
  // Descrição do encontro: são dois Lifestealers comuns, não uma unidade de chefe com nome.
  'Dois Lifestealers',
  // Nome curto: o jogo escreve "Cogliacci, The Puppet King" (sem tradução para o português).
  'Cogliacci',
]);

test('nomes do jogo: as 5 línguas, sem nome vazio', () => {
  assert.deepEqual(i18n.langs, LANGS);
  for (const part of PARTS) {
    assert.ok(Object.keys(i18n[part]).length > 0, `${part} vazio`);
    for (const [key, names] of Object.entries(i18n[part])) {
      assert.deepEqual(Object.keys(names), LANGS, `${part}: ${key}`);
      for (const lang of LANGS) assert.ok(names[lang]?.trim(), `${part}: ${key} sem nome ${lang}`);
    }
  }
  for (const term of ['mode', 'cogs', 'exchange', 'souvenirs', 'augments', 'lives']) assert.ok(i18n.terms[term], `termo ${term}`);
  assert.equal(i18n.terms.cogs?.['pt-BR'], 'Engrenagens');
  assert.equal(i18n.terms.exchange?.['pt-BR'], 'Troca Estranha');
});

test('o pt-BR é o mesmo que o app já mostra (data/game-names.json)', () => {
  assert.deepEqual(Object.keys(i18n.items).sort(), Object.keys(gameNames.ptBr).sort());
  for (const [en, pt] of Object.entries(gameNames.ptBr)) assert.equal(i18n.items[en]?.['pt-BR'], pt, en);
  assert.deepEqual(Object.keys(i18n.abilities).sort(), Object.keys(gameNames.abilities).sort());
  for (const [name, a] of Object.entries(gameNames.abilities)) assert.equal(i18n.abilities[name]?.['pt-BR'], a.name, name);
  assert.deepEqual(Object.keys(i18n.heroes).sort(), Object.keys(gameNames.heroes).sort());
  for (const [name, h] of Object.entries(gameNames.heroes)) assert.equal(i18n.heroes[name]?.['pt-BR'], h.name, name);
  // Lembranças e chefes são guardados pelo nome em português.
  for (const part of ['souvenirs', 'bosses'] as const) {
    for (const [key, names] of Object.entries(i18n[part])) assert.equal(names['pt-BR'], key, `${part}: ${key}`);
  }
});

test('toda lembrança das dicas e todo chefe de data/bosses.json têm nome nas 5 línguas', () => {
  const missing: string[] = [];
  for (const id of heroes.order) {
    for (const s of allSouvenirs(id)) {
      // A linha "pule estas" ("skip", "skip-solo") lista várias lembranças separadas por vírgula.
      const parts = /^skip(-|$)/.test(s.id) ? s.name.split(/\s*,\s*/) : [s.name];
      for (const name of parts) if (!i18n.souvenirs[name] && !SOUVENIR_ALLOWLIST.has(name)) missing.push(`${id}: ${name}`);
    }
  }
  for (const b of [...bosses.bosses, bosses.final]) {
    const name = b.name.replace(/\s*\(.*\)\s*$/, '');
    if (!i18n.bosses[name] && !BOSS_ALLOWLIST.has(name)) missing.push(`chefe: ${name}`);
  }
  assert.deepEqual(missing, []);
  // A lista de exceções não guarda nome que já existe no jogo.
  for (const name of SOUVENIR_ALLOWLIST) assert.ok(!i18n.souvenirs[name], `${name} já é lembrança: tire da lista`);
  for (const name of BOSS_ALLOWLIST) assert.ok(!i18n.bosses[name], `${name} já é chefe: tire da lista`);
});
