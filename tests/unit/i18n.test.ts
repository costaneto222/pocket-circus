import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { sanitizeSettings } from '../../src/main/settings';
import { isLangChoice, LANG_NAMES, LANGS, nameLang, pickLang } from '../../src/shared/i18n';
import { uiText } from '../../src/shared/ui-text';
import { ptBR } from '../../src/shared/ui-text/pt-BR';

test('idioma da tela: a primeira língua do Windows que o app tem', () => {
  assert.equal(pickLang(['pt-BR', 'en-US']), 'pt-BR');
  assert.equal(pickLang(['pt-PT']), 'pt-BR', 'português de Portugal usa o do Brasil');
  assert.equal(pickLang(['es-MX', 'pt-BR']), 'es');
  assert.equal(pickLang(['ru-RU']), 'ru');
  assert.equal(pickLang(['en-GB', 'ru']), 'en');
  assert.equal(pickLang(['de-DE', 'fr-FR', 'ru-RU', 'pt-BR']), 'ru', 'pula as que o app não tem');
  assert.equal(pickLang(['pt_BR']), 'pt-BR', 'aceita sublinhado');
  assert.equal(pickLang(['PT-br']), 'pt-BR', 'maiúsculas e minúsculas tanto faz');
});

test('idioma da tela: nenhuma língua conhecida (ou lista vazia) vira inglês', () => {
  assert.equal(pickLang(['de-DE', 'ja-JP']), 'en');
  assert.equal(pickLang([]), 'en');
  assert.equal(pickLang(['']), 'en');
  assert.equal(pickLang(['ptx', 'english']), 'en', 'só a língua inteira conta, não o começo do texto');
});

test('nomes do jogo: espanhol da Espanha só quando o primeiro espanhol do Windows é es-ES', () => {
  assert.equal(nameLang('es', ['es-ES']), 'es-ES');
  assert.equal(nameLang('es', ['pt-BR', 'es_ES', 'es-MX']), 'es-ES');
  assert.equal(nameLang('es', ['es-Latn-ES']), 'es-ES');
  assert.equal(nameLang('es', ['es-MX', 'es-ES']), 'es-419');
  assert.equal(nameLang('es', ['es-419']), 'es-419');
  assert.equal(nameLang('es', ['es']), 'es-419');
  assert.equal(nameLang('es', ['pt-BR']), 'es-419', 'espanhol escolhido à mão, sem espanhol no Windows');
  assert.equal(nameLang('es', []), 'es-419');
});

test('nomes do jogo: as outras línguas seguem a da tela', () => {
  assert.equal(nameLang('pt-BR', ['es-ES']), 'pt-BR');
  assert.equal(nameLang('en', ['es-ES']), 'en');
  assert.equal(nameLang('ru', ['es-ES']), 'ru');
});

test('escolha de idioma guardada: só as conhecidas; o resto vira automático', () => {
  for (const v of ['auto', 'pt-BR', 'en', 'es', 'ru']) assert.equal(isLangChoice(v), true, v);
  for (const v of ['pt', 'es-ES', 'EN', '', null, 1, {}]) assert.equal(isLangChoice(v), false, String(v));
  assert.equal(sanitizeSettings({}).lang, 'auto');
  assert.equal(sanitizeSettings({ v: 2, lang: 'ru' }).lang, 'ru');
  assert.equal(sanitizeSettings({ v: 2, lang: 'de' }).lang, 'auto');
  assert.equal(sanitizeSettings({ v: 1, lang: 'es' }).lang, 'es', 'arquivo antigo com idioma também vale');
});

test('cada idioma tem um nome escrito nele mesmo', () => {
  assert.deepEqual([...LANGS], ['pt-BR', 'en', 'es', 'ru']);
  for (const lang of LANGS) assert.ok(LANG_NAMES[lang].length > 1, lang);
});

/** Forma do dicionário: as chaves e o que cada uma é (texto ou função). */
function shape(v: unknown): unknown {
  if (typeof v === 'function') return 'function';
  if (typeof v === 'object' && v !== null) return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, shape(x)]));
  return typeof v;
}

test('as traduções têm exatamente as chaves do português', () => {
  for (const lang of LANGS) assert.deepEqual(shape(uiText(lang)), shape(ptBR), lang);
});

test('toda chave de texto do index.html existe no dicionário', () => {
  const html = readFileSync(join(process.cwd(), 'src', 'renderer', 'index.html'), 'utf8');
  const keys = [...html.matchAll(/\sdata-t(?:-aria|-title|-ph)?="([^"]+)"/g)].map((m) => m[1]!);
  assert.ok(keys.length > 40, `chaves achadas: ${keys.length}`);
  for (const key of keys) {
    let v: unknown = ptBR;
    for (const k of key.split('.')) v = (v as Record<string, unknown> | undefined)?.[k];
    assert.equal(typeof v, 'string', key);
    assert.ok((v as string).trim().length > 0, key);
  }
});

test('textos com plural e listas', () => {
  const t = ptBR;
  assert.equal(t.common.list([]), '');
  assert.equal(t.common.list(['a']), 'a');
  assert.equal(t.common.list(['a', 'b']), 'a e b');
  assert.equal(t.common.list(['a', 'b', 'c']), 'a, b e c');
  assert.equal(t.tips.showMore(1), 'Ver mais 1 dica');
  assert.equal(t.tips.showMore(3), 'Ver mais 3 dicas');
  assert.equal(t.souvenirs.marked(1), '1 marcada');
  assert.equal(t.souvenirs.marked(2), '2 marcadas');
  assert.equal(t.perks.points(1), '1 ponto');
  assert.equal(t.tips.nextSkill('Golpe', true, 1, 3), 'Próximo ponto de habilidade: **Golpe** (ult, 1/3).');
});
