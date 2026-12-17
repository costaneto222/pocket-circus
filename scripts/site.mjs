// Monta o site do projeto (GitHub Pages) nas quatro línguas, sem nada de fora: nem fonte, nem script,
// nem rastreador. Roda no CI (.github/workflows/pages.yml) só com o Node, sem npm ci.
//
// Duas páginas por língua: a inicial (site/src/page.html) e o guia passo a passo com capturas
// (site/src/guide.html, em <língua>/guide/). Os textos das duas ficam em site/src/i18n/<língua>.json
// (os do guia com o prefixo "guide.").
//
//   node scripts/site.mjs          confere tudo e monta em site/dist
//   node scripts/site.mjs qr       regrava os QR de doação (site/src/qr) a partir de site/src/donate.json
//   node scripts/site.mjs social   refaz os cartões de prévia do link (site/src/assets/social), com o app
//                                  de verdade em cada língua (antes: npm run build). Ver social-cards.mjs.
//   node scripts/site.mjs guide    refaz as capturas do app usadas no guia (site/src/assets/guide/<língua>),
//                                  com o app de verdade (antes: npm run build). Ver guide-shots.mjs.
//
// O que a montagem recusa (e o CI também): chave de tradução faltando, sobrando ou sem uso em alguma língua,
// endereço de doação com soma de verificação errada, QR que não bate com o endereço, cartão de prévia faltando,
// imagem do guia faltando ou que não é PNG/JPEG de verdade.
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkDonate } from './lib/donate-check.mjs';
import { writeSocialCards } from './social-cards.mjs';
import { writeGuideShots } from './guide-shots.mjs';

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

// Páginas de cada língua: `path` é a subpasta dentro da pasta da língua ('' = a própria pasta).
const PAGES = [
  { template: 'page.html', path: '' },
  { template: 'guide.html', path: 'guide/' },
];

// Versão do app (aparece no nome do instalador que o guia mostra).
const VERSION = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version;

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

// `pageLinks`: endereços relativos à página que está sendo montada ({home} e {guide}, na mesma língua).
function fillLinks(s, pageLinks = {}) {
  return s.replace(/\{(\w+)\}/g, (m, key) => {
    if (key in pageLinks) return pageLinks[key];
    if (!(key in LINKS)) fail(`marcador desconhecido ${m}`);
    return LINKS[key];
  });
}

function inline(text, pageLinks) {
  const codes = [];
  let s = escapeHtml(fillLinks(text, pageLinks)).replace(/`([^`]+)`/g, (_, c) => {
    codes.push(c);
    return `\u0000${codes.length - 1}\u0000`;
  });
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, url) => {
    if (!/^(https:\/\/|#|\.\.?\/)/.test(url)) fail(`link fora do padrão: ${url}`);
    const external = url.startsWith('https://');
    return `<a href="${url}"${external ? ' rel="noopener"' : ''}>${label}</a>`;
  });
  return s.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${codes[Number(i)]}</code>`);
}

// --- imagens do guia: o tamanho vem do próprio arquivo (largura e altura no <img> evitam o salto da página)
function imageSize(file) {
  const b = readFileSync(file);
  if (b.length > 24 && b.readUInt32BE(0) === 0x89504e47) return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
  if (b.length > 4 && b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) break;
      const marker = b[i + 1];
      if (marker === 0xff) {
        i += 1;
        continue;
      }
      // SOF0..SOF15, menos DHT (C4), JPG (C8) e DAC (CC): altura e largura do quadro.
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
        return { width: b.readUInt16BE(i + 7), height: b.readUInt16BE(i + 5) };
      }
      i += 2 + b.readUInt16BE(i + 2);
    }
  }
  fail(`${file.slice(root.length + 1)} não é PNG nem JPEG`);
}

// {{img:arquivo|chave do alt}} (pasta comum, assets/guide/) e {{shot:arquivo|chave do alt}} (pasta da língua,
// assets/guide/<língua>/). Terceiro campo opcional, palavras separadas por espaço: "eager" carrega na hora
// (imagem do topo; sem ela, a imagem só carrega perto de aparecer) e "zoom" faz a imagem abrir inteira ao tocar.
const IMAGE_RE = /\{\{(img|shot):([\w.-]+)\|([\w.]+)(?:\|([a-z ]+))?\}\}/g;
const IMAGE_FLAGS = new Set(['eager', 'zoom']);
const imagePath = (kind, file, lang) => (kind === 'img' ? `guide/${file}` : `guide/${lang.social}/${file}`);

