// Capturas do app para o guia do site (site/src/guide.html), uma pasta por língua:
// site/src/assets/guide/<en|pt-br|es|ru>/.
//
//   npm run build && node scripts/site.mjs guide
//
// Como os cartões de prévia (social-cards.mjs): abre o app de verdade (dist/) na língua, com pasta de dados e
// porta próprias (não toca no app instalado), manda pelo canal do jogo um trecho da partida gravada em
// tests/fixtures/circo-run.json (sem nada pessoal) e marca as duas lembranças como "já tenho". Abre janelas
// de verdade por alguns minutos: rode só quando ninguém estiver jogando.
//
// Modo compacto em 1,25x (janela de 320x640 px de tela, perto da altura com que o painel abre numa tela de 1080;
// 400x800 na imagem):
//   panel-top.png     o painel como abre: faixa de estado, herói, atos e busca presos no topo, a escolha da build
//                     e "O que fazer agora" resumido (a habilidade a subir e o botão "Olhar a loja")
//   panel-tips.png    "O que fazer agora" com as dicas abertas (depois de tocar em "Ver N dicas")
//   panel-queue.png   rolado até a fila da build e "dá para comprar agora"
//   panel-item.png    o mouse parado num item da lista: o balão com o que o item faz
//   panel-pin.png     depois de tocar no alfinete do terceiro cartão da fila (ele sobe para o topo), com a
//                     árvore de peças dele
//   panel-search.png  a busca com um pedaço de nome e os resultados
// Modo completo em 1x (1060x740):
//   full-perks.png    a aba Troca Estranha, com alguns pontos digitados
//
// A escala não passa de 1,25: com --force-device-scale-factor o Electron informa a tela dividida pela escala
// duas vezes (1080 de altura vira 691 em 1,25 e 480 em 1,5), e o app encolhe a janela para caber nela, cortando
// a captura. A montagem do site lê largura e altura de cada imagem, então trocar a escala não pede mudança no
// guide.html.
//
// As imagens do jogo do guia (game-*.jpg, em site/src/assets/guide/) não saem daqui: são capturas de uma
// partida de verdade, com os nomes dos outros jogadores borrados.
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'site', 'src', 'assets', 'guide');
const TOKEN = 'guide-shots-token-0123456789';
/** Trecho da partida gravada: uns 10 minutos de jogo, com itens a meio caminho e ouro para gastar. */
const PACKETS = { from: 1, to: 33 };
/** Busca curta que acha itens em todas as línguas (o nome em inglês também vale na busca). */
const QUERY = 'blink';
/** O item do balão "o que este item faz": o jogo descreve este nas 4 línguas (sem ele na fila, vale o item da vez). */
const TIP_CARD = '#near .nr[data-item="Havoc Hammer"]';
/** Pontos digitados na aba Troca Estranha, para a árvore sugerida aparecer acesa. */
const PERK_POINTS = '24';

export const GUIDE_SHOT_LANGS = [
  { code: 'en', dir: 'en' },
  { code: 'pt-BR', dir: 'pt-br' },
  { code: 'es', dir: 'es' },
  { code: 'ru', dir: 'ru' },
];

const COMPACT = { mode: 'compact', scale: 1.25, bounds: { compact: { x: 40, y: 10, width: 320, height: 640 } } };
const FULL = { mode: 'full', scale: 1, bounds: { full: { x: 10, y: 5, width: 1060, height: 740 } } };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));

function freePort() {
  return new Promise((resolvePort) => {
    const server = createServer();
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolvePort(port));
    });
  });
}

async function send(port, packet) {
  const res = await fetch(`http://127.0.0.1:${port}/`, { method: 'POST', body: JSON.stringify({ ...packet, auth: { token: TOKEN } }) });
  if (res.status !== 200) throw new Error(`o app recusou o pacote: ${res.status}`);
}

/** Abre o app numa língua e num modo, alimenta com a partida gravada e entrega a página para `work`. */
async function session(electron, lang, view, work) {
  const dir = mkdtempSync(join(tmpdir(), 'circo-guide-'));
  const port = await freePort();
  writeFileSync(
    join(dir, 'window.json'),
    JSON.stringify({ v: 2, tipSeen: true, shopSeen: true, updateSeen: true, lang: lang.code, mode: view.mode, opacity: 1, gsiLive: true, bounds: view.bounds }),
  );
  writeFileSync(join(dir, 'gsi.json'), JSON.stringify({ v: 1, port, token: TOKEN }));
  const app = await electron.launch({
    args: ['.', `--force-device-scale-factor=${view.scale}`],
    cwd: root,
    env: { ...process.env, CIRCO_USER_DATA: dir },
  });
  try {
    const page = await app.firstWindow({ timeout: 30_000 });
    await page.waitForSelector('#stages .segb', { timeout: 20_000 });
    const packets = readJson(join(root, 'tests', 'fixtures', 'circo-run.json')).packets;
    for (let i = PACKETS.from; i <= PACKETS.to; i++) {
      await send(port, packets[i].packet);
      await sleep(150);
    }
    // O aviso de partida nova some sozinho; depois o jogador marca as duas lembranças que já pegou.
    await page.waitForSelector('#toast', { state: 'hidden', timeout: 20_000 });
    // Os botões "Peguei" ficam nas dicas, que no modo compacto vêm fechadas.
    await setTips(page, true);
    for (let k = 0; k < 2; k++) {
      const got = page.locator('#tips button[data-act=mark]').first();
      if (await got.count()) await got.click();
      await sleep(400);
    }
    await rest(page);
    await work(page);
  } finally {
    await Promise.race([app.close().catch(() => {}), sleep(10_000)]);
    rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
  }
}

