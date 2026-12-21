// Tradução dos textos dos dados (dicas, notas dos heróis, chefes, composição, Troca Estranha) para en, es e ru.
// A interface do app tem o próprio dicionário (src/shared/ui-text); aqui ficam só os textos de data/*.json.
//
//   npm run i18n -- export <pasta>   escreve <pasta>/<língua>.todo.json com o que falta traduzir (ou ficou velho;
//                                    "previous" = a tradução antiga da mesma chave, para reaproveitar o texto),
//                                    <pasta>/<língua>.reused.json com o que já tem tradução de um texto idêntico
//                                    noutra chave, e <pasta>/glossary.<língua>.json com os termos do jogo
//   npm run i18n -- import <pasta>   lê <pasta>/<língua>.reused.json e <língua>.done.json ({ chave: tradução }),
//                                    confere e grava data/i18n/<língua>.json, sem as chaves que saíram dos dados
//   npm run i18n -- check            diz o que falta, o que ficou velho e o que está errado (sai com 1 se houver)
//
// Nomes do jogo dentro do texto viram marcas [[tipo:chave|English]] na exportação (i = item, a = habilidade,
// s = lembrança, b = chefe). A tradução tem de manter as mesmas marcas; o app troca cada uma pelo nome do jogo
// na língua do jogador. Roteiro para os ajudantes de tradução: .claude/skills/dota-patch-update/translate.md.
import { build } from 'esbuild';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = resolve(import.meta.dirname, '..');
const dataDir = join(root, 'data');
const LANGS = ['en', 'es', 'ru'];
/** Língua dos nomes do jogo usada no glossário de cada tradução (o espanhol usa os nomes da América Latina). */
const GLOSSARY_LANG = { en: 'en', es: 'es-419', ru: 'ru' };

const readJson = (file) => JSON.parse(readFileSync(file, 'utf8').replace(/^﻿/, ''));
const writeJson = (file, value) => writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);

async function loadTextKeys() {
  const out = join(root, '.cache', 'i18n', 'text-keys.mjs');
  mkdirSync(join(root, '.cache', 'i18n'), { recursive: true });
  await build({ entryPoints: [join(root, 'src', 'shared', 'text-keys.ts')], outfile: out, bundle: true, platform: 'node', format: 'esm', logLevel: 'warning' });
  return import(`${pathToFileURL(out).href}?t=${Date.now()}`);
}

function loadData() {
  const d = {};
  for (const name of ['heroes', 'tips', 'teams', 'bosses', 'perks', 'meta']) d[name] = readJson(join(dataDir, `${name}.json`));
  return d;
}

/** Termos do modo (data/game-names-i18n.json, terms) que viram marca quando aparecem nos textos. */
const MARKED_TERMS = [
  'augmentSmith',
  'difficultyJester',
  'difficultyHarlequin',
  'difficultyPuppetKing',
  'encore',
  'grandFinale',
  // "Ancestral" (Eldritch) fica fora: em português o jogo usa a mesma palavra para o inimigo e para a raridade
  // dos aprimoramentos, e em russo o termo do inimigo ("Жуткий враг") não serve para a raridade. Vai só no glossário.
  'lifeBroker',
  'hexedBargain',
  'unwavering',
  'prizeHen',
  'unicycleDerby',
  'balanceAct',
  'mysteryShuffle',
  'bigTopBrawl',
];

/** Nomes do jogo em português -> marca. O mais comprido ganha quando um nome contém outro. */
function nameMarks() {
  const names = readJson(join(dataDir, 'game-names.json'));
  const i18n = existsSync(join(dataDir, 'game-names-i18n.json')) ? readJson(join(dataDir, 'game-names-i18n.json')) : null;
  if (!i18n) throw new Error('Falta data/game-names-i18n.json: rode "npm run mode -- write".');
  const marks = new Map();
  const add = (pt, kind, key, en) => {
    if (typeof pt !== 'string' || pt.length < 3 || marks.has(pt)) return;
    marks.set(pt, `[[${kind}:${key}|${(en ?? key).replace(/[|\]]/g, '')}]]`);
  };
  for (const [pt, v] of Object.entries(i18n.souvenirs ?? {})) add(pt, 's', pt, v.en);
  for (const [en, pt] of Object.entries(names.ptBr ?? {})) add(pt, 'i', en, en);
  for (const [internal, v] of Object.entries(names.abilities ?? {})) add(v.name, 'a', internal, i18n.abilities?.[internal]?.en);
  // Habilidades de fora do modo que as dicas citam (a que uma lembrança copia, o golpe de um chefe).
  for (const [internal, v] of Object.entries(i18n.mentioned ?? {})) add(v['pt-BR'], 'a', internal, v.en);
  for (const [pt, v] of Object.entries(i18n.bosses ?? {})) add(pt, 'b', pt, v.en);
  // Nomes próprios do modo que as dicas usam (o NPC dos aprimoramentos, as dificuldades, a fase extra).
  for (const id of MARKED_TERMS) if (i18n.terms?.[id]) add(i18n.terms[id]['pt-BR'], 't', id, i18n.terms[id].en);
  const list = [...marks.entries()].sort((a, b) => b[0].length - a[0].length);
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // Não marca um pedaço de nome maior ("Machado" dentro de "Machado Giratório"): palavra com maiúscula colada
  // depois, ou antes no meio da frase, indica outro nome próprio. A primeira palavra da frase ("Depois
  // Momento de Coragem", "O Sumiço") tem maiúscula só por abrir a frase.
  return list.map(([pt, mark]) => ({
    re: new RegExp(
      `(?<![\\p{L}\\p{N}])(?<![\\p{L}\\p{N},;)]\\s+\\p{Lu}[\\p{L}'’-]* )${esc(pt)}(?![\\p{L}\\p{N}])(?! \\p{Lu})`,
      'gu',
    ),
    mark,
  }));
}

