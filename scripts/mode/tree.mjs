// Árvore da Troca Estranha (as 8 linhas de melhorias compradas com Engrenagens), lida do pacote do jogo
// base: scripts/events/dark_carnival/blessings.vdata_c (KV3 binário), o limite de pontos em
// scripts/events/dark_carnival.eventdef e os textos em resource/localization/dark_carnival_game_mode_<língua>.txt.
// Só lê, pelas funções que recebe. Sem dependências.

import { decodeResourceKV3 } from './kv3.mjs';

const TREE_FILE = 'scripts/events/dark_carnival/blessings.vdata_c';
const EVENT_FILE = 'scripts/events/dark_carnival.eventdef';
/** Língua do jogo -> código usado nos dados do app. */
export const TREE_LANGS = { english: 'en', brazilian: 'pt-BR', spanish: 'es-ES', latam: 'es-419', russian: 'ru' };

const PLURAL = {
  en: (n) => (n === 1 ? 'one' : 'other'),
  'es-ES': (n) => (n === 1 ? 'one' : 'other'),
  'es-419': (n) => (n === 1 ? 'one' : 'other'),
  'pt-BR': (n) => (n === 0 || n === 1 ? 'one' : 'other'),
  ru: (n) => {
    if (!Number.isInteger(n)) return 'other';
    const a = n % 10;
    const b = n % 100;
    if (a === 1 && b !== 11) return 'one';
    if (a >= 2 && a <= 4 && (b < 12 || b > 14)) return 'few';
    return 'many';
  },
};

const num = (n, lang) => {
  if (typeof n !== 'number') return String(n);
  const s = String(Math.round(n * 100) / 100);
  return lang === 'en' ? s : s.replace('.', ',');
};

/** Preenche {s:x}, {d:x}, {f:N:x} e {x, plural, one{..} other{..}} como o jogo. */
function fill(text, vars, lang, unresolved) {
  let out = '';
  let i = 0;
  while (i < text.length) {
    if (text[i] !== '{') { out += text[i++]; continue; }
    let depth = 0;
    let j = i;
    for (; j < text.length; j++) {
      if (text[j] === '{') depth++;
      else if (text[j] === '}' && --depth === 0) break;
    }
    if (j >= text.length) { out += text.slice(i); break; }
    out += expand(text.slice(i + 1, j), text.slice(i, j + 1), vars, lang, unresolved);
    i = j + 1;
  }
  return out;
}

