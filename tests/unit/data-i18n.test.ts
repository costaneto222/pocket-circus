// Textos dos dados em outras línguas (data/i18n/*.json) e a troca de língua em tempo de uso.
import assert from 'node:assert/strict';
import test from 'node:test';
import en from '../../data/i18n/en.json';
import es from '../../data/i18n/es.json';
import ru from '../../data/i18n/ru.json';
import { DATA } from '../../src/shared/data';
import { applyDataLang, resolveNames } from '../../src/shared/data-i18n';
import { collectTexts, textHash } from '../../src/shared/text-keys';

const TABLES = { en, es, ru } as Record<string, { texts: Record<string, { src: string; text: string }> }>;

test('cada texto dos dados tem uma chave única', () => {
  const slots = collectTexts(DATA);
  assert.ok(slots.length > 500, `só ${slots.length} textos: a coleta perdeu algum arquivo?`);
  const keys = slots.map((s) => s.key);
  assert.equal(new Set(keys).size, keys.length, 'chave repetida');
});

test('trocar de língua e voltar deixa o português exatamente como era', () => {
  const before = collectTexts(DATA).map((s) => s.text);
  applyDataLang('en', 'en');
  applyDataLang('ru', 'ru');
  applyDataLang('pt-BR', 'pt-BR');
  assert.deepEqual(collectTexts(DATA).map((s) => s.text), before);
});

for (const [lang, table] of Object.entries(TABLES)) {
  test(`${lang}: todo texto dos dados traduzido, em dia e sem defeito`, () => {
    applyDataLang('pt-BR', 'pt-BR');
    const source = new Map(collectTexts(DATA).map((s) => [s.key, s.text]));
    const problems: string[] = [];
    for (const [key, pt] of source) {
      const t = table.texts[key];
      if (!t) { problems.push(`${key}: falta`); continue; }
      if (t.src !== textHash(pt)) { problems.push(`${key}: o português mudou depois da tradução`); continue; }
      const text = resolveNames(t.text);
      if (/\[\[|\]\]/.test(text)) problems.push(`${key}: marca de nome sem resolver`);
      // Fora das marcas (os nomes do jogo resolvidos aqui estão em português: a língua dos nomes é pt-BR).
      if (/[ãõç]/i.test(t.text.replace(/\[\[[^\]]*\]\]/g, ''))) problems.push(`${key}: sobrou português`);
      if ((text.match(/\*\*/g) ?? []).length % 2) problems.push(`${key}: negrito sem fechar`);
      const ph = (s: string) => (s.match(/\{[a-z]+\}/g) ?? []).sort().join();
      if (ph(pt) !== ph(t.text)) problems.push(`${key}: valores {…} diferentes`);
    }
    for (const key of Object.keys(table.texts)) if (!source.has(key)) problems.push(`${key}: não existe mais nos dados`);
    assert.deepEqual(problems.slice(0, 15), [], `${problems.length} problema(s); rode "npm run i18n -- check"`);
  });
}