// O vídeo do guia ({{@video}}): um arquivo só (narração em inglês) e as legendas como trilhas, uma por
// língua, com a da página ligada. Feito fora do repositório; aqui ficam só o arquivo final, a capa e as legendas.
const VIDEO_DIR = 'guide/video';
const VIDEO_FILES = ['pocket-circus.mp4', 'poster.jpg', ...LANGS.map((l) => `${l.social}.vtt`)];
function videoTag(base, lang) {
  const dir = `${base}assets/${VIDEO_DIR}/`;
  const tracks = LANGS.map((l) => {
    const label = readJson(join(src, 'i18n', `${l.code}.json`))['lang.name'];
    return `<track kind="subtitles" src="${dir}${l.social}.vtt" srclang="${l.html}" label="${escapeHtml(label)}"${l === lang ? ' default' : ''}>`;
  }).join('');
  return `<video controls playsinline preload="none" poster="${dir}poster.jpg" width="1920" height="1080" aria-labelledby="video-title"><source src="${dir}pocket-circus.mp4" type="video/mp4">${tracks}</video>`;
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

// Monta uma página numa língua. Devolve o HTML e as chaves de texto que ela usou (a conferência de
// "chave sem uso" junta as de todas as páginas). `sizes`: largura e altura de cada imagem do guia.
function render(template, page, lang, t, donate, sizes) {
  const depth = (lang.dir ? 1 : 0) + (page.path ? 1 : 0);
  const base = '../'.repeat(depth);
  const pageUrl = SITE_URL + lang.dir + page.path;
  const pageLinks = { home: page.path ? '../' : './', guide: page.path ? './' : './guide/' };
  const special = {
    htmlLang: lang.html,
    lang: lang.code,
    base,
    page: page.path,
    home: pageLinks.home,
    guide: pageLinks.guide,
    version: VERSION,
    siteUrl: SITE_URL,
    pageUrl,
    ogLocale: lang.og,
    ogLocaleAlternates: LANGS.filter((l) => l !== lang)
      .map((l) => `<meta property="og:locale:alternate" content="${l.og}">`)
      .join('\n'),
    ogImage: `${SITE_URL}assets/social/${lang.social}.png`,
    repo: LINKS.repo,
    releases: LINKS.releases,
    hreflang: [
      ...LANGS.map((l) => `<link rel="alternate" hreflang="${l.html}" href="${SITE_URL}${l.dir}${page.path}">`),
      `<link rel="alternate" hreflang="x-default" href="${SITE_URL}${page.path}">`,
    ].join('\n'),
    langSwitch: `<nav class="langs" aria-label="Language">${LANGS.map(
      (l) =>
        `<a href="${base}${l.dir}${page.path}" hreflang="${l.html}" lang="${l.html}" data-lang-choice="${l.code}" title="${escapeHtml(readJson(join(src, 'i18n', `${l.code}.json`))['lang.name'])}"${l.code === lang.code ? ' aria-current="page"' : ''}>${SHORT[l.code]}</a>`,
    ).join('')}</nav>`.replace(/href=""/g, 'href="./"'),
    donateCards: donateCards(t, base, donate),
    video: videoTag(base, lang),
  };
  const used = new Set();
  const get = (key) => {
    if (!(key in t)) fail(`${lang.code}: falta a chave "${key}" (${page.template})`);
    used.add(key);
    return t[key];
  };
  const text = (key) => {
    const value = get(key);
    if (typeof value !== 'string') fail(`${lang.code}: "${key}" devia ser texto`);
    return value;
  };
  const withImages = template.replace(IMAGE_RE, (_, kind, file, altKey, flagText = '') => {
    const flags = new Set(flagText.split(' ').filter(Boolean));
    for (const f of flags) if (!IMAGE_FLAGS.has(f)) fail(`opção de imagem desconhecida "${f}" em ${file}`);
    const rel = imagePath(kind, file, lang);
    const size = sizes[rel];
    if (!size) fail(`imagem sem tamanho: ${rel}`);
    const url = `${base}assets/${rel}`;
    const load = flags.has('eager') ? ' fetchpriority="high"' : ' loading="lazy"';
    const img = `<img src="${url}" alt="${escapeHtml(text(altKey))}" width="${size.width}" height="${size.height}"${load} decoding="async">`;
    return flags.has('zoom') ? `<a class="zoom" href="${url}">${img}</a>` : img;
  });
  const html = withImages.replace(/\{\{(@|list:|olist:|faq:|attr:)?([\w.]+)\}\}/g, (_, kind, key) => {
    if (kind === '@') {
      if (!(key in special)) fail(`marcador especial desconhecido @${key}`);
      return special[key];
    }
    if (kind === 'list:' || kind === 'olist:') {
      const items = get(key);
      if (!Array.isArray(items)) fail(`${lang.code}: "${key}" devia ser uma lista`);
      const tag = kind === 'list:' ? 'ul' : 'ol';
      return `<${tag} class="${kind === 'list:' ? 'bullets' : 'numbered'}">${items.map((i) => `<li>${inline(i, pageLinks)}</li>`).join('')}</${tag}>`;
    }
    if (kind === 'faq:') {
      return get(key)
        .map(([q, a]) => `<details><summary>${inline(q, pageLinks)}</summary><p>${inline(a, pageLinks)}</p></details>`)
        .join('\n');
    }
    // Texto que vai dentro de atributo (alt, aria-label) ou de <meta>: só escapado, sem marcação.
    if (kind === 'attr:' || /^(guide\.)?meta\./.test(key)) return escapeHtml(text(key));
    return inline(text(key), pageLinks);
  });
  return { html, used };
}

/** Imagens que um modelo pede, por língua (caminho relativo a site/src/assets). */
function imagesOf(template) {
  const out = new Set();
  for (const lang of LANGS) for (const [, kind, file] of template.matchAll(IMAGE_RE)) out.add(imagePath(kind, file, lang));
  return [...out];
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

  const templates = PAGES.map((p) => readFileSync(join(src, p.template), 'utf8'));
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

  // Imagens do guia: as do jogo (uma para todas as línguas) e as do app (uma pasta por língua). Faltando
  // alguma, as páginas ainda são montadas na memória, para as outras conferências rodarem antes do aviso.
  const images = [...new Set(templates.flatMap(imagesOf))];
  const missing = images.filter((rel) => !existsSync(join(src, 'assets', rel)));
  const sizes = Object.fromEntries(
    images.map((rel) => [rel, missing.includes(rel) ? { width: 1, height: 1 } : imageSize(join(src, 'assets', rel))]),
  );

  const pages = [];
  for (const l of LANGS) {
    const used = new Set();
    PAGES.forEach((page, i) => {
      const result = render(templates[i], page, l, strings[l.code], donate, sizes);
      for (const key of result.used) used.add(key);
      pages.push({ dir: join(out, l.dir, page.path), html: result.html });
    });
    // Chaves usadas fora dos modelos (cartões de doação, cartão de prévia, nome da língua).
    const t = strings[l.code];
    for (const key of Object.keys(t)) if (key.startsWith('donate.') || key.startsWith('social.') || key === 'lang.name') used.add(key);
    const unused = Object.keys(t).filter((k) => !used.has(k));
    if (unused.length) fail(`${l.code}: chaves sem uso: ${unused.join(', ')}`);
  }
  const videoMissing = VIDEO_FILES.filter((f) => !existsSync(join(src, 'assets', VIDEO_DIR, f)));
  if (videoMissing.length) fail(`faltam arquivos do vídeo em site/src/assets/${VIDEO_DIR}: ${videoMissing.join(', ')}`);
  for (const l of LANGS) {
    const vtt = readFileSync(join(src, 'assets', VIDEO_DIR, `${l.social}.vtt`), 'utf8');
    if (!vtt.startsWith('WEBVTT')) fail(`a legenda ${l.social}.vtt não começa com WEBVTT`);
  }
  if (missing.length) {
    const shots = missing.some((rel) => rel.split('/').length > 2);
    const hint = shots ? '\n  As capturas do app saem de "npm run build && node scripts/site.mjs guide".' : '';
    fail(`faltam ${missing.length} imagens do guia em site/src/assets:\n  ${missing.join('\n  ')}${hint}`);
  }

  rmSync(out, { recursive: true, force: true });
  mkdirSync(join(out, 'assets', 'qr'), { recursive: true });
  mkdirSync(join(out, 'assets', 'social'), { recursive: true });
  mkdirSync(join(out, 'assets', 'fonts'), { recursive: true });
  for (const p of pages) {
    mkdirSync(p.dir, { recursive: true });
    writeFileSync(join(p.dir, 'index.html'), p.html);
  }
  for (const f of ['site.css', 'site.js', 'lang.js', 'icon.png']) copyFileSync(join(src, 'assets', f), join(out, 'assets', f));
  for (const f of readdirSync(join(src, 'assets', 'fonts'))) copyFileSync(join(src, 'assets', 'fonts', f), join(out, 'assets', 'fonts', f));
  for (const { name } of QR_TARGETS(donate)) copyFileSync(join(src, 'qr', `${name}.svg`), join(out, 'assets', 'qr', `${name}.svg`));
  for (const l of LANGS) copyFileSync(join(src, 'assets', 'social', `${l.social}.png`), join(out, 'assets', 'social', `${l.social}.png`));
  for (const rel of images) {
    mkdirSync(dirname(join(out, 'assets', rel)), { recursive: true });
    copyFileSync(join(src, 'assets', rel), join(out, 'assets', rel));
  }
  mkdirSync(join(out, 'assets', VIDEO_DIR), { recursive: true });
  for (const f of VIDEO_FILES) copyFileSync(join(src, 'assets', VIDEO_DIR, f), join(out, 'assets', VIDEO_DIR, f));
  writeFileSync(join(out, '.nojekyll'), '');
  console.log(`site: ${LANGS.length} línguas x ${PAGES.length} páginas em site/dist (${images.length} imagens do guia e o vídeo)`);
}

if (process.argv[2] === 'qr') await writeQr();
else if (process.argv[2] === 'social') await writeSocialCards();
else if (process.argv[2] === 'guide') await writeGuideShots();
else if (!process.argv[2]) build();
else fail(`comando desconhecido: ${process.argv[2]}`);
