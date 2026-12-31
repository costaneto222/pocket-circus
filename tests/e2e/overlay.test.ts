/**
 * Testes de ponta a ponta: abrem o app de verdade (com uma pasta de dados só do teste)
 * e usam a tela como o jogador usa. Rode com `npm run test:e2e`.
 *
 * Feche o Pocket Circus (ou o antigo Circo de Bolso) instalado antes de rodar: os atalhos globais são de quem pegar primeiro.
 */
import assert from 'node:assert/strict';
import { spawnSync, type ChildProcess } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { _electron as electron, type ElectronApplication, type Page } from 'playwright-core';
import { DATA, heroBuild, pt } from '../../src/shared/data';
import { pickLang } from '../../src/shared/i18n';

const root = process.cwd();
const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

/** Peça sem receita dentro de um item: os testes seguem a build dos dados, não os números de um patch. */
function firstPiece(item: string): string {
  const parts = DATA.recipes[item]?.components;
  return parts?.length ? firstPiece(parts[0]!) : item;
}
/** A build que o app abre: a "Forte sozinho". */
const LC_BUILD = heroBuild('lc', 'solo')!.items.map((i) => i.name);
const LC_TEAM = heroBuild('lc', 'team')!.items.map((i) => i.name);
/** Uma peça do primeiro item da build do Legion (o mais perto com a bolsa vazia). */
const LC_PIECE = firstPiece(LC_BUILD[0]!);

interface Running {
  app: ElectronApplication;
  /** Guardado na abertura: depois que o app fecha, o Playwright não devolve mais o processo. */
  proc: ChildProcess;
  page: Page;
  errors: string[];
}

/** Todo app aberto pelos testes: nenhum fica para trás se um teste falhar. */
const opened: Running[] = [];
after(async () => {
  for (const r of opened) await close(r);
});

function newDataDir(): string {
  return mkdtempSync(join(tmpdir(), 'circo-e2e-'));
}

async function launch(dir: string, env: Record<string, string> = {}): Promise<Running> {
  const app = await electron.launch({
    args: ['.'],
    cwd: root,
    env: { ...process.env, CIRCO_USER_DATA: dir, CIRCO_TEST: '1', ...env },
  });
  const page = await app.firstWindow({ timeout: 30_000 });
  // Sem isto, um clique em algo que não existe esperaria para sempre.
  page.setDefaultTimeout(15_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  const running: Running = { app, proc: app.process(), page, errors };
  opened.push(running);
  await page.waitForSelector('#stages .segb', { timeout: 20_000 });
  // A página pinta antes de a janela aparecer (ready-to-show): sem esperar, o primeiro teste às vezes via a
  // janela ainda escondida. Quem precisar dela escondida confere depois; aqui a espera só não passa de 5s.
  for (let i = 0; i < 50; i++) {
    if (await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.isVisible() ?? false)) break;
    await sleep(100);
  }
  return running;
}

async function close(running: Running | undefined): Promise<void> {
  if (!running) return;
  const proc = running.proc;
  if (proc.exitCode !== null) return;
  await Promise.race([running.app.close().catch(() => {}), sleep(10_000)]);
  if (proc.exitCode === null) proc.kill();
}

function windowInfo(app: ElectronApplication) {
  return app.evaluate(({ BrowserWindow, screen }) => {
    const w = BrowserWindow.getAllWindows()[0]!;
    return {
      visible: w.isVisible(),
      focused: w.isFocused(),
      focusable: w.isFocusable(),
      top: w.isAlwaysOnTop(),
      resizable: w.isResizable(),
      title: w.getTitle(),
      bounds: w.getBounds(),
      displays: screen.getAllDisplays().map((d) => d.bounds),
    };
  });
}

function view(page: Page) {
  return page.evaluate(() => ({
    mode: document.getElementById('app')!.dataset.mode,
    hero: document.querySelector<HTMLElement>('#heroes [aria-pressed=true]')?.dataset.id,
    stage: document.querySelector<HTMLElement>('#stages [aria-pressed=true]')?.dataset.id,
    gold: (document.getElementById('gold') as HTMLInputElement).value,
    help: !document.getElementById('help')!.hidden,
    notice: document.getElementById('notice')!.hidden ? '' : document.getElementById('notice')!.textContent,
    through: !document.getElementById('through')!.hidden,
    bag: [...document.querySelectorAll('#bag .chip')].map((c) => c.textContent ?? ''),
    tips: [...document.querySelectorAll('#tips li')].map((li) => li.textContent ?? ''),
    opacity: document.getElementById('app')!.style.getPropertyValue('--a'),
  }));
}

/** No modo compacto as dicas de "O que fazer agora" vêm fechadas: abre com um toque (se já não estiverem abertas). */
async function openTips(page: Page): Promise<void> {
  if ((await page.getAttribute('#tips-more', 'aria-expanded')) !== 'true') await page.click('#tips-more');
}

/** Onde um elemento está na janela (arredondado: a rolagem não pode mexer nele). */
function boxOf(page: Page, selector: string): Promise<{ x: number; y: number; w: number; h: number }> {
  return page.$eval(selector, (el) => {
    const b = el.getBoundingClientRect();
    return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) };
  });
}

/**
 * Para o mouse em cima de um elemento, como o jogador: traz o elemento à vista, espera a rolagem assentar (ela
 * cala o balão dos itens, que só volta quando o mouse anda de verdade) e chega nele andando.
 */
async function pointAt(page: Page, selector: string): Promise<void> {
  const el = page.locator(selector).first();
  await el.scrollIntoViewIfNeeded();
  await sleep(120);
  const b = (await el.boundingBox())!;
  const x = b.x + b.width / 2;
  const y = b.y + b.height / 2;
  await page.mouse.move(x - 14, y);
  await page.mouse.move(x, y, { steps: 4 });
}

/** Troca de herói como o jogador: abre "Trocar" e toca no herói da grade. */
async function pickHero(page: Page, id: string): Promise<void> {
  await page.click('#hero-btn');
  await page.click(`#heroes [data-id="${id}"]`);
}

function trayMenu(app: ElectronApplication, label: string): Promise<void> {
  return app.evaluate((_electron, wanted) => {
    const t = (globalThis as unknown as { __circoTest: { menu: () => { label?: string; click?: () => void }[] } }).__circoTest;
    const item = t.menu().find((m) => m.label === wanted);
    if (!item?.click) throw new Error(`item da bandeja não existe: ${wanted}`);
    item.click();
  }, label);
}

