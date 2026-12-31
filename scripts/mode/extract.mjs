// Leitor dos arquivos do modo Circo da Loucura (addon "dark_carnival") instalados com o Dota 2.
// Só lê: abre cada arquivo para leitura e nunca grava nada. Sem dependências.
//
// Uso (por scripts/mode-data.mjs):
//   extractMode(modeDir, baseDir, opts) -> objeto com itens, heróis, habilidades, lembranças, chefes,
//   termos do modo e a lista de arquivos lidos com o SHA-1 de cada um (para ver o que um patch mudou).
//   Cada nome vem em en/ptBr e também em `names`, nas 5 línguas do app (en, pt-BR, es-ES, es-419, ru).
//   opts.mentionText (os textos do app) e opts.mentionSingleWords: acham as habilidades de fora do
//   modo que as dicas citam (`mentioned`).
//   O objeto traz também `itemTexts` (fora do dump): source(nome interno) e text(língua, chave), os
//   números e os textos crus de um item para scripts/mode/item-info.mjs montar data/item-info.json.
//
//   modeDir  .../dota 2 beta/game/dota_addons/dark_carnival
//   baseDir  .../dota 2 beta/game/dota, ou null para usar só a pasta do modo. Itens básicos,
//            heróis, habilidades e a maior parte dos nomes ficam dentro de game/dota/pak01_dir.vpk:
//            o leitor abre esse pacote direto, só para leitura.
//
// Este arquivo fica fora de src/: o app nunca conhece a pasta do jogo.

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { extractTree, TREE_LANGS } from './tree.mjs';

const warnings = [];
const warn = (msg) => {
  if (warnings.length < 400) warnings.push(msg);
};

// ---------------------------------------------------------------------------------------------
// Text decoding (Valve files are UTF-8 with or without BOM, some are UTF-16 LE with BOM)
// ---------------------------------------------------------------------------------------------
function decode(buf) {
  if (buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) {
    return { text: buf.toString('utf8', 3), encoding: 'utf-8 (BOM)' };
  }
  if (buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xfe) {
    return { text: buf.toString('utf16le', 2), encoding: 'utf-16le (BOM)' };
  }
  if (buf.length >= 2 && buf[0] === 0xfe && buf[1] === 0xff) {
    const body = Buffer.from(buf.subarray(2, 2 + ((buf.length - 2) & ~1)));
    body.swap16();
    return { text: body.toString('utf16le'), encoding: 'utf-16be (BOM)' };
  }
  let zeros = 0;
  const n = Math.min(buf.length, 4096);
  for (let i = 1; i < n; i += 2) if (buf[i] === 0) zeros++;
  if (n > 16 && zeros > n / 4) return { text: buf.toString('utf16le'), encoding: 'utf-16le' };
  return { text: buf.toString('utf8'), encoding: 'utf-8' };
}

// ---------------------------------------------------------------------------------------------
// Tolerant KeyValues (KV1) tokenizer and parser
//   - // line comments and /* */ block comments
//   - quoted and unquoted tokens, \" \\ \n \t escapes inside quotes
//   - nested braces, #base / #include directives, [$PLATFORM] conditionals (ignored)
//   - duplicate keys kept in order (pairs), merged later (last wins, blocks deep-merged)
// ---------------------------------------------------------------------------------------------
function tokenize(text) {
  const toks = [];
  const n = text.length;
  let i = 0;
  let line = 1;
  while (i < n) {
    const c = text.charCodeAt(i);
    if (c === 10) { line++; i++; continue; }
    if (c === 32 || c === 9 || c === 13 || c === 0xfeff || c === 0) { i++; continue; }
    if (c === 47 && text.charCodeAt(i + 1) === 47) { // //
      while (i < n && text.charCodeAt(i) !== 10) i++;
      continue;
    }
    if (c === 47 && text.charCodeAt(i + 1) === 42) { // /* */
      const e = text.indexOf('*/', i + 2);
      const end = e < 0 ? n : e + 2;
      for (let j = i; j < end; j++) if (text.charCodeAt(j) === 10) line++;
      i = end;
      continue;
    }
    if (c === 123) { toks.push({ t: '{', line }); i++; continue; }
    if (c === 125) { toks.push({ t: '}', line }); i++; continue; }
    if (c === 34) { // quoted string
      const startLine = line;
      let s = '';
      i++;
      let seg = i;
      while (i < n) {
        const d = text.charCodeAt(i);
        if (d === 34) break;
        if (d === 92 && i + 1 < n) { // backslash escape
          s += text.slice(seg, i);
          const e = text[i + 1];
          s += e === 'n' ? '\n' : e === 't' ? '\t' : e === '\\' ? '\\' : e === '"' ? '"' : '\\' + e;
          i += 2;
          seg = i;
          continue;
        }
        if (d === 10) line++;
        i++;
      }
      s += text.slice(seg, i);
      i++; // closing quote (or EOF)
      toks.push({ t: 's', v: s, q: true, line: startLine });
      continue;
    }
    // unquoted token
    const start = i;
    while (i < n) {
      const d = text.charCodeAt(i);
      if (d === 32 || d === 9 || d === 10 || d === 13 || d === 34 || d === 123 || d === 125) break;
      if (d === 47 && text.charCodeAt(i + 1) === 47) break;
      i++;
    }
    toks.push({ t: 's', v: text.slice(start, i), q: false, line });
  }
  return toks;
}

const isCond = (tk) => tk && tk.t === 's' && !tk.q && /^\[.*\]$/.test(tk.v);

function parseKV(text, label) {
  const toks = tokenize(text);
  const directives = [];
  let p = 0;
  function block(depth) {
    const pairs = [];
    while (p < toks.length) {
      const tk = toks[p];
      if (tk.t === '}') {
        p++;
        if (depth === 0) { warn(`${label}:${tk.line}: stray closing brace ignored`); continue; }
        return pairs;
      }
      if (tk.t === '{') {
        p++;
        warn(`${label}:${tk.line}: block without a key`);
        pairs.push(['', block(depth + 1)]);
        continue;
      }
      if (!tk.q && /^#(base|include)$/i.test(tk.v)) {
        const nx = toks[p + 1];
        if (nx && nx.t === 's') {
          directives.push({ type: tk.v.toLowerCase(), path: nx.v });
          p += 2;
          continue;
        }
      }
      if (isCond(tk)) { p++; continue; }
      const key = tk.v;
      p++;
      const nx = toks[p];
      if (!nx) { warn(`${label}:${tk.line}: key "${key}" has no value (end of file)`); break; }
      if (nx.t === '{') {
        p++;
        pairs.push([key, block(depth + 1)]);
      } else if (nx.t === '}') {
        warn(`${label}:${tk.line}: key "${key}" has no value`);
      } else {
        p++;
        pairs.push([key, nx.v]);
      }
      if (isCond(toks[p])) p++;
    }
    if (depth > 0) warn(`${label}: file ended inside a block`);
    return pairs;
  }
  const pairs = block(0);
  return { pairs, directives };
}

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

function mergeObj(a, b) { // b wins
  const o = Object.create(null);
  for (const k in a) o[k] = a[k];
  for (const k in b) o[k] = isObj(o[k]) && isObj(b[k]) ? mergeObj(o[k], b[k]) : b[k];
  return o;
}

function toObj(pairs) {
  const o = Object.create(null);
  for (const [k, v] of pairs) {
    const val = Array.isArray(v) ? toObj(v) : v;
    o[k] = k in o && isObj(o[k]) && isObj(val) ? mergeObj(o[k], val) : val;
  }
  return o;
}