/** Troca os nomes do jogo do texto em português pelas marcas, sem mexer dentro de uma marca já posta. */
function markNames(text, marks) {
  const parts = [text];
  for (const { re, mark } of marks) {
    for (let i = 0; i < parts.length; i += 2) {
      const pieces = parts[i].split(re);
      if (pieces.length === 1) continue;
      const spliced = [];
      pieces.forEach((p, j) => {
        if (j > 0) spliced.push(mark);
        spliced.push(p);
      });
      parts.splice(i, 1, ...spliced);
      i += spliced.length - 1;
    }
  }
  return parts.join('');
}

const MARK = /\[\[[a-z]:[^|\]]+\|[^\]]*\]\]/g;
const marksOf = (s) => (s.match(MARK) ?? []).map((m) => m.replace(/\|[^\]]*\]\]$/, ']]')).sort();
const placeholdersOf = (s) => (s.match(/\{[a-z]+\}/g) ?? []).sort();

/** Problemas de uma tradução em relação ao texto marcado em português. */
function problemsOf(source, text) {
  const out = [];
  if (JSON.stringify(marksOf(source)) !== JSON.stringify(marksOf(text))) out.push('marcas de nome diferentes do original');
  if (JSON.stringify(placeholdersOf(source)) !== JSON.stringify(placeholdersOf(text))) out.push('valores {…} diferentes do original');
  if ((text.match(/\*\*/g) ?? []).length % 2) out.push('negrito (**) sem fechar');
  // ã, õ e ç não existem em inglês, espanhol nem russo: sobrou português fora das marcas.
  if (/[ãõç]/i.test(text.replace(MARK, ''))) out.push('parece ter ficado em português');
  if (!text.trim()) out.push('vazio');
  return out;
}

const [command, dirArg] = process.argv.slice(2);
const { collectTexts, textHash } = await loadTextKeys();
const slots = collectTexts(loadData());
const marks = nameMarks();
const source = new Map(slots.map((s) => [s.key, { pt: s.text, marked: markNames(s.text, marks), hash: textHash(s.text) }]));
const tableFile = (lang) => join(dataDir, 'i18n', `${lang}.json`);
const loadTable = (lang) => (existsSync(tableFile(lang)) ? readJson(tableFile(lang)) : { texts: {} });

function status(lang) {
  const table = loadTable(lang);
  const missing = [];
  const stale = [];
  const wrong = [];
  for (const [key, s] of source) {
    const t = table.texts?.[key];
    if (!t) missing.push(key);
    else if (t.src !== s.hash) stale.push(key);
    else {
      const p = problemsOf(s.marked, t.text);
      if (p.length) wrong.push(`${key}: ${p.join(', ')}`);
    }
  }
  const orphans = Object.keys(table.texts ?? {}).filter((k) => !source.has(k));
  return { missing, stale, wrong, orphans };
}