/** Tira o mouse de cima de tudo (nada de destaque de "hover" na captura). */
async function rest(page) {
  await page.mouse.move(2, 2);
  await sleep(500);
}

/** Abre ou fecha as dicas de "O que fazer agora" (o botão só existe no modo compacto). */
async function setTips(page, open) {
  const more = page.locator('#tips-more');
  if (!(await more.isVisible())) return;
  if (((await more.getAttribute('aria-expanded')) === 'true') !== open) await more.click();
  await sleep(300);
}

/** Para o mouse em cima de um elemento, andando até ele: o balão dos itens só abre com o mouse andando. */
async function pointAt(page, selector) {
  const b = await page.locator(selector).first().boundingBox();
  if (!b) throw new Error(`não achei ${selector} na tela`);
  await page.mouse.move(b.x + b.width / 2 - 14, b.y + b.height / 2);
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 4 });
}

/** Rola o painel até a seção que contém o elemento. */
async function scrollTo(page, selector) {
  await page.evaluate((sel) => document.querySelector(sel)?.closest('section')?.scrollIntoView({ block: 'start' }), selector);
  await sleep(400);
}

async function shot(page, lang, name) {
  await sleep(400);
  const file = join(out, lang.dir, `${name}.png`);
  writeFileSync(file, await page.screenshot());
  console.log(`guide: site/src/assets/guide/${lang.dir}/${name}.png`);
}

async function compactShots(electron, lang) {
  await session(electron, lang, COMPACT, async (page) => {
    // O painel como abre: dicas fechadas e no começo (tocar em "Peguei" e no botão das dicas rola o painel).
    await setTips(page, false);
    await page.evaluate(() => {
      document.getElementById('scroll').scrollTop = 0;
    });
    await rest(page);
    await shot(page, lang, 'panel-top');

    // "Ver N dicas": as dicas abertas, com a seção no alto do que se vê.
    await setTips(page, true);
    await scrollTo(page, '#tips');
    await rest(page);
    await shot(page, lang, 'panel-tips');
    await setTips(page, false);

    await scrollTo(page, '#buynow');
    await rest(page);
    await shot(page, lang, 'panel-queue');

    // O mouse parado num item da lista, com a linha dele no alto do que se vê: o balão abre embaixo, com o que
    // o item faz e por que ele está na build. De preferência um item que o jogo descreve nas 4 línguas.
    const card = (await page.locator(TIP_CARD).count()) ? TIP_CARD : '#near .nr.cur';
    await page.evaluate((sel) => document.querySelector(sel)?.scrollIntoView({ block: 'start' }), card);
    await sleep(400);
    await pointAt(page, `${card} .nr-h`);
    await page.waitForSelector('#tt', { state: 'visible', timeout: 5_000 });
    await shot(page, lang, 'panel-item');
    await rest(page);

    // O alfinete do terceiro cartão da fila: o item sobe para o topo, com o aviso que diz isso.
    const pins = page.locator('#near .nr > .pin');
    const n = await pins.count();
    if (n === 0) throw new Error('a fila não tem cartões com alfinete');
    await pins.nth(Math.min(2, n - 1)).click();
    await rest(page);
    // O cartão fixado no alto do que se vê: o alfinete aceso e a árvore de peças dele embaixo.
    await page.evaluate(() => document.querySelector('#near .nr')?.scrollIntoView({ block: 'start' }));
    await rest(page);
    await shot(page, lang, 'panel-pin');

    // A busca: um pedaço de nome e os resultados logo abaixo do campo.
    await page.evaluate(() => {
      document.getElementById('scroll').scrollTop = 0;
    });
    await page.fill('#q', QUERY);
    await page.waitForSelector('#hits .hit', { timeout: 5_000 });
    await rest(page);
    await shot(page, lang, 'panel-search');
  });
}

async function fullShots(electron, lang) {
  await session(electron, lang, FULL, async (page) => {
    await page.locator('#tabs [data-act="tab"][data-id="perks"]').click();
    await page.fill('#pts', PERK_POINTS);
    // Sai do campo para o número aparecer como o painel mostra (sem o cursor piscando).
    await page.evaluate(() => (document.activeElement instanceof HTMLElement ? document.activeElement.blur() : undefined));
    await rest(page);
    await shot(page, lang, 'full-perks');
  });
}

export async function writeGuideShots() {
  if (!existsSync(join(root, 'dist', 'main.js'))) throw new Error('monte o app antes: npm run build');
  const { _electron: electron } = await import('playwright-core');
  for (const lang of GUIDE_SHOT_LANGS) {
    mkdirSync(join(out, lang.dir), { recursive: true });
    await compactShots(electron, lang);
    await fullShots(electron, lang);
  }
}