// case-insensitive getter (Valve KV lookups ignore case)
function gv(o, key) {
  if (!isObj(o)) return undefined;
  if (key in o) return o[key];
  const lk = key.toLowerCase();
  for (const k in o) if (k.toLowerCase() === lk) return o[k];
  return undefined;
}
const num = (v) => (v === undefined || v === null || v === '' || isNaN(Number(v)) ? null : Number(v));
const flag = (v) => v !== undefined && String(v).trim() !== '0' && String(v).trim().toLowerCase() !== 'false';

// Merge used for definition layers: ItemRequirements is replaced as a whole by the upper layer.
const REPLACE_KEYS = new Set(['itemrequirements']);
function mergeDef(lower, upper) {
  const o = Object.create(null);
  for (const k in lower) o[k] = lower[k];
  for (const k in upper) {
    if (REPLACE_KEYS.has(k.toLowerCase())) {
      for (const ok of Object.keys(o)) if (ok.toLowerCase() === k.toLowerCase()) delete o[ok];
      o[k] = upper[k];
    } else {
      o[k] = isObj(o[k]) && isObj(upper[k]) ? mergeObj(o[k], upper[k]) : upper[k];
    }
  }
  return o;
}

// ---------------------------------------------------------------------------------------------
// Readers: plain folder and VPK archive (v1/v2), both read-only
// ---------------------------------------------------------------------------------------------
class DiskReader {
  constructor(root, tag, prefix = '') { this.root = root; this.tag = tag; this.prefix = prefix; }
  full(rel) { return path.join(this.root, ...rel.split('/')); }
  exists(rel) { try { return fs.statSync(this.full(rel)).isFile(); } catch { return false; } }
  read(rel) { return fs.readFileSync(this.full(rel)); }
  label(rel) { return `${this.tag}:${this.prefix}${rel}`; }
  list(rel) {
    const out = [];
    const walk = (dir, prefix) => {
      let ents = [];
      try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
      for (const e of ents) {
        const r = prefix ? `${prefix}/${e.name}` : e.name;
        if (e.isDirectory()) walk(path.join(dir, e.name), r);
        else out.push(r);
      }
    };
    walk(this.full(rel), '');
    return out.sort();
  }
}

class VpkReader {
  constructor(dirFile, tag, keep = (p) => /^(scripts|resource)\//.test(p)) {
    this.dirFile = dirFile;
    this.tag = tag;
    this.buf = fs.readFileSync(dirFile);
    const b = this.buf;
    if (b.readUInt32LE(0) !== 0x55aa1234) throw new Error(`not a VPK: ${dirFile}`);
    const version = b.readUInt32LE(4);
    const treeSize = b.readUInt32LE(8);
    this.headerSize = version === 2 ? 28 : version === 1 ? 12 : (() => { throw new Error(`VPK version ${version}`); })();
    this.dataStart = this.headerSize + treeSize;
    this.entries = new Map();
    let p = this.headerSize;
    const str = () => {
      const e = b.indexOf(0, p);
      const s = b.toString('utf8', p, e);
      p = e + 1;
      return s;
    };
    for (;;) {
      const ext = str();
      if (!ext) break;
      for (;;) {
        const dir = str();
        if (!dir) break;
        for (;;) {
          const name = str();
          if (!name) break;
          const pre = b.readUInt16LE(p + 4);
          const arc = b.readUInt16LE(p + 6);
          const off = b.readUInt32LE(p + 8);
          const len = b.readUInt32LE(p + 12);
          const preStart = p + 18;
          p = preStart + pre;
          const full = `${dir === ' ' ? '' : dir + '/'}${name}${ext === ' ' ? '' : '.' + ext}`.toLowerCase();
          if (keep(full)) this.entries.set(full, { arc, off, len, preStart, pre });
        }
      }
    }
    this.base = dirFile.replace(/_dir\.vpk$/i, '');
  }
  exists(rel) { return this.entries.has(rel.toLowerCase()); }
  read(rel) {
    const e = this.entries.get(rel.toLowerCase());
    if (!e) throw new Error(`not in VPK: ${rel}`);
    const preData = this.buf.subarray(e.preStart, e.preStart + e.pre);
    let data;
    if (e.len === 0) data = Buffer.alloc(0);
    else if (e.arc === 0x7fff) data = this.buf.subarray(this.dataStart + e.off, this.dataStart + e.off + e.len);
    else {
      const fd = fs.openSync(`${this.base}_${String(e.arc).padStart(3, '0')}.vpk`, 'r');
      try {
        data = Buffer.alloc(e.len);
        fs.readSync(fd, data, 0, e.len, e.off);
      } finally {
        fs.closeSync(fd);
      }
    }
    return Buffer.concat([preData, data]);
  }
  label(rel) { return `${this.tag}:${rel}`; }
}

class LayeredReader { // first reader that has the file wins (loose files override the VPK)
  constructor(readers) { this.readers = readers; }
  pick(rel) { return this.readers.find((r) => r.exists(rel)); }
  exists(rel) { return !!this.pick(rel); }
  read(rel) { return this.pick(rel).read(rel); }
  label(rel) { const r = this.pick(rel); return r ? r.label(rel) : rel; }
}

/**
 * Imagens dos itens (ícones da loja e das lembranças), só leitura: arquivos soltos do modo, depois os do
 * jogo base, depois o pacote pak01_dir.vpk. iconPath(textura) diz onde o jogo guarda o ícone de um item
 * (o nome de AbilityTextureName, ou o nome interno sem "item_"; algumas lembranças apontam direto para
 * uma imagem, "file://{images}/spellicons/x.png"); null se o jogo não tem a imagem.
 */
