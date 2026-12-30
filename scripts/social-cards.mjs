// Cartões de prévia do link (1200x630), um por língua do site: é a imagem que Reddit, Discord, Telegram,
// WhatsApp e VK mostram quando alguém cola o endereço da página.
//
//   npm run build && node scripts/site.mjs social
//
// Abre o app de verdade (dist/) na língua do cartão, com pasta de dados e porta próprias (não toca no app
// instalado), manda pelo canal do jogo um trecho da partida gravada em tests/fixtures/circo-run.json (sem
// nada pessoal), marca as duas lembranças como "já tenho" (o que o jogador faria) e captura o painel duas
// vezes: no topo (dicas) e rolado até a lista de compras (ouro do jogo e "dá para comprar agora"). Monta o
// cartão com o ícone e os textos de site/src/i18n. Grava em site/src/assets/social/<língua>.png, que vai
// para o repositório: a montagem do site no CI só copia.
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(root, 'site', 'src');
const TOKEN = 'social-card-token-0123456789';
/** Trecho da partida gravada: uns 10 minutos de jogo, com itens a meio caminho e ouro para gastar. */
const PACKETS = { from: 1, to: 33 };
const W = 1200;
const H = 630;

export const SOCIAL_LANGS = [
  { code: 'en', file: 'en' },
  { code: 'pt-BR', file: 'pt-br' },
  { code: 'es', file: 'es' },
  { code: 'ru', file: 'ru' },
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const b64 = (file) => readFileSync(file).toString('base64');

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

function fontFaces() {
  const fonts = join(src, 'assets', 'fonts');
  const face = (family, weight, file) =>
    `@font-face{font-family:${family};font-weight:${weight};src:url(data:font/woff2;base64,${b64(join(fonts, file))}) format("woff2")}`;
  return [
    face('Rye', 400, 'rye-latin-400-normal.woff2'),
    ...[400, 600, 800].flatMap((w) => [face('Inter', w, `inter-latin-${w}-normal.woff2`), face('Inter', w, `inter-cyrillic-${w}-normal.woff2`)]),
  ].join('\n');
}

/** "Dota 2" e "Windows 10" nunca quebram de linha entre o nome e o número. */
const keepTogether = (text) => esc(text).replace(/(Dota|Windows) (\d+)/g, '$1\u00a0$2');

function cardHtml(t, shots) {
  const panel = (png, cls) => `<div class="panel ${cls}"><img src="data:image/png;base64,${png.toString('base64')}" alt=""></div>`;
  return `<!doctype html><html><head><meta charset="utf-8"><style>
${fontFaces()}
*{box-sizing:border-box;margin:0}
html,body{width:${W}px;height:${H}px;overflow:hidden}
body{font-family:Inter,sans-serif;color:#f8eef0;
  background:radial-gradient(900px 520px at 0% 0%,rgb(196 22 47/.35),transparent 60%),radial-gradient(700px 500px at 100% 100%,rgb(44 196 184/.22),transparent 60%),#170a0f}
.stripes{position:absolute;left:0;right:0;top:0;height:12px;background:repeating-linear-gradient(90deg,#c4162f 0 40px,#f8eef0 40px 80px)}
.left{position:absolute;left:52px;top:58px;width:520px;bottom:44px;display:flex;flex-direction:column}
.brand{display:flex;align-items:center;gap:18px}
.brand img{width:84px;height:84px}
.brand span{font-family:Rye,Georgia,serif;font-size:50px;line-height:1;white-space:nowrap}
h1{margin-top:30px;font-size:42px;line-height:1.14;font-weight:800;letter-spacing:-.4px}
.safe{margin-top:22px;font-size:23px;line-height:1.32;color:#2cc4b8;font-weight:600}
.fine{margin-top:auto;font-size:18px;line-height:1.35;color:#cdb9be}
.panel{position:absolute;width:288px;bottom:0;overflow:hidden;border-radius:14px 14px 0 0;
  box-shadow:0 0 0 2px #3d2029,0 24px 60px rgb(0 0 0/.6)}
.panel img{width:288px;display:block}
.panel::after{content:"";position:absolute;left:0;right:0;bottom:0;height:80px;background:linear-gradient(transparent,#170a0f)}
.p1{left:600px;top:40px}
.p2{left:908px;top:84px}
</style></head><body>
<div class="stripes"></div>
<div class="left">
  <div class="brand"><img src="data:image/png;base64,${b64(join(src, 'assets', 'icon.png'))}" alt=""><span>Pocket Circus</span></div>
  <h1>${keepTogether(t['hero.tagline'])}</h1>
  <p class="safe">${keepTogether(t['social.safe'])}</p>
  <p class="fine">${keepTogether(t['hero.fine'])}</p>
</div>
${panel(shots.top, 'p1')}
${panel(shots.queue, 'p2')}
<script>
  // O título encolhe até caber (russo e espanhol são mais longos que o inglês).
  const h1 = document.querySelector('h1');
  for (let size = 42; h1.scrollHeight > 200 && size > 28; size--) h1.style.fontSize = size + 'px';
</script>
</body></html>`;
}

async function one(electron, lang) {
  const t = readJson(join(src, 'i18n', `${lang.code}.json`));
  const dir = mkdtempSync(join(tmpdir(), 'circo-social-'));
  const port = await freePort();
  writeFileSync(
    join(dir, 'window.json'),
    JSON.stringify({ v: 2, tipSeen: true, shopSeen: true, updateSeen: true, lang: lang.code, mode: 'compact', opacity: 1, gsiLive: true, bounds: { compact: { x: 40, y: 40, width: 320, height: 700 } } }),
  );
  writeFileSync(join(dir, 'gsi.json'), JSON.stringify({ v: 1, port, token: TOKEN }));
  const app = await electron.launch({ args: ['.'], cwd: root, env: { ...process.env, CIRCO_USER_DATA: dir } });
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
    // No modo compacto as dicas vêm fechadas: o cartão mostra o painel com elas abertas (e os botões "Peguei"
    // ficam nelas).
    if ((await page.getAttribute('#tips-more', 'aria-expanded')) !== 'true') await page.click('#tips-more');
    await sleep(300);
    for (let k = 0; k < 2; k++) {
      const got = page.locator('#tips button[data-act=mark]').first();
      if (await got.count()) await got.click();
      await sleep(400);
    }
    await page.evaluate(() => {
      document.getElementById('scroll').scrollTop = 0;
    });
    await page.mouse.move(2, 690);
    await sleep(800);
    const top = await page.screenshot({ omitBackground: true });
    await page.evaluate(() => document.getElementById('buynow')?.closest('section')?.scrollIntoView({ block: 'start' }));
    await sleep(500);
    const queue = await page.screenshot({ omitBackground: true });
    // Para conferir as capturas antes de mexer no cartão.
    if (process.env.SOCIAL_PANEL_DIR) {
      writeFileSync(join(process.env.SOCIAL_PANEL_DIR, `panel-${lang.file}-top.png`), top);
      writeFileSync(join(process.env.SOCIAL_PANEL_DIR, `panel-${lang.file}-queue.png`), queue);
    }
    const html = cardHtml(t, { top, queue });
    const png = await app.evaluate(async ({ BrowserWindow }, { html, W, H }) => {
      const win = new BrowserWindow({ width: W, height: H, show: false, frame: false, useContentSize: true, webPreferences: { offscreen: true } });
      await win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
      await new Promise((r) => setTimeout(r, 600));
      const shot = await win.webContents.capturePage({ x: 0, y: 0, width: W, height: H });
      win.destroy();
      return shot.resize({ width: W, height: H, quality: 'best' }).toPNG().toString('base64');
    }, { html, W, H });
    const out = join(src, 'assets', 'social', `${lang.file}.png`);
    writeFileSync(out, Buffer.from(png, 'base64'));
    console.log(`social: site/src/assets/social/${lang.file}.png`);
  } finally {
    await Promise.race([app.close().catch(() => {}), sleep(10_000)]);
    rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
  }
}

export async function writeSocialCards() {
  if (!existsSync(join(root, 'dist', 'main.js'))) throw new Error('monte o app antes: npm run build');
  const { _electron: electron } = await import('playwright-core');
  mkdirSync(join(src, 'assets', 'social'), { recursive: true });
  for (const lang of SOCIAL_LANGS) await one(electron, lang);
}