function expand(inner, raw, vars, lang, unresolved) {
  const pm = inner.match(/^\s*(\w+)\s*,\s*plural\s*,([\s\S]*)$/);
  if (pm) {
    const n = vars[pm[1]];
    if (n === undefined) { unresolved.add(pm[1]); return raw; }
    const branches = {};
    const r = pm[2];
    let k = 0;
    const sel = /\s*(=\d+(?:\.\d+)?|zero|one|two|few|many|other)\s*\{/y;
    for (;;) {
      sel.lastIndex = k;
      const m = sel.exec(r);
      if (!m) break;
      let d = 1;
      let q = sel.lastIndex;
      for (; q < r.length && d; q++) {
        if (r[q] === '{') d++;
        else if (r[q] === '}') d--;
      }
      branches[m[1]] = r.slice(sel.lastIndex, q - 1);
      k = q;
    }
    const pick = branches[`=${n}`] ?? branches[PLURAL[lang](n)] ?? branches.other ?? '';
    return fill(pick.replace(/#/g, num(n, lang)), vars, lang, unresolved);
  }
  const sm = inner.match(/^\s*(?:([a-z])(?::(\d+))?:)?(\w+)\s*$/);
  if (!sm) return raw;
  const name = sm[3];
  if (!(name in vars)) { unresolved.add(name); return raw; }
  const v = vars[name];
  return sm[1] === 'f' && sm[2] !== undefined ? num(Number(v.toFixed(Number(sm[2]))), lang) : num(v, lang);
}

/**
 * @param {{ exists(rel: string): boolean, read(rel: string): Buffer, text(rel: string): string,
 *           loc(rel: string): (key: string) => string | null }} io  leitura (só leitura) do jogo base
 */
export function extractTree(io) {
  if (!io.exists(TREE_FILE)) throw new Error(`não achei ${TREE_FILE} no pacote do jogo`);
  const root = decodeResourceKV3(io.read(TREE_FILE));
  const max = io.text(EVENT_FILE).match(/"dark_carnival_blessing_level"\s*\{[^}]*?"max_grants"\s*"(\d+)"/);
  const locs = Object.fromEntries(
    Object.entries(TREE_LANGS).map(([game, lang]) => [lang, io.loc(`resource/localization/dark_carnival_game_mode_${game}.txt`)]),
  );
  const nodes = root.m_mapBlessings ?? {};
  const next = new Map();
  const prev = new Map();
  for (const e of root.m_vecPaths ?? []) {
    next.set(e.Node1, e.Node2);
    prev.set(e.Node2, e.Node1);
  }
  const problems = [];
  const unresolved = new Set();
  const placed = new Set();
  const text = (key, vars) => {
    const out = {};
    for (const [lang, get] of Object.entries(locs)) {
      const raw = get(key);
      if (raw == null) problems.push(`sem texto ${lang}: ${key}`);
      out[lang] = raw == null ? null : fill(raw.replace(/^#\|[^|]*\|#/, ''), vars, lang, unresolved).trim();
    }
    return out;
  };
  const rows = Object.keys(nodes)
    .filter((id) => nodes[id].bStartNode || !prev.has(id))
    .map((startId) => {
      const chain = [];
      for (let id = startId; id && !placed.has(id); id = next.get(id)) {
        placed.add(id);
        chain.push(id);
      }
      const titleKey = String(nodes[startId].strLocPathTitle ?? '').replace(/^#/, '');
      const names = text(titleKey, {});
      return {
        id: String(names.en ?? startId).toLowerCase().replace(/[^a-z]+/g, '-'),
        y: nodes[startId].vecPos?.[1] ?? 0,
        names,
        nodes: chain.map((id) => {
          const n = nodes[id];
          const vars = { instance_amount: n.flValue, instance_amount_count: n.flValue, instance_cost: n.nCost };
          return {
            cost: n.nCost,
            type: n.BlessingType,
            value: Math.round(n.flValue * 100) / 100,
            names: text(`DOTA_LabyrinthBlessing_${n.BlessingType}_Name`, vars),
            desc: text(`DOTA_LabyrinthBlessing_${n.BlessingType}_Desc`, vars),
          };
        }),
      };
    })
    // De cima para baixo, como na tela do jogo.
    .sort((a, b) => a.y - b.y)
    .map(({ y, ...row }) => row);
  const unplaced = Object.keys(nodes).filter((id) => !placed.has(id));
  if (unplaced.length) problems.push(`${unplaced.length} melhoria(s) fora de qualquer linha`);
  if (unresolved.size) problems.push(`textos com valor sem preencher: ${[...unresolved].join(', ')}`);
  if (!max) problems.push(`limite de pontos não encontrado em ${EVENT_FILE}`);
  return {
    pointCost: {
      first: root.m_nBlessingLevelBaseCost,
      step: root.m_nBlessingLevelCostPerLevel,
      max: max ? Number(max[1]) : null,
    },
    rows,
    // Heróis que custam Engrenagens para liberar (os outros são grátis) e os que só liberam depois do
    // capítulo 2 do Ato 2.
    heroUnlocks: (root.m_vecHeroUnlocks ?? []).map((u) => ({
      hero: u.strHero,
      cost: u.nCost,
      ...(u.bRequiresAct2Chapter2 ? { afterAct2Chapter2: true } : {}),
    })),
    problems,
  };
}
