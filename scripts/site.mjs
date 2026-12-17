// Monta a página do projeto (GitHub Pages) nas quatro línguas, sem nada de fora: nem fonte, nem script,
// nem rastreador. Roda no CI (.github/workflows/pages.yml) só com o Node, sem npm ci.
//
//   node scripts/site.mjs          confere tudo e monta em site/dist
//   node scripts/site.mjs qr       regrava os QR de doação (site/src/qr) a partir de site/src/donate.json
//   node scripts/site.mjs social   refaz os cartões de prévia do link (site/src/assets/social), com o app
//                                  de verdade em cada língua (antes: npm run build). Ver social-cards.mjs.
//
// O que a montagem recusa (e o CI também): chave de tradução faltando ou sobrando em alguma língua,
// endereço de doação com soma de verificação errada, QR que não bate com o endereço, cartão de prévia faltando.
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkDonate } from './lib/donate-check.mjs';
import { writeSocialCards } from './social-cards.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(root, 'site', 'src');
const out = join(root, 'site', 'dist');

const OWNER = 'costaneto222';
const REPO = 'pocket-circus';
const REPO_URL = `https://github.com/${OWNER}/${REPO}`;
const SITE_URL = `https://${OWNER}.github.io/${REPO}/`;

// en fica na raiz; as outras em subpastas. A ordem é a do seletor de língua. `og` é a língua da prévia do
// link (o espanhol do site usa os nomes da América Latina); `social` é o cartão em site/src/assets/social.
const LANGS = [
  { code: 'en', dir: '', html: 'en', og: 'en_US', social: 'en' },
  { code: 'pt-BR', dir: 'pt-br/', html: 'pt-BR', og: 'pt_BR', social: 'pt-br' },
  { code: 'es', dir: 'es/', html: 'es', og: 'es_LA', social: 'es' },
  { code: 'ru', dir: 'ru/', html: 'ru', og: 'ru_RU', social: 'ru' },
];
const SHORT = { en: 'EN', 'pt-BR': 'PT', es: 'ES', ru: 'RU' };

const LINKS = {
  repo: REPO_URL,
  repoSlug: `${OWNER}/${REPO}`,
  releases: `${REPO_URL}/releases/latest`,
  issues: `${REPO_URL}/issues`,
  license: `${REPO_URL}/blob/main/LICENSE`,
  safetyTest: `${REPO_URL}/blob/main/tests/unit/safety.test.ts`,
  site: SITE_URL,
};

const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));
const sha256 = (text) => createHash('sha256').update(text).digest('hex');

function fail(message) {
  console.error(`site: ${message}`);
  process.exit(1);
}

// --- QR de doação
const QR_TARGETS = (donate) =>
  [
    donate.pix?.payload && { name: 'pix', text: donate.pix.payload },
    donate.btc?.address && { name: 'btc', text: donate.btc.address },
    donate.evm?.address && { name: 'evm', text: donate.evm.address },
  ].filter(Boolean);

async function writeQr() {
  const donate = readJson(join(src, 'donate.json'));
  const problems = checkDonate(donate);
  if (problems.length) fail(`doação com problema, nada foi gerado:\n  ${problems.join('\n  ')}`);
  const { default: QRCode } = await import('qrcode');
  mkdirSync(join(src, 'qr'), { recursive: true });
  for (const { name, text } of QR_TARGETS(donate)) {
    const svg = await QRCode.toString(text, {
      type: 'svg',
      errorCorrectionLevel: 'M',
      margin: 2,
      color: { dark: '#170a0fff', light: '#ffffffff' },
    });
    // O resumo do texto fica gravado no arquivo: a montagem confere que o QR é deste endereço.
    const stamped = svg.replace('<svg ', `<svg data-content-sha256="${sha256(text)}" `);
    writeFileSync(join(src, 'qr', `${name}.svg`), stamped);
    await QRCode.toFile(join(root, '.cache', `qr-${name}.png`), text, { errorCorrectionLevel: 'M', margin: 4, scale: 8 });
    console.log(`qr: site/src/qr/${name}.svg`);
  }
}

// --- texto: escapa e aceita só **negrito**, `código` e [link](url)
function escapeHtml(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function fillLinks(s) {
  return s.replace(/\{(\w+)\}/g, (m, key) => {
    if (!(key in LINKS)) fail(`marcador desconhecido ${m}`);
    return LINKS[key];
  });
}

function inline(text) {
  const codes = [];
  let s = escapeHtml(fillLinks(text)).replace(/`([^`]+)`/g, (_, c) => {
    codes.push(c);
    return `\u0000${codes.length - 1}\u0000`;
  });
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, url) => {
    if (!/^(https:\/\/|#)/.test(url)) fail(`link fora do padrão: ${url}`);
    const external = url.startsWith('https://');
    return `<a href="${url}"${external ? ' rel="noopener"' : ''}>${label}</a>`;
  });
  return s.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${codes[Number(i)]}</code>`);
}

