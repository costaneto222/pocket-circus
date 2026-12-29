// O que cada item faz: as linhas de atributo ("+10 Strength") e a descrição da ativa e da passiva, com os
// números do item no lugar das variáveis, nas 5 línguas do app. É texto da Valve, tirado dos arquivos do
// jogo (só leitura) por scripts/mode/extract.mjs; aqui fica só a montagem, sem ler arquivo nenhum.
// Usado por scripts/mode-data.mjs (write, info e check) para gravar data/item-info.json.
//
//   buildItemInfo({ picks, texts, langs })
//     picks  Map<nome em inglês do app, nome interno do item no jogo>
//     texts  o leitor do modo: source(nome interno) -> { name, values: [[chave, "9 8 7"]], root } e
//            text(língua, chave de localização) -> { text, level } ou null (level: 0 = arquivo do modo,
//            números maiores = arquivos do jogo base)
//     -> { info (o que vai para o arquivo), report (o que ficou de fora e por quê) }
//
// Regras do arquivo (o app e tests/unit/item-info.test.ts contam com elas):
// - stats[língua]: linhas "+10 Strength", "+25% Magic Resistance", "+10/15/20 Strength" (um valor por
//   nível), na ordem do jogo. Linha sem número, ou com número zero, não entra.
// - desc[língua]: texto puro, uma linha por "\n", sem linha vazia. Título do jogo (<h1>) vira uma linha
//   "**Título**". Número negativo aparece sem o sinal, como no jogo ("reduz a armadura em 6").
// - "en" sempre existe; as outras línguas só com o texto inteiro e resolvido. Sobrou variável sem
//   número ou marcação: a língua fica de fora (o app mostra o inglês). No inglês, sai só a linha.
// - Tradução mais velha que o inglês fica de fora: quando o modo reescreve a descrição em inglês e a
//   língua só tem a do jogo base, o texto traduzido descreve outro item (falta passiva, número a mais).
// - Item próprio do modo (item_dc_x) sem tradução usa a do item do jogo base (item_x) só quando o inglês
//   dos dois é igual, letra por letra. Sem descrição em inglês, o item fica sem descrição (o jogo também).

export const INFO_LANGS = ['en', 'pt-BR', 'es-ES', 'es-419', 'ru'];

const NUMBER = /^[+-]?(\d+\.?\d*|\.\d+)$/;

