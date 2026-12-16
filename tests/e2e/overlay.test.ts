/**
 * Testes de ponta a ponta: abrem o app de verdade (com uma pasta de dados só do teste)
 * e usam a tela como o jogador usa. Rode com `npm run test:e2e`.
 *
 * Feche o Circo de Bolso instalado antes de rodar: os atalhos globais são de quem pegar primeiro.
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

const root = process.cwd();
const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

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

async function launch(dir: string): Promise<Running> {
  const app = await electron.launch({
    args: ['.'],
    cwd: root,
    env: { ...process.env, CIRCO_USER_DATA: dir, CIRCO_TEST: '1' },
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
  await page.waitForSelector('#tips li', { timeout: 20_000 });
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

  test('abre com a dica da primeira vez e os três atalhos registrados', async () => {
    const v = await view(run.page);
    assert.equal(v.help, true);
    assert.equal(v.mode, 'compact');
    const help = (await run.page.textContent('#help')) ?? '';
    assert.match(help, /Janela sem borda/);
    assert.match(help, /não mexe no Dota nem lê a memória dele/);
    const keys = await run.page.$$eval('#keys li', (els) => els.map((li) => ({ text: li.textContent ?? '', bad: Boolean(li.querySelector('.bad')) })));
    assert.equal(keys.length, 3);
    assert.deepEqual(
      keys.filter((k) => k.bad).map((k) => k.text),
      [],
      'atalho ocupado por outro programa (feche o Circo de Bolso instalado antes de testar)',
    );
    for (const combo of ['Ctrl+Shift+O', 'Ctrl+Shift+C', 'Ctrl+Shift+M']) assert.ok(keys.some((k) => k.text.includes(combo)), combo);
  });

  test('a janela é um overlay: no topo, sem pegar foco, dentro da tela e na lateral', async () => {
    const w = await windowInfo(run.app);
    assert.equal(w.visible, true);
    assert.equal(w.top, true);
    assert.equal(w.focusable, false, 'clicar no painel não tira o foco do jogo');
    assert.equal(w.focused, false);
    assert.equal(w.resizable, false, 'o redimensionamento é o do próprio app');
    assert.equal(w.title, 'Circo de bolso');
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
        'boot', 'dismissTip', 'dragEnd', 'dragMove', 'dragStart', 'hide', 'keyboard', 'onProbe', 'onSettings', 'onShowHelp', 'openSource',
        'quit', 'resizeEnd', 'resizeMove', 'resizeStart', 'saveState', 'setClickThrough', 'setKeepGameFocus', 'setMode', 'setOpacity',
        'setProbe',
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

  test('trocar de herói e de ato troca as dicas', async () => {
    const page = run.page;
    const lc = await view(page);
    assert.equal(lc.hero, 'lc');
    assert.ok(lc.tips.length >= 1 && lc.tips.length <= 4, 'no compacto aparecem no máximo quatro dicas');
    await page.click('#heroes [data-id="gyro"]');
    const gyro = await view(page);
    assert.equal(gyro.hero, 'gyro');
    assert.notDeepEqual(gyro.tips, lc.tips);
    await page.click('#stages [data-id="4"]');
    const late = await view(page);
    assert.equal(late.stage, '4');
    assert.notDeepEqual(late.tips, gyro.tips);
    await page.click('#stages [data-id="1"]');
    await page.click('#heroes [data-id="lc"]');
  });

  test('"Mais perto de concluir" mostra até três itens e o ouro destaca o que dá para fechar', async () => {
    const page = run.page;
    const cards = await page.$$eval('#near .nr', (els) => els.length);
    assert.ok(cards >= 1 && cards <= 3, `cartões: ${cards}`);
    assert.equal(await page.$$eval('#near .nr .pb', (els) => els.length), cards, 'cada item tem barra de progresso');
    assert.equal(await page.$$eval('#near .chip.can', (els) => els.length), 0, 'sem ouro, nada destacado');

    await page.fill('#gold', '500');
    const can = await page.$$eval('#near .chip.can .c', (els) => els.map((e) => Number((e.textContent ?? '').replace(/\D/g, ''))));
    assert.ok(can.length >= 1, 'com 500 de ouro alguma peça fica destacada');
    assert.ok(can.every((cost) => cost <= 500), `só peças que cabem no ouro: ${can.join(', ')}`);
    assert.equal(await page.$$eval('#near .nr.ok', (els) => els.length), 0);

    await page.fill('#gold', '99999');
    assert.ok((await page.$$eval('#near .nr.ok', (els) => els.length)) >= 1, 'com muito ouro dá para fechar um item');
    assert.match((await page.textContent('#near .nr.ok .hint')) ?? '', /Dá para fechar agora/);

    await page.fill('#gold', 'abc12x');
    assert.equal((await view(page)).gold, '12', 'o campo de ouro só aceita números');
    await page.fill('#gold', '');
  });

  test('a busca aceita nome em português ou inglês, Enter adiciona, e o que falta diminui', async () => {
    const page = run.page;
    const missing = async (): Promise<number> =>
      Number(((await page.textContent('#near .nr .num')) ?? '').split('falta')[1]?.replace(/\D/g, ''));
    const before = await missing();

    await page.fill('#q', 'botas de vel');
    assert.match((await page.textContent('#hits .hit.first')) ?? '', /Botas de Velocidade/);
    await page.press('#q', 'Enter');
    let v = await view(page);
    assert.ok(v.bag.some((b) => b.startsWith('Botas de Velocidade')), v.bag.join(' | '));
    assert.equal(await page.inputValue('#q'), '', 'o campo limpa para a próxima busca');
    assert.equal(await missing(), before - 500);

    await page.fill('#q', 'boots of speed');
    assert.match((await page.textContent('#hits .hit.first')) ?? '', /Botas de Velocidade/);
    await page.fill('#q', 'commanders warhorn');
    const hit = page.locator('#hits .hit[data-kind="souvenir"]').first();
    assert.match((await hit.textContent()) ?? '', /Commander's Warhorn/);
    await hit.click();
    assert.equal(await page.$$eval('#souv .ck[aria-pressed=true]', (els) => els.length), 1, 'a lembrança ficou marcada');

    await page.fill('#q', 'zzzz não existe');
    assert.match((await page.textContent('#hits')) ?? '', /Nada encontrado/);
    await page.press('#q', 'Escape');
    assert.equal(await page.inputValue('#q'), '');

    v = await view(page);
    assert.equal(v.bag.length, 1);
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
    await page.click('#heroes [data-id="gyro"]');
    let v = await view(page);
    assert.deepEqual(v.bag, []);
    assert.equal(v.gold, '');
    await page.fill('#gold', '2750');
    await page.click('#stages [data-id="3"]');
    await page.click('#heroes [data-id="lc"]');
    v = await view(page);
    assert.equal(v.gold, '1234');
    assert.equal(v.stage, '1');
    assert.equal(v.bag.length, 1);
    await page.click('#heroes [data-id="gyro"]');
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
    assert.ok((await page.$$eval('#items .tg', (els) => els.length)) >= 2, 'árvore de itens da build');
    assert.ok((await page.$$eval('#souv .it', (els) => els.length)) >= 4, 'lista de lembranças');

    await page.click('#b-mode');
    await page.waitForFunction(() => document.getElementById('app')!.dataset.mode === 'compact');
    assert.deepEqual((await windowInfo(run.app)).bounds, compact, 'volta para o mesmo lugar e tamanho');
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
    const boundsBefore = (await windowInfo(run.app)).bounds;
    const proc = run.proc;
    const exited = new Promise<void>((r) => proc.once('exit', () => r()));
    await run.page.click('#b-menu');
    await run.page.click('[data-act="quit"]').catch(() => {});
    await Promise.race([exited, sleep(10_000)]);
    assert.notEqual(proc.exitCode, null, 'o app encerrou');

    const saved = JSON.parse(readFileSync(join(dir, 'state.json'), 'utf8')) as {
      hero: string;
      runs: Record<string, { gold: number; stage: number; inv: Record<string, number>; have: Record<string, boolean> }>;
    };
    assert.equal(saved.hero, 'gyro');
    assert.deepEqual({ gold: saved.runs.gyro?.gold, stage: saved.runs.gyro?.stage }, { gold: 2750, stage: 3 });
    assert.equal(saved.runs.lc?.gold, 1234);
    assert.deepEqual(saved.runs.lc?.inv, { 'Boots of Speed': 1 });
    assert.deepEqual(saved.runs.lc?.have, { warhorn: true });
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
    await run.page.click('#heroes [data-id="lc"]');
    assert.equal((await view(run.page)).bag.length, 1);
    assert.deepEqual(run.errors, [], 'sem erros na página');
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
          tips: document.querySelectorAll('#tips li').length,
        };
      });
      assert.equal(after.hero, 'gyro');
      assert.ok(after.tips >= 1);
    } finally {
      server.close();
      await close(run);
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('gravar o que o jogo envia (sonda, desligada por padrão)', () => {
  const TOKEN = 'chave-do-teste-de-ponta-a-ponta';
  const dirs: string[] = [];
  let run: Running | undefined;

  after(async () => {
    await close(run);
    for (const d of dirs) rmSync(d, { recursive: true, force: true });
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
  async function gamePost(port: number, token: string): Promise<number | 'fechada'> {
    const body = {
      provider: { name: 'Dota 2', appid: 570 },
      map: { name: 'midway', game_state: 'DOTA_GAMERULES_STATE_GAME_IN_PROGRESS', clock_time: 30 },
      player: { steamid: '76561190000000001', accountid: '777001', name: 'Jogador Secreto', gold: 800 },
      hero: { name: 'npc_dota_hero_gyrocopter', level: 2 },
      items: { slot0: { name: 'item_boots' } },
      auth: { token },
    };
    try {
      const res = await fetch(`http://127.0.0.1:${port}/`, { method: 'POST', body: JSON.stringify(body) });
      return res.status;
    } catch {
      return 'fechada';
    }
  }

  function probe(page: Page) {
    return page.evaluate(() => {
      const strip = document.getElementById('probe')!;
      return {
        on: document.getElementById('mi-probe')!.getAttribute('aria-checked'),
        strip: strip.hidden ? '' : (strip.textContent ?? ''),
        tone: strip.classList.contains('bad') ? 'bad' : strip.classList.contains('live') ? 'live' : '',
        line: document.getElementById('probe-line')!.textContent ?? '',
      };
    });
  }

  async function toggleProbe(page: Page): Promise<void> {
    if (await page.evaluate(() => document.getElementById('menu')!.hidden)) await page.click('#b-menu');
    await page.click('[data-act="probe"]');
    await page.click('#b-menu');
  }

  const stripSays = (page: Page, pattern: string): Promise<unknown> =>
    page.waitForFunction((re) => new RegExp(re).test(document.getElementById('probe')!.hidden ? '' : (document.getElementById('probe')!.textContent ?? '')), pattern);

  const files = (dir: string): string[] =>
    existsSync(dir) ? readdirSync(dir).flatMap((s) => readdirSync(join(dir, s)).map((f) => join(dir, s, f))) : [];

  test('sem a integração instalada: nada escuta, e ligar a opção só mostra o aviso', async () => {
    const dir = dirWith({ 'window.json': { v: 1, tipSeen: true } });
    run = await launch(dir);
    assert.deepEqual(await probe(run.page), {
      on: 'false',
      strip: '',
      tone: '',
      line: 'Guarda neste PC o que o Dota informa durante a partida. Serve para preparar o preenchimento automático.',
    });

    await toggleProbe(run.page);
    await stripSays(run.page, 'não está instalada');
    const on = await probe(run.page);
    assert.equal(on.on, 'true');
    assert.equal(on.tone, 'bad');
    assert.equal(existsSync(join(dir, 'gsi.json')), false, 'o app não cria o arquivo da integração');
    assert.equal(existsSync(join(dir, 'sonda')), false);

    await toggleProbe(run.page);
    await run.page.waitForFunction(() => document.getElementById('probe')!.hidden);
    assert.equal((await probe(run.page)).on, 'false');
    assert.deepEqual(run.errors, []);
    await close(run);
    run = undefined;
  });

  test('ligada: recebe o pacote, mostra a contagem e guarda sem chave nem nome; desligada, a porta fecha', async () => {
    const port = await freePort();
    const dir = dirWith({ 'window.json': { v: 1, tipSeen: true }, 'gsi.json': { v: 1, port, token: TOKEN } });
    run = await launch(dir);
    assert.equal(await gamePost(port, TOKEN), 'fechada', 'com a opção desligada o app não escuta');

    await toggleProbe(run.page);
    await stripSays(run.page, 'Esperando o Dota');
    assert.equal(await gamePost(port, 'chave-errada-0123456789'), 401);
    await stripSays(run.page, 'chave errada');
    assert.deepEqual(files(join(dir, 'sonda')).filter((f) => f.includes('retrato')), []);

    assert.equal(await gamePost(port, TOKEN), 200);
    await stripSays(run.page, 'Gravando o que o Dota envia: 1 pacote\\.');
    const live = await probe(run.page);
    assert.equal(live.tone, 'live');
    assert.equal(live.line, 'Recebendo do Dota: 1 pacote, 1 retrato guardado.');
    assert.equal(await gamePost(port, TOKEN), 200);
    await stripSays(run.page, '2 pacotes');

    const shots = files(join(dir, 'sonda')).filter((f) => f.includes('retrato'));
    assert.equal(shots.length, 1, 'o segundo pacote era igual: não repete o retrato');
    const text = readFileSync(shots[0]!, 'utf8');
    assert.match(text, /npc_dota_hero_gyrocopter/);
    assert.match(text, /item_boots/);
    assert.doesNotMatch(text, new RegExp(`${TOKEN}|76561190000000001|777001|Jogador Secreto`));

    // O painel segue funcionando enquanto grava.
    await run.page.click('#heroes [data-id="gyro"]');
    assert.equal((await view(run.page)).hero, 'gyro');

    await toggleProbe(run.page);
    await run.page.waitForFunction(() => document.getElementById('probe')!.hidden);
    assert.equal(await gamePost(port, TOKEN), 'fechada');
    const resumo = files(join(dir, 'sonda')).find((f) => f.endsWith('resumo.json'));
    assert.ok(resumo, 'ao desligar, grava o resumo');
    const summary = JSON.parse(readFileSync(resumo, 'utf8')) as { pacotes_aceitos: number; recusados_por_motivo: Record<string, number> };
    assert.equal(summary.pacotes_aceitos, 2);
    assert.deepEqual(summary.recusados_por_motivo, { token: 1 });
    assert.deepEqual(run.errors, []);
    assert.equal(existsSync(join(dir, 'error.log')), false);
    await close(run);
    run = undefined;
  });

  test('continua ligada ao reabrir o app, e fechar o app fecha a porta', async () => {
    const port = await freePort();
    const dir = dirWith({ 'window.json': { v: 1, tipSeen: true, gsiProbe: true }, 'gsi.json': { v: 1, port, token: TOKEN } });
    run = await launch(dir);
    await stripSays(run.page, 'Esperando o Dota');
    assert.equal((await probe(run.page)).on, 'true');
    assert.equal(await gamePost(port, TOKEN), 200);
    await stripSays(run.page, '1 pacote');

    const proc = run.proc;
    const exited = new Promise<void>((r) => proc.once('exit', () => r()));
    await run.page.click('#b-menu');
    await run.page.click('[data-act="quit"]').catch(() => {});
    await Promise.race([exited, sleep(10_000)]);
    assert.notEqual(proc.exitCode, null, 'o app encerrou');
    run = undefined;
    assert.equal(await gamePost(port, TOKEN), 'fechada');
    assert.ok(files(join(dir, 'sonda')).some((f) => f.endsWith('campos.json')), 'ao sair, grava o mapa de campos');
    const saved = JSON.parse(readFileSync(join(dir, 'window.json'), 'utf8')) as { gsiProbe: boolean };
    assert.equal(saved.gsiProbe, true);
  });

  test('porta em uso por outro programa: avisa, e volta sozinho quando a porta libera', async () => {
    const other = createServer((_req, res) => res.end('outro programa'));
    await new Promise<void>((r) => other.listen(0, '127.0.0.1', r));
    const { port } = other.address() as AddressInfo;
    const dir = dirWith({ 'window.json': { v: 1, tipSeen: true, gsiProbe: true }, 'gsi.json': { v: 1, port, token: TOKEN } });
    try {
      run = await launch(dir);
      await stripSays(run.page, 'Outro programa está usando a mesma porta');
      assert.equal((await probe(run.page)).tone, 'bad');
    } finally {
      await new Promise<void>((r) => other.close(() => r()));
    }
    await stripSays(run.page, 'Esperando o Dota');
    assert.equal(await gamePost(port, TOKEN), 200);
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
    for (const d of dirs) rmSync(d, { recursive: true, force: true });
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
    assert.equal(await run.page.$$eval('#extra b b, #extra img, #extra script, #souv img, #souv script', (els) => els.length), 0);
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