// --- montagem
function donateCards(t, base, donate) {
  const copyBtn = (id) =>
    `<button class="copy" type="button" data-copy="${id}" data-done="${escapeHtml(t['donate.copied'])}">${escapeHtml(t['donate.copy'])}</button>`;
  // O endereço aparece inteiro (dá para conferir o começo e o fim antes de enviar) e o botão copia.
  const field = (id, label, value) =>
    `<div class="field"><span>${inline(label)}</span><code class="addr${value.length > 80 ? ' addr-long' : ''}" id="${id}" tabindex="0">${escapeHtml(value)}</code>${copyBtn(id)}</div>`;
  const qr = (name) =>
    `<img class="qr" src="${base}assets/qr/${name}.svg" alt="${escapeHtml(t['donate.qrAlt'])}" width="200" height="200">`;
  const cards = [];
  if (donate.pix?.payload) {
    // O código "copia e cola" não aparece escrito: ele carrega o nome cadastrado no banco. Só o botão copia.
    const pixCopy = `<button class="copy copy-wide" type="button" data-copy-text="${escapeHtml(donate.pix.payload)}" data-done="${escapeHtml(t['donate.copied'])}">${inline(t['donate.pix.label'])}</button>`;
    cards.push(`<article class="card card-pix"><h3>${inline(t['donate.pix.title'])}</h3>${qr('pix')}<p>${inline(t['donate.pix.text'])}</p>${pixCopy}<p class="note">${inline(t['donate.pix.note'])}</p></article>`);
  }
  if (donate.btc?.address) {
    cards.push(`<article class="card"><h3>${inline(t['donate.btc.title'])}</h3>${qr('btc')}<p>${inline(t['donate.btc.text'])}</p>${field('btc', t['donate.btc.label'], donate.btc.address)}</article>`);
  }
  if (donate.evm?.address) {
    cards.push(`<article class="card"><h3>${inline(t['donate.evm.title'])}</h3>${qr('evm')}<p>${inline(t['donate.evm.text'])}</p>${field('evm', t['donate.evm.label'], donate.evm.address)}<p class="note">${inline(t['donate.evm.note'])}</p></article>`);
  }
  const intl = [];
  if (donate.githubSponsors) intl.push(`<a class="btn btn-donate" href="https://github.com/sponsors/${donate.githubSponsors}" rel="noopener">${inline(t['donate.card.sponsors'])}</a>`);
  if (donate.kofi) intl.push(`<a class="btn btn-donate" href="https://ko-fi.com/${donate.kofi}" rel="noopener">${inline(t['donate.card.kofi'])}</a>`);
  if (intl.length) {
    cards.push(`<article class="card"><h3>${inline(t['donate.card.title'])}</h3><p>${inline(t['donate.card.text'])}</p><div class="cta">${intl.join('')}</div></article>`);
  }
  return `<div class="cards">${cards.join('\n')}</div>`;
}

function render(template, lang, t, donate) {
  const base = lang.dir ? '../' : '';
  const special = {
    htmlLang: lang.html,
    lang: lang.code,
    base,
    siteUrl: SITE_URL,
    pageUrl: SITE_URL + lang.dir,
    ogLocale: lang.og,
    ogLocaleAlternates: LANGS.filter((l) => l !== lang)
      .map((l) => `<meta property="og:locale:alternate" content="${l.og}">`)
      .join('\n'),
    ogImage: `${SITE_URL}assets/social/${lang.social}.png`,
    repo: LINKS.repo,
    releases: LINKS.releases,
    hreflang: [
      ...LANGS.map((l) => `<link rel="alternate" hreflang="${l.html}" href="${SITE_URL}${l.dir}">`),
      `<link rel="alternate" hreflang="x-default" href="${SITE_URL}">`,
    ].join('\n'),
    langSwitch: `<nav class="langs" aria-label="Language">${LANGS.map(
      (l) =>
        `<a href="${base}${l.dir || './'}" hreflang="${l.html}" lang="${l.html}" data-lang-choice="${l.code}" title="${escapeHtml(readJson(join(src, 'i18n', `${l.code}.json`))['lang.name'])}"${l.code === lang.code ? ' aria-current="page"' : ''}>${SHORT[l.code]}</a>`,
    ).join('')}</nav>`,
    donateCards: donateCards(t, base, donate),
  };
  const used = new Set();
  const get = (key) => {
    if (!(key in t)) fail(`${lang.code}: falta a chave "${key}"`);
    used.add(key);
    return t[key];
  };
  const html = template.replace(/\{\{(@|list:|olist:|faq:)?([\w.]+)\}\}/g, (_, kind, key) => {
    if (kind === '@') {
      if (!(key in special)) fail(`marcador especial desconhecido @${key}`);
      return special[key];
    }
    if (kind === 'list:' || kind === 'olist:') {
      const items = get(key);
      if (!Array.isArray(items)) fail(`${lang.code}: "${key}" devia ser uma lista`);
      const tag = kind === 'list:' ? 'ul' : 'ol';
      return `<${tag} class="${kind === 'list:' ? 'bullets' : 'numbered'}">${items.map((i) => `<li>${inline(i)}</li>`).join('')}</${tag}>`;
    }
    if (kind === 'faq:') {
      return get(key)
        .map(([q, a]) => `<details><summary>${inline(q)}</summary><p>${inline(a)}</p></details>`)
        .join('\n');
    }
    const value = get(key);
    if (typeof value !== 'string') fail(`${lang.code}: "${key}" devia ser texto`);
    return key.startsWith('meta.') ? escapeHtml(value) : inline(value);
  });
  // Chaves usadas fora do modelo (cartões de doação, cartão de prévia, nome da língua).
  for (const key of Object.keys(t)) if (key.startsWith('donate.') || key.startsWith('social.') || key === 'lang.name') used.add(key);
  const unused = Object.keys(t).filter((k) => !used.has(k));
  if (unused.length) fail(`${lang.code}: chaves sem uso: ${unused.join(', ')}`);
  return html;
}