if (command === 'export') {
  if (!dirArg) throw new Error('Uso: npm run i18n -- export <pasta>');
  const dir = resolve(dirArg);
  mkdirSync(dir, { recursive: true });
  const i18n = readJson(join(dataDir, 'game-names-i18n.json'));
  const tree = readJson(join(dataDir, 'tree.json'));
  for (const lang of LANGS) {
    const { missing, stale } = status(lang);
    const table = loadTable(lang).texts ?? {};
    // Texto idêntico (mesma soma) já traduzido noutra chave: vale a mesma tradução, sem ajudante. Vale também
    // quando o texto só mudou de lugar (a chave antiga ficou velha): a tradução guardada é a do texto daquela
    // soma, e as marcas são conferidas de novo abaixo.
    const byHash = new Map();
    for (const t of Object.values(table)) if (!byHash.has(t.src)) byHash.set(t.src, t.text);
    const reused = {};
    const todo = [];
    for (const key of [...missing, ...stale]) {
      const s = source.get(key);
      const same = byHash.get(s.hash);
      if (same !== undefined && problemsOf(s.marked, same).length === 0) reused[key] = same;
      else todo.push({ key, pt: s.pt, source: s.marked, ...(table[key] ? { previous: table[key].text } : {}) });
    }
    writeJson(join(dir, `${lang}.todo.json`), todo);
    writeJson(join(dir, `${lang}.reused.json`), reused);
    const g = GLOSSARY_LANG[lang];
    // Dois termos com o mesmo nome em português (o jogo chama de "Aprimoramentos" tanto os aprimoramentos
    // dos itens quanto a árvore) entram os dois, com o id entre parênteses e o termo em inglês para desfazer
    // a dúvida.
    const pick = (obj) => {
      const entries = Object.entries(obj ?? {});
      const count = new Map();
      for (const [k, v] of entries) count.set(v['pt-BR'] ?? k, (count.get(v['pt-BR'] ?? k) ?? 0) + 1);
      return Object.fromEntries(
        entries.map(([k, v]) => {
          const pt = v['pt-BR'] ?? k;
          return [count.get(pt) > 1 ? `${pt} (${k}: "${v.en}")` : pt, v[g] ?? v.en];
        }),
      );
    };
    writeJson(join(dir, `glossary.${lang}.json`), {
      note: `Termos do jogo em português -> como o jogo escreve em ${g}. Use estes nos textos (fora das marcas [[...]]).`,
      terms: pick(i18n.terms),
      upgradeRows: Object.fromEntries(tree.rows.map((r) => [r.names['pt-BR'], r.names[g === 'es-419' ? 'es-419' : g]])),
      upgradeNodes: Object.fromEntries(tree.rows.flatMap((r) => r.nodes.map((n) => [n.names['pt-BR'], n.names[g === 'es-419' ? 'es-419' : g]]))),
      heroes: pick(i18n.heroes),
    });
    console.log(
      `${lang}: ${todo.length} texto(s) para traduzir e ${Object.keys(reused).length} reaproveitado(s) de texto idêntico (${missing.length} novos, ${stale.length} mudaram)`,
    );
  }
} else if (command === 'import') {
  if (!dirArg) throw new Error('Uso: npm run i18n -- import <pasta>');
  const dir = resolve(dirArg);
  let bad = 0;
  for (const lang of LANGS) {
    const file = join(dir, `${lang}.done.json`);
    const reusedFile = join(dir, `${lang}.reused.json`);
    if (!existsSync(file) && !existsSync(reusedFile)) continue;
    const done = { ...(existsSync(reusedFile) ? readJson(reusedFile) : {}), ...(existsSync(file) ? readJson(file) : {}) };
    const table = loadTable(lang);
    table.texts ??= {};
    let ok = 0;
    for (const [key, text] of Object.entries(done)) {
      const s = source.get(key);
      if (!s) { console.log(`${lang} ${key}: chave que não existe nos dados`); bad++; continue; }
      if (typeof text !== 'string') { console.log(`${lang} ${key}: não é texto`); bad++; continue; }
      const p = problemsOf(s.marked, text);
      if (p.length) { console.log(`${lang} ${key}: ${p.join(', ')}`); bad++; continue; }
      table.texts[key] = { src: s.hash, text };
      ok++;
    }
    // Chave que saiu dos dados (lembrança trocada, item que saiu da build) sai da tabela também.
    const gone = Object.keys(table.texts).filter((k) => !source.has(k));
    for (const k of gone) delete table.texts[k];
    if (gone.length) console.log(`${lang}: ${gone.length} tradução(ões) de texto que saiu dos dados removida(s)`);
    mkdirSync(join(dataDir, 'i18n'), { recursive: true });
    const sorted = Object.fromEntries(Object.keys(table.texts).sort().map((k) => [k, table.texts[k]]));
    writeJson(tableFile(lang), {
      note: 'Textos dos dados traduzidos (npm run i18n). src = soma do texto em português traduzido; se ele mudar, a tradução fica velha.',
      texts: sorted,
    });
    console.log(`${lang}: ${ok} texto(s) gravados em data/i18n/${lang}.json`);
  }
  if (bad) {
    console.log(`${bad} tradução(ões) recusadas: corrija e importe de novo.`);
    process.exit(1);
  }
} else if (command === 'check') {
  let total = 0;
  for (const lang of LANGS) {
    const s = status(lang);
    const n = s.missing.length + s.stale.length + s.wrong.length + s.orphans.length;
    total += n;
    console.log(`${lang}: ${source.size - s.missing.length - s.stale.length} de ${source.size} traduzidos; faltam ${s.missing.length}, velhos ${s.stale.length}, com problema ${s.wrong.length}, sobrando ${s.orphans.length}`);
    for (const line of [...s.wrong, ...s.orphans.map((k) => `${k}: não existe mais nos dados`)].slice(0, 20)) console.log(`  - ${line}`);
  }
  process.exit(total ? 1 : 0);
} else {
  console.error('Uso: npm run i18n -- export <pasta> | import <pasta> | check');
  process.exit(2);
}