/** Os números de um valor do jogo ("9 8 7", "7.0", "-6"), ou null se algum pedaço não for número. */
function numbers(raw) {
  const parts = String(raw ?? '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length || !parts.every((p) => NUMBER.test(p))) return null;
  return parts.map(Number);
}

/**
 * Valor como o jogo mostra: "9 8 7" -> "9/8/7", "7.0" -> "7", ".5" -> "0.5"; níveis todos iguais viram um
 * só. Com abs, sem o sinal. O ponto decimal fica (o jogo não troca por vírgula). null se não for número.
 */
export function formatValue(raw, { abs = false } = {}) {
  const list = numbers(raw);
  if (!list) return null;
  const out = list.map((n) => String(abs || n === 0 ? Math.abs(n) : n));
  if (out.some((s) => /e/i.test(s))) return null;
  return out.every((s) => s === out[0]) ? out[0] : out.join('/');
}

const ENTITIES = { '&nbsp;': ' ', '&amp;': '&', '&quot;': '"', '&apos;': "'", '&#39;': "'" };

/** Tira a marcação de um trecho de uma linha só (<font>, <b>, <span>...) e os espaços repetidos. */
function plain(text) {
  return String(text ?? '')
    .replace(/<\/?[A-Za-z][^<>]*>/g, '')
    .replace(/&nbsp;|&amp;|&quot;|&apos;|&#39;/g, (e) => ENTITIES[e])
    .replace(/\s+/g, ' ')
    .trim();
}

/** Resto de marcação que não pode ir para a tela: variável sem número, tag, chave do jogo. */
const HOLE = /%[A-Za-z_]\w*%|\$[A-Za-z_]\w*|[<>{}]/;

/**
 * Uma linha de atributo. token é o texto do jogo: "+$str" (o $x é o nome do atributo na língua),
 * "%+$spell_resist" (o % da frente vai para depois do número), "+Move Speed (Melee Heroes)" ou
 * "FADE TIME:". variable(nome) devolve o texto de $nome na língua, ou null. null se não resolver.
 * Só a primeira linha do texto conta: uma tradução traz, depois de uma quebra, "En inglés: <outro item>".
 */
export function statLine(token, raw, variable) {
  const list = numbers(raw);
  if (!list) return null;
  let t = plain(String(token ?? '').replace(/<br\s*\/?>/gi, '\n').trim().split('\n')[0]);
  let pct = '';
  if (t.startsWith('%')) {
    pct = '%';
    t = t.slice(1).trim();
  }
  let sign = '';
  if (/^[+-]/.test(t)) {
    sign = t[0];
    t = t.slice(1).trim();
  }
  let hole = false;
  t = t.replace(/\$([A-Za-z_]\w*)/g, (m, name) => {
    const v = variable(name);
    if (v === null || v === undefined) hole = true;
    return plain(v ?? m);
  });
  const number = formatValue(raw, { abs: true });
  if (hole || !t || number === null || HOLE.test(t)) return null;
  const value = `${number}${pct}`;
  // Com sinal: "+10 de Força". O jogo escreve a perda com "-" no texto e número positivo ("-200 Mana").
  if (sign) return `${sign === '-' || list.some((n) => n < 0) ? '-' : '+'}${value} ${t}`;
  // Sem sinal é rótulo, como nas habilidades: "FADE TIME: 1.25".
  return /[:：]$/.test(t) ? `${t} ${value}` : `${t}: ${value}`;
}

const TITLE_OPEN = '\u0001';
const TITLE_CLOSE = '\u0002';
/** "Em inglês: <nome do item>", que as traduções põem no fim (às vezes no começo) da descrição. */
const ENGLISH_NAME = /\s*(Em inglês|En inglés)\s*:.*$/i;

/**
 * A descrição pronta: variáveis trocadas pelos números (valueOf(nome) -> texto cru ou undefined), "%%"
 * vira "%", títulos viram "**Título**", <br> e quebras viram linhas, sem marcação e sem linha vazia.
 * Devolve { text, holes }: holes são as variáveis sem número e as linhas com resto de marcação. Com
 * dropHoles, só a linha com buraco sai (e o título que ficar sem texto); sem, text é null.
 */
export function describe(raw, valueOf, { dropHoles = false } = {}) {
  const holes = [];
  const marked = String(raw ?? '')
    .replace(/\r/g, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<h1[^<>]*>([\s\S]*?)<\/h1>/gi, (m, title) => `\n${TITLE_OPEN}${title.replace(/\n/g, ' ')}${TITLE_CLOSE}\n`)
    .replace(/%%|%([A-Za-z_]\w*)%/g, (m, name) => {
      if (!name) return '%';
      const value = formatValue(valueOf(name), { abs: true });
      if (value === null) holes.push(m);
      return value ?? m;
    });
  const lines = [];
  for (const piece of marked.split('\n')) {
    const title = piece.includes(TITLE_OPEN);
    // "**" fica só para os títulos: o app lê uma linha inteira entre ** como título.
    const text = plain(piece.replace(/[\u0001\u0002]/g, '').replace(title ? /\*/g : /\*{2,}/g, title ? '' : '*')).replace(ENGLISH_NAME, '').trim();
    if (!text) continue;
    const hole = HOLE.test(text);
    if (hole && !holes.some((h) => text.includes(h))) holes.push(text);
    lines.push({ title, text, hole });
  }
  if (holes.length && !dropHoles) return { text: null, holes };
  const kept = lines.filter((l) => !l.hole);
  // Título cujo texto saiu inteiro por causa de buraco sai junto.
  const out = [];
  for (const l of kept) {
    if (l.title && holes.length) {
      const at = lines.indexOf(l);
      const body = [];
      for (let j = at + 1; j < lines.length && !lines[j].title; j++) body.push(lines[j]);
      if (body.length && body.every((b) => b.hole)) continue;
    }
    out.push(l.title ? `**${l.text}**` : l.text);
  }
  return { text: out.length ? out.join('\n') : null, holes };
}

const isZero = (raw) => {
  const list = numbers(raw);
  return !!list && list.every((n) => n === 0);
};

const NOTE =
  'O que cada item faz: as linhas de atributo e a descrição da ativa e da passiva, com os números do modo, nas 5 línguas do app. Texto da Valve, tirado dos arquivos do jogo instalados com o Dota, não escrito à mão. Língua que falta num item: o jogo não tem o texto inteiro (o app mostra o inglês). Gerado por "npm run mode -- write" (ou "npm run mode -- info", que só grava isto). Não edite à mão.';

export function buildItemInfo({ picks, texts, langs = INFO_LANGS }) {
  const others = langs.filter((l) => l !== 'en');
  const items = {};
  const report = {
    total: picks.size,
    empty: [], // itens sem atributo nem descrição em inglês (ficam fora do arquivo)
    dropped: [], // { item, field, lang, reason, detail }: língua de fora num campo
    holes: [], // inglês com buraco: a linha saiu
  };
  const variable = (lang) => (name) => texts.text(lang, `dota_ability_variable_${name}`)?.text ?? null;
  const drop = (item, field, lang, reason, detail) => report.dropped.push({ item, field, lang, reason, ...(detail ? { detail } : {}) });

  function statsOf(en, src) {
    const key = (k) => `DOTA_Tooltip_ability_${src.name}_${k}`;
    const lines = Object.fromEntries(langs.map((l) => [l, []]));
    const lost = new Map();
    for (const [k, raw] of src.values) {
      const token = texts.text('en', key(k));
      if (!token || !plain(token.text) || isZero(raw)) continue;
      const line = statLine(token.text, raw, variable('en'));
      if (!line) {
        report.holes.push(`${en}: atributo ${k} ("${token.text}" com o valor "${raw}")`);
        continue;
      }
      lines.en.push(line);
      for (const l of others) {
        if (lost.has(l)) continue;
        const t = texts.text(l, key(k));
        const translated = t ? statLine(t.text, raw, variable(l)) : null;
        if (translated) lines[l].push(translated);
        else lost.set(l, t ? ['hole', `${k}: "${t.text}"`] : ['missing', k]);
      }
    }
    if (!lines.en.length) return null;
    const out = { en: lines.en };
    for (const l of others) {
      if (lost.has(l)) drop(en, 'stats', l, ...lost.get(l));
      else out[l] = lines[l];
    }
    return out;
  }

  function descOf(en, src) {
    const key = (name) => `DOTA_Tooltip_ability_${name}_Description`;
    const english = texts.text('en', key(src.name));
    if (!english) return null;
    const byKey = new Map(src.values.map(([k, v]) => [k.toLowerCase(), v]));
    const valueOf = (name) => byKey.get(name.toLowerCase()) ?? src.root[name.toLowerCase()];
    const first = describe(english.text, valueOf, { dropHoles: true });
    if (first.holes.length) report.holes.push(`${en}: descrição (${first.holes.join(', ')})`);
    if (!first.text) return null;
    const out = { en: first.text };
    const base = /^item_dc_/.test(src.name) ? src.name.replace(/^item_dc_/, 'item_') : null;
    const sameAsBase = base && texts.text('en', key(base))?.text === english.text;
    for (const l of others) {
      let hit = texts.text(l, key(src.name));
      if (hit && hit.level > english.level) {
        drop(en, 'desc', l, 'older');
        continue;
      }
      if (!hit && sameAsBase) hit = texts.text(l, key(base));
      if (!hit) {
        drop(en, 'desc', l, 'missing');
        continue;
      }
      const res = describe(hit.text, valueOf);
      if (res.text) out[l] = res.text;
      else drop(en, 'desc', l, 'hole', res.holes.join(', '));
    }
    return out;
  }

  for (const [en, internal] of [...picks].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
    const src = internal ? texts.source(internal) : null;
    const stats = src ? statsOf(en, src) : null;
    const desc = src ? descOf(en, src) : null;
    if (!stats && !desc) {
      report.empty.push(en);
      continue;
    }
    items[en] = { ...(stats ? { stats } : {}), ...(desc ? { desc } : {}) };
  }
  return { info: { note: NOTE, langs: [...langs], items }, report };
}

/** Quantos itens têm cada campo em cada língua: { stats: { en: n, ... }, desc: { ... } }. */
export function infoCoverage(info) {
  const count = { stats: {}, desc: {} };
  for (const field of ['stats', 'desc']) {
    for (const l of info.langs) count[field][l] = Object.values(info.items).filter((i) => i[field]?.[l]).length;
  }
  return count;
}