function build() {
  const donate = readJson(join(src, 'donate.json'));
  const problems = checkDonate(donate);
  if (problems.length) fail(`doação com problema:\n  ${problems.join('\n  ')}`);
  for (const { name, text } of QR_TARGETS(donate)) {
    const file = join(src, 'qr', `${name}.svg`);
    if (!existsSync(file)) fail(`falta o QR ${name}: rode "node scripts/site.mjs qr"`);
    const stamp = /data-content-sha256="([0-9a-f]{64})"/.exec(readFileSync(file, 'utf8'))?.[1];
    if (stamp !== sha256(text)) fail(`o QR ${name} não é do endereço atual: rode "node scripts/site.mjs qr"`);
  }

  const template = readFileSync(join(src, 'page.html'), 'utf8');
  const strings = Object.fromEntries(LANGS.map((l) => [l.code, readJson(join(src, 'i18n', `${l.code}.json`))]));
  const reference = Object.keys(strings.en).sort().join('\n');
  for (const l of LANGS) {
    const keys = Object.keys(strings[l.code]).sort().join('\n');
    if (keys !== reference) {
      const a = new Set(Object.keys(strings.en));
      const b = new Set(Object.keys(strings[l.code]));
      fail(`${l.code}: chaves diferentes do inglês. Faltam: ${[...a].filter((k) => !b.has(k)).join(', ') || '-'}; sobram: ${[...b].filter((k) => !a.has(k)).join(', ') || '-'}`);
    }
    for (const [k, v] of Object.entries(strings[l.code])) {
      const ref = strings.en[k];
      if (Array.isArray(ref) && (!Array.isArray(v) || v.length !== ref.length)) fail(`${l.code}: "${k}" devia ter ${ref.length} itens`);
    }
  }

  for (const l of LANGS) {
    if (!existsSync(join(src, 'assets', 'social', `${l.social}.png`))) fail(`falta o cartão de prévia ${l.social}.png: rode "node scripts/site.mjs social"`);
  }

  rmSync(out, { recursive: true, force: true });
  mkdirSync(join(out, 'assets', 'qr'), { recursive: true });
  mkdirSync(join(out, 'assets', 'social'), { recursive: true });
  mkdirSync(join(out, 'assets', 'fonts'), { recursive: true });
  for (const l of LANGS) {
    mkdirSync(join(out, l.dir), { recursive: true });
    writeFileSync(join(out, l.dir, 'index.html'), render(template, l, strings[l.code], donate));
  }
  for (const f of ['site.css', 'site.js', 'lang.js', 'icon.png']) copyFileSync(join(src, 'assets', f), join(out, 'assets', f));
  for (const f of readdirSync(join(src, 'assets', 'fonts'))) copyFileSync(join(src, 'assets', 'fonts', f), join(out, 'assets', 'fonts', f));
  for (const { name } of QR_TARGETS(donate)) copyFileSync(join(src, 'qr', `${name}.svg`), join(out, 'assets', 'qr', `${name}.svg`));
  for (const l of LANGS) copyFileSync(join(src, 'assets', 'social', `${l.social}.png`), join(out, 'assets', 'social', `${l.social}.png`));
  writeFileSync(join(out, '.nojekyll'), '');
  console.log(`site: ${LANGS.length} línguas em site/dist`);
}

if (process.argv[2] === 'qr') await writeQr();
else if (process.argv[2] === 'social') await writeSocialCards();
else if (!process.argv[2]) build();
else fail(`comando desconhecido: ${process.argv[2]}`);