export function openItemImages(modeDirArg, baseDirArg) {
  const readers = [new DiskReader(path.resolve(modeDirArg), 'mode')];
  if (baseDirArg) {
    const baseDir = path.resolve(baseDirArg);
    readers.push(new DiskReader(baseDir, 'base'));
    const vpkFile = path.join(baseDir, 'pak01_dir.vpk');
    if (fs.existsSync(vpkFile)) readers.push(new VpkReader(vpkFile, 'base-vpk', (p) => /^panorama\/images\/(items|spellicons)\//.test(p)));
  }
  const reader = new LayeredReader(readers);
  const iconPath = (texture) => {
    if (!texture) return null;
    const direct = /^file:\/\/\{images\}\/([\w/]+)\.(png|psd)$/i.exec(texture);
    if (!direct && /[:{}]/.test(texture)) return null;
    const rel = direct
      ? `panorama/images/${direct[1]}_${direct[2].toLowerCase()}.vtex_c`
      : `panorama/images/items/${texture.replace(/^item_/, '')}_png.vtex_c`;
    return reader.exists(rel) ? rel : null;
  };
  return { iconPath, read: (rel) => reader.read(rel), label: (rel) => reader.label(rel) };
}

// ---------------------------------------------------------------------------------------------
// Loading KV trees with #base, keeping per-entry origin
// ---------------------------------------------------------------------------------------------
const inputs = [];
function readTrackedBuffer(reader, rel, encoding = 'binary') {
  const buf = reader.read(rel);
  inputs.push({
    file: reader.label(rel),
    bytes: buf.length,
    encoding,
    sha1: crypto.createHash('sha1').update(buf).digest('hex'),
  });
  return buf;
}

function readTracked(reader, rel) {
  const buf = reader.read(rel);
  const { text, encoding } = decode(buf);
  inputs.push({
    file: reader.label(rel),
    bytes: buf.length,
    encoding,
    sha1: crypto.createHash('sha1').update(buf).digest('hex'),
  });
  return text;
}

function loadTree(reader, rel, seen = new Set()) {
  const out = { rootName: null, children: new Map(), files: [] };
  if (!reader) return out;
  const key = rel.toLowerCase();
  if (seen.has(key)) return out;
  seen.add(key);
  if (!reader.exists(rel)) {
    warn(`missing file (skipped): ${reader.label(rel)}`);
    return out;
  }
  const label = reader.label(rel);
  const { pairs, directives } = parseKV(readTracked(reader, rel), label);
  for (const d of directives) {
    const sub = loadTree(reader, path.posix.join(path.posix.dirname(rel), d.path.replace(/\\/g, '/')), seen);
    out.files.push(...sub.files);
    out.rootName ??= sub.rootName;
    for (const [k, e] of sub.children) {
      const prev = out.children.get(k);
      out.children.set(k, prev && isObj(prev.value) && isObj(e.value)
        ? { value: mergeObj(prev.value, e.value), file: e.file, parts: [...prev.parts, ...e.parts] }
        : e);
    }
  }
  out.files.push(label);
  for (const [rk, rv] of pairs) {
    if (!Array.isArray(rv)) continue;
    out.rootName ??= rk;
    for (const [k, v] of rv) {
      const value = Array.isArray(v) ? toObj(v) : v;
      const prev = out.children.get(k);
      // parts: o que cada arquivo escreveu, sem juntar (os números dos itens são juntados à parte, mais abaixo)
      out.children.set(k, prev && isObj(prev.value) && isObj(value)
        ? { value: mergeObj(prev.value, value), file: label, parts: [...prev.parts, value] }
        : { value, file: label, parts: [value] });
    }
  }
  return out;
}

// AbilityValues de um item: a camada de cima vence, mas o número simples de baixo ("9 8 7") não se perde
// para um bloco de cima que não traz "value" ({ apply_active_bonus 1 }), e um número simples de cima
// entra no "value" do bloco de baixo. mergeObj trocaria um pelo outro. Chaves sem diferenciar maiúsculas.
function mergeValues(lower, upper) {
  const o = Object.create(null);
  const at = new Map();
  for (const k in lower) {
    o[k] = lower[k];
    at.set(k.toLowerCase(), k);
  }
  for (const k in upper) {
    const key = at.get(k.toLowerCase()) ?? k;
    at.set(k.toLowerCase(), key);
    const lo = o[key];
    const up = upper[k];
    if (isObj(lo) && isObj(up)) o[key] = mergeObj(lo, up);
    else if (isObj(up) && typeof lo === 'string' && gv(up, 'value') === undefined) o[key] = mergeObj({ value: lo }, up);
    else if (isObj(lo) && typeof up === 'string') {
      const block = mergeObj(lo, Object.create(null));
      for (const bk of Object.keys(block)) if (bk.toLowerCase() === 'value') delete block[bk];
      block.value = up;
      o[key] = block;
    } else o[key] = up;
  }
  return o;
}

// Junta duas camadas de um item para ler os números: como mergeDef, com AbilityValues por mergeValues.
function mergeItemValues(lower, upper) {
  const o = mergeDef(lower, upper);
  const lo = gv(lower, 'AbilityValues');
  const up = gv(upper, 'AbilityValues');
  if (isObj(lo) && isObj(up)) {
    for (const k of Object.keys(o)) if (k.toLowerCase() === 'abilityvalues') delete o[k];
    o.AbilityValues = mergeValues(lo, up);
  }
  return o;
}

function loadLoc(reader, rel) {
  const res = { file: reader ? reader.label(rel) : rel, map: new Map(), alias: new Map(), duplicates: 0 };
  if (!reader || !reader.exists(rel)) {
    warn(`missing localization (skipped): ${res.file}`);
    return res;
  }
  const { pairs } = parseKV(readTracked(reader, rel), res.file);
  const visit = (ps, depth) => {
    for (const [k, v] of ps) {
      if (!Array.isArray(v)) continue;
      if (k.toLowerCase() === 'tokens') {
        for (const [tk, tv] of v) {
          if (typeof tv !== 'string') continue;
          const lk = tk.toLowerCase();
          if (res.map.has(lk) && res.map.get(lk).v !== tv) res.duplicates++;
          res.map.set(lk, { k: tk, v: tv }); // last wins
          // grammatical variants such as "<key>:n" are also reachable by the bare key
          const bare = lk.replace(/:[a-z]+$/, '');
          if (bare !== lk && !res.alias.has(bare)) res.alias.set(bare, { k: tk, v: tv });
        }
      } else if (depth < 2) visit(v, depth + 1);
    }
  };
  visit(pairs, 0);
  if (res.duplicates) warn(`${res.file}: ${res.duplicates} duplicated tokens with different text (last one kept)`);
  return res;
}

// ---------------------------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------------------------
export function extractMode(modeDirArg, baseDirArg, opts = {}) {
  warnings.length = 0;
  inputs.length = 0;
  const modeDir = path.resolve(modeDirArg);
  const baseDir = baseDirArg ? path.resolve(baseDirArg) : null;
  if (!fs.existsSync(path.join(modeDir, 'scripts', 'npc'))) throw new Error(`não é a pasta do modo (falta scripts/npc): ${modeDir}`);

  const modeRoot = new DiskReader(modeDir, 'mode');
  const modeNpc = new DiskReader(path.join(modeDir, 'scripts', 'npc'), 'mode', 'scripts/npc/');
  let baseReader = null;
  if (baseDir) {
    const readers = [new DiskReader(baseDir, 'base')];
    const vpkFile = path.join(baseDir, 'pak01_dir.vpk');
    if (fs.existsSync(vpkFile)) readers.push(new VpkReader(vpkFile, 'base-vpk'));
    else warn(`no pak01_dir.vpk in ${baseDir}`);
    baseReader = new LayeredReader(readers);
  }

  // --- trees
  const T = {
    baseItems: loadTree(baseReader, 'scripts/npc/items.txt'),
    baseHeroes: loadTree(baseReader, 'scripts/npc/npc_heroes.txt'),
    baseAbilities: loadTree(baseReader, 'scripts/npc/npc_abilities.txt'),
    itemsCustom: loadTree(modeNpc, 'npc_items_custom.txt'),
    abilitiesOverride: loadTree(modeNpc, 'npc_abilities_override.txt'),
    abilitiesCustom: loadTree(modeNpc, 'npc_abilities_custom.txt'),
    heroesCustom: loadTree(modeNpc, 'npc_heroes_custom.txt'),
    heroList: loadTree(modeNpc, 'herolist.txt'),
    unitsCustom: loadTree(modeNpc, 'npc_units_custom.txt'),
  };

  // --- localization (mode addon files first, then the mode's own file in the base VPK, then base)
  // L.en e L.pt como sempre; as outras línguas do app pelo código delas (es-ES, es-419, ru).
  const locChain = (game) => [
    loadLoc(modeRoot, `resource/addon_${game}.txt`),
    loadLoc(baseReader, `resource/localization/dark_carnival_game_mode_${game}.txt`),
    loadLoc(baseReader, `resource/localization/abilities_${game}.txt`),
    loadLoc(baseReader, `resource/localization/dota_${game}.txt`),
  ];
  const LOC_KEY = Object.fromEntries(Object.values(TREE_LANGS).map((lang) => [lang, lang === 'pt-BR' ? 'pt' : lang]));
  const L = {};
  for (const [game, lang] of Object.entries(TREE_LANGS)) L[LOC_KEY[lang]] = locChain(game);
  const cleanLoc = (s) => s.replace(/^#\|[^|]*\|#/, '').trim();
  function locFind(lang, keys) {
    for (const src of L[lang]) {
      for (const k of keys) {
        const hit = src.map.get(k.toLowerCase()) ?? src.alias.get(k.toLowerCase());
        if (hit) return { text: cleanLoc(hit.v), key: hit.k, file: src.file };
      }
    }
    return null;
  }
  const locText = (lang, keys) => locFind(lang, keys)?.text ?? null;
  const tip = (name) => [`DOTA_Tooltip_ability_${name}`];

  // Nome nas 5 línguas do app ({en, 'pt-BR', 'es-ES', 'es-419', ru}). find(língua de L) devolve o
  // texto ou null. Língua sem a chave fica com o texto em inglês (o jogo faz o mesmo), vai para
  // namesFallback do registro e para a contagem em notes.
  const NAME_LANGS = Object.values(TREE_LANGS);
  const nameFallbacks = Object.fromEntries(NAME_LANGS.map((l) => [l, 0]));
  const nameFallbacksByKind = {};
  function namesOf(kind, find, en = find('en')) {
    if (!en) return { names: null };
    const names = {};
    const fallback = [];
    for (const lang of NAME_LANGS) {
      const text = lang === 'en' ? en : find(LOC_KEY[lang]);
      if (!text) {
        fallback.push(lang);
        nameFallbacks[lang]++;
        const byKind = (nameFallbacksByKind[kind] ??= Object.fromEntries(NAME_LANGS.map((l) => [l, 0])));
        byKind[lang]++;
      }
      names[lang] = text || en;
    }
    return fallback.length ? { names, namesFallback: fallback } : { names };
  }

  // --- definition layers
  const baseAbilityDefs = new Map(); // ability name -> {value, file}
  for (const [hero, e] of T.baseHeroes.children) {
    const defs = gv(e.value, 'AbilityDefinitions');
    if (isObj(defs)) for (const a in defs) if (isObj(defs[a])) baseAbilityDefs.set(a, { value: defs[a], file: e.file });
  }
  for (const [k, e] of T.baseAbilities.children) if (isObj(e.value) && !baseAbilityDefs.has(k)) baseAbilityDefs.set(k, e);

  const shortFile = (label) => (label ? `${label.split(':')[0]}:${label.replace(/^.*\//, '')}` : null);

  function layersOf(name, kind) {
    const ls = [];
    const add = (layer, e) => { if (e && isObj(e.value)) ls.push({ layer, def: e.value, file: e.file }); };
    if (kind === 'item') {
      add('base', T.baseItems.children.get(name));
      add('override', T.abilitiesOverride.children.get(name));
      add('custom', T.itemsCustom.children.get(name));
    } else {
      add('base', baseAbilityDefs.get(name));
      add('override', T.abilitiesOverride.children.get(name));
      add('custom', T.abilitiesCustom.children.get(name));
    }
    return ls;
  }

  const effCache = new Map();
  function effective(name, kind, depth = 0) {
    const ck = `${kind}:${name}`;
    if (effCache.has(ck)) return effCache.get(ck);
    const ls = layersOf(name, kind);
    if (!ls.length) { effCache.set(ck, null); return null; }
    let def = null;
    for (const l of ls) {
      let d = l.def;
      const b = gv(d, '_base');
      if (b && b !== name && depth < 6) {
        const bd = effective(b, kind, depth + 1);
        if (bd) d = mergeDef(bd.def, d);
      }
      def = def ? mergeDef(def, d) : d;
    }
    const res = { def, layers: ls.map((l) => l.layer), files: ls.map((l) => shortFile(l.file)) };
    effCache.set(ck, res);
    return res;
  }

  // ---------------------------------------------------------------------------------------------
  // Items
  // ---------------------------------------------------------------------------------------------
  const RELIC_FILE = /npc_items_relics\.txt$/;
  const AFFIX_FILE = /npc_items_(souvenir_)?affixes(_event_npcs)?\.txt$/;
  const LEVELS_FILE = /npc_items_levels_override\.txt$/;

  const levelsOverride = new Set();
  const overrideItems = new Set();
  for (const [k, e] of T.abilitiesOverride.children) {
    if (!k.startsWith('item_')) continue;
    if (LEVELS_FILE.test(e.file)) levelsOverride.add(k);
    else overrideItems.add(k);
  }
  // names defined in levels_override AND npc_abilities_override get the file of the last one;
  // re-scan the levels file on its own so membership is exact.
  {
    const lv = loadTree(modeNpc, 'npc_items_levels_override.txt');
    for (const k of lv.children.keys()) if (k.startsWith('item_')) levelsOverride.add(k);
  }

  const customItems = [];
  const relicNames = [];
  const affixNames = [];
  for (const [k, e] of T.itemsCustom.children) {
    if (!k.startsWith('item_')) continue;
    if (RELIC_FILE.test(e.file)) relicNames.push(k);
    else if (AFFIX_FILE.test(e.file)) affixNames.push(k);
    else customItems.push(k);
  }

  // recipe index: result -> [recipe names]
  const allItemNames = new Set([...T.baseItems.children.keys(), ...overrideItems, ...levelsOverride, ...customItems]);
  const recipesByResult = new Map();
  for (const n of allItemNames) {
    if (!n.startsWith('item_recipe_')) continue;
    const eff = effective(n, 'item');
    if (!eff) continue;
    const result = gv(eff.def, 'ItemResult') || n.replace(/^item_recipe_/, 'item_');
    if (!recipesByResult.has(result)) recipesByResult.set(result, []);
    recipesByResult.get(result).push(n);
  }

  function parseRequirements(req) {
    if (!isObj(req)) return [];
    return Object.keys(req)
      .sort()
      .map((k) => String(req[k]).split(';').map((s) => s.trim().replace(/\*$/, '')).filter(Boolean))
      .filter((a) => a.length);
  }

  function recipeFor(result) {
    const names = recipesByResult.get(result) || [];
    if (!names.length) return null;
    const infos = names.map((n) => {
      const eff = effective(n, 'item');
      return {
        name: n,
        cost: num(gv(eff.def, 'ItemCost')) ?? 0,
        requirements: parseRequirements(gv(eff.def, 'ItemRequirements')),
        obsolete: flag(gv(eff.def, 'IsObsolete')),
        layers: eff.layers,
      };
    });
    infos.sort((a, b) => (a.obsolete - b.obsolete)
      || (b.layers.includes('custom') - a.layers.includes('custom'))
      || (b.requirements.length > 0) - (a.requirements.length > 0));
    const best = infos[0];
    return {
      name: best.name,
      cost: best.cost,
      components: best.requirements[0] || [],
      alternatives: best.requirements.slice(1),
      obsolete: best.obsolete,
      otherRecipes: infos.slice(1).map((i) => ({ name: i.name, obsolete: i.obsolete })),
    };
  }

  // closure: add components of every recipe reachable from the mode's items
  const itemSet = new Set([...customItems, ...overrideItems, ...levelsOverride].filter((n) => !n.startsWith('item_recipe_')));
  {
    const queue = [...itemSet];
    while (queue.length) {
      const n = queue.pop();
      const r = recipeFor(n);
      if (!r || r.obsolete) continue;
      for (const c of [...r.components, ...r.alternatives.flat()]) {
        if (!itemSet.has(c)) { itemSet.add(c); queue.push(c); }
      }
    }
  }

  const totalMemo = new Map();
  function totalCost(name, stack = new Set()) {
    if (totalMemo.has(name)) return totalMemo.get(name);
    const eff = effective(name, 'item');
    if (!eff) return null;
    const declared = num(gv(eff.def, 'ItemCost'));
    const r = recipeFor(name);
    let total = declared;
    if (r && !r.obsolete && r.components.length && !stack.has(name)) {
      stack.add(name);
      let sum = r.cost;
      for (const c of r.components) {
        const t = totalCost(c, stack);
        if (t === null) { sum = null; break; }
        sum += t;
      }
      stack.delete(name);
      if (sum !== null) total = sum;
    }
    totalMemo.set(name, total);
    return total;
  }

  function itemRecord(name) {
    const eff = effective(name, 'item');
    if (!eff) return { name, missing: true };
    const d = eff.def;
    const r = recipeFor(name);
    const purchasableRaw = gv(d, 'ItemPurchasable');
    const obsolete = flag(gv(d, 'IsObsolete'));
    const neutral = flag(gv(d, 'ItemIsNeutralDrop')) || flag(gv(d, 'ItemIsNeutralPassiveDrop')) || flag(gv(d, 'ItemIsNeutralActiveDrop'));
    const declared = num(gv(d, 'ItemCost'));
    const total = totalCost(name);
    const en = locText('en', tip(name));
    let ptBr = locText('pt', tip(name));
    let ptBrFrom = null;
    if (!ptBr && en && /^item_dc_/.test(name)) {
      // the mode's pt-BR file is incomplete; reuse the base item's pt-BR name when the English name matches
      const baseName = name.replace(/^item_dc_/, 'item_');
      if (locText('en', tip(baseName)) === en && locText('pt', tip(baseName))) {
        ptBr = locText('pt', tip(baseName));
        ptBrFrom = baseName;
      }
    }
    // same rule for every language (pt gives exactly ptBr above)
    const itemText = (lang) => {
      const text = locText(lang, tip(name));
      if (text || !en || !/^item_dc_/.test(name)) return text;
      const baseName = name.replace(/^item_dc_/, 'item_');
      return locText('en', tip(baseName)) === en ? locText(lang, tip(baseName)) : null;
    };
    const rec = {
      name,
      en,
      ptBr,
      ...(ptBrFrom ? { ptBrFrom } : {}),
      ...namesOf('items', itemText, en),
      cost: declared,
      totalCost: total,
      recipe: r
        ? {
          name: r.name,
          cost: r.cost,
          components: r.components,
          ...(r.alternatives.length ? { alternatives: r.alternatives } : {}),
          ...(r.obsolete ? { disabledInMode: true } : {}),
        }
        : null,
      purchasable: purchasableRaw === undefined ? !obsolete && !neutral : flag(purchasableRaw) && !obsolete,
      neutral,
      antique: flag(gv(d, 'IsAntique')),
      obsolete,
      quality: gv(d, 'ItemQuality') ?? null,
      texture: gv(d, 'AbilityTextureName') ?? null,
      ...(flag(gv(d, 'DarkCarnivalTome')) ? { tome: true, tomeLinkedAbility: gv(d, 'DarkCarnivalTomeLinkedAbility') ?? null } : {}),
      inLevelsOverride: levelsOverride.has(name),
      modeDefines: eff.layers.includes('custom'),
      modeOverrides: eff.layers.includes('override') || levelsOverride.has(name),
      sources: eff.files,
    };
    if (declared !== null && total !== null && declared !== total) rec.costMismatch = { declared, computed: total };
    return rec;
  }

  const items = [...itemSet].sort().map(itemRecord);

  // O que cada item faz (data/item-info.json; scripts/mode/item-info.mjs monta o texto). Os números do
  // item saem das mesmas camadas de effective(), juntadas de novo das partes cruas com mergeItemValues:
  // effective() perde o número do jogo base quando o modo só acrescenta um bloco sem "value". Nada do
  // que o resto do leitor devolve passa por aqui.
  const valuesCache = new Map();
  function itemValueDef(name, depth = 0) {
    if (valuesCache.has(name)) return valuesCache.get(name);
    let def = null;
    for (const tree of [T.baseItems, T.abilitiesOverride, T.itemsCustom]) {
      const e = tree.children.get(name);
      if (!e || !isObj(e.value)) continue;
      let d = e.parts.filter(isObj).reduce((a, b) => (a ? mergeItemValues(a, b) : b), null);
      const b = gv(d, '_base');
      if (b && b !== name && depth < 6) {
        const bd = itemValueDef(b, depth + 1);
        if (bd) d = mergeItemValues(bd, d);
      }
      def = def ? mergeItemValues(def, d) : d;
    }
    valuesCache.set(name, def);
    return def;
  }
  /**
   * Números crus de um item, pelo nome interno: `values` (AbilityValues na ordem do jogo, cada um como o
   * texto do número, "9 8 7") e `root` (as chaves soltas do item, em minúsculas: abilitycooldown,
   * abilityhealthcost...). null se o jogo não tem o item.
   */
  function itemSource(name) {
    const def = itemValueDef(name);
    if (!def) return null;
    const values = [];
    const vals = gv(def, 'AbilityValues');
    if (isObj(vals)) {
      for (const k of Object.keys(vals)) {
        const v = isObj(vals[k]) ? gv(vals[k], 'value') : vals[k];
        if (typeof v === 'string') values.push([k, v]);
      }
    }
    const root = {};
    for (const k of Object.keys(def)) if (typeof def[k] === 'string') root[k.toLowerCase()] = def[k];
    return { name, values, root };
  }
  /**
   * O texto de uma chave de localização numa língua do app ('pt-BR', 'ru'...), sem queda para o inglês:
   * { text, level } ou null. level é a posição do arquivo na ordem de L (0 = o arquivo solto do modo; os
   * do jogo base vêm depois): diz se a tradução é do modo ou um texto mais velho do jogo base.
   */
  const itemLocText = (lang, key) => {
    const hit = locFind(LOC_KEY[lang] ?? lang, [key]);
    return hit ? { text: hit.text, level: L[LOC_KEY[lang] ?? lang].findIndex((s) => s.file === hit.file) } : null;
  };

  const disabledRecipes = [...allItemNames]
    .filter((n) => n.startsWith('item_recipe_'))
    .filter((n) => {
      const e = effective(n, 'item');
      return e && flag(gv(e.def, 'IsObsolete')) && (e.layers.includes('custom') || e.layers.includes('override'));
    })
    .sort()
    .map((n) => {
      const e = effective(n, 'item');
      return { name: n, result: gv(e.def, 'ItemResult') || n.replace(/^item_recipe_/, 'item_') };
    });

  // all other base items: name -> English, for name lookups outside the mode set
  const otherBaseItems = {};
  for (const n of [...T.baseItems.children.keys()].sort()) {
    if (!n.startsWith('item_') || n.startsWith('item_recipe_') || itemSet.has(n)) continue;
    const en = locText('en', tip(n));
    if (en) otherBaseItems[n] = en;
  }

  // ---------------------------------------------------------------------------------------------
  // Souvenirs (relics) and augments (affixes)
  // ---------------------------------------------------------------------------------------------
  // Many souvenirs are named after the hero ability they copy (relic_tag_team = Tusk's Tag Team,
  // relic_tether = Io's Tether...). Guides often use those ability names, so they are kept as aliases.
  const allAbilityNames = [...new Set([...baseAbilityDefs.keys(), ...T.abilitiesCustom.children.keys()])];
  function souvenirAliases(name) {
    const suffix = name.replace(/^item_dark_carnival_relic_/, '');
    const out = [];
    const mod = `DOTA_Tooltip_modifier_${name}`;
    const me = locText('en', [mod]);
    const mp = locText('pt', [mod]);
    if (me || mp) out.push({ from: `modifier_${name}`, en: me, ptBr: mp });
    for (const a of allAbilityNames) {
      if (!a.endsWith(`_${suffix}`) || a.startsWith('item_') || a.startsWith('special_bonus_')) continue;
      const en = locText('en', tip(a));
      const pt = locText('pt', tip(a));
      if (en || pt) out.push({ from: a, en, ptBr: pt });
      if (out.length >= 4) break;
    }
    return out;
  }

  const souvenirs = relicNames.sort().map((name) => {
    const eff = effective(name, 'item');
    const d = eff.def;
    return {
      name,
      en: locText('en', tip(name)),
      ptBr: locText('pt', tip(name)),
      ...namesOf('souvenirs', (lang) => locText(lang, tip(name))),
      aliases: souvenirAliases(name),
      cost: num(gv(d, 'ItemCost')),
      relicHero: gv(d, 'RelicHero') ?? null,
      texture: gv(d, 'AbilityTextureName') ?? null,
      passive: flag(gv(d, 'ItemIsNeutralPassiveDrop')),
      active: flag(gv(d, 'ItemIsNeutralActiveDrop')),
      maxLevel: num(gv(d, 'MaxLevel')),
    };
  });

  // Augments have no display name of their own: the game builds the text from the changed value.
  // "changes" holds, per target ability or souvenir, the changed values (one number per rarity tier).
  const augments = affixNames.sort().map((name) => {
    const e = T.itemsCustom.children.get(name);
    const d = T.itemsCustom.children.get(name).value;
    const values = gv(d, 'AbilityValues');
    const changes = {};
    if (isObj(values)) for (const k of Object.keys(values)) if (isObj(values[k])) changes[k] = values[k];
    const rec = {
      name,
      kind: /souvenir_affixes/.test(e.file) ? 'souvenir' : /event_npcs/.test(e.file) ? 'event' : 'ability',
      changes,
    };
    const en = locText('en', tip(name));
    const pt = locText('pt', tip(name));
    if (en) rec.en = en;
    if (pt) rec.ptBr = pt;
    const adj = gv(d, 'AffixAdjective');
    if (adj) rec.affixAdjective = adj;
    return rec;
  });

  // ---------------------------------------------------------------------------------------------
  // Heroes and abilities
  // ---------------------------------------------------------------------------------------------
  const heroOverrides = new Map(); // base hero -> {name, def}
  for (const [k, e] of T.heroesCustom.children) {
    if (!isObj(e.value)) continue;
    const base = gv(e.value, 'override_hero');
    if (base) heroOverrides.set(base, { name: k, def: e.value });
  }

  const heroLocKeys = (h) => [`${h}:n`, h];
  const isTalent = (a) => /^special_bonus_/.test(a);

  function heroSlots(hero) {
    const base = T.baseHeroes.children.get(hero)?.value;
    const ov = heroOverrides.get(hero)?.def;
    const slots = [];
    for (let i = 1; i <= 35; i++) {
      const a = gv(ov, `Ability${i}`) ?? gv(base, `Ability${i}`);
      if (!a) continue;
      slots.push({ slot: i, name: a, overridden: gv(ov, `Ability${i}`) !== undefined });
    }
    return slots;
  }

  const heroNames = [];
  for (const [k, e] of T.heroList.children) if (k.startsWith('npc_dota_hero_')) heroNames.push([k, String(e.value)]);
  for (const base of heroOverrides.keys()) if (!heroNames.some(([h]) => h === base)) heroNames.push([base, null]);

  // one lookup per hero (heroes and abilities[hero] share it, so fallbacks are counted once)
  const heroNamesCache = new Map();
  const heroNamesOf = (h) => {
    if (!heroNamesCache.has(h)) heroNamesCache.set(h, namesOf('heroes', (lang) => locText(lang, heroLocKeys(h))));
    return heroNamesCache.get(h);
  };

  const heroes = heroNames.map(([name, listed]) => {
    const slots = heroSlots(name);
    return {
      name,
      en: locText('en', heroLocKeys(name)),
      ptBr: locText('pt', heroLocKeys(name)),
      ...heroNamesOf(name),
      inHeroList: listed !== null,
      heroListValue: listed,
      modeOverride: heroOverrides.get(name)?.name ?? null,
      abilities: slots.filter((s) => !isTalent(s.name) && s.name !== 'generic_hidden').map((s) => s.name),
    };
  });

  // Hero items: tomes are linked to one hero ability; items whose recipe uses a tome belong to that hero.
  const abilityOwner = new Map();
  for (const h of heroes) for (const a of h.abilities) abilityOwner.set(a, h.name);
  const tomes = new Map(items.filter((i) => i.tome).map((i) => [i.name, i.tomeLinkedAbility]));
  const heroItems = {};
  const addHeroItem = (hero, entry) => { (heroItems[hero ?? 'unknown'] ??= []).push(entry); };
  for (const [tome, ability] of tomes) addHeroItem(abilityOwner.get(ability), { item: tome, kind: 'tome', ability });
  for (const i of items) {
    const t = i.recipe && !i.recipe.disabledInMode ? i.recipe.components.find((c) => tomes.has(c)) : null;
    if (t) addHeroItem(abilityOwner.get(tomes.get(t)), { item: i.name, kind: 'built from tome', tome: t, ability: tomes.get(t) });
  }


  function abilityName(lang, name, def) {
    const keys = [...tip(name)];
    const b = gv(def, '_base');
    if (b) keys.push(...tip(b));
    if (/_dc$/.test(name)) keys.push(...tip(name.replace(/_dc$/, '')));
    if (/_dc_/.test(name)) keys.push(...tip(name.replace(/_dc_/, '_')));
    const tex = gv(def, 'AbilityTextureName');
    if (tex && !String(tex).includes('/')) keys.push(...tip(tex));
    const f = locFind(lang, keys);
    return f ? { text: f.text, key: f.key } : null;
  }

  function levelCountHint(def) {
    let max = 0;
    const count = (v) => {
      if (typeof v !== 'string') return;
      const parts = v.trim().split(/\s+/).filter((x) => /^[+-]?[\d.]+%?$/.test(x));
      if (parts.length > max && parts.length === v.trim().split(/\s+/).length) max = parts.length;
    };
    for (const k of ['AbilityCooldown', 'AbilityManaCost', 'AbilityCastRange', 'AbilityDuration', 'AbilityDamage']) count(gv(def, k));
    const vals = gv(def, 'AbilityValues');
    if (isObj(vals)) {
      for (const k in vals) {
        const v = vals[k];
        if (isObj(v)) count(gv(v, 'value'));
        else count(v);
      }
    }
    return max || null;
  }

  function abilityRecord(slot) {
    const eff = effective(slot.name, 'ability');
    const d = eff?.def ?? Object.create(null);
    const type = gv(d, 'AbilityType') ?? null;
    const behavior = String(gv(d, 'AbilityBehavior') ?? '');
    const ultimate = /ULTIMATE/i.test(type ?? '');
    const innate = flag(gv(d, 'Innate'));
    const explicitMax = num(gv(d, 'MaxLevel'));
    const en = abilityName('en', slot.name, d);
    const pt = abilityName('pt', slot.name, d);
    return {
      slot: slot.slot,
      name: slot.name,
      slotChangedByMode: slot.overridden,
      en: en?.text ?? null,
      ptBr: pt?.text ?? null,
      ...namesOf('abilities', (lang) => abilityName(lang, slot.name, d)?.text ?? null, en?.text ?? null),
      ...(en && en.key.toLowerCase() !== `dota_tooltip_ability_${slot.name}`.toLowerCase() ? { nameFromKey: en.key } : {}),
      abilityType: type,
      ultimate,
      innate,
      hidden: /DOTA_ABILITY_BEHAVIOR_HIDDEN/.test(behavior),
      notLearnable: /DOTA_ABILITY_BEHAVIOR_NOT_LEARNABLE/.test(behavior) || flag(gv(d, 'IsGrantedByShard')) || flag(gv(d, 'IsGrantedByScepter')),
      maxLevel: explicitMax ?? (innate ? null : ultimate ? 3 : 4),
      maxLevelSource: explicitMax !== null ? 'explicit' : innate ? 'innate (no levels)' : 'engine default (basic 4, ultimate 3)',
      valueLevelsHint: levelCountHint(d),
      requiredLevel: gv(d, 'RequiredLevel') ?? null,
      levelsBetweenUpgrades: gv(d, 'LevelsBetweenUpgrades') ?? null,
      hasScepterUpgrade: flag(gv(d, 'HasScepterUpgrade')),
      hasShardUpgrade: flag(gv(d, 'HasShardUpgrade')),
      definedIn: eff ? eff.layers : [],
      files: eff ? eff.files : [],
    };
  }

  // Every hero of the mode: a hero that gets tips in the panel later needs no change here.
  const abilities = {};
  for (const h of heroes.map((x) => x.name)) {
    const slots = heroSlots(h);
    const base = T.baseHeroes.children.get(h)?.value;
    const ov = heroOverrides.get(h)?.def;
    abilities[h] = {
      en: locText('en', heroLocKeys(h)),
      ptBr: locText('pt', heroLocKeys(h)),
      ...heroNamesOf(h),
      modeOverride: heroOverrides.get(h)?.name ?? null,
      heroKeysChangedByMode: ov ? Object.keys(ov).filter((k) => !/^Ability\d+$/.test(k) && k !== 'override_hero') : [],
      abilityTalentStart: gv(ov, 'AbilityTalentStart') ?? gv(base, 'AbilityTalentStart') ?? null,
      abilities: slots.filter((s) => !isTalent(s.name) && s.name !== 'generic_hidden').map(abilityRecord),
      talents: slots.filter((s) => isTalent(s.name)).map((s) => ({ slot: s.slot, name: s.name, slotChangedByMode: s.overridden })),
    };
  }

  // ---------------------------------------------------------------------------------------------
  // Bosses and run structure (names only; the run logic itself is not in the mode files)
  // ---------------------------------------------------------------------------------------------
  const BOSS_RE = /automaton$|^npc_dota_boss_(cogliacci|aghanim)$|toothy_toothums|cosmic_roshan/;
  const bosses = [];
  for (const [k, e] of T.unitsCustom.children) {
    if (!isObj(e.value)) continue;
    const isBoss = flag(gv(e.value, 'IsBossCreature'));
    if (!isBoss && !BOSS_RE.test(k)) continue;
    bosses.push({
      name: k,
      en: locText('en', [`${k}:n`, k]),
      ptBr: locText('pt', [`${k}:n`, k]),
      ...namesOf('bosses', (lang) => locText(lang, [`${k}:n`, k])),
      isBossCreature: isBoss,
    });
  }
  for (const extra of ['DarkCarnival_BossName_TeethyTeethums']) {
    bosses.push({
      name: extra,
      en: locText('en', [extra]),
      ptBr: locText('pt', [extra]),
      ...namesOf('bosses', (lang) => locText(lang, [extra])),
      isBossCreature: null,
      note: 'localization-only name',
    });
  }

  // Termos do modo que o app escreve (moeda, telas, dificuldades...), nas 5 línguas. Chaves achadas
  // em dark_carnival_game_mode_english.txt. O jogo não tem "Ato": a run é contada em fases (Stage 1-1).
  const TERM_KEYS = {
    mode: 'DOTA_EventGameName_DarkCarnivalGameMode',
    cogs: 'DarkCarnival_CarnivalTickets',
    exchange: 'DOTA_Hero_Selection_BlessingsTab',
    upgrades: 'DarkCarnival_HeroSelect_BlessingsButton',
    souvenirs: 'DarkCarnival_Scoreboard_Header_Souvenirs',
    augments: 'DarkCarnival_Shop_Augments',
    lives: 'DarkCarnival_Scoreboard_Header_Lives',
    shop: 'DarkCarnival_ShopButton',
    shrine: 'npc_dota_dark_carnival_shrine',
    stage: 'DarkCarnival_PostGame_RoundColumn',
    bossStage: 'DarkCarnival_Scoreboard_RoundType_Boss',
    finalBoss: 'DarkCarnival_Scoreboard_RoundType_FinalBoss',
    grandFinale: 'DarkCarnival_RoundName_GrandFinale',
    encore: 'DarkCarnival_RoundName_Encore',
    difficulty: 'DOTA_DarkCarnivalBlessings_Ascension',
    difficultyClown: 'DOTA_DarkCarnivalGameMode_AscensionName_0',
    difficultyJoker: 'DOTA_DarkCarnivalGameMode_AscensionName_1',
    difficultyJester: 'DOTA_DarkCarnivalGameMode_AscensionName_2',
    difficultyHarlequin: 'DOTA_DarkCarnivalGameMode_AscensionName_3',
    difficultyPuppetKing: 'DOTA_DarkCarnivalGameMode_AscensionName_4',
    difficultyInsanity: 'DOTA_DarkCarnivalGameMode_AscensionName_Infinite_NoLevel',
    augmentSmith: 'npc_dota_dark_carnival_funhouse_event_npc_augment_smith',
    antique: 'DarkCarnival_Tooltip_Antique',
    // Dicas da run: o inimigo opcional, o NPC que compra vidas e o que ele oferece, e as Atrações Secundárias.
    eldritch: 'DarkCarnival_OptionalObjectiveName_Elite',
    lifeBroker: 'npc_dota_dark_carnival_funhouse_event_npc_life_broker',
    hexedBargain: 'npc_dota_dark_carnival_funhouse_event_npc_life_broker_trade_shop_discount',
    unwavering: 'npc_dota_dark_carnival_funhouse_event_npc_life_broker_trade_unwavering_condition',
    prizeHen: 'npc_dota_creature_bonus_chicken',
    unicycleDerby: 'bonus_unicycle_race',
    balanceAct: 'bonus_tight_rope',
    mysteryShuffle: 'bonus_mystery_box',
    bigTopBrawl: 'bonus_player_battle',
  };
  const terms = {};
  for (const [id, key] of Object.entries(TERM_KEYS)) {
    const r = namesOf('terms', (lang) => locText(lang, [key]));
    if (r.names) terms[id] = { key, ...r };
    else warn(`termo sem texto em inglês: ${id} (${key})`);
  }

  // Habilidades que os textos do app citam pelo nome em português sem serem do herói do modo: a
  // habilidade que uma lembrança copia de outro herói, o golpe de um chefe. Nome composto entra
  // sozinho; nome de uma palavra só entra se estiver em opts.mentionSingleWords (palavra comum como
  // "Força" não é nome). Chave: o nome interno, preferindo o de um herói do modo quando o português
  // repete o mesmo nome em dois heróis.
  const mentioned = {};
  if (opts.mentionText) {
    const single = new Set(opts.mentionSingleWords ?? []);
    const heroPrefixes = heroes.map((h) => `${h.name.replace(/^npc_dota_hero_/, '')}_`);
    const ptAbilities = L.pt.find((s) => /abilities_brazilian\.txt$/i.test(s.file ?? ''));
    const byPt = new Map();
    for (const { k, v } of ptAbilities?.map.values() ?? []) {
      const m = /^DOTA_Tooltip_ability_([a-z0-9_]+)$/i.exec(k);
      if (!m || /_(description|lore|note\d*|scepter_description|shard_description|aghanim_description|facet_\w*)$/i.test(k)) continue;
      const pt = cleanLoc(v);
      if (pt.length < 4 || pt.length > 40 || !/^\p{Lu}/u.test(pt) || /[%{}<>\n]/.test(pt)) continue;
      if (!pt.includes(' ') && !single.has(pt)) continue;
      if (!byPt.has(pt)) byPt.set(pt, []);
      byPt.get(pt).push(m[1].toLowerCase());
    }
    const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    for (const [pt, keys] of byPt) {
      if (!new RegExp(`(?<![\\p{L}\\p{N}])${escRe(pt)}(?![\\p{L}\\p{N}])`, 'u').test(opts.mentionText)) continue;
      keys.sort();
      const internal = keys.find((k) => heroPrefixes.some((p) => k.startsWith(p))) ?? keys[0];
      const r = namesOf('mentioned', (lang) => locText(lang, tip(internal)));
      if (r.names) mentioned[internal] = { ptBr: pt, ...r };
    }
  }

  const dcEn = L.en[1].map;
  const orderedKeys = (re) => [...dcEn.values()].map((x) => x.k).filter((k) => re.test(k));
  const enPt = (k) => ({ key: k, en: locText('en', [k]), ptBr: locText('pt', [k]) });
  // Os nomes das raridades dos aprimoramentos (o texto da faixa no pé da caixa: "COMMON", "RARO"...), nas 5 línguas.
  // Fica fora de `terms`: só data/augments.json usa (npm run mode -- abilities). Língua sem a chave fica em inglês.
  const rarities = orderedKeys(/^DarkCarnival_ItemRarity_/).map((key) => {
    const en = locText('en', [key]);
    return { key, names: Object.fromEntries(NAME_LANGS.map((lang) => [lang, (lang === 'en' ? en : locText(LOC_KEY[lang], [key])) || en])) };
  });
  const run = {
    source: L.en[1].file,
    stages: orderedKeys(/^DarkCarnival_RoundName_/).map(enPt),
    encounters: orderedKeys(/^(combat_\d+_|bonus_|starting_room$)/).map((k) => ({
      ...enPt(k),
      number: /^combat_(\d+)_/.test(k) ? Number(k.match(/^combat_(\d+)_/)[1]) : null,
    })),
    roundTypes: orderedKeys(/^DarkCarnival_Scoreboard_RoundType_/).map(enPt),
    difficulties: orderedKeys(/^DOTA_DarkCarnivalGameMode_AscensionName_\d+$/).map((k) => ({
      ...enPt(k),
      modifier: enPt(k.replace('AscensionName', 'AscensionModifier')),
    })),
    maps: modeRoot.list('maps').filter((f) => /\.vpk$/i.test(f) || !/\./.test(path.posix.basename(f))),
    overviews: modeRoot.list('resource/overviews').map((f) => {
      const rel = `resource/overviews/${f}`;
      const { pairs } = parseKV(decode(modeRoot.read(rel)).text, modeRoot.label(rel));
      const o = toObj(pairs);
      const name = Object.keys(o)[0];
      const v = o[name] || {};
      return { name, posX: num(gv(v, 'pos_x')), posY: num(gv(v, 'pos_y')), scale: num(gv(v, 'scale')) };
    }),
    vscripts: modeRoot.list('scripts/vscripts'),
    eventNpcs: [...T.unitsCustom.children.keys()]
      .filter((k) => /_event_npc_/.test(k))
      .filter((k, i, arr) => arr.indexOf(k) === i)
      .map((k) => ({ name: k, en: locText('en', [`${k}:n`, k]), ptBr: locText('pt', [`${k}:n`, k]) })),
  };

  // --- Troca Estranha (árvore de melhorias): só existe no pacote do jogo base
  let tree = null;
  if (baseReader) {
    try {
      tree = extractTree({
        exists: (rel) => baseReader.exists(rel),
        read: (rel) => readTrackedBuffer(baseReader, rel),
        text: (rel) => readTracked(baseReader, rel),
        loc: (rel) => {
          const l = loadLoc(baseReader, rel);
          return (key) => {
            const lk = key.toLowerCase();
            return (l.map.get(lk) ?? l.alias.get(lk))?.v ?? null;
          };
        },
      });
      for (const p of tree.problems) warn(`Troca Estranha: ${p}`);
    } catch (e) {
      warn(`Troca Estranha: ${e.message}`);
    }
  }

  // ---------------------------------------------------------------------------------------------
  // Output
  // ---------------------------------------------------------------------------------------------
  // addoninfo.txt is KV3 text; only flat "key = value" lines are picked up
  let addonInfo = null;
  try {
    addonInfo = {};
    for (const m of decode(modeRoot.read('addoninfo.txt')).text.matchAll(/^\s*([A-Za-z_]\w*)\s*=\s*(.+?)\s*$/gm)) {
      addonInfo[m[1]] = m[2].replace(/^"(.*)"$/, '$1');
    }
  } catch { addonInfo = null; }

  const out = {
    generator: 'scripts/mode/extract.mjs',
    generatedAt: new Date().toISOString(),
    mode: { addon: path.basename(modeDir), addonInfo },
    baseGameUsed: !!baseReader,
    keyPatterns: {
      itemOrAbilityName: 'DOTA_Tooltip_ability_<internal name> (case-insensitive)',
      heroName: '<npc_dota_hero_x>:n in abilities_<lang>.txt, value may start with a #|f|# gender tag',
      unitName: '<unit>:n or <unit> in dark_carnival_game_mode_<lang>.txt',
    },
    localization: Object.fromEntries(Object.entries(L).map(([lang, srcs]) => [lang, srcs.map((s) => ({ file: s.file, tokens: s.map.size, duplicates: s.duplicates }))])),
    counts: {
      items: items.length,
      souvenirs: souvenirs.length,
      augments: augments.length,
      heroes: heroes.length,
      bosses: bosses.length,
      treeNodes: tree ? tree.rows.reduce((s, r) => s + r.nodes.length, 0) : 0,
    },
    items,
    heroItems,
    disabledRecipes,
    heroes,
    abilities,
    souvenirs,
    augments,
    bosses,
    terms,
    rarities,
    mentioned,
    run,
    tree,
    otherBaseItems,
    notes: {
      // registros cujo nome não existe numa língua e ficou em inglês (itens, habilidades, heróis,
      // lembranças, chefes e termos)
      nameFallbacks,
      nameFallbacksByKind,
    },
    inputs: [...new Map(inputs.map((x) => [x.file, x])).values()],
    warnings,
  };
  // Fora do dump (não enumerável): funções para scripts/mode/item-info.mjs ler um item a pedido.
  Object.defineProperty(out, 'itemTexts', { value: { source: itemSource, text: itemLocText }, enumerable: false });
  return out;
}