describe('uso normal, da primeira abertura até reabrir', () => {
  const dir = newDataDir();
  let run: Running;

  before(async () => {
    run = await launch(dir);
  });
  after(async () => {
    await close(run);
    rmSync(dir, { recursive: true, force: true });
  });

  test('abre com a dica da primeira vez, os quatro atalhos registrados e o cartão que explica "Olhar a loja"', async () => {
    const v = await view(run.page);
    assert.equal(v.help, true);
    assert.equal(v.mode, 'compact');
    const help = (await run.page.textContent('#help')) ?? '';
    assert.match(help, /Janela sem borda/);
    assert.match(help, /não mexe no Dota nem lê a memória dele/);
    const keys = await run.page.$$eval('#keys li', (els) => els.map((li) => ({ text: li.textContent ?? '', bad: Boolean(li.querySelector('.bad')) })));
    assert.equal(keys.length, 4);
    assert.deepEqual(
      keys.filter((k) => k.bad).map((k) => k.text),
      [],
      'atalho ocupado por outro programa (feche o Pocket Circus instalado antes de testar)',
    );
    for (const combo of ['Ctrl+Shift+O', 'Ctrl+Shift+C', 'Ctrl+Shift+M', 'Ctrl+Shift+L']) assert.ok(keys.some((k) => k.text.includes(combo)), combo);
    // "Olhar a loja" vem ligado: na primeira abertura o cartão "Loja" diz o que a opção faz e como desligar.
    assert.match((await run.page.textContent('#eye')) ?? '', /Olhar a loja está ligado.+tira uma foto da tela.+Desligue na engrenagem/);
    assert.equal(await run.page.evaluate(() => document.getElementById('eye-look')!.hidden), false);
  });

  test('a janela é um overlay: no topo, sem pegar foco, dentro da tela e na lateral', async () => {
    const w = await windowInfo(run.app);
    assert.equal(w.visible, true);
    assert.equal(w.top, true);
    assert.equal(w.focusable, false, 'clicar no painel não tira o foco do jogo');
    assert.equal(w.focused, false);
    assert.equal(w.resizable, false, 'o redimensionamento é o do próprio app');
    assert.equal(w.title, 'Pocket Circus');
    const d = w.displays[0]!;
    assert.equal(w.bounds.width, Math.min(320, d.width));
    assert.ok(w.bounds.x >= d.x && w.bounds.y >= d.y && w.bounds.y + w.bounds.height <= d.y + d.height);
  });

  test('a página não enxerga o Node e não consegue usar a rede', async () => {
    const page = run.page;
    const exposed = await page.evaluate(() => ({
      require: typeof (globalThis as Record<string, unknown>).require,
      process: typeof (globalThis as Record<string, unknown>).process,
      module: typeof (globalThis as Record<string, unknown>).module,
      api: Object.keys(window.circo).sort(),
    }));
    assert.deepEqual(exposed, {
      require: 'undefined',
      process: 'undefined',
      module: 'undefined',
      api: [
        'boot', 'dismissTip', 'dragEnd', 'dragMove', 'dragStart', 'hide', 'keyboard', 'lookAtShop', 'onGame', 'onProbe', 'onSettings', 'onShop', 'onShowHelp',
        'onUpdate', 'openAdvisor', 'openDonate', 'openReleases', 'openSource', 'quit', 'resizeEnd', 'resizeMove', 'resizeStart', 'saveState', 'setClickThrough',
        'setKeepGameFocus', 'setLang', 'setLive', 'setMode', 'setOpacity', 'setProbe', 'setShopEye', 'updateLater', 'updateNow',
      ],
    });

    // Um servidor local faz o papel da internet: nenhum pedido pode chegar nele.
    let hits = 0;
    const server = createServer((_req, res) => {
      hits++;
      res.end('ok');
    });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    try {
      const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
      const tried = await page.evaluate(async (target) => {
        const out: Record<string, string> = {};
        out.fetch = await fetch(target).then(() => 'passou', () => 'bloqueado');
        out.imagem = await new Promise<string>((res) => {
          const img = new Image();
          img.onload = () => res('passou');
          img.onerror = () => res('bloqueado');
          img.src = `${target}x.png`;
        });
        out.janela = window.open(target) === null ? 'bloqueado' : 'passou';
        out.socket = await new Promise<string>((res) => {
          try {
            const ws = new WebSocket(target.replace('http', 'ws'));
            ws.onopen = () => res('passou');
            ws.onerror = () => res('bloqueado');
          } catch {
            res('bloqueado');
          }
        });
        return out;
      }, url);
      assert.deepEqual(tried, { fetch: 'bloqueado', imagem: 'bloqueado', janela: 'bloqueado', socket: 'bloqueado' });
      assert.equal(hits, 0, 'nenhum pedido saiu do app');
      assert.equal((await run.app.windows()).length, 1, 'nenhuma janela nova');
      // Os bloqueios aparecem como erro no console da página: são esperados aqui.
      run.errors.length = 0;
    } finally {
      server.close();
    }
  });

  test('"Entendi" fecha a dica da primeira vez', async () => {
    await run.page.click('[data-act="dismiss-help"]');
    assert.equal((await view(run.page)).help, false);
  });

  test('no compacto, "O que fazer agora" abre só com a ordem das habilidades; as dicas abrem com um toque', async () => {
    const page = run.page;
    const summary = () =>
      page.evaluate(() => ({
        line: document.getElementById('skill-next')!.hidden ? '' : (document.getElementById('skill-next')!.textContent ?? ''),
        list: document.getElementById('tips')!.hidden,
        tips: document.querySelectorAll('#tips li').length,
        more: document.getElementById('tips-more')!.hidden ? '' : (document.getElementById('tips-more')!.textContent ?? ''),
        open: document.getElementById('tips-more')!.getAttribute('aria-expanded'),
      }));
    let v = await summary();
    // Sem o jogo enviando dados, a linha é a ordem da build, com os nomes do jogo.
    const order = DATA.skills.heroes.lc!.order.map((key) => DATA.gameNames.abilities[key]!.name).join(' › ');
    assert.equal(v.line, `Suba nesta ordem: ${order}. Ult sempre que puder.`);
    assert.deepEqual({ list: v.list, tips: v.tips, open: v.open }, { list: true, tips: 0, open: 'false' }, 'as dicas começam fechadas');
    const count = Number((v.more.match(/^Ver (\d+) dicas?$/) ?? [])[1]);
    assert.ok(count >= 3, v.more);
    await page.click('#tips-more');
    v = await summary();
    assert.deepEqual({ list: v.list, tips: v.tips, open: v.open, more: v.more }, { list: false, tips: count, open: 'true', more: 'Esconder as dicas' });
    assert.ok(v.line.startsWith('Suba nesta ordem: '), 'a linha da habilidade continua no alto');
    await page.click('#tips-more');
    assert.equal((await summary()).tips, 0, 'fecha de novo');
    // Os testes seguintes leem as dicas: ficam abertas.
    await openTips(page);
  });

  test('no compacto, herói, atos e busca ficam presos no topo: o resto rola por baixo e os resultados da busca abrem ali', async () => {
    const page = run.page;
    const top = (): Promise<number> => page.$eval('#scroll', (el) => el.scrollTop);
    assert.deepEqual(await page.$$eval('#top > *', (els) => els.map((e) => e.id)), ['hero-seg', 'stages', 'search']);
    const fixed = ['#hero-btn', '#stages', '#q'];
    const before = await Promise.all(fixed.map((sel) => boxOf(page, sel)));
    const seen = (selector: string): Promise<boolean> =>
      page.$eval(selector, (el) => {
        const b = el.getBoundingClientRect();
        const area = document.getElementById('scroll')!.getBoundingClientRect();
        return b.bottom > area.top + 1 && b.top < area.bottom - 1;
      });
    // O teste anterior tocou no botão das dicas lá embaixo: o painel volta ao começo.
    await page.$eval('#scroll', (el) => (el.scrollTop = 0));
    assert.equal(await seen('#builds'), true, 'a escolha da build começa à vista, logo abaixo do topo');
    try {
      await page.$eval('#scroll', (el) => (el.scrollTop = 600));
      assert.ok((await top()) > 200, 'o painel rolou');
      assert.deepEqual(await Promise.all(fixed.map((sel) => boxOf(page, sel))), before, 'herói, atos e busca não saem do lugar');
      assert.equal(await seen('#builds'), false, 'a escolha da build rolou para fora');
      // Tudo do topo continua clicável: o ato troca com o painel rolado.
      await page.click('#stages [data-id="2"]');
      assert.equal((await view(page)).stage, '2');
      await page.click('#stages [data-id="1"]');

      // A busca abre os resultados no próprio topo: o painel não sai de onde está.
      const at = await top();
      await page.fill('#q', 's');
      assert.equal(await page.$$eval('#hits .hit', (els) => els.length), 6);
      const first = await boxOf(page, '#hits .hit');
      const field = await boxOf(page, '#q');
      assert.ok(first.y >= field.y + field.h && first.y < field.y + field.h + 20, 'o primeiro resultado fica colado embaixo do campo');
      assert.equal(await top(), at, 'o painel não rolou');
      await page.press('#q', 'Escape');
      assert.equal(await page.$$eval('#hits .hit', (els) => els.length), 0);
      assert.equal(await top(), at);

      // "Trocar" com o painel rolado: a grade abre no começo da rolagem, à vista.
      await page.click('#hero-btn');
      assert.equal(await top(), 0);
      assert.equal(await seen('#heroes'), true);
      await page.keyboard.press('Escape');
    } finally {
      await page.$eval('#scroll', (el) => (el.scrollTop = 0));
    }
  });

  test('trocar de herói e de ato troca as dicas', async () => {
    const page = run.page;
    const lc = await view(page);
    assert.equal(lc.hero, 'lc');
    assert.ok(lc.tips.length >= 3, 'com as dicas abertas, aparecem todas');
    await pickHero(page, 'gyro');
    const gyro = await view(page);
    assert.equal(gyro.hero, 'gyro');
    assert.notDeepEqual(gyro.tips, lc.tips);
    await page.click('#stages [data-id="4"]');
    const late = await view(page);
    assert.equal(late.stage, '4');
    assert.notDeepEqual(late.tips, gyro.tips);
    await page.click('#stages [data-id="1"]');
    await pickHero(page, 'lc');
  });

  test('"Trocar herói" abre a grade com os 31, grátis primeiro; escolher ou Esc fecha', async () => {
    const page = run.page;
    const grid = () =>
      page.evaluate(() => ({
        open: !document.getElementById('heroes')!.hidden,
        groups: [...document.querySelectorAll('#heroes .hg')].map((g) => g.textContent),
        heroes: document.querySelectorAll('#heroes [data-act="hero"]').length,
        button: document.getElementById('hero-btn')!.textContent,
        expanded: document.getElementById('hero-btn')!.getAttribute('aria-expanded'),
      }));
    assert.equal((await grid()).open, false, 'começa fechada');
    await page.click('#hero-btn');
    let g = await grid();
    assert.deepEqual({ open: g.open, heroes: g.heroes, expanded: g.expanded }, { open: true, heroes: 31, expanded: 'true' });
    assert.equal(g.groups[0], 'Grátis');
    assert.match(g.groups[1] ?? '', /^Para liberar: /);
    await page.click('#heroes [data-id="axe"]');
    g = await grid();
    assert.equal(g.open, false, 'escolher fecha a grade');
    assert.match(g.button, /^Axe/);
    assert.equal((await view(page)).hero, 'axe');
    assert.match((await page.textContent('#tips li')) ?? '', /Raging Rotor|lembrança/);
    await page.click('#hero-btn');
    await page.keyboard.press('Escape');
    assert.equal((await grid()).open, false, 'Esc fecha');
    await pickHero(page, 'lc');
    assert.equal((await view(page)).hero, 'lc');
  });

  test('"Itens da build" é uma lista só: o item da vez aberto com a árvore, os seguintes fechados, e o ouro diz se fecha o item ou se é para guardar', async () => {
    const page = run.page;
    const cards = await page.$$eval('#near .nr', (els) => els.length);
    assert.equal(cards, LC_BUILD.length, `a build inteira na lista: ${cards}`);
    assert.match((await page.textContent('#near .nr.cur .num')) ?? '', /^Da vez/, 'o primeiro é o da vez');
    assert.deepEqual(
      await page.$$eval('#near .nr.open', (els) => els.map((e) => e.classList.contains('cur'))),
      [true],
      'só o da vez vem aberto',
    );
    assert.ok((await page.$$eval('#near .nr.cur .itree li', (els) => els.length)) >= 2, 'com a árvore de peças');
    assert.equal(await page.$$eval('#f-tree, #items', (els) => els.length), 0, 'a segunda lista saiu');
    // Tocar em outro item abre ele (e o da vez continua aberto); tocar de novo fecha.
    const second = page.locator(`#near .nr[data-item="${LC_BUILD[1]}"]`);
    await second.locator('.nr-h').click();
    assert.equal(await second.evaluate((e) => e.classList.contains('open')), true);
    assert.equal(await page.$$eval('#near .nr.open', (els) => els.length), 2);
    await second.locator('.nr-h').click();
    assert.equal(await second.evaluate((e) => e.classList.contains('open')), false);
    assert.match((await page.textContent('#buynow')) ?? '', /^Guarde o ouro para fechar .+: faltam /, 'sem ouro: guarde para o item inteiro');
    assert.equal(await page.$$eval('#near .nr .pb', (els) => els.length), cards, 'cada item tem barra de progresso');
    assert.equal(await page.$$eval('#near .nd.can', (els) => els.length), 0, 'sem ouro, nada destacado');

    // Dica do vídeo: sem ouro para o item inteiro, não compre peça por peça (a loja dá desconto no item inteiro).
    await page.fill('#gold', '500');
    assert.equal(await page.$$eval('#near .nd.can, #near .rc.can', (els) => els.length), 0, 'com 500 o item da vez não fecha: nenhuma peça em dourado');
    assert.equal(await page.$$eval('#near .nr.ok', (els) => els.length), 0);
    assert.match((await page.textContent('#buynow')) ?? '', /^Guarde o ouro para fechar .+: faltam /);
    assert.equal(await page.$eval('#buynow', (e) => e.classList.contains('ok')), false);

    // Cada peça e cada nome em "dá para comprar agora" leva o ícone do jogo, e a imagem carrega de verdade.
    await page.waitForFunction(() => [...document.querySelectorAll<HTMLImageElement>('#near img.ico, #buynow img.ico')].every((i) => i.complete));
    const icons = await page.$$eval('#near img.ico, #buynow img.ico', (els) =>
      (els as HTMLImageElement[]).map((i) => ({ ok: i.naturalWidth > 0, src: i.getAttribute('src') ?? '', alt: i.alt })),
    );
    assert.ok(icons.length >= 4, `ícones na fila: ${icons.length}`);
    assert.deepEqual(icons.filter((i) => !i.ok).map((i) => i.src), [], 'ícone que não carregou');
    assert.ok(icons.every((i) => i.alt === '' && i.src.startsWith('../assets/items/')), 'enfeite local: sem texto alternativo, da pasta do app');
    assert.equal(await page.$$eval('#near .nd', (els) => els.filter((e) => !e.querySelector('img.ico')).length), 0, 'toda peça com ícone');
    assert.doesNotMatch((await page.textContent('#buynow')) ?? '', /[\uE000\uE001]/, 'a marca do ícone nunca aparece como texto');

    await page.fill('#gold', '99999');
    assert.match((await page.textContent('#buynow')) ?? '', /^Dá para fechar /);
    assert.ok((await page.$$eval('#near .nr.cur .nd.can', (els) => els.length)) >= 1, 'com o ouro que fecha o item, as peças que faltam ficam em dourado');
    assert.ok((await page.$$eval('#near .nr.ok', (els) => els.length)) >= 1, 'com muito ouro dá para fechar um item');
    assert.match((await page.textContent('#near .nr.ok .hint')) ?? '', /Dá para fechar agora/);

    await page.fill('#gold', 'abc12x');
    assert.equal((await view(page)).gold, '12', 'o campo de ouro só aceita números');
    await page.fill('#gold', '');
  });

  test('"Forte sozinho" vem marcado; "Para o time" troca a fila, as dicas e a linha que explica a build', async () => {
    const page = run.page;
    const pressed = () => page.$$eval('#builds .segb', (els) => els.map((e) => [e.textContent, e.getAttribute('aria-pressed')]));
    const current = () => page.getAttribute('#near .nr.cur', 'data-item');
    assert.deepEqual(await pressed(), [['Forte sozinho', 'true'], ['Para o time', 'false']]);
    assert.equal(await page.textContent('#build-note'), DATA.heroes.heroes.lc!.solo!.why, 'embaixo, o que a build muda');
    // Um herói em que as duas builds começam por itens diferentes.
    const id = DATA.heroes.order.find((h) => heroBuild(h, 'solo')!.items[0]!.name !== heroBuild(h, 'team')!.items[0]!.name)!;
    await pickHero(page, id);
    assert.equal(await current(), heroBuild(id, 'solo')!.items[0]!.name);
    const soloTips = (await view(page)).tips;
    await page.click('#builds [data-id="team"]');
    assert.deepEqual(await pressed(), [['Forte sozinho', 'false'], ['Para o time', 'true']]);
    assert.equal(await current(), heroBuild(id, 'team')!.items[0]!.name, 'a fila segue a build do time');
    assert.match((await page.textContent('#build-note')) ?? '', /números de vitória/);
    if (DATA.tips.solo?.[id]) assert.notDeepEqual((await view(page)).tips, soloTips, 'as dicas seguem a build');
    await page.click('#builds [data-id="solo"]');
    assert.equal(await current(), heroBuild(id, 'solo')!.items[0]!.name);
    await pickHero(page, 'lc');
    assert.equal(await current(), LC_BUILD[0]);
    assert.ok(LC_TEAM.length > 0);
  });

  test('a busca aceita nome em português ou inglês, Enter adiciona, e o que falta diminui', async () => {
    const page = run.page;
    const missing = async (): Promise<number> =>
      Number(((await page.textContent('#near .nr .num')) ?? '').split('falta')[1]?.replace(/\D/g, ''));
    const before = await missing();

    await page.fill('#q', 'botas de vel');
    assert.match((await page.textContent('#hits .hit.first')) ?? '', /Botas de Velocidade/);
    await page.fill('#q', 'boots of speed');
    assert.match((await page.textContent('#hits .hit.first')) ?? '', /Botas de Velocidade/);

    // Uma peça do item mais perto: Enter adiciona e o que falta cai o preço dela.
    const piece = pt(LC_PIECE);
    await page.fill('#q', piece.toLowerCase());
    assert.ok(((await page.textContent('#hits .hit.first')) ?? '').includes(piece), piece);
    await page.press('#q', 'Enter');
    let v = await view(page);
    assert.ok(v.bag.some((b) => b.startsWith(piece)), v.bag.join(' | '));
    assert.equal(await page.inputValue('#q'), '', 'o campo limpa para a próxima busca');
    assert.equal(await missing(), before - DATA.recipes[LC_PIECE]!.cost);

    await page.fill('#q', 'chifre de guerra');
    const hit = page.locator('#hits .hit[data-kind="souvenir"]').first();
    assert.match((await hit.textContent()) ?? '', /Chifre de Guerra da Comandante/);
    await hit.click();
    assert.equal(await page.$$eval('#souv .ck[aria-pressed=true]', (els) => els.length), 1, 'a lembrança ficou marcada');

    await page.fill('#q', 'zzzz não existe');
    assert.match((await page.textContent('#hits')) ?? '', /Nada encontrado/);
    await page.press('#q', 'Escape');
    assert.equal(await page.inputValue('#q'), '');

    v = await view(page);
    assert.equal(v.bag.length, 1);
  });

  test('no modo completo a busca fica dentro da aba: rola até os resultados e, ao fechar, o painel volta para onde estava', async () => {
    const page = run.page;
    const top = (): Promise<number> => page.$eval('#scroll', (el) => el.scrollTop);
    await page.click('#b-mode');
    await page.waitForFunction(() => document.getElementById('app')!.dataset.mode === 'full');
    // No completo o topo fixo fica vazio: herói e atos voltam para o bloco do herói e a busca para a aba.
    assert.equal(await page.$$eval('#top > *', (els) => els.length), 0);
    assert.deepEqual(
      await page.evaluate(() => ['hero-seg', 'stages', 'search'].map((id) => document.getElementById(id)!.parentElement!.className)),
      ['pick', 'pick', 'col-main'],
    );
    assert.deepEqual(await page.$$eval('.pick > *', (els) => els.slice(0, 4).map((e) => e.id)), ['hero-seg', 'builds', 'build-note', 'stages']);
    // No completo a lista de dicas vem inteira, sem a linha de resumo nem o botão de abrir.
    assert.deepEqual(
      await page.evaluate(() => ({
        line: document.getElementById('skill-next')!.hidden,
        more: document.getElementById('tips-more')!.hidden,
        list: document.getElementById('tips')!.hidden,
      })),
      { line: true, more: true, list: false },
    );
    // Um painel baixo, como o de quem encolhe a janela: os seis resultados com o alfinete ao lado não cabem.
    await page.$eval('#scroll', (el) => {
      (el as HTMLElement).style.flex = 'none';
      (el as HTMLElement).style.height = '300px';
    });
    try {
      // O campo de busca no pé do que se vê: os resultados abrem abaixo dele, fora da vista.
      await page.$eval('#q', (el) => el.scrollIntoView({ block: 'end' }));
      const at = await top();
      await page.fill('#q', 's');
      assert.equal(await page.$$eval('#hits .hit', (els) => els.length), 6);
      assert.ok((await top()) > at, 'a busca rolou até os resultados');
      await page.press('#q', 'Escape');
      assert.equal(await top(), at, 'Esc fecha a busca e o painel volta para onde estava');

      await page.fill('#q', 's');
      assert.ok((await top()) > at);
      await page.fill('#q', '');
      assert.equal(await top(), at, 'apagar a busca também devolve o painel');
    } finally {
      await page.$eval('#scroll', (el) => {
        (el as HTMLElement).style.flex = '';
        (el as HTMLElement).style.height = '';
      });
      await page.click('#b-mode');
      await page.waitForFunction(() => document.getElementById('app')!.dataset.mode === 'compact');
    }
    assert.deepEqual(await page.$$eval('#top > *', (els) => els.map((e) => e.id)), ['hero-seg', 'stages', 'search'], 'de volta ao compacto, o topo fixo volta');
  });

  test('passar o mouse num item mostra o que ele faz, como o jogo escreve; sair ou clicar esconde', async () => {
    const page = run.page;
    const tip = () =>
      page.evaluate(() => {
        const box = document.getElementById('tt')!;
        const b = box.getBoundingClientRect();
        return {
          open: !box.hidden,
          name: box.querySelector('.tt-h span')?.textContent ?? '',
          text: box.textContent ?? '',
          foot: box.querySelector('.tt-f')?.textContent ?? '',
          inside: b.left >= 0 && b.top >= 0 && b.right <= innerWidth && b.bottom <= innerHeight,
        };
      });
    const shown = (): Promise<unknown> => page.waitForFunction(() => !document.getElementById('tt')!.hidden);
    const gone = (): Promise<unknown> => page.waitForFunction(() => document.getElementById('tt')!.hidden);
    assert.equal((await tip()).open, false, 'começa sem balão');

    // O segundo item da lista (fechado): o que ele faz e, no fim, o porquê de estar na build.
    const second = heroBuild('lc', 'solo')!.items[1]!;
    const info = DATA.itemInfo.items[second.name]!;
    await pointAt(page, `#near .nr[data-item="${second.name}"] .nr-h`);
    await shown();
    let v = await tip();
    assert.equal(v.name, pt(second.name));
    const line =
      (info.desc?.['pt-BR'] ?? info.desc?.en ?? '').split('\n').find((l) => !l.startsWith('**')) ?? (info.stats?.['pt-BR'] ?? info.stats!.en!)[0]!;
    assert.ok(v.text.includes(line), `o balão traz o texto do jogo: ${line}`);
    assert.equal(v.foot, second.note, 'e o porquê de o item estar na build');
    assert.equal(v.inside, true, 'o balão cabe na janela');
    assert.doesNotMatch(v.text, /\*\*|<|%[a-z_]+%/, 'sem marcação sobrando');

    // Passar para outro item troca o balão; uma peça da árvore, à mão, termina com o que o toque faz.
    await pointAt(page, '#near .nr.cur .itree .nd');
    await page.waitForFunction((name) => document.querySelector('#tt .tt-h span')?.textContent === name, pt(LC_BUILD[0]!));
    v = await tip();
    assert.equal(v.foot, 'Toque quando comprar ou achar esta peça');
    assert.equal(v.inside, true);

    // Sair de cima do item esconde.
    await pointAt(page, '#b-menu');
    await gone();

    // Resultado da busca: o balão ajuda a escolher o que fixar. Clicar esconde e ele não volta com o mouse parado.
    const bag = (await view(page)).bag;
    await page.fill('#q', 'blink');
    await pointAt(page, '#hits .hit');
    await shown();
    assert.equal((await tip()).name, await page.textContent('#hits .hit b'));
    const clicked = (await page.getAttribute('#hits .hit', 'data-tip'))!;
    await page.mouse.down();
    await gone();
    await page.mouse.up();
    await sleep(500);
    assert.equal((await tip()).open, false, 'depois do clique, o balão só volta quando o mouse anda');
    await page.fill('#q', '');
    // O clique pôs o item na mochila: tira só ele, para os testes seguintes acharem a mochila como estava.
    await page.click(`#bag .chip[data-act="del"][data-name="${clicked}"]`);
    assert.deepEqual((await view(page)).bag, bag);
    assert.deepEqual(run.errors, []);
  });

  test('fixar: o item escolhido passa à frente da build, a busca fixa item de fora dela, e o pronto sai sozinho', async () => {
    const page = run.page;
    const queue = (): Promise<string[]> => page.$$eval('#near .nr', (els) => els.map((e) => (e as HTMLElement).dataset.item ?? ''));
    const pinned = (): Promise<string[]> =>
      page.$$eval('#near .nr .pin[aria-pressed=true]', (els) => els.map((e) => (e as HTMLElement).dataset.name ?? ''));
    const [first, second, third] = LC_BUILD as [string, string, string];
    const top = async (): Promise<string[]> => (await queue()).slice(0, 3);
    assert.deepEqual(await top(), [first, second, third]);
    assert.deepEqual(await pinned(), []);

    // O alfinete do terceiro cartão: ele vira o da vez, e "dá para comprar agora" passa a falar dele.
    await page.click(`#near .nr[data-item="${third}"] .pin`);
    assert.deepEqual(await top(), [third, first, second]);
    assert.match((await page.textContent('#near .nr.cur .num')) ?? '', /^Da vez · Fixado · /);
    assert.ok(((await page.textContent('#buynow')) ?? '').includes(pt(third)), 'a linha de compra é do item fixado');

    // O alfinete de um item fechado: fixa sem abrir o item, e o segundo fixado vem depois do primeiro.
    await page.click(`#near .nr[data-item="${second}"] .pin`);
    assert.equal(await page.$$eval(`#near .nr.open[data-item="${second}"]`, (els) => els.length), 0, 'tocar no alfinete não abre o item');
    assert.deepEqual(await top(), [third, second, first]);
    assert.deepEqual(await pinned(), [third, second]);

    // Item de fora da build, pela busca: entra na fila sem número, atrás dos outros fixados.
    const outside = Object.keys(DATA.recipes).find((n) => !LC_BUILD.includes(n) && n !== LC_PIECE && !DATA.recipes[n]!.components?.length)!;
    await page.fill('#q', pt(outside));
    await page.click(`#hits .hitw .pin[data-name="${outside}"]`);
    assert.equal(await page.textContent('#toast span'), `${pt(outside)} agora está em 3º na lista.`);
    assert.equal(await page.inputValue('#q'), '', 'o campo limpa');
    assert.deepEqual(await top(), [third, second, outside]);
    assert.equal(await page.textContent(`#near .nr[data-item="${outside}"] b`), pt(outside), 'sem número: não é da build');
    assert.equal((await page.textContent('#tree-count')) ?? '', `0/${LC_BUILD.length}`, 'a contagem é só da build');

    // Comprado (na mochila): sai da fixação e da fila sozinho; tirar da mochila não fixa de novo.
    await page.fill('#q', pt(outside));
    await page.click(`#hits .hit[data-key="${outside}"]`);
    assert.ok((await view(page)).bag.some((b) => b.startsWith(pt(outside))));
    assert.deepEqual(await top(), [third, second, first]);
    await page.click(`#bag .chip[data-name="${outside}"]`);
    assert.equal((await view(page)).bag.length, 1, 'a mochila volta como estava');
    assert.deepEqual(await top(), [third, second, first]);

    // Desfixar devolve o item ao lugar dele na build. O terceiro fica fixado (conferido ao reabrir).
    await page.click(`#near .nr[data-item="${second}"] .pin`);
    assert.deepEqual(await top(), [third, first, second]);
    assert.deepEqual(await pinned(), [third]);
  });

  test('"Nova run" zera só o herói atual e "Desfazer" devolve tudo', async () => {
    const page = run.page;
    await page.fill('#gold', '1234');
    await page.click('[data-act="reset"]');
    let v = await view(page);
    assert.deepEqual(v.bag, []);
    assert.equal(v.gold, '');
    assert.equal(await page.$$eval('#souv .ck[aria-pressed=true]', (els) => els.length), 0);
    assert.match((await page.textContent('#toast')) ?? '', /Run de Legion zerada/);

    await page.click('[data-act="toast-action"]');
    v = await view(page);
    assert.equal(v.bag.length, 1);
    assert.equal(v.gold, '1234');
    assert.equal(await page.$$eval('#souv .ck[aria-pressed=true]', (els) => els.length), 1);
  });

  test('cada herói guarda a própria run', async () => {
    const page = run.page;
    await pickHero(page, 'gyro');
    let v = await view(page);
    assert.deepEqual(v.bag, []);
    assert.equal(v.gold, '');
    await page.fill('#gold', '2750');
    await page.click('#stages [data-id="3"]');
    await pickHero(page, 'lc');
    v = await view(page);
    assert.equal(v.gold, '1234');
    assert.equal(v.stage, '1');
    assert.equal(v.bag.length, 1);
    await pickHero(page, 'gyro');
  });

  test('o modo completo abre maior e mostra as quatro abas com conteúdo', async () => {
    const page = run.page;
    const compact = (await windowInfo(run.app)).bounds;
    await page.click('#b-mode');
    await page.waitForFunction(() => document.getElementById('app')!.dataset.mode === 'full');
    const full = (await windowInfo(run.app)).bounds;
    assert.ok(full.width >= 720 && full.width > compact.width, JSON.stringify(full));

    const tabs = await page.$$eval('#tabs .tab', (els) => els.map((e) => e.textContent));
    assert.deepEqual(tabs, ['Run atual', 'Composição', 'Troca Estranha', 'Chefes']);
    for (const id of ['time', 'perks', 'chefes', 'run']) {
      await page.click(`#tabs [data-id="${id}"]`);
      const shown = await page.$$eval('.view', (els) => els.filter((e) => getComputedStyle(e).display !== 'none').map((e) => e.id));
      assert.deepEqual(shown, [`v-${id}`]);
      assert.ok(((await page.textContent(`#v-${id}`)) ?? '').trim().length > 200, `aba ${id} com conteúdo`);
    }
    assert.ok((await page.$$eval('#near .nr.open .itree li', (els) => els.length)) >= 2, 'árvore de peças do item da vez');
    assert.ok((await page.$$eval('#souv .it', (els) => els.length)) >= 4, 'lista de lembranças');

    await page.click('#b-mode');
    await page.waitForFunction(() => document.getElementById('app')!.dataset.mode === 'compact');
    assert.deepEqual((await windowInfo(run.app)).bounds, compact, 'volta para o mesmo lugar e tamanho');
  });

  test('Troca Estranha: os pontos acendem a sugestão do herói e mostram a próxima meta', async () => {
    const page = run.page;
    await page.click('#b-mode');
    await page.waitForFunction(() => document.getElementById('app')!.dataset.mode === 'full');
    await page.click('#tabs [data-id="perks"]');
    const counts = (): Promise<Record<string, number>> =>
      page.$$eval('#tree .tr', (els) =>
        Object.fromEntries(els.map((e) => [(e as HTMLElement).dataset.row, Number((e as HTMLElement).dataset.count)])),
      );
    assert.equal(await page.$$eval('#tree .tr', (els) => els.length), 8, 'as 8 linhas da árvore');
    assert.equal(await page.$$eval('#tree .nd', (els) => els.length), 64, 'os 64 nós');

    await page.fill('#pts', '6');
    assert.equal((await counts()).resources, 4, '❤ Adicional com 6 pontos');
    assert.equal(await page.$$eval('#tree .nd.on', (els) => els.length), 4);
    assert.equal(await page.textContent('#pts-cogs'), '150');
    assert.equal(await page.inputValue('#pts-range'), '6');
    assert.match((await page.textContent('#tree-next')) ?? '', /Próxima meta: .+ Com 12 pontos/);
    assert.equal(await page.$$eval('#tree .nd.goal', (els) => els.length), 1, 'a próxima meta aparece marcada na árvore');

    await page.fill('#pts', '99');
    assert.equal(await page.inputValue('#pts'), '80', 'o jogo não deixa passar de 80 pontos');
    const full = await counts();
    assert.equal(Object.values(full).reduce((a, b) => a + b, 0) > 30, true);
    assert.match((await page.textContent('#tree-next')) ?? '', /limite de pontos/);

    // O controle deslizante anda pelo teclado também.
    await page.focus('#pts-range');
    await page.keyboard.press('Home');
    assert.equal(await page.inputValue('#pts'), '');
    assert.equal(await page.$$eval('#tree .nd.on', (els) => els.length), 0);
    await page.keyboard.press('ArrowRight');
    assert.equal(await page.inputValue('#pts'), '1');
    assert.deepEqual(run.errors, []);

    await page.click('#b-mode');
    await page.waitForFunction(() => document.getElementById('app')!.dataset.mode === 'compact');
  });

  test('dicas do guia: botão Build do site, time sem matador de chefe e as Dicas da run na aba Chefes', async () => {
    const page = run.page;
    await page.click('#b-mode');
    await page.waitForFunction(() => document.getElementById('app')!.dataset.mode === 'full');
    await page.click('#tabs [data-id="run"]');
    // O botão só mostra o texto: tocar abriria o navegador do Windows (o endereço é conferido no teste de segurança).
    // Fica logo abaixo da linha de compra e o texto é sempre o mesmo: o endereço não leva herói nem lembrança.
    assert.equal(await page.isVisible('#site-build'), true);
    assert.equal(await page.evaluate(() => document.getElementById('site-build')?.previousElementSibling?.id), 'buynow');
    assert.equal(await page.textContent('#site-build'), 'Build no midwaymadness.org ↗');
    assert.match((await page.getAttribute('#site-build', 'title')) ?? '', /Guia em Partida.+navegador.+Janela flutuante/);
    assert.equal(await page.locator('#player-builds').count(), 0, 'o link antigo das builds de jogadores saiu');

    await page.click('#tabs [data-id="time"]');
    assert.match((await page.textContent('#team-solo')) ?? '', /fila solo/);
    const slots = (): Promise<number> => page.$$eval('#slots [data-act="team-remove"]', (els) => els.length);
    const before = await page.$$eval('#slots [data-act="team-remove"]', (els) => els.map((e) => e.querySelector('b')?.textContent ?? ''));
    while ((await slots()) > 0) await page.click('#slots [data-act="team-remove"]');
    for (const id of ['axe', 'cm', 'dazzle', 'oracle']) await page.click(`#pool [data-id="${id}"]`);
    assert.equal(await page.isVisible('#team-noboss'), true, 'quatro heróis e nenhum matador de chefe: aviso');
    assert.match((await page.textContent('#team-noboss')) ?? '', /recomeçar/);
    await page.click('#slots [data-act="team-remove"]');
    assert.equal(await page.isVisible('#team-noboss'), false, 'time aberto: sem aviso');
    await page.click('#pool [data-id="sniper"]');
    assert.equal(await page.isVisible('#team-noboss'), false, 'com o Sniper no time, o aviso some');
    // Devolve o time de antes, para os testes seguintes.
    while ((await slots()) > 0) await page.click('#slots [data-act="team-remove"]');
    const ids = await page.$$eval('#pool .poolb', (els, names) => els.filter((e) => names.includes(e.textContent ?? '')).map((e) => (e as HTMLElement).dataset.id ?? ''), before);
    for (const id of ids) await page.click(`#pool [data-id="${id}"]`);

    await page.click('#tabs [data-id="chefes"]');
    assert.deepEqual(await page.$$eval('#guide .bc h3', (els) => els.map((e) => e.textContent)), ['Time', 'Ouro e loja', 'Itens', 'Durante a run', 'Rodadas bônus']);
    assert.match((await page.textContent('#guide')) ?? '', /Corrida de Monociclos/);
    assert.match((await page.textContent('#boss .bc.final')) ?? '', /nunca as solta de baixo/);

    await page.click('#tabs [data-id="run"]');
    await page.click('#b-mode');
    await page.waitForFunction(() => document.getElementById('app')!.dataset.mode === 'compact');
    assert.equal(await page.isVisible('#site-build'), true, 'no modo compacto o botão também aparece');
    assert.deepEqual(run.errors, []);
  });

  test('Bebê Roshan: marcar à mão, contador e "só os que faltam" na grade e na Composição; números do levantamento', async () => {
    const page = run.page;
    const heroBefore = (await view(page)).hero!;
    const bar = (where: string) =>
      page.evaluate((id) => {
        const el = document.getElementById(id)!;
        return {
          shown: !el.hidden && getComputedStyle(el).display !== 'none',
          count: el.querySelector('.rosh-n')?.textContent ?? '',
          marking: el.querySelector('[data-act="rosh-mark"]')?.getAttribute('aria-pressed'),
          left: el.querySelector('[data-act="rosh-left"]')?.getAttribute('aria-pressed'),
          hint: el.querySelector('.rosh-hint')?.textContent ?? '',
        };
      }, where);
    const done = (list: string): Promise<string[]> =>
      page.$$eval(`${list} .done`, (els) => els.map((e) => (e as HTMLElement).dataset.id ?? '').sort());

    // Na grade "Trocar herói": a barra só aparece com a grade aberta.
    assert.equal((await bar('rosh-pick')).shown, false);
    await page.click('#hero-btn');
    assert.deepEqual(await bar('rosh-pick'), { shown: true, count: 'Bebê Roshan: 0 de 31', marking: 'false', left: 'false', hint: '' });
    const axeText = await page.textContent('#heroes [data-id="axe"]');
    await page.click('#rosh-pick [data-act="rosh-mark"]');
    assert.match((await bar('rosh-pick')).hint, /já venceu no Rei Boneco ou acima/);
    // Com "Marcar" ligado, tocar num herói marca: não troca de herói nem fecha a grade.
    await page.click('#heroes [data-id="axe"]');
    await page.click('#heroes [data-id="lc"]');
    assert.equal(await page.isVisible('#heroes'), true);
    assert.equal((await view(page)).hero, heroBefore);
    assert.equal((await bar('rosh-pick')).count, 'Bebê Roshan: 2 de 31');
    assert.deepEqual(await done('#heroes'), ['axe', 'lc']);
    assert.equal(await page.textContent('#heroes [data-id="axe"]'), axeText, 'a marca é só desenho: o nome não muda');
    assert.match((await page.getAttribute('#heroes [data-id="axe"]', 'title')) ?? '', /Bebê Roshan feito$/);
    await page.click('#heroes [data-id="axe"]');
    assert.equal((await bar('rosh-pick')).count, 'Bebê Roshan: 1 de 31', 'tocar de novo desmarca');
    await page.click('#heroes [data-id="axe"]');
    // "Só os que faltam" esconde os marcados; com "Marcar" desligado, tocar volta a trocar de herói.
    await page.click('#rosh-pick [data-act="rosh-left"]');
    assert.equal(await page.$$eval('#heroes [data-act="hero"]', (els) => els.length), 29);
    assert.deepEqual(await done('#heroes'), []);
    await page.click('#rosh-pick [data-act="rosh-mark"]');
    await page.click('#heroes [data-id="sniper"]');
    assert.equal(await page.isVisible('#heroes'), false);
    assert.equal((await view(page)).hero, 'sniper');
    // O herói atual tem a marca dele ao lado de "Nova run" (vale também com o herói vindo do jogo).
    assert.equal(await page.textContent('#rosh-me'), 'Bebê Roshan: marcar Sniper');
    await page.click('#rosh-me');
    assert.equal(await page.textContent('#rosh-me'), '✓ Sniper feito no Bebê Roshan');
    assert.equal(await page.getAttribute('#rosh-me', 'aria-pressed'), 'true');
    await page.click('#rosh-me');
    assert.equal(await page.getAttribute('#rosh-me', 'aria-pressed'), 'false');

    // No modo completo: a mesma lista na Composição, com os números do levantamento.
    await page.click('#b-mode');
    await page.waitForFunction(() => document.getElementById('app')!.dataset.mode === 'full');
    assert.match((await page.textContent('#partners')) ?? '', /^Ganha mais com .+ \(\d+,\d%\), .+ \(\d+,\d%\) e .+ \(\d+,\d%\)\.$/);
    assert.match((await page.textContent('#survey')) ?? '', /^Em [\d.]+ partidas públicas de .+ a .+, todos os níveis juntos: \d+,\d% de vitória\. O herói (soma|tira) \d+,\d pontos (à|da) chance do time \(\d+º de 31\)\.$/);
    assert.ok((await page.$$eval('#foot [data-act="source"]', (els) => els.map((e) => e.textContent))).includes('OpenDota'), 'a fonte dos números está no rodapé');
    await page.click('#tabs [data-id="time"]');
    const pool = await bar('rosh-pool');
    assert.deepEqual({ count: pool.count, left: pool.left, marking: pool.marking }, { count: 'Bebê Roshan: 2 de 31', left: 'true', marking: 'false' });
    const slotIds = (): Promise<string[]> => page.$$eval('#pool .poolb[aria-pressed=true]', (els) => els.map((e) => (e as HTMLElement).dataset.id ?? '').sort());
    const teamBefore = await slotIds();
    // Com o filtro ligado, herói marcado só continua na lista se estiver no time.
    for (const id of ['axe', 'lc']) assert.equal(await page.locator(`#pool [data-id="${id}"]`).count(), teamBefore.includes(id) ? 1 : 0, id);
    await page.click('#rosh-pool [data-act="rosh-left"]');
    assert.equal(await page.$$eval('#pool .poolb', (els) => els.length), 31);
    assert.deepEqual(await done('#pool'), ['axe', 'lc']);
    // "Marcar" na Composição: o toque marca e não mexe no time.
    await page.click('#rosh-pool [data-act="rosh-mark"]');
    await page.click('#pool [data-id="cm"]');
    assert.deepEqual(await done('#pool'), ['axe', 'cm', 'lc']);
    assert.deepEqual(await slotIds(), teamBefore);
    await page.click('#pool [data-id="cm"]');
    await page.click('#rosh-pool [data-act="rosh-mark"]');
    assert.equal((await bar('rosh-pool')).count, 'Bebê Roshan: 2 de 31');

    // Times que mais venceram: nomes e números montados do levantamento; "Usar" põe os quatro no time.
    assert.equal(await page.textContent('#v-time h3'), 'Times que mais venceram');
    assert.match((await page.textContent('#team-survey')) ?? '', /^Números de vitória: [\d.]+ partidas públicas de .+, pelo OpenDota, com todos os níveis de dificuldade juntos .+ No Rei Boneco a ordem pode mudar\.$/);
    const presets = await page.$$eval('#presets .pre', (els) => els.map((e) => ({ name: e.querySelector('b')?.textContent ?? '', note: e.querySelector('.mut')?.textContent ?? '' })));
    assert.ok(presets.length >= 3 && presets.length <= 6, JSON.stringify(presets));
    for (const p of presets) {
      assert.equal(p.name.split(' + ').length, 4, p.name);
      assert.match(p.note, /^\d+,\d% de vitória em [\d.]+ partidas$/);
    }
    await page.click('#presets [data-act="preset"]');
    const used = await page.$$eval('#slots [data-act="team-remove"] b', (els) => els.map((e) => e.textContent ?? ''));
    assert.deepEqual(used, presets[0]!.name.split(' + '));
    // Devolve o time, o herói e o modo de antes, para os testes seguintes; as duas marcas ficam (o teste de reabrir confere).
    while ((await page.$$eval('#slots [data-act="team-remove"]', (els) => els.length)) > 0) await page.click('#slots [data-act="team-remove"]');
    for (const id of teamBefore) await page.click(`#pool [data-id="${id}"]`);
    assert.deepEqual(await slotIds(), teamBefore);
    await page.click('#tabs [data-id="run"]');
    await page.click('#b-mode');
    await page.waitForFunction(() => document.getElementById('app')!.dataset.mode === 'compact');
    await pickHero(page, heroBefore);
    assert.equal((await view(page)).hero, heroBefore);
    assert.deepEqual(run.errors, []);
  });

  test('a opacidade fica entre 30% e 100% e muda só o fundo', async () => {
    const page = run.page;
    await page.evaluate(() => window.circo.setOpacity(0.01));
    await page.waitForFunction(() => document.getElementById('app')!.style.getPropertyValue('--a') === '0.3');
    await page.evaluate(() => window.circo.setOpacity(55));
    await page.waitForFunction(() => document.getElementById('app')!.style.getPropertyValue('--a') === '1');
    await page.click('#b-menu');
    await page.evaluate(() => {
      const o = document.getElementById('opacity') as HTMLInputElement;
      o.value = '55';
      o.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await page.waitForFunction(() => document.getElementById('app')!.style.getPropertyValue('--a') === '0.55');
    assert.equal(await page.textContent('#opacity-out'), '55%');
    assert.equal(await run.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.getOpacity()), 1, 'o texto continua opaco');
    await page.click('#b-menu');
  });

  test('bandeja: esconder, mostrar, clique atravessa e modo', async () => {
    const { app, page } = run;
    await trayMenu(app, 'Esconder');
    assert.equal((await windowInfo(app)).visible, false);
    await trayMenu(app, 'Mostrar');
    const shown = await windowInfo(app);
    assert.equal(shown.visible && shown.top && !shown.focused, true);

    await trayMenu(app, 'Clique atravessa');
    await page.waitForFunction(() => !document.getElementById('through')!.hidden);
    await trayMenu(app, 'Clique atravessa');
    await page.waitForFunction(() => document.getElementById('through')!.hidden);

    await trayMenu(app, 'Modo compacto');
    await page.waitForFunction(() => document.getElementById('app')!.dataset.mode === 'full');
    await trayMenu(app, 'Modo compacto');
    await page.waitForFunction(() => document.getElementById('app')!.dataset.mode === 'compact');
  });

  test('abrir o app de novo não cria segunda cópia: traz o painel de volta', async () => {
    await trayMenu(run.app, 'Esconder');
    const exe = createRequire(join(root, 'package.json'))('electron') as string;
    const second = spawnSync(exe, ['.'], { cwd: root, env: { ...process.env, CIRCO_USER_DATA: dir }, timeout: 30_000 });
    assert.equal(second.status, 0);
    await sleep(300);
    assert.equal((await windowInfo(run.app)).visible, true);
  });

  test('sair pelo menu grava tudo e, ao reabrir, o painel volta igual', async () => {
    await run.page.click('#builds [data-id="team"]');
    const boundsBefore = (await windowInfo(run.app)).bounds;
    const proc = run.proc;
    const exited = new Promise<void>((r) => proc.once('exit', () => r()));
    await run.page.click('#b-menu');
    await run.page.click('[data-act="quit"]').catch(() => {});
    await Promise.race([exited, sleep(10_000)]);
    assert.notEqual(proc.exitCode, null, 'o app encerrou');

    const saved = JSON.parse(readFileSync(join(dir, 'state.json'), 'utf8')) as {
      hero: string;
      build: string;
      roshan: string[];
      runs: Record<string, { gold: number; stage: number; inv: Record<string, number>; have: Record<string, boolean>; pins?: string[] }>;
    };
    assert.equal(saved.hero, 'gyro');
    assert.deepEqual(saved.roshan, ['lc', 'axe'], 'a lista do Bebê Roshan fica gravada, na ordem dos heróis do app');
    assert.equal(saved.build, 'team', 'a build escolhida fica gravada');
    assert.deepEqual({ gold: saved.runs.gyro?.gold, stage: saved.runs.gyro?.stage }, { gold: 2750, stage: 3 });
    assert.equal(saved.runs.lc?.gold, 1234);
    assert.deepEqual(saved.runs.lc?.inv, { [LC_PIECE]: 1 });
    assert.deepEqual(saved.runs.lc?.have, { warhorn: true });
    assert.deepEqual(saved.runs.lc?.pins, [LC_BUILD[2]], 'o item fixado fica gravado');
    const win = JSON.parse(readFileSync(join(dir, 'window.json'), 'utf8')) as { mode: string; opacity: number; tipSeen: boolean; bounds: Record<string, unknown> };
    assert.equal(win.mode, 'compact');
    assert.equal(win.opacity, 0.55);
    assert.equal(win.tipSeen, true);
    assert.deepEqual(win.bounds.compact, boundsBefore);
    assert.equal(existsSync(join(dir, 'error.log')), false, 'nenhum erro registrado');

    run = await launch(dir);
    const v = await view(run.page);
    assert.deepEqual(
      { hero: v.hero, stage: v.stage, gold: v.gold, help: v.help, opacity: v.opacity, mode: v.mode, through: v.through },
      { hero: 'gyro', stage: '3', gold: '2750', help: false, opacity: '0.55', mode: 'compact', through: false },
    );
    assert.deepEqual((await windowInfo(run.app)).bounds, boundsBefore);
    assert.equal(await run.page.getAttribute('#builds [aria-pressed="true"]', 'data-id'), 'team', 'reabre na build escolhida');
    await run.page.click('#hero-btn');
    assert.equal(await run.page.textContent('#rosh-pick .rosh-n'), 'Bebê Roshan: 2 de 31', 'as marcas voltam ao reabrir');
    assert.equal(await run.page.getAttribute('#rosh-pick [data-act="rosh-left"]', 'aria-pressed'), 'false', 'o filtro não fica ligado de uma vez para a outra');
    await run.page.keyboard.press('Escape');
    await run.page.click('#builds [data-id="solo"]');
    await pickHero(run.page, 'lc');
    assert.equal((await view(run.page)).bag.length, 1);
    assert.equal(await run.page.getAttribute('#near .nr.cur', 'data-item'), LC_BUILD[2], 'o fixado continua o da vez');
    assert.deepEqual(run.errors, [], 'sem erros na página');
  });
});

describe('aviso de versão nova (sem internet)', () => {
  const dir = newDataDir();
  let run: Running | undefined;

  after(async () => {
    await close(run);
    rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
  });

  /** O dia "AAAA-MM-DD" `days` dias depois de `day`. */
  const plus = (day: string, days: number): string => {
    const [y, m, d] = day.split('-').map(Number) as [number, number, number];
    return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
  };
  /** Põe o painel no modo pedido (o modo fica gravado de uma abertura para a outra). */
  const toMode = async (page: Page, mode: 'compact' | 'full'): Promise<void> => {
    if ((await page.evaluate(() => document.getElementById('app')!.dataset.mode)) === mode) return;
    await page.click('#b-mode');
    await page.waitForFunction((m) => document.getElementById('app')!.dataset.mode === m, mode);
  };
  const updateShown = (page: Page): Promise<boolean> =>
    page.evaluate(() => getComputedStyle(document.getElementById('update')!).display !== 'none');
  const shownInFull = async (page: Page): Promise<boolean> => {
    await toMode(page, 'full');
    return updateShown(page);
  };
  const builtOn = async (page: Page): Promise<string> =>
    page.evaluate(async () => (await (window as unknown as { circo: { boot(): Promise<{ settings: { update: { builtOn: string } } }> } }).circo.boot()).settings.update.builtOn);

  test('versão nova de poucos dias: sem aviso; a bandeja tem "Procurar versão nova"', async () => {
    run = await launch(dir);
    const day = await builtOn(run.page);
    assert.match(day, /^\d{4}-\d{2}-\d{2}$/, 'o dia da montagem vai dentro do app');
    assert.equal(await shownInFull(run.page), false);
    const labels = await run.app.evaluate(() =>
      (globalThis as unknown as { __circoTest: { menu: () => { label?: string }[] } }).__circoTest.menu().map((m) => m.label),
    );
    assert.ok(labels.includes('Procurar versão nova'), JSON.stringify(labels));
    await close(run);

    // 3 dias depois ainda não; 4 dias depois aparece.
    run = await launch(dir, { CIRCO_TEST_TODAY: plus(day, 3) });
    assert.equal(await shownInFull(run.page), false, '3 dias: ainda não');
    await close(run);
  });

  test('passados 4 dias, o modo completo avisa, o compacto não; "Depois" some por 4 dias e "Ver versões" abre a página no navegador', async () => {
    const probe = await launch(dir);
    const day = await builtOn(probe.page);
    await close(probe);

    run = await launch(dir, { CIRCO_TEST_TODAY: plus(day, 4) });
    const page = run.page;
    await toMode(page, 'compact');
    assert.equal(await updateShown(page), false, 'no modo compacto o aviso não aparece');
    assert.equal(await shownInFull(page), true, 'no modo completo aparece');
    const text = (await page.textContent('#update')) ?? '';
    const version = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version as string;
    assert.match(text, new RegExp(`Esta versão \\(${version.replace(/\./g, '\\.')}\\) é de \\d{1,2} de \\p{L}+ de \\d{4}`, 'u'));
    assert.match(text, /Ver versões/);

    // "Ver versões": o navegador do teste é um gravador (nada abre de verdade).
    const stubbed = await run.app.evaluate(({ shell }) => {
      const g = globalThis as unknown as { __opened: string[] };
      g.__opened = [];
      try {
        shell.openExternal = async (url: string) => {
          g.__opened.push(url);
        };
      } catch {
        return false;
      }
      return shell.openExternal.toString().includes('__opened');
    });
    if (stubbed) {
      await page.click('#update [data-act="releases"]');
      await sleep(300);
      const opened = await run.app.evaluate(() => (globalThis as unknown as { __opened: string[] }).__opened);
      assert.deepEqual(opened, ['https://github.com/costaneto222/pocket-circus/releases/latest']);
    }

    await page.click('#update [data-act="update-later"]');
    await page.waitForFunction(() => document.getElementById('update')!.hidden);
    // A gravação espera um instante para juntar mudanças: confere até 5s.
    let saved: { updateLaterOn?: string } = {};
    for (let i = 0; i < 50 && saved.updateLaterOn === undefined; i++) {
      await sleep(100);
      if (existsSync(join(dir, 'window.json'))) saved = JSON.parse(readFileSync(join(dir, 'window.json'), 'utf8')) as typeof saved;
    }
    assert.equal(saved.updateLaterOn, plus(day, 4), '"Depois" fica guardado');
    await close(run);

    run = await launch(dir, { CIRCO_TEST_TODAY: plus(day, 7) });
    assert.equal(await shownInFull(run.page), false, '3 dias depois do "Depois": ainda escondido');
    await close(run);

    run = await launch(dir, { CIRCO_TEST_TODAY: plus(day, 8) });
    assert.equal(await shownInFull(run.page), true, '4 dias depois do "Depois": volta');
  });
});

// ESCRITO SEM RODAR (29/12/2026: o Costa pediu para publicar a 0.16.0 só com os testes que não abrem janela).
// Na primeira vez que a suíte de ponta a ponta rodar, confira este bloco com a tela na frente.
describe('versão nova pelo app: o cartão, o ponto na bandeja e "Atualizar agora" (os testes não falam com a internet)', () => {
  /** Finge o que o GitHub responderia e em que pé está a atualização. */
  const fake = (app: ElectronApplication, latest: string | undefined, step = 'idle', percent = 0): Promise<void> =>
    app.evaluate(
      (_electron, a) => {
        (globalThis as unknown as { __circoTest: { update: (latest: string | undefined, step: string, percent: number) => void } }).__circoTest.update(a.latest, a.step, a.percent);
      },
      { latest, step, percent },
    );
  const card = (page: Page) =>
    page.evaluate(() => {
      const el = document.getElementById('upd')!;
      return { shown: !el.hidden, cls: el.className, text: el.textContent ?? '', buttons: [...el.querySelectorAll('button')].map((b) => b.dataset.act) };
    });
  const labels = (app: ElectronApplication): Promise<(string | undefined)[]> =>
    app.evaluate(() => (globalThis as unknown as { __circoTest: { menu: () => { label?: string }[] } }).__circoTest.menu().map((m) => m.label));

  test('sem versão nova não há cartão; com versão nova, cartão nos dois modos, itens no topo da bandeja e "Depois" guarda o cartão', async () => {
    const dir = newDataDir();
    writeFileSync(join(dir, 'window.json'), JSON.stringify({ v: 2, tipSeen: true, lang: 'pt-BR', shopSeen: true }));
    const run = await launch(dir);
    try {
      const page = run.page;
      assert.equal((await card(page)).shown, false, 'nos testes não há atualizador: nenhum cartão');
      const before = await labels(run.app);
      assert.ok(before.includes('Procurar versão nova sozinho') && before.includes('Abrir o registro de conexões'), JSON.stringify(before));
      assert.ok(!before.includes('Atualizar agora'));
      // A versão instalada (ESCRITO SEM RODAR em 30/12/2026): embaixo do nome e no menu da bandeja. Sem resposta do
      // GitHub o app não afirma nada, e montagem feita fora do GitHub (a dos testes) se declara "de teste".
      const ver = (): Promise<string> => page.$eval('#ver', (el) => el.textContent ?? '');
      assert.match(await ver(), /^\d+\.\d+\.\d+ teste$/);
      assert.ok(before.some((l) => /^Versão \d+\.\d+\.\d+ de teste$/.test(l ?? '')), JSON.stringify(before));

      await fake(run.app, '99.0.0');
      await page.waitForFunction(() => !document.getElementById('upd')!.hidden);
      const offer = await card(page);
      assert.match(offer.text, /Saiu a versão 99\.0\.0/);
      assert.deepEqual(offer.buttons, ['upd-close', 'update-now']);
      assert.deepEqual((await labels(run.app)).slice(0, 2), ['Versão 99.0.0 disponível', 'Atualizar agora']);
      assert.match(await ver(), /^\d+\.\d+\.\d+ teste · saiu a 99\.0\.0$/);
      assert.ok((await labels(run.app)).some((l) => /^Versão \d+\.\d+\.\d+ de teste · saiu a 99\.0\.0$/.test(l ?? '')));
      const tip = await run.app.evaluate(() => (globalThis as unknown as { __circoTest: { tray: () => { getToolTip?: () => string } } }).__circoTest.tray().getToolTip?.() ?? '');
      if (tip) assert.match(tip, /Versão 99\.0\.0 disponível/);

      // Baixando e instalando: sem botões, com o andamento.
      await fake(run.app, '99.0.0', 'downloading', 40);
      await page.waitForFunction(() => /40%/.test(document.getElementById('upd')!.textContent ?? ''));
      assert.deepEqual((await card(page)).buttons, []);
      assert.match((await labels(run.app))[0] ?? '', /Baixando a versão 99\.0\.0: 40%/);
      await fake(run.app, '99.0.0', 'failed');
      await page.waitForFunction(() => document.getElementById('upd')!.classList.contains('v-bad'));
      assert.deepEqual((await card(page)).buttons, ['upd-close', 'update-now', 'releases']);

      // "Depois" (o × do cartão): o cartão some, o item da bandeja fica.
      await fake(run.app, '99.0.0');
      await page.waitForFunction(() => !document.getElementById('upd')!.classList.contains('v-bad'));
      await page.click('#upd [data-act="upd-close"]');
      await page.waitForFunction(() => document.getElementById('upd')!.hidden);
      assert.equal((await labels(run.app))[1], 'Atualizar agora');

      // O GitHub respondeu que não há versão mais nova: o app passa a dizer que esta é a mais nova, e a ajuda
      // explica de onde veio a montagem e abre a página de versões.
      await fake(run.app, undefined);
      await page.waitForFunction(() => /é a mais nova$/.test(document.getElementById('ver')!.textContent ?? ''));
      assert.ok((await labels(run.app)).some((l) => /^Versão \d+\.\d+\.\d+ de teste · é a mais nova$/.test(l ?? '')));
      const box = (await page.textContent('#ver-box')) ?? '';
      assert.match(box, /a mais nova no GitHub do projeto \(conferido em /);
      assert.match(box, /Montagem de teste/);
      assert.equal(await page.$$eval('#ver-box [data-act="releases"]', (els) => els.length), 1);
      assert.equal(await page.$eval('#bar', (el) => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight), true, 'a versão cabe na barra');
    } finally {
      await close(run);
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test('primeira abertura com a opção ligada: o cartão explica e sai no ×; a opção desliga pelo menu da bandeja e fica gravada', async () => {
    const dir = newDataDir();
    writeFileSync(join(dir, 'window.json'), JSON.stringify({ v: 2, tipSeen: true, lang: 'pt-BR', shopSeen: true }));
    const run = await launch(dir, { CIRCO_TEST_UPDATE: '1' });
    try {
      const page = run.page;
      await page.waitForFunction(() => !document.getElementById('upd')!.hidden);
      const intro = await card(page);
      assert.match(intro.text, /pergunta ao GitHub do projeto se saiu versão nova/);
      assert.match(intro.text, /Procurar versão nova sozinho/);
      assert.deepEqual(intro.buttons, ['upd-close']);
      await page.click('#upd [data-act="upd-close"]');
      await page.waitForFunction(() => document.getElementById('upd')!.hidden);

      await trayMenu(run.app, 'Procurar versão nova sozinho');
      let saved: { updateCheck?: boolean; updateSeen?: boolean } = {};
      for (let i = 0; i < 50 && saved.updateCheck !== false; i++) {
        await sleep(100);
        saved = JSON.parse(readFileSync(join(dir, 'window.json'), 'utf8')) as typeof saved;
      }
      assert.equal(saved.updateCheck, false, 'desligado fica gravado');
      assert.equal(saved.updateSeen, true, 'a explicação aparece uma vez só');
    } finally {
      await close(run);
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('a página não sai do app', () => {
  test('tentar navegar para um endereço de fora não faz nada e o painel continua funcionando', async () => {
    const dir = newDataDir();
    let hits = 0;
    const server = createServer((_req, res) => {
      hits++;
      res.end('ok');
    });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    const run = await launch(dir);
    try {
      const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
      await run.page.evaluate((target) => {
        location.href = target;
      }, url);
      await sleep(500);
      assert.match(run.page.url(), /^file:.*renderer\/index\.html$/i, 'a página não navega para fora');
      assert.equal(hits, 0, 'nenhum pedido saiu do app');
      assert.equal((await run.app.windows()).length, 1);
      // O app cancela a navegação, então a página segue viva e respondendo a cliques.
      const after = await run.page.evaluate(() => {
        document.querySelector<HTMLElement>('#heroes [data-id="gyro"]')!.click();
        return {
          hero: document.querySelector<HTMLElement>('#heroes [aria-pressed=true]')?.dataset.id,
          line: document.getElementById('skill-next')!.textContent ?? '',
        };
      });
      assert.equal(after.hero, 'gyro');
      assert.match(after.line, /^Suba nesta ordem: /);
    } finally {
      server.close();
      await close(run);
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('"Olhar a loja": a foto da tela a pedido (a opção vem ligada; o app nunca olha sozinho)', () => {
  type Sight = {
    offers: { name: string; pieces: string[]; total?: number; costs?: number[]; sales?: boolean[]; rarities?: number[]; augments?: string[]; curses?: boolean[] }[];
    deals: string[];
    loose: string[];
    dealCosts?: number[];
    shelfRarities?: number[];
    shelfAugments?: string[];
    shelfCurses?: boolean[];
    shelfCosts?: number[];
    stage?: number;
  };
  /**
   * O que o processo principal mandaria depois de ler a foto: só nomes de itens e de habilidades, preços,
   * raridades, as marcas de desconto e de maldição e o número da próxima fase.
   */
  const pushShop = (app: ElectronApplication, news: unknown): Promise<void> =>
    app.evaluate((_electron, n) => {
      (globalThis as unknown as { __circoTest: { shop: (news: unknown) => void } }).__circoTest.shop(n);
    }, news);
  const keyOn = (app: ElectronApplication): Promise<boolean> => app.evaluate(({ globalShortcut }) => globalShortcut.isRegistered('Control+Shift+L'));
  const card = (page: Page) =>
    page.evaluate(() => {
      const el = document.getElementById('eye')!;
      return {
        shown: !el.hidden,
        cls: el.className,
        verdict: el.querySelector('.eye-v')?.textContent ?? '',
        text: el.textContent ?? '',
        lines: [...el.querySelectorAll('.eye-l:not(#eye-aug) li')].map((li) => ({
          name: li.querySelector('.eye-n')?.textContent ?? '',
          tags: [...li.querySelectorAll('.tag')].map((t) => t.textContent ?? ''),
          price: li.querySelector('.eye-c')?.textContent ?? '',
          gold: Boolean(li.querySelector('.eye-c.can')),
          icon: Boolean(li.querySelector('img')),
        })),
        // Os aprimoramentos à venda (só as linhas à vista: o modo compacto esconde os que a dica não pede).
        augments: [...el.querySelectorAll('#eye-aug li')]
          .filter((li) => getComputedStyle(li).display !== 'none')
          .map((li) => ({
            name: li.querySelector('.eye-n')?.textContent ?? '',
            tags: [...li.querySelectorAll('.tag')].map((t) => t.textContent ?? ''),
            where: li.querySelector('.eye-w')?.textContent ?? '',
            price: li.querySelector('.eye-c')?.textContent ?? '',
            art: (li.querySelector('img.ico.sq') as HTMLImageElement | null)?.naturalWidth ?? 0,
          })),
        more: [...el.querySelectorAll('#eye-aug-more, #eye-aug-none')]
          .filter((p) => getComputedStyle(p).display !== 'none')
          .map((p) => p.textContent ?? ''),
        cursed: document.getElementById('eye-cursed')?.textContent ?? '',
      };
    });
  /** A loja da captura do guia: Maelstrom, Perseverança e Crystalys, com o Fragmento de Aghanim em oferta. */
  const GUIDE: Sight = {
    offers: [
      { name: 'Maelstrom', pieces: ['Mithril Hammer', 'Gloves of Haste'] },
      { name: 'Perseverance', pieces: ['Ring of Health', 'Void Stone'] },
      { name: 'Crystalys', pieces: ['Claymore', 'Blades of Attack'] },
    ],
    deals: ["Aghanim's Shard"],
    loose: [],
  };
  /** A mesma loja com os números lidos: o Claymore traz aprimoramento (+250) e 20% de desconto. */
  const GUIDE_PRICED: Sight = {
    offers: [
      { name: 'Maelstrom', pieces: ['Mithril Hammer', 'Gloves of Haste'], total: 2950, costs: [1600, 450] },
      { name: 'Perseverance', pieces: ['Ring of Health', 'Void Stone'], total: 1650, costs: [700, 950] },
      { name: 'Crystalys', pieces: ['Claymore', 'Blades of Attack'], total: 1930, costs: [1280, 450], sales: [true, false] },
    ],
    deals: ["Aghanim's Shard"],
    loose: [],
    dealCosts: [1120],
  };

  test('vem ligado: botão, atalho e o cartão que explica uma vez (e como desligar); desligado, sem botão nem atalho, e pedir para olhar não faz nada; ligar de novo explica', async () => {
    const dir = newDataDir();
    writeFileSync(join(dir, 'window.json'), JSON.stringify({ v: 2, tipSeen: true, lang: 'pt-BR' }));
    let run = await launch(dir);
    try {
      let { app, page } = run;
      const menu = () =>
        page.evaluate(() => ({
          on: document.getElementById('mi-eye')!.getAttribute('aria-checked'),
          line: document.getElementById('eye-line')!.textContent ?? '',
          button: !document.getElementById('eye-look')!.hidden,
          keys: [...document.querySelectorAll('#keys li')].map((li) => li.textContent ?? ''),
        }));
      // Quem instala (ou atualiza de uma versão sem a opção) começa com ela ligada.
      const first = await menu();
      assert.equal(first.on, 'true');
      assert.equal(first.button, true);
      assert.match(first.line, /Ctrl\+Shift\+L/);
      assert.equal(first.keys.length, 4);
      assert.ok(first.keys.some((k) => k.includes('Ctrl+Shift+L') && k.includes('Olhar a loja')));
      assert.equal(await keyOn(app), true, 'ligado, o atalho existe');
      // Na primeira abertura o cartão "Loja" explica o que a opção faz e como desligar, e fica até ser fechado.
      const told = await card(page);
      assert.equal(told.shown, true);
      assert.match(told.text, /tira uma foto da tela.+não é guardada e não sai do PC.+Desligue na engrenagem/);
      await sleep(600);
      assert.equal((JSON.parse(readFileSync(join(dir, 'window.json'), 'utf8')) as { shopSeen: boolean }).shopSeen, true);
      await page.click('#eye .eye-x');
      assert.equal((await card(page)).shown, false);
      // Só explica uma vez: ao reabrir, a opção continua ligada e o cartão não volta.
      await close(run);
      run = await launch(dir);
      ({ app, page } = run);
      assert.equal((await menu()).on, 'true');
      assert.equal((await card(page)).shown, false, 'a explicação aparece uma vez só');
      assert.equal(await keyOn(app), true);

      // Desligar: some o botão e o atalho.
      await page.click('#b-menu');
      await page.click('#mi-eye');
      await page.waitForFunction(() => document.getElementById('mi-eye')!.getAttribute('aria-checked') === 'false');
      const off = await menu();
      assert.equal(off.button, false);
      assert.equal(off.keys.length, 3);
      assert.equal(await keyOn(app), false, 'desligado, o atalho não existe');
      await sleep(600);
      assert.equal((JSON.parse(readFileSync(join(dir, 'window.json'), 'utf8')) as { shopEye: boolean }).shopEye, false);
      // Desligado, nem um pedido da página faz o app olhar a tela, e um resultado que chegasse não apareceria.
      await page.evaluate(() => window.circo.lookAtShop());
      await pushShop(app, { state: 'seen', sight: GUIDE, covered: false });
      await sleep(700);
      assert.equal((await card(page)).shown, false);
      // Quem desligou continua desligado depois de reabrir.
      await close(run);
      run = await launch(dir);
      ({ app, page } = run);
      assert.equal((await menu()).on, 'false');
      assert.equal(await keyOn(app), false);

      await page.click('#b-menu');
      await page.click('#mi-eye');
      await page.waitForFunction(() => document.getElementById('mi-eye')!.getAttribute('aria-checked') === 'true');
      const on = await menu();
      assert.equal(on.button, true);
      assert.match(on.line, /Ctrl\+Shift\+L/);
      assert.equal(on.keys.length, 4);
      assert.equal(await keyOn(app), true);
      const intro = await card(page);
      assert.equal(intro.shown, true);
      assert.match(intro.text, /não é guardada e não sai do PC/);
      // O menu continua cabendo no modo compacto (o apoio ao projeto e o sair ficam à vista).
      const fits = await page.evaluate(() => {
        const m = document.getElementById('menu')!;
        return m.scrollHeight <= m.clientHeight;
      });
      assert.equal(fits, true, 'o menu da engrenagem passou da altura do modo compacto');
      await sleep(600);
      assert.equal((JSON.parse(readFileSync(join(dir, 'window.json'), 'utf8')) as { shopEye: boolean }).shopEye, true);

      await page.click('#mi-eye');
      await page.waitForFunction(() => document.getElementById('mi-eye')!.getAttribute('aria-checked') === 'false');
      assert.equal(await keyOn(app), false);
      assert.equal((await menu()).button, false);
      assert.equal((await card(page)).shown, false);
      assert.deepEqual(run.errors, []);
    } finally {
      await close(run);
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test('o cartão "Loja" diz guardar, comprar ou pular, acompanha o ouro e some ao fechar ou trocar de herói', async () => {
    const dir = newDataDir();
    writeFileSync(join(dir, 'window.json'), JSON.stringify({ v: 2, tipSeen: true, lang: 'pt-BR', shopEye: true, shopSeen: true }));
    writeFileSync(join(dir, 'state.json'), JSON.stringify({ hero: 'kez', build: 'solo', runs: { kez: { have: {}, extra: [], inv: {}, gold: 967, stage: 1 } } }));
    const run = await launch(dir);
    try {
      const { app, page } = run;
      assert.equal(await keyOn(app), true, 'ligado de antes, o atalho já existe ao abrir');
      assert.equal((await card(page)).shown, false, 'nada aparece antes de o jogador pedir');

      await pushShop(app, { state: 'looking' });
      await page.waitForFunction(() => !document.getElementById('eye')!.hidden);
      assert.match((await card(page)).verdict, /Olhando a loja/);

      // 967 de ouro: Crystalys é peça do Daedalus (o 2º da fila do Kez) e ainda não cabe no ouro.
      await pushShop(app, { state: 'seen', sight: GUIDE, covered: false });
      await page.waitForFunction(() => document.getElementById('eye')!.classList.contains('v-save'));
      const save = await card(page);
      assert.ok(save.verdict.includes(`Guarde o ouro para ${pt('Crystalys')}, peça de ${pt('Daedalus')}`), save.verdict);
      assert.match(save.verdict, /1\.033/);
      assert.deepEqual(
        save.lines.map((l) => [l.name, l.tags]),
        [
          [pt('Maelstrom'), ['fora da build']],
          [pt('Perseverance'), ['fora da build']],
          [pt('Crystalys'), [`peça de ${pt('Daedalus')}`]],
          [pt("Aghanim's Shard"), ['oferta', '−20%', 'fora da build']],
        ],
      );
      assert.ok(save.lines.every((l) => l.icon), 'cada item oferecido aparece com o desenho dele');
      assert.match(save.text, new RegExp(`Peças de ${pt('Treads of Ermacor')} à venda nesta loja: ${pt('Gloves of Haste')}`));
      // Sem os números da loja (a leitura falhou), os preços são os da tabela, marcados com "~".
      assert.equal(save.lines[2]!.price, '~2.000');
      assert.match(save.text, /~ é o preço de tabela/);

      // O ouro subiu: o mesmo cartão passa a mandar comprar, sem olhar a tela de novo.
      await page.fill('#gold', '2400');
      await page.waitForFunction(() => document.getElementById('eye')!.classList.contains('v-buy'));
      const buy = await card(page);
      assert.ok(buy.verdict.includes(`Compre ${pt('Crystalys')} agora: é peça de ${pt('Daedalus')}`), buy.verdict);
      // O cabeçalho ocupa a largura toda: o fechar fica na ponta direita do cartão.
      const gap = await page.evaluate(() => {
        const box = document.getElementById('eye')!.getBoundingClientRect();
        const x = document.querySelector('.eye-x')!.getBoundingClientRect();
        return box.right - x.right;
      });
      assert.ok(gap >= 0 && gap < 16, `fechar a ${gap}px da borda direita`);

      await pushShop(app, { state: 'seen', sight: { offers: [{ name: 'Maelstrom', pieces: [] }], deals: [], loose: [] }, covered: true });
      await page.waitForFunction(() => document.getElementById('eye')!.classList.contains('v-skip'));
      const skip = await card(page);
      assert.match(skip.verdict, /Nada da sua build nesta loja\. Pule\./);
      assert.match(skip.text, /por cima de parte da loja/);

      await pushShop(app, { state: 'none' });
      await page.waitForFunction(() => document.getElementById('eye')!.classList.contains('v-bad'));
      assert.match((await card(page)).verdict, /Não achei a loja do mercador/);

      await page.click('.eye-x');
      assert.equal((await card(page)).shown, false);

      await pushShop(app, { state: 'seen', sight: GUIDE, covered: false });
      await page.waitForFunction(() => !document.getElementById('eye')!.hidden);
      await page.evaluate(() => document.querySelector<HTMLElement>('#heroes [data-id="gyro"]')!.click());
      await page.waitForFunction(() => document.getElementById('eye')!.hidden);
      assert.deepEqual(run.errors, []);
    } finally {
      await close(run);
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test('com os preços lidos na loja: o total de verdade, o que ele inclui, e o desconto da build passa à frente', async () => {
    const dir = newDataDir();
    writeFileSync(join(dir, 'window.json'), JSON.stringify({ v: 2, tipSeen: true, lang: 'pt-BR', shopEye: true, shopSeen: true }));
    writeFileSync(join(dir, 'state.json'), JSON.stringify({ hero: 'kez', build: 'solo', runs: { kez: { have: {}, extra: [], inv: {}, gold: 967, stage: 1 } } }));
    const run = await launch(dir);
    try {
      const { app, page } = run;
      // 967 de ouro: a loja cobra 1.930 por Crystalys (a tabela diz 2.000): faltam 963, sem "cerca de".
      await pushShop(app, { state: 'seen', sight: GUIDE_PRICED, covered: false });
      await page.waitForFunction(() => document.getElementById('eye')!.classList.contains('v-save'));
      const save = await card(page);
      assert.ok(save.verdict.includes(`Guarde o ouro para ${pt('Crystalys')}, peça de ${pt('Daedalus')}: faltam 963.`), save.verdict);
      assert.match(save.text, /O preço da loja já inclui 250 de aprimoramento embutido e 320 de desconto\./);
      assert.deepEqual(
        save.lines.map((l) => [l.name, l.tags, l.price, l.gold]),
        [
          [pt('Maelstrom'), ['fora da build'], '2.950', false],
          [pt('Perseverance'), ['fora da build'], '1.650', false],
          [pt('Crystalys'), [`peça de ${pt('Daedalus')}`], '1.930', false],
          [pt('Claymore'), ['−20%', `peça de ${pt('Daedalus')}`], '1.280', false],
          [pt("Aghanim's Shard"), ['oferta', '−20%', 'fora da build'], '1.120', false],
        ],
      );
      assert.match(save.text, new RegExp(`Peças de ${pt('Treads of Ermacor')} à venda nesta loja: ${pt('Gloves of Haste')} \\(450\\)`));
      assert.doesNotMatch(save.text, /preço de tabela|cerca de/, 'tudo foi lido: nada é aproximado');

      // 1.500 de ouro: não paga Crystalys, mas paga o Claymore, que está 70 abaixo do preço normal.
      await page.fill('#gold', '1500');
      await page.waitForFunction(() => document.getElementById('eye')!.classList.contains('v-buy'));
      const piece = await card(page);
      assert.ok(
        piece.verdict.includes(`${pt('Claymore')}, peça de ${pt('Daedalus')}, está com 20% de desconto: compre agora (1.280 na loja, 70 abaixo do preço normal).`),
        piece.verdict,
      );
      assert.match(piece.text, /O preço da loja já inclui 250 de aprimoramento embutido\./);
      assert.equal(piece.lines[3]!.gold, true, 'o preço que o ouro paga fica dourado');
      assert.equal(piece.lines[2]!.gold, false);

      // 2.400 de ouro: paga Crystalys inteiro, que já leva o Claymore com desconto.
      await page.fill('#gold', '2400');
      await page.waitForFunction(() => (document.querySelector('#eye .eye-v')?.textContent ?? '').startsWith('Compre'));
      const whole = await card(page);
      assert.ok(whole.verdict.includes(`Compre ${pt('Crystalys')} agora: é peça de ${pt('Daedalus')} (1.930 na loja).`), whole.verdict);
      assert.doesNotMatch(whole.text, /confira o preço na loja/);

      // No modo completo o cartão é o mesmo.
      await page.click('#b-mode');
      await page.waitForFunction(() => document.querySelector('.app')?.getAttribute('data-mode') === 'full');
      assert.equal((await card(page)).lines.length, 5);
      assert.deepEqual(run.errors, []);
    } finally {
      await close(run);
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test('os aprimoramentos à venda: habilidade, raridade, maldição e o que a dica do herói pede; no compacto, só o pedido', async () => {
    // As duas lojas da partida gravada de Troll Warlord, como o leitor as vê com os desenhos das habilidades.
    const first: Sight = {
      offers: [
        {
          name: 'Desolator',
          pieces: ['Mithril Hammer', 'Mithril Hammer', 'Orb of Blight'],
          total: 4690,
          costs: [1850, 2400, 440],
          sales: [false, false, true],
          rarities: [1, 3, 1],
          augments: ['troll_warlord_battle_trance', '', 'troll_warlord_berserkers_rage'],
          curses: [true, true, false],
        },
        { name: 'Falcon Blade', pieces: ['Blades of Attack', 'Fluffy Hat', "Sage's Mask"], total: 1125, costs: [450, 250, 175] },
        {
          name: "Aghanim's Scepter",
          pieces: ['Point Booster', 'Staff of Wizardry', 'Ogre Axe', 'Blade of Alacrity'],
          total: 3700,
          costs: [1200, 1500, 0, 1000],
          rarities: [0, 2, 0, 0],
          augments: ['', 'troll_warlord_fervor', '', ''],
          curses: [false, true, false, false],
        },
      ],
      deals: ['Solar Crest'],
      loose: ['Ogre Axe'],
      dealCosts: [2060],
      shelfRarities: [1],
      shelfAugments: ['troll_warlord_switch_stance'],
      shelfCurses: [false],
      shelfCosts: [500],
      stage: 22,
    };
    const second: Sight = {
      offers: [
        {
          name: "Aghanim's Scepter",
          pieces: ['Point Booster', 'Staff of Wizardry', 'Ogre Axe', 'Blade of Alacrity'],
          total: 4935,
          costs: [1260, 1050, 1050, 1575],
          rarities: [0, 0, 0, 2],
          augments: ['', '', '', 'troll_warlord_berserkers_rage'],
          curses: [false, false, false, false],
        },
        { name: 'Swift Blink', pieces: ['Blink Dagger', 'Eaglesong'], total: 7215, costs: [1913, 3465], sales: [true, false], rarities: [9, 2], augments: ['', 'troll_warlord_battle_trance'], curses: [true, false] },
        { name: 'Broom Handle', pieces: ['Ring of Protection', 'Quelling Blade'], total: 1470, costs: [184, 945], rarities: [9, 3], augments: ['', 'troll_warlord_battle_trance'], curses: [true, false] },
      ],
      deals: ['Assault Cuirass'],
      loose: [],
      dealCosts: [4356],
      shelfRarities: [2],
      shelfAugments: ['troll_warlord_berserkers_rage'],
      shelfCurses: [true],
      shelfCosts: [1000],
      stage: 33,
    };
    const ability = (name: string): string => DATA.augments.abilities[name]!.names['pt-BR']!;
    const dir = newDataDir();
    writeFileSync(join(dir, 'window.json'), JSON.stringify({ v: 2, tipSeen: true, lang: 'pt-BR', shopEye: true, shopSeen: true }));
    writeFileSync(join(dir, 'state.json'), JSON.stringify({ hero: 'troll', build: 'solo', runs: { troll: { have: {}, extra: [], inv: {}, gold: 2500, stage: 1 } } }));
    const run = await launch(dir);
    try {
      const { app, page } = run;
      await pushShop(app, { state: 'seen', sight: first, covered: false });
      await page.waitForSelector('#eye-aug', { state: 'attached' });
      // Compacto: só o aprimoramento que a dica do Troll pede (Fervor), e uma linha conta os outros quatro.
      const compact = await card(page);
      assert.deepEqual(compact.augments, [{ name: ability('troll_warlord_fervor'), tags: ['Incomum', 'maldição', 'a dica pede'], where: pt('Staff of Wizardry'), price: '1.500', art: 64 }]);
      assert.deepEqual(compact.more, ['Mais 4 fora da dica do herói (aparecem no modo completo).']);
      assert.equal(compact.cursed, '');
      // Na lista dos itens, as colunas com peça amaldiçoada levam a marca (o veredito é o de sempre).
      assert.deepEqual(compact.lines.map((l) => [l.name, l.tags.filter((tag) => /maldiç/.test(tag))]), [
        [pt('Desolator'), ['2 maldições']],
        [pt('Falcon Blade'), []],
        [pt("Aghanim's Scepter"), ['maldição']],
        [pt('Solar Crest'), []],
      ]);
      // A fase lida na mesma foto pôs o ato.
      assert.equal(await page.locator('#stages .segb[aria-pressed=true]').getAttribute('data-id'), '2');

      // Completo: os cinco, na ordem da loja; o de lembrança fica sem nome de habilidade; o avulso é o da vitrine.
      await page.click('#b-mode');
      await page.waitForFunction(() => document.querySelector('.app')?.getAttribute('data-mode') === 'full');
      const full = await card(page);
      assert.deepEqual(
        full.augments.map((a) => [a.name, a.tags, a.where, a.price]),
        [
          [ability('troll_warlord_battle_trance'), ['Comum', 'maldição'], pt('Mithril Hammer'), '1.850'],
          ['Habilidade não reconhecida', ['Raro', 'maldição'], pt('Mithril Hammer'), '2.400'],
          [ability('troll_warlord_berserkers_rage'), ['Comum'], pt('Orb of Blight'), '440'],
          [ability('troll_warlord_fervor'), ['Incomum', 'maldição', 'a dica pede'], pt('Staff of Wizardry'), '1.500'],
          [ability('troll_warlord_switch_stance'), ['Comum'], 'avulso', '500'],
        ],
      );
      assert.deepEqual(full.augments.map((a) => a.art), [64, 0, 64, 64, 64], 'cada habilidade reconhecida leva o desenho dela');
      assert.deepEqual(full.more, [], 'no completo nada fica escondido');

      // A outra loja: nenhum que a dica peça, e duas peças só com maldição.
      await pushShop(app, { state: 'seen', sight: second, covered: false });
      await page.waitForSelector('#eye-cursed', { state: 'attached' });
      const other = await card(page);
      assert.equal(other.augments.length, 4);
      assert.deepEqual(other.more, ['Nenhum dos 4 é de habilidade que a dica do herói pede.']);
      assert.equal(other.cursed, `Só maldição, sem aprimoramento: ${pt('Blink Dagger')} e ${pt('Ring of Protection')}.`);
      assert.equal(await page.locator('#stages .segb[aria-pressed=true]').getAttribute('data-id'), '3');
      await page.click('#b-mode');
      await page.waitForFunction(() => document.querySelector('.app')?.getAttribute('data-mode') === 'compact');
      assert.equal((await card(page)).augments.length, 0, 'no compacto, nenhum à vista: só a linha que diz que nenhum é pedido');
      assert.deepEqual(run.errors, []);
    } finally {
      await close(run);
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test('uma olhada de verdade termina com uma resposta e não deixa nenhuma imagem na pasta de dados', async () => {
    const dir = newDataDir();
    writeFileSync(join(dir, 'window.json'), JSON.stringify({ v: 2, tipSeen: true, lang: 'pt-BR', shopEye: true, shopSeen: true }));
    const run = await launch(dir);
    try {
      const { page } = run;
      await page.click('#eye-look');
      // O que estiver na tela do PC de teste: a resposta é um conselho ou um aviso, nunca fica "olhando".
      await page.waitForFunction(() => /\bv-(buy|save|skip|bad)\b/.test(document.getElementById('eye')!.className), null, { timeout: 30_000 });
      const files = readdirSync(dir, { recursive: true }).map(String);
      assert.deepEqual(
        files.filter((f) => /\.(png|jpe?g|bmp|gif|webp|raw|bin)$/i.test(f)),
        [],
        'a foto da tela não vai para o disco',
      );
      assert.equal(existsSync(join(dir, 'error.log')), false);
      assert.deepEqual(run.errors, []);
    } finally {
      await close(run);
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('idioma: escolher no menu, guardar e voltar ao automático', () => {
  const dir = newDataDir();
  let run: Running | undefined;

  after(async () => {
    await close(run);
    rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
  });

  const htmlLang = (page: Page): Promise<string> => page.evaluate(() => document.documentElement.lang);
  const chosen = (page: Page): Promise<(string | undefined)[]> =>
    page.$$eval('#lang-opts [aria-pressed=true]', (els) => els.map((e) => (e as HTMLElement).dataset.id));

  async function quitByMenu(running: Running): Promise<void> {
    const proc = running.proc;
    const exited = new Promise<void>((r) => proc.once('exit', () => r()));
    if (await running.page.evaluate(() => document.getElementById('menu')!.hidden)) await running.page.click('#b-menu');
    await running.page.click('[data-act="quit"]').catch(() => {});
    await Promise.race([exited, sleep(10_000)]);
    assert.notEqual(proc.exitCode, null, 'o app encerrou');
  }

  test('English no menu da engrenagem vale na hora, continua ao reabrir, e o automático volta à língua do Windows', async () => {
    writeFileSync(join(dir, 'window.json'), JSON.stringify({ v: 2, tipSeen: true }));
    run = await launch(dir);
    let page = run.page;
    // No automático, a língua do Windows (neste PC, português).
    const system = pickLang(
      await run.app.evaluate(({ app }) => {
        const list = app.getPreferredSystemLanguages();
        return list.length > 0 ? list : [app.getLocale()];
      }),
    );
    assert.equal(await htmlLang(page), system);

    await page.click('#b-menu');
    assert.equal(await page.textContent('#lang-cur'), 'Automático');
    assert.equal(await page.evaluate(() => document.getElementById('lang-opts')!.hidden), true, 'as opções começam fechadas');
    await page.click('#mi-lang');
    assert.deepEqual(
      await page.$$eval('#lang-opts .lo', (els) => els.map((e) => e.textContent)),
      ['Automático', 'Português (Brasil)', 'English', 'Español', 'Русский'],
    );
    assert.deepEqual(await chosen(page), ['auto']);
    await page.click('#lang-opts [data-id="en"]');
    await page.waitForFunction(() => document.documentElement.lang === 'en');
    assert.deepEqual(await chosen(page), ['en']);
    assert.equal(await page.textContent('#lang-cur'), 'English');
    assert.equal(await page.evaluate(() => document.getElementById('menu')!.hidden), false, 'o menu continua aberto');
    // A tela foi refeita e segue funcionando.
    await page.keyboard.press('Escape');
    assert.match((await page.textContent('#skill-next')) ?? '', /^Level in this order: .+ › .+\. Ult whenever you can\.$/);
    assert.match((await page.textContent('#tips-more')) ?? '', /^Show \d+ tips$/);
    await openTips(page);
    assert.ok((await page.$$eval('#tips li', (els) => els.length)) >= 1);
    assert.equal(await page.$$eval('#stages .segb', (els) => els.length), 4);
    // Os dados também mudam: a primeira dica da Legion em inglês, com a lembrança no nome que o jogo usa.
    const tipEn = (await page.textContent('#tips li')) ?? '';
    assert.match(tipEn, /Stonehall Gauntlet/);
    assert.doesNotMatch(tipEn, /Manopla|Procure/);
    assert.deepEqual(run.errors, []);

    await quitByMenu(run);
    run = undefined;
    const saved = JSON.parse(readFileSync(join(dir, 'window.json'), 'utf8')) as { lang: string };
    assert.equal(saved.lang, 'en');

    run = await launch(dir);
    page = run.page;
    assert.equal(await htmlLang(page), 'en', 'a escolha continua depois de reabrir');
    await page.click('#b-menu');
    assert.deepEqual(await chosen(page), ['en']);
    await page.click('#mi-lang');
    await page.click('#lang-opts [data-id="auto"]');
    await page.waitForFunction((lang) => document.documentElement.lang === lang, system);
    assert.deepEqual(await chosen(page), ['auto']);
    await page.keyboard.press('Escape');
    await openTips(page);
    if (system === 'pt-BR') assert.match((await page.textContent('#tips li')) ?? '', /Manopla do Corredor de Pedra/, 'de volta ao português');
    assert.deepEqual(run.errors, []);
    await close(run);
    run = undefined;
  });
});

describe('o que o jogo envia: preencher sozinho (ligado) e gravar em arquivo (desligado)', () => {
  const TOKEN = 'chave-do-teste-de-ponta-a-ponta';
  const dirs: string[] = [];
  let run: Running | undefined;
  const fixture = JSON.parse(readFileSync(join(root, 'tests', 'fixtures', 'circo-run.json'), 'utf8')) as {
    packets: { packet: Record<string, unknown> }[];
  };

  after(async () => {
    await close(run);
    for (const d of dirs) rmSync(d, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
  });

  function dirWith(files: Record<string, unknown>): string {
    const dir = newDataDir();
    dirs.push(dir);
    for (const [name, content] of Object.entries(files)) writeFileSync(join(dir, name), JSON.stringify(content));
    return dir;
  }

  /** Uma porta que está livre agora. */
  async function freePort(): Promise<number> {
    const server = createServer();
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    const { port } = server.address() as AddressInfo;
    await new Promise<void>((r) => server.close(() => r()));
    return port;
  }

  /** Manda um pacote como o jogo manda. Devolve o código da resposta, ou 'fechada' se ninguém escuta. */
  async function send(port: number, token: string, packet: Record<string, unknown>): Promise<number | 'fechada'> {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/`, { method: 'POST', body: JSON.stringify({ ...packet, auth: { token } }) });
      return res.status;
    } catch {
      return 'fechada';
    }
  }

  const SECRET = { steamid: '76561190000000001', accountid: '777001', name: 'Jogador Secreto' };
  /** Um pacote da partida gravada, com dados pessoais de mentira para conferir que somem. */
  const real = (i: number, over: Record<string, unknown> = {}): Record<string, unknown> => {
    const p = structuredClone(fixture.packets[i]!.packet);
    if (p.player) p.player = { ...(p.player as object), ...SECRET };
    return { ...p, ...over };
  };

  /** Reenvia a partida gravada do pacote `from` ao `to`, no ritmo em que o jogo manda. */
  async function replay(port: number, from: number, to: number, over: Record<string, unknown> = {}): Promise<void> {
    for (let i = from; i <= to; i++) {
      assert.equal(await send(port, TOKEN, real(i, over)), 200);
      await sleep(380);
    }
    await sleep(400);
  }

  function live(page: Page) {
    return page.evaluate(() => {
      const strip = document.getElementById('probe')!;
      const gold = document.getElementById('gold') as HTMLInputElement;
      return {
        liveOn: document.getElementById('mi-live')!.getAttribute('aria-checked'),
        recOn: document.getElementById('mi-probe')!.getAttribute('aria-checked'),
        strip: strip.hidden ? '' : (strip.textContent ?? ''),
        tone: strip.classList.contains('bad') ? 'bad' : strip.classList.contains('live') ? 'live' : '',
        liveLine: document.getElementById('live-line')!.textContent ?? '',
        recLine: document.getElementById('probe-line')!.textContent ?? '',
        goldReadOnly: gold.readOnly,
        goldTag: !document.getElementById('gold-live')!.hidden,
        bagTag: !document.getElementById('bag-live')!.hidden,
        stageNote: !document.getElementById('stage-note')!.hidden,
        bagButtons: document.querySelectorAll('#bag button').length,
        heroLocked: document.querySelector('#hero-btn .live-tag')?.textContent ?? '',
      };
    });
  }

  async function menuClick(page: Page, act: string): Promise<void> {
    if (await page.evaluate(() => document.getElementById('menu')!.hidden)) await page.click('#b-menu');
    await page.click(`[data-act="${act}"]`);
    await page.click('#b-menu');
  }

  const stripSays = (page: Page, pattern: string): Promise<unknown> =>
    page.waitForFunction((re) => new RegExp(re).test(document.getElementById('probe')!.hidden ? '' : (document.getElementById('probe')!.textContent ?? '')), pattern);

  const stageIs = (page: Page, stage: string): Promise<unknown> =>
    page.waitForFunction((s) => document.querySelector<HTMLElement>('#stages [aria-pressed=true]')?.dataset.id === s, stage);

  const files = (dir: string): string[] =>
    existsSync(dir) ? readdirSync(dir).flatMap((s) => readdirSync(join(dir, s)).map((f) => join(dir, s, f))) : [];

  test('sem a integração instalada: nada escuta, a faixa fica quieta e o app não cria o arquivo', async () => {
    const dir = dirWith({ 'window.json': { v: 2, tipSeen: true } });
    run = await launch(dir);
    await run.page.waitForFunction(() => /não está instalada/.test(document.getElementById('live-line')!.textContent ?? ''));
    const v = await live(run.page);
    assert.equal(v.liveOn, 'true', 'preencher sozinho vem ligado');
    assert.equal(v.recOn, 'false', 'gravar vem desligado');
    assert.equal(v.strip, '', 'sem a integração, o painel não fica avisando');
    assert.equal(v.goldReadOnly, false);

    await menuClick(run.page, 'probe');
    await stripSays(run.page, 'não está instalada');
    assert.equal((await live(run.page)).tone, 'bad', 'quem liga a gravação vê o aviso');
    await menuClick(run.page, 'probe');
    await run.page.waitForFunction(() => document.getElementById('probe')!.hidden);
    assert.equal(existsSync(join(dir, 'gsi.json')), false, 'o app não cria o arquivo da integração');
    assert.equal(existsSync(join(dir, 'sonda')), false);
    assert.deepEqual(run.errors, []);
    await close(run);
    run = undefined;
  });

  test('a partida real reenviada: herói, ouro e itens vêm do jogo, o ato vem da foto da loja, e nada vai para a sonda', async () => {
    const port = await freePort();
    const dir = dirWith({
      'window.json': { v: 2, tipSeen: true },
      'gsi.json': { v: 1, port, token: TOKEN },
      'state.json': { v: 1, hero: 'gyro', team: [], cogs: 0, runs: { lc: { have: { warhorn: true }, extra: [], inv: { Reaver: 1 }, gold: 5, stage: 3 } } },
    });
    run = await launch(dir);
    const page = run.page;
    assert.equal(await send(port, 'chave-errada-0123456789', real(10)), 401);
    await page.waitForFunction(() => /chave errada/.test(document.getElementById('live-line')!.textContent ?? ''));

    // Escolha de herói: o painel troca para a Legion e zera a run da partida anterior.
    await replay(port, 1, 5);
    await stripSays(page, 'Do jogo: Legion');
    assert.equal((await view(page)).hero, 'lc');
    assert.match((await page.textContent('#toast')) ?? '', /Partida nova: lembranças e ato de Legion zerados/);
    let v = await view(page);
    assert.equal(v.stage, '1');
    assert.equal(await page.$$eval('#souv .it.have', (els) => els.length), 0, 'a lembrança da partida anterior saiu');

    // Desfazer devolve as lembranças marcadas (e o ato 3 da run antiga, que o jogador acerta com um toque).
    await page.click('#toast [data-act="toast-action"]');
    assert.equal(await page.$$eval('#souv .it.have', (els) => els.length), 1);
    await page.click('#stages [data-id="1"]');

    // Começo da partida: Botas e depois o Cristális.
    await replay(port, 6, 21);
    v = await view(page);
    assert.equal(v.gold, '399');
    assert.deepEqual([...v.bag].sort(), ['Botas de Velocidade', 'Cristális'].sort());
    const l = await live(page);
    assert.deepEqual(
      { readOnly: l.goldReadOnly, goldTag: l.goldTag, bagTag: l.bagTag, bagButtons: l.bagButtons, heroLocked: l.heroLocked, tone: l.tone },
      { readOnly: true, goldTag: true, bagTag: true, bagButtons: 0, heroLocked: 'do jogo', tone: 'live' },
    );
    // No resumo do modo compacto, a linha da habilidade passa a ser a próxima a subir, pelo que o jogo envia.
    assert.match((await page.textContent('#skill-next.live')) ?? '', /^Próximo ponto de habilidade: /);
    // Com o herói vindo do jogo, "Trocar" não abre a grade: avisa de onde vem o herói.
    await page.click('#hero-btn');
    assert.equal(await page.evaluate(() => document.getElementById('heroes')!.hidden), true);
    assert.match((await page.textContent('#toast')) ?? '', /O herói vem do jogo/);
    // Com os itens vindo do jogo, as peças do item da vez não são botões.
    assert.equal(await page.$$eval('#near .nr-b button[data-act="add"]', (els) => els.length), 0);
    // A busca acha item também com o jogo mandando: tocar fixa no topo da fila (a mochila vem do jogo).
    assert.equal(await page.getAttribute('#q', 'placeholder'), 'Buscar item ou lembrança');
    await page.fill('#q', 'dédalo');
    const daedalus = page.locator('#hits .hit[data-key="Daedalus"]');
    assert.match((await daedalus.textContent()) ?? '', /fixar$/);
    assert.equal(await page.$$eval('#hits .hitw', (els) => els.length), 0, 'sem o botão de adicionar à mochila');
    await daedalus.click();
    assert.equal(await page.textContent('#toast span'), 'Dédalo agora está no topo da lista.');
    assert.equal(await page.getAttribute('#near .nr.cur', 'data-item'), 'Daedalus', 'o fixado vira o da vez');
    assert.match((await page.textContent('#near .nr.cur .num')) ?? '', /^Da vez · Fixado · /);
    assert.deepEqual([...(await view(page)).bag].sort(), ['Botas de Velocidade', 'Cristális'].sort(), 'fixar não mexe na mochila');

    // O ato não muda mais pelo lugar do herói no mapa: a partida anda e o ato fica onde está, sem aviso.
    await replay(port, 22, 48);
    assert.equal((await view(page)).stage, '1');
    assert.equal((await live(page)).stageNote, false);
    // "Olhar a loja" leu "Fase 2-1" no alto da foto: o ato muda sozinho e o painel diz de onde veio.
    const sawStage = (stage: number): Promise<void> =>
      run!.app.evaluate(
        (_electron, news) => {
          (globalThis as unknown as { __circoTest: { shop: (news: unknown) => void } }).__circoTest.shop(news);
        },
        { state: 'seen', sight: { offers: [{ name: 'Maelstrom', pieces: [] }], deals: [], loose: [], stage }, covered: false },
      );
    await sawStage(21);
    await stageIs(page, '2');
    assert.equal((await live(page)).stageNote, true);
    assert.equal(await page.textContent('#stage-note'), 'Ato pela foto da loja. Errou? Toque no certo.');
    // O jogador corrige com um toque: vale a escolha dele, e o aviso some.
    await page.click('#stages [data-id="1"]');
    assert.equal((await view(page)).stage, '1');
    assert.equal((await live(page)).stageNote, false, 'escolhido à mão, não veio da foto');
    await replay(port, 49, 51);
    assert.equal((await view(page)).stage, '1', 'os pacotes do jogo não mexem no ato');
    // A foto seguinte vale de novo, e também para trás: o final do ato 3, depois a Atração Secundária do ato 1
    // (já é o ato 2) e o Grande final (o Cogliacci). Um número que não é fase nenhuma não muda nada.
    await sawStage(34);
    await stageIs(page, '3');
    await sawStage(20);
    await stageIs(page, '2');
    await sawStage(57);
    await sawStage(40);
    await stageIs(page, '4');
    assert.equal((await live(page)).stageNote, true);
    // O ato lido fica guardado com a run (a gravação sai com um pequeno atraso).
    let saved: { stage: number; stageSeen?: boolean } | undefined;
    for (let i = 0; i < 50 && !(saved?.stage === 4 && saved.stageSeen); i++) {
      await sleep(100);
      saved = (JSON.parse(readFileSync(join(dir, 'state.json'), 'utf8')) as { runs: Record<string, { stage: number; stageSeen?: boolean }> }).runs.lc;
    }
    assert.deepEqual([saved?.stage, saved?.stageSeen], [4, true]);

    // Até o fim. No caminho o jogador monta o Dédalo: ele sai da fixação e da fila sozinho.
    await replay(port, 52, 112);
    assert.equal((await view(page)).stage, '4');
    v = await view(page);
    assert.ok(v.bag.includes('Dédalo'), v.bag.join(' | '));
    assert.equal(await page.$$eval('#near .nr[data-item="Daedalus"]', (els) => els.length), 0);
    assert.equal(await page.$$eval('#near .pin[aria-pressed=true]', (els) => els.length), 0);
    assert.equal(v.gold, '351');
    assert.equal(v.bag.length, 5);
    // A fila marca como prontos os itens da build que já estão na bolsa.
    const owned = LC_BUILD.map(pt).filter((n) => v.bag.some((b) => b === n || b.startsWith(`${n} `)));
    const qdone = (await page.textContent('#near .qdone')) ?? '';
    assert.ok(owned.length > 0, v.bag.join(' | '));
    assert.ok(qdone.startsWith(`Prontos ${owned.length}/${LC_BUILD.length}`), qdone);
    for (const n of owned) assert.ok(qdone.includes(n), `${n} em "${qdone}"`);

    assert.deepEqual(files(join(dir, 'sonda')), [], 'com a gravação desligada, nada vai para a sonda');
    const routes = readdirSync(join(dir, 'trajetos'));
    assert.deepEqual(routes, ['teste-0001.json']);
    const route = JSON.parse(readFileSync(join(dir, 'trajetos', routes[0]!), 'utf8')) as { acts: string; hero: string; samples: number[][]; unknownItems: string[] };
    assert.equal(route.hero, 'Legion Commander');
    // O trajeto guarda o ato do painel e se ele veio da foto: no fim da partida, ato 4, pela foto.
    assert.equal(route.acts, 'photo');
    assert.deepEqual(route.samples[route.samples.length - 1]!.slice(4), [4, 1]);
    assert.deepEqual(route.samples[0]!.slice(4), [1, 0]);
    assert.ok(route.samples.length > 50, `pontos: ${route.samples.length}`);
    assert.deepEqual(route.unknownItems, []);
    // gsi.json é do teste (a chave fica nele); tudo o mais o app escreveu.
    const all =
      readdirSync(dir)
        .map((f) => (f.endsWith('.json') && f !== 'gsi.json' ? readFileSync(join(dir, f), 'utf8') : ''))
        .join('\n') + JSON.stringify(route);
    assert.doesNotMatch(all, /76561190000000001|777001|Jogador Secreto|chave-do-teste/, 'nada pessoal nem a chave em arquivo');
    assert.deepEqual(run.errors, []);
    assert.equal(existsSync(join(dir, 'error.log')), false);
    await close(run);
    run = undefined;
  });

  test('outro herói vindo do jogo: o painel troca para ele e sugere a habilidade dele', async () => {
    const port = await freePort();
    const dir = dirWith({ 'window.json': { v: 2, tipSeen: true }, 'gsi.json': { v: 1, port, token: TOKEN } });
    run = await launch(dir);
    const page = run.page;
    // A mesma partida gravada, como se fosse com o Axe: outro herói, outras habilidades, mesmo ritmo.
    const AXE: Record<string, string> = {
      legion_commander_overwhelming_odds_dc: 'axe_counter_helix_dc',
      legion_commander_press_the_attack: 'axe_berserkers_call_dc',
      legion_commander_moment_of_courage_dc: 'axe_battle_hunger_dc',
      legion_commander_gladiators_unite: 'axe_culling_blade_dc',
    };
    for (let i = 1; i <= 21; i++) {
      const p = real(i) as { hero?: { name?: string }; abilities?: Record<string, { name: string }>; map?: { matchid?: string } };
      if (p.hero?.name) p.hero.name = 'npc_dota_hero_axe';
      for (const a of Object.values(p.abilities ?? {})) a.name = AXE[a.name] ?? a.name;
      if (p.map) p.map.matchid = 'teste-axe';
      assert.equal(await send(port, TOKEN, p as Record<string, unknown>), 200);
      await sleep(300);
    }
    await stripSays(page, 'Do jogo: Axe');
    const v = await view(page);
    assert.equal(v.hero, 'axe');
    assert.match((await page.textContent('#hero-btn')) ?? '', /Axe.*do jogo/);
    assert.match((await page.textContent('#skill-next.live')) ?? '', /Próximo ponto de habilidade: (Contraespiral|Fome de Batalha|Grito do Furioso|Lâmina de Abate)/);
    assert.ok(((await page.textContent('#near')) ?? '').includes(pt(heroBuild('axe', 'solo')!.items[0]!.name)), 'a fila é a build do Axe');
    assert.deepEqual(run.errors, []);
    await close(run);
    run = undefined;
  });

  test('desligar "Preencher sozinho" fecha a porta e devolve os campos à mão', async () => {
    const port = await freePort();
    const dir = dirWith({ 'window.json': { v: 2, tipSeen: true }, 'gsi.json': { v: 1, port, token: TOKEN } });
    run = await launch(dir);
    await replay(port, 8, 9);
    await stripSays(run.page, 'Do jogo');
    assert.equal((await live(run.page)).goldReadOnly, true);
    await menuClick(run.page, 'live');
    await run.page.waitForFunction(() => document.getElementById('probe')!.hidden);
    assert.equal(await send(port, TOKEN, real(10)), 'fechada');
    const v = await live(run.page);
    assert.equal(v.liveOn, 'false');
    assert.equal(v.goldReadOnly, false);
    await run.page.fill('#gold', '777');
    assert.equal((await view(run.page)).gold, '777');
    await sleep(600);
    const saved = JSON.parse(readFileSync(join(dir, 'window.json'), 'utf8')) as { gsiLive: boolean };
    assert.equal(saved.gsiLive, false);
    assert.deepEqual(run.errors, []);
    await close(run);
    run = undefined;
  });

  test('gravar em arquivo: liga à parte, guarda sem chave, nome nem chat, e continua ligado ao reabrir', async () => {
    const port = await freePort();
    const dir = dirWith({ 'window.json': { v: 2, tipSeen: true }, 'gsi.json': { v: 1, port, token: TOKEN } });
    run = await launch(dir);
    await menuClick(run.page, 'probe');
    const chat = { events: [{ event_type: 'chat_message', player_id: 1, message: 'mensagem secreta do chat' }] };
    assert.equal(await send(port, TOKEN, real(20, chat)), 200);
    await stripSays(run.page, 'gravando');
    assert.equal(await send(port, TOKEN, real(20, chat)), 200);
    await run.page.waitForFunction(() => /2 pacotes/.test(document.getElementById('probe-line')!.textContent ?? ''));
    const shots = files(join(dir, 'sonda')).filter((f) => f.includes('retrato'));
    assert.equal(shots.length, 1, 'o segundo pacote era igual: não repete o retrato');
    const text = readFileSync(shots[0]!, 'utf8');
    assert.match(text, /npc_dota_hero_legion_commander/);
    assert.doesNotMatch(text, new RegExp(`${TOKEN}|76561190000000001|777001|Jogador Secreto|mensagem secreta`));

    const proc = run.proc;
    const exited = new Promise<void>((r) => proc.once('exit', () => r()));
    await run.page.click('#b-menu');
    await run.page.click('[data-act="quit"]').catch(() => {});
    await Promise.race([exited, sleep(10_000)]);
    assert.notEqual(proc.exitCode, null, 'o app encerrou');
    run = undefined;
    assert.equal(await send(port, TOKEN, real(20)), 'fechada', 'fechar o app fecha a porta');
    assert.ok(files(join(dir, 'sonda')).some((f) => f.endsWith('campos.json')), 'ao sair, grava o mapa de campos');
    const saved = JSON.parse(readFileSync(join(dir, 'window.json'), 'utf8')) as { gsiProbe: boolean };
    assert.equal(saved.gsiProbe, true);

    run = await launch(dir);
    assert.equal((await live(run.page)).recOn, 'true');
    await close(run);
    run = undefined;
  });

  test('ao atualizar da versão anterior, a gravação da sonda desliga e o preenchimento liga', async () => {
    const port = await freePort();
    const dir = dirWith({ 'window.json': { v: 1, tipSeen: true, gsiProbe: true }, 'gsi.json': { v: 1, port, token: TOKEN } });
    run = await launch(dir);
    const v = await live(run.page);
    assert.equal(v.liveOn, 'true');
    assert.equal(v.recOn, 'false');
    await sleep(500);
    assert.equal(await send(port, TOKEN, real(20)), 200, 'escuta para preencher');
    assert.equal(existsSync(join(dir, 'sonda')), false);
    await close(run);
    run = undefined;
  });

  test('porta em uso por outro programa: avisa, e volta sozinho quando a porta libera', async () => {
    const other = createServer((_req, res) => res.end('outro programa'));
    await new Promise<void>((r) => other.listen(0, '127.0.0.1', r));
    const { port } = other.address() as AddressInfo;
    const dir = dirWith({ 'window.json': { v: 2, tipSeen: true }, 'gsi.json': { v: 1, port, token: TOKEN } });
    try {
      run = await launch(dir);
      await stripSays(run.page, 'Outro programa está usando a mesma porta');
      assert.equal((await live(run.page)).tone, 'bad');
    } finally {
      await new Promise<void>((r) => other.close(() => r()));
    }
    await run.page.waitForFunction(() => /Herói, ouro e itens vêm/.test(document.getElementById('live-line')!.textContent ?? ''), undefined, { timeout: 20_000 });
    assert.equal(await send(port, TOKEN, real(20)), 200);
    await stripSays(run.page, 'Do jogo');
    assert.deepEqual(run.errors, []);
    await close(run);
    run = undefined;
  });
});

describe('arquivos de dados com problema', () => {
  const dirs: string[] = [];
  let run: Running | undefined;

  after(async () => {
    await close(run);
    for (const d of dirs) rmSync(d, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
  });

  function dirWith(files: Record<string, string>): string {
    const dir = newDataDir();
    dirs.push(dir);
    mkdirSync(dir, { recursive: true });
    for (const [name, content] of Object.entries(files)) writeFileSync(join(dir, name), content);
    return dir;
  }

  test('arquivos corrompidos: o app abre no padrão, avisa e guarda uma cópia', async () => {
    const dir = dirWith({ 'state.json': '{"hero": "lc", "runs": {', 'window.json': 'lixo' });
    run = await launch(dir);
    const v = await view(run.page);
    assert.equal(v.hero, 'lc');
    assert.deepEqual(v.bag, []);
    assert.match(v.notice ?? '', /corrompido/i);
    assert.equal(readFileSync(join(dir, 'state.json.corrupt'), 'utf8'), '{"hero": "lc", "runs": {');
    assert.deepEqual(run.errors, []);
    await close(run);
    run = undefined;
  });

  test('arquivo corrompido com cópia de segurança: recupera a última run boa', async () => {
    const good = JSON.stringify({ v: 1, hero: 'mirana', team: [], cogs: 0, runs: { mirana: { have: {}, extra: [], inv: {}, gold: 900, stage: 2 } } });
    const dir = dirWith({ 'state.json': 'quebrado', 'state.json.bak': good, 'window.json': JSON.stringify({ v: 1, tipSeen: true }) });
    run = await launch(dir);
    const v = await view(run.page);
    assert.deepEqual({ hero: v.hero, gold: v.gold, stage: v.stage }, { hero: 'mirana', gold: '900', stage: '2' });
    assert.match(v.notice ?? '', /Recuperei a última cópia boa/);
    await close(run);
    run = undefined;
  });

  test('dados adulterados ou de versão antiga não quebram a tela', async () => {
    const weird = JSON.stringify({
      hero: 'heroi-que-nao-existe',
      team: ['lc', 'lc', '<script>', 7],
      cogs: -50,
      runs: { lc: { have: { '<img src=x onerror=1>': true }, extra: ['<b>oi</b>', 5], inv: { 'Item Falso': 3, 'Boots of Speed': 99999 }, gold: 'muito', stage: 12 } },
    });
    const dir = dirWith({ 'state.json': weird, 'window.json': JSON.stringify({ v: 1, tipSeen: true, mode: 'full', opacity: 9 }) });
    run = await launch(dir);
    const v = await view(run.page);
    assert.equal(v.hero, 'lc');
    assert.equal(v.mode, 'full');
    assert.equal(v.opacity, '1');
    assert.ok(!v.bag.some((b) => b.includes('Item Falso')));
    // O que o usuário anotou aparece como texto puro, nunca como HTML.
    assert.deepEqual(await run.page.$$eval('#extra .it b', (els) => els.map((e) => e.textContent)), ['<b>oi</b>']);
    assert.equal(await run.page.$$eval('#extra b b, #extra img, #extra script, #souv img:not(.ico), #souv script', (els) => els.length), 0);
    // As únicas imagens da lista são os ícones das lembranças, da pasta do próprio app.
    const souvImgs = await run.page.$$eval('#souv img', (els) => els.map((e) => e.getAttribute('src') ?? ''));
    assert.ok(souvImgs.length > 0 && souvImgs.every((src) => /^\.\.\/assets\/items\/[a-z0-9_]+\.png$/.test(src)), souvImgs.join(', '));
    assert.deepEqual(run.errors, []);
    await close(run);
    run = undefined;
  });

  test('janela salva fora da tela (monitor desligado) volta para a tela principal', async () => {
    const dir = dirWith({
      'window.json': JSON.stringify({ v: 1, mode: 'compact', tipSeen: true, bounds: { compact: { x: 30000, y: -20000, width: 320, height: 600 } } }),
    });
    run = await launch(dir);
    const w = await windowInfo(run.app);
    const d = w.displays[0]!;
    assert.ok(
      w.bounds.x >= d.x && w.bounds.y >= d.y && w.bounds.x + w.bounds.width <= d.x + d.width && w.bounds.y + w.bounds.height <= d.y + d.height,
      JSON.stringify(w.bounds),
    );
    await trayMenu(run.app, 'Trazer a janela de volta para a tela');
    const again = (await windowInfo(run.app)).bounds;
    assert.ok(again.x >= d.x && again.x < d.x + 100, 'volta para a lateral esquerda');
    await close(run);
    run = undefined;
  });
});
