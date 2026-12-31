/**
 * Processo principal: cria a janela de overlay, os atalhos globais e o ícone da bandeja.
 *
 * Regra de segurança do projeto: este app é só uma janela por cima. Ele não lê
 * memória, não injeta nada, não abre nem inspeciona o processo do jogo e não toca
 * em arquivos do jogo. Não usa módulos nativos e, fora as três exceções abaixo, não se conecta a nada, não olha
 * a tela e não roda outro programa.
 *
 * Exceção de escuta: no PC onde a integração com o Dota foi instalada (existe o
 * gsi.json), o app escuta em 127.0.0.1 (só este PC) o que o próprio Dota envia pelo canal
 * oficial de integração, para preencher herói, ouro e itens. Desliga pela opção
 * "Preencher sozinho". Nunca liga para fora. Ver gsi.ts.
 *
 * Exceção de tela (aprovada pelo Costa em 29/12/2026): com a opção "Olhar a loja" ligada (vem ligada), o app
 * tira uma foto da tela quando o jogador pede, para reconhecer os itens da loja do mercador. A foto é lida na
 * memória e jogada fora: não vira arquivo, não vai para a página e não sai do PC. Ver shop-eye.ts.
 *
 * Exceção de versão nova (aprovada pelo Costa em 29/12/2026): com "Procurar versão nova sozinho" ligado (vem
 * ligado), o app pergunta ao GitHub do projeto, ao abrir e uma vez por dia, qual é a versão mais nova. Quando o
 * jogador aperta "Atualizar agora", baixa o instalador de lá, confere a assinatura do projeto e roda só esse
 * instalador. Não envia nada, e cada pedido fica num registro na pasta de dados. Ver updater.ts.
 */
import {
  app,
  BrowserWindow,
  globalShortcut,
  ipcMain,
  Menu,
  nativeImage,
  screen,
  session,
  shell,
  Tray,
} from 'electron';
import type { IpcMainEvent, IpcMainInvokeEvent } from 'electron';
import { appendFileSync, existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { DATA } from '../shared/data';
import { guessAct, readGame } from '../shared/game';
import { isLangChoice, nameLang, pickLang, type Lang, type LangChoice, type NameLang } from '../shared/i18n';
import { IPC } from '../shared/ipc';
import { sanitizeState } from '../shared/state';
import { uiText, type UiText } from '../shared/ui-text';
import { isDay, laterHolds, localDay, updateDue, versionStanding } from '../shared/update';
import type {
  AppState,
  BootInfo,
  GameInfo,
  Mode,
  ProbeState,
  ProbeStatus,
  ResizeEdge,
  ShopNews,
  ShortcutStatus,
  UiSettings,
  UpdateStatus,
  UpdateStep,
} from '../shared/types';
import type { AbilityArt, IconBitmap } from '../shared/shop-vision';
import { chooseDataDir } from './data-dir';
import { GsiReceiver, loadGsiConfig } from './gsi';
import { JsonFile, loadJson, type LoadSource } from './json-store';
import { RouteLog } from './routes';
import { loadIcons, lookAtShop } from './shop-eye';
import { Updater } from './updater';
import {
  clampOpacity,
  fitBounds,
  resizeRect,
  sanitizeSettings,
  type Rect,
  type Settings,
} from './settings';

const APP_ID = 'com.costaneto.circodebolso';
const TITLE = 'Pocket Circus';

// Pasta de dados: %APPDATA%\Pocket Circus, ou a do nome antigo para quem já usava.
// A alternativa (CIRCO_USER_DATA) é usada só pelos testes automáticos.
const dataOverride = process.env.CIRCO_USER_DATA;
app.setPath('userData', dataOverride ? resolve(dataOverride) : chooseDataDir(app.getPath('appData'), existsSync));

// A tela é leve: sem aceleração por GPU o painel não disputa placa de vídeo com o jogo.
app.disableHardwareAcceleration();

// O Chromium tenta adivinhar quando uma janela está encoberta por outra para parar de
// atendê-la. Com uma janela transparente, sempre no topo e que some e volta por atalho,
// esse palpite às vezes erra: o painel aparece na tela mas ignora o clique seguinte
// (medido: 5 em 20 vezes; com isto desligado, 0 em 20). Um overlay nunca fica encoberto.
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion');

const indexPath = join(__dirname, 'renderer', 'index.html');
const pageUrl = pathToFileURL(indexPath).href.toLowerCase();

let win: BrowserWindow | undefined;
let tray: Tray | undefined;
let settings: Settings;
let state: AppState;
let stateSource: LoadSource = 'ok';
let stateFile: JsonFile<AppState>;
let settingsFile: JsonFile<Settings>;
let shortcuts: { id: keyof UiText['shortcuts']; accelerator: string; ok: boolean }[] = [];
let systemLocales: string[] | undefined;
let clickThrough = false;
let keyboardHeld = false;
let quitting = false;
let reloads = 0;
let gesture: { kind: 'drag' | 'resize'; edge: ResizeEdge; cursor: { x: number; y: number }; bounds: Rect } | undefined;
let probe: GsiReceiver | undefined;
let probeState: ProbeState = 'off';
let probeStarting = false;
let probeSent = '';
let probeTick: ReturnType<typeof setInterval> | undefined;
let probePush: ReturnType<typeof setTimeout> | undefined;
let routes: RouteLog | undefined;
let gameLatest: GameInfo | undefined;
let gameSent = '';
let gamePush: ReturnType<typeof setTimeout> | undefined;
/** "Olhar a loja": o atalho só existe com a opção ligada; uma foto de cada vez. */
const SHOP_KEY = 'Control+Shift+L';
let shopKeyOk = false;
let shopLooking = false;
let shopIcons: IconBitmap[] | undefined;
/** Os desenhos das habilidades de todos os heróis (assets/abilities) e, separados, os do herói do painel. */
let abilityIcons: IconBitmap[] | undefined;
let heroAbilities: { hero: string; icons: IconBitmap[] } | undefined;
/** Versão nova pelo app (updater.ts): o que o GitHub respondeu e em que pé está o "Atualizar agora". */
let updater: Updater | undefined;
let updateLatest: string | undefined;
/** O dia em que o GitHub respondeu a esta abertura do app (só na memória: resposta antiga não vale). */
let updateAnsweredOn: string | undefined;
let updateStep: UpdateStep = 'idle';
let updatePercent = 0;
let updateAsking = false;
let updateTimer: ReturnType<typeof setTimeout> | undefined;
let trayDot = false;

/** Depois de abrir, o app espera isto para perguntar ao GitHub se saiu versão nova. */
const UPDATE_OPEN_MS = 12_000;
/** Na primeira abertura, espera mais: dá tempo de ler o cartão que explica a opção e de desligar. */
const UPDATE_INTRO_MS = 120_000;
/** Com o app aberto, pergunta de novo uma vez por dia. */
const UPDATE_AGAIN_MS = 24 * 60 * 60_000;

/** Sem pacote por este tempo, o painel volta a dizer que está esperando o Dota. */
const PROBE_QUIET_MS = 45_000;

function logError(where: string, err: unknown): void {
  try {
    const dir = app.getPath('userData');
    mkdirSync(dir, { recursive: true });
    const file = join(dir, 'error.log');
    const line = `${new Date().toISOString()} ${where}: ${err instanceof Error ? (err.stack ?? err.message) : String(err)}\n`;
    let size = 0;
    try {
      size = statSync(file).size;
    } catch {
      /* ainda não existe */
    }
    if (size > 512 * 1024) writeFileSync(file, line);
    else appendFileSync(file, line);
  } catch {
    /* sem onde registrar: segue */
  }
}

process.on('uncaughtException', (err) => logError('uncaughtException', err));
process.on('unhandledRejection', (err) => logError('unhandledRejection', err));

function displayRects(kind: 'bounds' | 'workArea'): Rect[] {
  const primary = screen.getPrimaryDisplay();
  const others = screen.getAllDisplays().filter((d) => d.id !== primary.id);
  return [primary, ...others].map((d) => d[kind]);
}

/**
 * Página de doações do projeto, na língua da tela. Endereços fixos: o app não abre nenhum outro além das
 * fontes dos dados, da página de versões e do Guia em Partida do midwaymadness.org (tests/unit/safety.test.ts
 * confere).
 */
const DONATE_URL: Record<Lang, string> = {
  'pt-BR': 'https://costaneto222.github.io/pocket-circus/pt-br/#donate',
  en: 'https://costaneto222.github.io/pocket-circus/#donate',
  es: 'https://costaneto222.github.io/pocket-circus/es/#donate',
  ru: 'https://costaneto222.github.io/pocket-circus/ru/#donate',
};

/**
 * Página com a versão mais nova do app (o aviso "pode haver versão nova" e o item da bandeja abrem esta, no
 * navegador). Endereço fixo (tests/unit/safety.test.ts confere). Quem pergunta ao GitHub pela versão mais nova,
 * sem navegador, é o updater.ts, com os endereços dele.
 */
const RELEASES_URL = 'https://github.com/costaneto222/pocket-circus/releases/latest';

/**
 * Guia em Partida (Run Advisor) do midwaymadness.org, na língua da tela (pedido do Costa em 28/12/2026): o botão
 * "Build" só abre a página no navegador, e a janela flutuante é a do próprio site. Endereço fixo, sem herói nem
 * lembrança: o site ainda não lê nada disso do endereço (respondeu que vai avaliar). O site aceita o link que
 * abre no navegador e não aceita ser embutido em outro app.
 */
const ADVISOR_URL: Record<Lang, string> = {
  en: 'https://midwaymadness.org/run-advisor',
  'pt-BR': 'https://midwaymadness.org/pt/run-advisor',
  es: 'https://midwaymadness.org/es/run-advisor',
  ru: 'https://midwaymadness.org/ru/run-advisor',
};

/** Dia em que este app foi montado (scripts/build.mjs). */
declare const __BUILT_ON__: string;
const BUILT_ON = typeof __BUILT_ON__ === 'string' ? __BUILT_ON__ : '';
/** Montagem oficial: feita pelo GitHub a partir da etiqueta da versão (scripts/build.mjs). */
declare const __OFFICIAL__: boolean;
const OFFICIAL = typeof __OFFICIAL__ === 'boolean' && __OFFICIAL__;

/** Hoje, no relógio do PC. Só os testes automáticos fingem outro dia (CIRCO_TEST_TODAY). */
function today(): string {
  const fake = process.env.CIRCO_TEST === '1' ? process.env.CIRCO_TEST_TODAY : undefined;
  return isDay(fake) ? fake : localDay(new Date());
}

function openReleases(): void {
  void shell.openExternal(RELEASES_URL);
}

/** Idioma da tela e variante dos nomes do jogo: a escolha do menu ou, no automático, as línguas do Windows. */
function language(): { ui: Lang; names: NameLang } {
  if (!systemLocales) {
    const list = app.getPreferredSystemLanguages();
    systemLocales = list.length > 0 ? list : [app.getLocale()];
  }
  const ui = settings.lang === 'auto' ? pickLang(systemLocales) : settings.lang;
  return { ui, names: nameLang(ui, systemLocales) };
}

function text(): UiText {
  return uiText(language().ui);
}

function shopKey(): { accelerator: string; ok: boolean } {
  return { accelerator: SHOP_KEY.replace('Control', 'Ctrl'), ok: shopKeyOk };
}

function shortcutStatus(): ShortcutStatus[] {
  const labels = text().shortcuts;
  const list = shortcuts.map((s) => ({ accelerator: s.accelerator, label: labels[s.id], ok: s.ok }));
  // O atalho de "Olhar a loja" só existe (e só aparece na ajuda) com a opção ligada.
  if (settings.shopEye) list.push({ ...shopKey(), label: labels.shop });
  return list;
}

function uiSettings(): UiSettings {
  const lang = language();
  return {
    mode: settings.mode,
    opacity: settings.opacity,
    clickThrough,
    keepGameFocus: settings.keepGameFocus,
    tipSeen: settings.tipSeen,
    lang: settings.lang,
    uiLang: lang.ui,
    nameLang: lang.names,
    shortcuts: shortcutStatus(),
    update: {
      builtOn: BUILT_ON,
      // Sem resposta recente do GitHub (opção desligada, ou PC sem internet), vale o palpite pela idade.
      due: !updateLatest && updateDue(BUILT_ON, today(), settings.updateLaterOn, settings.updateCheck ? settings.updateCheckedOn : undefined),
    },
    shopEye: settings.shopEye,
    shopKey: shopKey(),
  };
}

function pushSettings(): void {
  if (win && !win.isDestroyed()) win.webContents.send(IPC.settings, uiSettings());
  refreshTray();
}

function saveSettings(): void {
  settingsFile.save(settings);
}

/** Mantém a janela acima de tudo, sem pegar o foco. */
function assertTop(): void {
  if (!win || win.isDestroyed()) return;
  win.setAlwaysOnTop(true, 'screen-saver');
  win.moveTop();
}

function showWindow(): void {
  if (!win || win.isDestroyed()) return;
  if (!win.isVisible()) win.showInactive();
  assertTop();
  refreshTray();
}

function hideWindow(): void {
  if (!win || win.isDestroyed()) return;
  win.hide();
  refreshTray();
}

function toggleVisible(): void {
  if (win?.isVisible()) hideWindow();
  else showWindow();
}

function rememberBounds(): void {
  if (!win || win.isDestroyed()) return;
  settings.bounds[settings.mode] = win.getBounds();
  saveSettings();
}

/** Ajusta a janela para caber num monitor que existe e guarda a posição. */
function settleBounds(): void {
  if (!win || win.isDestroyed()) return;
  const now = win.getBounds();
  const fit = fitBounds(now, settings.mode, displayRects('bounds'));
  if (fit.x !== now.x || fit.y !== now.y || fit.width !== now.width || fit.height !== now.height) {
    win.setBounds(fit);
  }
  settings.bounds[settings.mode] = fit;
  saveSettings();
}

function boundsFor(mode: Mode): Rect {
  const saved = settings.bounds[mode];
  return saved ? fitBounds(saved, mode, displayRects('bounds')) : fitBounds(undefined, mode, displayRects('workArea'));
}

function setMode(mode: Mode): void {
  if (!win || win.isDestroyed() || mode === settings.mode) return;
  settings.bounds[settings.mode] = win.getBounds();
  settings.mode = mode;
  win.setBounds(boundsFor(mode));
  saveSettings();
  pushSettings();
  showWindow();
}

function toggleMode(): void {
  setMode(settings.mode === 'compact' ? 'full' : 'compact');
}

function setClickThrough(on: boolean): void {
  if (!win || win.isDestroyed()) return;
  clickThrough = on;
  if (on) releaseKeyboard();
  win.setIgnoreMouseEvents(on);
  pushSettings();
  showWindow();
}

/**
 * Troca o "pode virar janela ativa" sem mexer em quem está com o foco.
 * O Electron, ao trocar essa opção com a janela à vista, tenta ativar a próxima
 * janela da pilha (que pode ser qualquer uma). Com a janela escondida ele não faz nada.
 */
function setFocusableQuiet(focusable: boolean): void {
  if (!win || win.isDestroyed()) return;
  const visible = win.isVisible();
  if (visible) win.hide();
  win.setFocusable(focusable);
  win.setSkipTaskbar(true);
  if (visible) {
    win.showInactive();
    assertTop();
  }
}

/** A janela vira a ativa para receber o teclado (só ao digitar num campo). */
function acquireKeyboard(): void {
  if (!win || win.isDestroyed() || !settings.keepGameFocus || clickThrough) return;
  if (!keyboardHeld) {
    keyboardHeld = true;
    win.setFocusable(true);
    win.setSkipTaskbar(true);
  }
  if (!win.isFocused()) win.focus();
  assertTop();
}

/**
 * Volta a não pegar foco em cliques. Se o painel ainda é a janela ativa (Enter, Esc
 * ou clique num botão), devolve o foco à janela que estava ativa antes dele.
 *
 * Para isso o painel sai por um instante do "sempre no topo": assim a janela logo
 * abaixo dele na pilha é a que estava em uso (o jogo), e é ela que o Windows ativa.
 * O app nunca procura nem toca a janela do jogo: só abre mão do próprio foco.
 */
function releaseKeyboard(): void {
  if (!keyboardHeld || !win || win.isDestroyed()) return;
  keyboardHeld = false;
  if (win.isVisible() && win.isFocused()) {
    win.setAlwaysOnTop(false);
    win.blur();
  }
  setFocusableQuiet(false);
}

function setKeepGameFocus(on: boolean): void {
  if (on === settings.keepGameFocus) return;
  settings.keepGameFocus = on;
  keyboardHeld = false;
  setFocusableQuiet(!on);
  saveSettings();
  pushSettings();
}

/** Troca o idioma na hora: a tela se refaz e o menu da bandeja também (pushSettings). */
function setLang(choice: LangChoice): void {
  if (choice === settings.lang) return;
  settings.lang = choice;
  saveSettings();
  pushSettings();
}

/* ---- o que o jogo envia: preenchimento (ligado) e gravação em arquivo (desligada) ---- */

/** A escuta roda se o preenchimento ou a gravação estiver ligado. */
function wantReceiver(): boolean {
  return settings.gsiLive || settings.gsiProbe;
}

function probeStatus(): ProbeStatus {
  const c = probe?.counters;
  return {
    live: settings.gsiLive,
    on: settings.gsiProbe,
    state: probeState,
    packets: c?.packets ?? 0,
    saved: c?.saved ?? 0,
    refused: probe?.refused ?? 0,
    full: c?.full ?? false,
  };
}

/** Avisa a tela, só quando algo mudou. */
function pushProbe(): void {
  if (probe?.listening) {
    const last = probe.counters.lastAt;
    probeState = last !== null && Date.now() - last < PROBE_QUIET_MS ? 'receiving' : 'waiting';
  }
  const status = probeStatus();
  const text = JSON.stringify(status);
  if (text === probeSent) return;
  probeSent = text;
  if (win && !win.isDestroyed()) win.webContents.send(IPC.probe, status);
}

/** No máximo um aviso por segundo para a tela, por mais pacotes que cheguem. */
function pushProbeSoon(): void {
  probePush ??= setTimeout(() => {
    probePush = undefined;
    pushProbe();
  }, 1000);
}

/** Manda à tela o último pacote traduzido, se mudou algo. */
function pushGame(): void {
  gamePush = undefined;
  if (!gameLatest || !settings.gsiLive) return;
  const text = JSON.stringify(gameLatest);
  if (text === gameSent) return;
  gameSent = text;
  if (win && !win.isDestroyed()) win.webContents.send(IPC.game, gameLatest);
}

/** O primeiro pacote aparece na hora; os seguintes, no máximo três por segundo. */
function onProbePacket(payload: Record<string, unknown>): void {
  if (probeState !== 'receiving') pushProbe();
  else pushProbeSoon();
  const info = readGame(payload, DATA.gameNames);
  gameLatest = info;
  if (settings.gsiLive) {
    const run = state.runs[state.hero];
    routes?.add(info, guessAct(info.x, info.y, DATA.acts), run?.stage ?? 1, Boolean(run?.stageSeen));
    if (!gameSent) pushGame();
    else gamePush ??= setTimeout(pushGame, 330);
  }
}

async function startProbe(): Promise<void> {
  if (probe || probeStarting || !wantReceiver()) return;
  const dir = app.getPath('userData');
  // A porta e o token ficam num arquivo que o app só lê. Sem ele, não há o que escutar.
  const config = loadGsiConfig(join(dir, 'gsi.json'));
  if (!config) {
    probeState = 'missing';
    pushProbe();
    return;
  }
  const receiver = new GsiReceiver({
    config,
    dir: join(dir, 'sonda'),
    record: settings.gsiProbe,
    onPacket: onProbePacket,
    onRefused: pushProbeSoon,
    onError: logError,
  });
  probeStarting = true;
  const result = await receiver.start();
  probeStarting = false;
  if (!wantReceiver()) {
    // Desligaram enquanto ligava.
    void receiver.stop();
    return;
  }
  if (result === 'listening') {
    probe = receiver;
    // A gravação pode ter mudado enquanto a escuta ligava.
    receiver.setRecording(settings.gsiProbe);
    probeState = 'waiting';
  } else probeState = result;
  pushProbe();
}

function stopProbe(): void {
  const receiver = probe;
  probe = undefined;
  probeState = 'off';
  if (probeTick) clearInterval(probeTick);
  if (probePush) clearTimeout(probePush);
  if (gamePush) clearTimeout(gamePush);
  probeTick = undefined;
  probePush = undefined;
  gamePush = undefined;
  gameLatest = undefined;
  gameSent = '';
  void receiver?.stop();
  pushProbe();
}

/** Liga a escuta e um relógio lento que tenta de novo se a porta estava ocupada. */
function runProbe(): void {
  void startProbe();
  probeTick ??= setInterval(() => {
    if (!probe) void startProbe();
    else pushProbe();
  }, 5000);
}

/** Liga ou desliga a escuta conforme as duas opções. */
function syncReceiver(): void {
  if (!wantReceiver()) stopProbe();
  else {
    probe?.setRecording(settings.gsiProbe);
    runProbe();
    pushProbe();
  }
}

function setProbe(on: boolean): void {
  if (on === settings.gsiProbe) return;
  settings.gsiProbe = on;
  saveSettings();
  syncReceiver();
}

function setLive(on: boolean): void {
  if (on === settings.gsiLive) return;
  settings.gsiLive = on;
  saveSettings();
  gameSent = '';
  syncReceiver();
  // Ao ligar de novo, a tela recebe o último pacote na hora.
  if (on) pushGame();
}

/* ---- "Olhar a loja": uma foto da tela a pedido (a opção vem ligada; o app nunca olha sozinho) ---- */

function pushShop(news: ShopNews): void {
  if (win && !win.isDestroyed()) win.webContents.send(IPC.shop, news);
}

/**
 * Uma foto da tela onde o painel está, lida e jogada fora (shop-eye.ts). Só com a opção ligada, só a pedido do
 * jogador (atalho ou botão) e uma de cada vez. Para a página vão só nomes de itens, os preços escritos ao lado
 * deles, quais levam o selo de desconto, os aprimoramentos à venda (habilidade, raridade, maldição e preço) e o
 * número da próxima fase.
 */
async function lookShop(): Promise<void> {
  if (!settings.shopEye || shopLooking || !win || win.isDestroyed()) return;
  shopLooking = true;
  try {
    const visible = win.isVisible();
    const bounds = win.getBounds();
    const display = screen.getDisplayMatching(bounds);
    const area = display.bounds;
    if (visible) pushShop({ state: 'looking' });
    shopIcons ??= loadIcons(join(__dirname, 'assets', 'items'), shopIconFiles());
    const look = await lookAtShop(
      {
        id: String(display.id),
        width: Math.round(area.width * display.scaleFactor),
        height: Math.round(area.height * display.scaleFactor),
      },
      shopIcons,
      // O painel mostra os mesmos desenhos: a parte da tela que ele cobre fica de fora da busca.
      visible
        ? {
            x: (bounds.x - area.x) / area.width,
            y: (bounds.y - area.y) / area.height,
            width: bounds.width / area.width,
            height: bounds.height / area.height,
          }
        : undefined,
      shopAbilities(),
    );
    // O painel estava escondido: aparece agora, com a resposta (e sem ter entrado na foto).
    showWindow();
    pushShop(look);
  } catch (err) {
    logError('olhar a loja', err);
    pushShop({ state: 'error' });
  } finally {
    shopLooking = false;
  }
}

function shopIconFiles(): Record<string, string> {
  return {
    ...Object.fromEntries(Object.entries(DATA.shop.items).map(([name, item]) => [name, item.icon])),
    ...DATA.icons.items,
  };
}

/**
 * Os desenhos das habilidades que recebem aprimoramento: as do herói do painel (a leitura só responde com uma
 * delas) e as de todos os heróis (para não chamar de habilidade do herói um desenho parecido de outro).
 */
function shopAbilities(): AbilityArt {
  abilityIcons ??= loadIcons(join(__dirname, 'assets', 'abilities'), Object.fromEntries(Object.keys(DATA.augments.abilities).map((name) => [name, name])));
  if (heroAbilities?.hero !== state.hero) {
    const own = new Set(DATA.augments.heroes[state.hero] ?? []);
    heroAbilities = { hero: state.hero, icons: abilityIcons.filter((icon) => own.has(icon.name)) };
  }
  return { hero: heroAbilities.icons, all: abilityIcons };
}

/** Com a opção ligada, deixa os desenhos dos itens e das habilidades prontos para a primeira olhada sair depressa. */
function warmShop(): void {
  if (!settings.shopEye) return;
  setTimeout(() => {
    try {
      if (!settings.shopEye) return;
      shopIcons ??= loadIcons(join(__dirname, 'assets', 'items'), shopIconFiles());
      shopAbilities();
    } catch (err) {
      logError('desenhos da loja', err);
    }
  }, 1500);
}

/** O atalho de "Olhar a loja" existe só enquanto a opção está ligada. */
function syncShopKey(): void {
  if (!settings.shopEye) {
    if (shopKeyOk) globalShortcut.unregister(SHOP_KEY);
    shopKeyOk = false;
    return;
  }
  if (shopKeyOk) return;
  try {
    shopKeyOk = globalShortcut.register(SHOP_KEY, () => void lookShop());
  } catch (err) {
    logError(`atalho ${SHOP_KEY}`, err);
  }
}

function setShopEye(on: boolean): void {
  if (on === settings.shopEye) return;
  settings.shopEye = on;
  saveSettings();
  syncShopKey();
  // Desligado, os desenhos saem da memória.
  if (!on) {
    shopIcons = undefined;
    abilityIcons = undefined;
    heroAbilities = undefined;
  } else warmShop();
  pushSettings();
}

function recenter(): void {
  if (!win || win.isDestroyed()) return;
  delete settings.bounds[settings.mode];
  win.setBounds(boundsFor(settings.mode));
  rememberBounds();
  showWindow();
}

function showHelp(): void {
  showWindow();
  win?.webContents.send(IPC.help);
}

function quit(): void {
  quitting = true;
  app.quit();
}

/** O ícone da bandeja. Com versão nova esperando, leva um ponto dourado. */
function trayIcon(dot: boolean): Electron.NativeImage {
  return nativeImage.createFromPath(join(__dirname, 'assets', dot ? 'tray-update.png' : 'tray.png'));
}

/* ------------------------------------------------------------------ versão nova pelo app */

function updateStatus(): UpdateStatus {
  return {
    latest: updateLatest,
    step: updateStep,
    percent: updatePercent,
    later: laterHolds(today(), settings.updateLaterOn),
    standing: versionStanding(updateLatest, updateAnsweredOn, today()),
    checkedOn: updateAnsweredOn,
    auto: settings.updateCheck,
  };
}

function pushUpdate(): void {
  if (win && !win.isDestroyed()) win.webContents.send(IPC.update, updateStatus());
  refreshTray();
}

/**
 * A versão instalada numa linha curta, para o menu da bandeja: "Versão 0.17.0 · é a mais nova". Montagem que não
 * é a oficial do GitHub se declara "de teste".
 */
function versionLine(): string {
  const t = text().ver;
  const mine = OFFICIAL ? t.short(app.getVersion()) : t.shortTest(app.getVersion());
  const standing = versionStanding(updateLatest, updateAnsweredOn, today());
  if (standing === 'behind') return `${mine} · ${t.hasNewer(updateLatest ?? '')}`;
  return standing === 'latest' ? `${mine} · ${t.isLatest}` : mine;
}

/** O que aparece ao parar o mouse no ícone da bandeja: o nome, a versão instalada e o que se sabe dela. */
function trayTip(): string {
  const mine = `${TITLE} ${app.getVersion()}${OFFICIAL ? '' : ` (${text().ver.test})`}`;
  if (updateLatest) return `${mine}: ${text().tray.available(updateLatest)}`;
  return versionStanding(updateLatest, updateAnsweredOn, today()) === 'latest' ? `${mine}: ${text().ver.isLatest}` : mine;
}

/** O que o topo do menu da bandeja diz sobre a versão nova (nada, se não há). */
function updateMenu(): Electron.MenuItemConstructorOptions[] {
  const t = text().tray;
  const latest = updateLatest ?? '';
  if (updateStep === 'downloading') return [{ label: t.downloading(latest, updatePercent), enabled: false }, { type: 'separator' }];
  if (updateStep === 'installing') return [{ label: t.installing(latest), enabled: false }, { type: 'separator' }];
  if (!updateLatest) return [];
  return [
    { label: t.available(latest), enabled: false },
    { label: t.updateNow, click: () => void installUpdate() },
    { type: 'separator' },
  ];
}

/**
 * Pergunta ao GitHub do projeto qual é a versão mais nova. Só com "Procurar versão nova sozinho" ligado.
 * Não baixa nada: se houver versão nova, o ícone da bandeja ganha o ponto e o painel oferece atualizar.
 */
async function checkUpdate(): Promise<void> {
  if (!updater || !settings.updateCheck || updateAsking || updateStep === 'downloading' || updateStep === 'installing') return;
  updateAsking = true;
  try {
    const found = await updater.check();
    // Desligaram a opção enquanto a resposta vinha: ela não é usada.
    if (!settings.updateCheck) return;
    if (found.state !== 'unknown') {
      settings.updateCheckedOn = today();
      updateAnsweredOn = settings.updateCheckedOn;
      saveSettings();
      updateLatest = found.state === 'newer' ? found.version : undefined;
      if (!updateLatest && updateStep === 'failed') updateStep = 'idle';
    }
  } catch (err) {
    logError('versão nova', err);
  } finally {
    updateAsking = false;
  }
  pushSettings();
  pushUpdate();
}

/** Marca a próxima pergunta ao GitHub. Com a opção desligada, não marca nenhuma. */
function scheduleUpdateCheck(delay: number): void {
  clearTimeout(updateTimer);
  updateTimer = undefined;
  if (!updater || !settings.updateCheck) return;
  updateTimer = setTimeout(() => {
    updater?.tidy();
    void checkUpdate().finally(() => scheduleUpdateCheck(UPDATE_AGAIN_MS));
  }, delay);
}

/**
 * "Atualizar agora" (o botão do painel ou o item da bandeja): baixa a versão nova, confere e roda o instalador,
 * que fecha o app e o reabre. Nunca acontece sozinho.
 */
async function installUpdate(): Promise<void> {
  const version = updateLatest;
  if (!updater || !version || updateStep === 'downloading' || updateStep === 'installing') return;
  updateStep = 'downloading';
  updatePercent = 0;
  pushUpdate();
  try {
    let shown = 0;
    await updater.download(version, (percent) => {
      // De 5 em 5: o painel e o menu da bandeja não precisam de mais que isso.
      if (percent < shown + 5 && percent < 100) return;
      shown = percent;
      updatePercent = percent;
      pushUpdate();
    });
    updateStep = 'installing';
    pushUpdate();
    // O que está para gravar vai para o disco antes de o instalador fechar o app.
    if (win && !win.isDestroyed()) settings.bounds[settings.mode] = win.getBounds();
    settingsFile.save(settings);
    settingsFile.flush();
    stateFile.flush();
    await updater.install();
    setTimeout(quit, 300);
  } catch (err) {
    logError('atualizar agora', err);
    updateStep = 'failed';
    pushUpdate();
  }
}

/** Liga ou desliga "Procurar versão nova sozinho". Desligado, o app não fala com a internet. */
function setUpdateCheck(wanted: boolean): void {
  if (wanted === settings.updateCheck) return;
  settings.updateCheck = wanted;
  saveSettings();
  // Desligado, o app não sabe mais nada do GitHub: nem que há versão nova, nem que esta é a mais nova.
  if (!wanted) updateAnsweredOn = undefined;
  if (!wanted && updateStep !== 'downloading' && updateStep !== 'installing') {
    updateLatest = undefined;
    updateStep = 'idle';
  }
  scheduleUpdateCheck(UPDATE_OPEN_MS);
  pushSettings();
  pushUpdate();
}

/** Abre, no programa de texto do Windows, o registro de tudo o que o app pediu à internet. */
function openUpdateLog(): void {
  if (!updater) return;
  try {
    updater.touchLog();
    void shell.openPath(updater.logFile);
  } catch (err) {
    logError('registro de conexões', err);
  }
}

function trayTemplate(): Electron.MenuItemConstructorOptions[] {
  const visible = Boolean(win && !win.isDestroyed() && win.isVisible());
  const t = text().tray;
  return [
    ...updateMenu(),
    { label: visible ? t.hide : t.show, sublabel: 'Ctrl+Shift+O', click: toggleVisible },
    {
      label: t.compact,
      sublabel: 'Ctrl+Shift+M',
      type: 'checkbox',
      checked: settings.mode === 'compact',
      click: toggleMode,
    },
    {
      label: t.clickThrough,
      sublabel: 'Ctrl+Shift+C',
      type: 'checkbox',
      checked: clickThrough,
      click: () => setClickThrough(!clickThrough),
    },
    {
      label: t.keepFocus,
      type: 'checkbox',
      checked: settings.keepGameFocus,
      click: () => setKeepGameFocus(!settings.keepGameFocus),
    },
    { type: 'separator' },
    { label: t.recenter, click: recenter },
    { label: t.help, click: showHelp },
    { label: versionLine(), enabled: false },
    { label: t.updates, click: openReleases },
    { label: t.autoUpdates, type: 'checkbox', checked: settings.updateCheck, click: () => setUpdateCheck(!settings.updateCheck) },
    { label: t.updateLog, click: openUpdateLog },
    { type: 'separator' },
    { label: t.quit, click: quit },
  ];
}

function refreshTray(): void {
  if (!tray || tray.isDestroyed()) return;
  // Versão nova esperando: ponto no ícone e o número dela ao parar o mouse.
  const dot = Boolean(updateLatest);
  if (dot !== trayDot) {
    trayDot = dot;
    tray.setImage(trayIcon(dot));
  }
  tray.setToolTip(trayTip());
  tray.setContextMenu(Menu.buildFromTemplate(trayTemplate()));
}

function createTray(): void {
  tray = new Tray(trayIcon(false));
  tray.on('click', toggleVisible);
  refreshTray();
  // Só nos testes automáticos: dá acesso ao ícone e ao menu da bandeja, e finge o que o GitHub responderia
  // (os testes não falam com a internet).
  if (process.env.CIRCO_TEST === '1') {
    (globalThis as Record<string, unknown>).__circoTest = {
      tray: () => tray,
      menu: trayTemplate,
      shop: pushShop,
      update: (latest: string | undefined, step: UpdateStep = 'idle', percent = 0) => {
        updateLatest = latest;
        // Fingir a resposta do GitHub é ter uma resposta: sem versão nova, esta é a mais nova.
        updateAnsweredOn = today();
        updateStep = step;
        updatePercent = percent;
        pushSettings();
        pushUpdate();
      },
    };
  }
}

function registerShortcuts(): void {
  // O texto de cada atalho sai do idioma da tela na hora de mostrar (shortcutStatus).
  const list: { accelerator: string; id: keyof UiText['shortcuts']; run: () => void }[] = [
    { accelerator: 'Control+Shift+O', id: 'toggle', run: toggleVisible },
    { accelerator: 'Control+Shift+C', id: 'clickThrough', run: () => setClickThrough(!clickThrough) },
    { accelerator: 'Control+Shift+M', id: 'mode', run: toggleMode },
  ];
  shortcuts = list.map(({ accelerator, id, run }) => {
    let ok = false;
    try {
      ok = globalShortcut.register(accelerator, run);
    } catch (err) {
      logError(`atalho ${accelerator}`, err);
    }
    return { accelerator: accelerator.replace('Control', 'Ctrl'), id, ok };
  });
}

function trusted(event: IpcMainEvent | IpcMainInvokeEvent): boolean {
  if (!win || win.isDestroyed() || event.sender !== win.webContents) return false;
  const frame = event.senderFrame;
  return Boolean(frame && frame === win.webContents.mainFrame && frame.url.toLowerCase() === pageUrl);
}

function on(channel: string, handler: (...args: unknown[]) => void): void {
  ipcMain.on(channel, (event, ...args: unknown[]) => {
    if (!trusted(event)) return;
    try {
      handler(...args);
    } catch (err) {
      logError(`ipc ${channel}`, err);
    }
  });
}

function registerIpc(): void {
  ipcMain.handle(IPC.boot, (event): BootInfo => {
    if (!trusted(event)) throw new Error('origem não permitida');
    // "Olhar a loja" vem ligado: na primeira abertura, o cartão "Loja" explica o que a opção faz e como desligar.
    const shopIntro = settings.shopEye && !settings.shopSeen;
    // "Procurar versão nova sozinho" também vem ligado: o cartão "Versão nova" explica, uma vez, antes do
    // primeiro pedido ao GitHub (start() espera mais nessa primeira abertura).
    // Nos testes automáticos o atualizador não existe e não há o que explicar; CIRCO_TEST_UPDATE=1 mostra o cartão.
    const updateIntro = (Boolean(updater) || process.env.CIRCO_TEST_UPDATE === '1') && settings.updateCheck && !settings.updateSeen;
    if (shopIntro || updateIntro) {
      if (shopIntro) settings.shopSeen = true;
      if (updateIntro) settings.updateSeen = true;
      saveSettings();
    }
    return {
      version: app.getVersion(),
      official: OFFICIAL,
      state,
      settings: uiSettings(),
      probe: probeStatus(),
      stateRecovered: stateSource,
      shopIntro,
      update: updateStatus(),
      updateIntro,
    };
  });

  on(IPC.saveState, (raw) => {
    state = sanitizeState(raw);
    stateFile.save(state);
  });
  on(IPC.opacity, (value) => {
    settings.opacity = clampOpacity(value);
    saveSettings();
    pushSettings();
  });
  on(IPC.mode, (mode) => {
    if (mode === 'compact' || mode === 'full') setMode(mode);
  });
  on(IPC.clickThrough, (value) => setClickThrough(value === true));
  on(IPC.keepGameFocus, (value) => setKeepGameFocus(value === true));
  on(IPC.probeSet, (value) => setProbe(value === true));
  on(IPC.liveSet, (value) => setLive(value === true));
  on(IPC.shopEyeSet, (value) => setShopEye(value === true));
  on(IPC.shopLook, () => void lookShop());
  on(IPC.lang, (value) => {
    if (isLangChoice(value)) setLang(value);
  });
  on(IPC.dismissTip, () => {
    settings.tipSeen = true;
    saveSettings();
    pushSettings();
  });
  on(IPC.hide, hideWindow);
  on(IPC.quit, quit);
  on(IPC.openSource, (index) => {
    const source = typeof index === 'number' ? DATA.meta.sources[index] : undefined;
    if (source && source.url.startsWith('https://')) void shell.openExternal(source.url);
  });
  on(IPC.openAdvisor, () => void shell.openExternal(ADVISOR_URL[language().ui]));
  on(IPC.openDonate, () => void shell.openExternal(DONATE_URL[language().ui]));
  on(IPC.openReleases, openReleases);
  on(IPC.updateLater, () => {
    settings.updateLaterOn = today();
    saveSettings();
    // "Depois" também guarda o aviso de que a atualização não deu certo.
    if (updateStep === 'failed') updateStep = 'idle';
    pushSettings();
    pushUpdate();
  });
  on(IPC.updateNow, () => void installUpdate());
  on(IPC.keyboard, (value) => {
    if (value === true) acquireKeyboard();
    else releaseKeyboard();
  });

  const begin = (kind: 'drag' | 'resize', edge: ResizeEdge): void => {
    if (!win || win.isDestroyed()) return;
    gesture = { kind, edge, cursor: screen.getCursorScreenPoint(), bounds: win.getBounds() };
  };
  const move = (kind: 'drag' | 'resize'): void => {
    if (!win || win.isDestroyed() || gesture?.kind !== kind) return;
    const now = screen.getCursorScreenPoint();
    const dx = now.x - gesture.cursor.x;
    const dy = now.y - gesture.cursor.y;
    const b = gesture.bounds;
    // Sempre a partir do retângulo inicial: evita a janela "crescer" em telas com escala de 125% ou 150%.
    win.setBounds(
      kind === 'drag'
        ? { x: b.x + dx, y: b.y + dy, width: b.width, height: b.height }
        : resizeRect(b, gesture.edge, dx, dy, settings.mode),
    );
  };
  const end = (kind: 'drag' | 'resize'): void => {
    if (gesture?.kind !== kind) return;
    gesture = undefined;
    settleBounds();
  };
  const EDGES: ResizeEdge[] = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'];
  on(IPC.dragStart, () => begin('drag', 'n'));
  on(IPC.dragMove, () => move('drag'));
  on(IPC.dragEnd, () => end('drag'));
  on(IPC.resizeStart, (edge) => {
    if (EDGES.includes(edge as ResizeEdge)) begin('resize', edge as ResizeEdge);
  });
  on(IPC.resizeMove, () => move('resize'));
  on(IPC.resizeEnd, () => end('resize'));
}

/** Nada de rede, permissões, navegação ou janelas extras. */
function lockDown(): void {
  const ses = session.defaultSession;
  ses.setPermissionRequestHandler((_wc, _permission, callback) => callback(false));
  ses.setPermissionCheckHandler(() => false);
  ses.webRequest.onBeforeRequest(
    { urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] },
    (_details, callback) => callback({ cancel: true }),
  );
  app.on('web-contents-created', (_event, contents) => {
    contents.on('will-navigate', (e) => e.preventDefault());
    contents.on('will-attach-webview', (e) => e.preventDefault());
    contents.setWindowOpenHandler(() => ({ action: 'deny' }));
  });
}

function createWindow(): void {
  win = new BrowserWindow({
    ...boundsFor(settings.mode),
    show: false,
    title: TITLE,
    icon: join(__dirname, 'assets', 'icon.png'),
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    hasShadow: false,
    // Mover e redimensionar são feitos pelo app: funciona igual com janela transparente e sem foco.
    resizable: false,
    maximizable: false,
    minimizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    focusable: !settings.keepGameFocus,
    webPreferences: {
      preload: join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      spellcheck: false,
      devTools: !app.isPackaged,
    },
  });
  win.setAlwaysOnTop(true, 'screen-saver');
  win.setSkipTaskbar(true);

  win.once('ready-to-show', showWindow);
  win.on('show', refreshTray);
  win.on('hide', refreshTray);
  win.on('blur', () => {
    // O usuário clicou em outra janela (o jogo): larga o teclado.
    if (keyboardHeld) releaseKeyboard();
  });
  win.on('close', (e) => {
    if (quitting) return;
    e.preventDefault();
    hideWindow();
  });
  win.webContents.on('render-process-gone', (_e, details) => {
    logError('render-process-gone', details.reason);
    if (details.reason !== 'clean-exit' && reloads++ < 3 && win && !win.isDestroyed()) win.reload();
  });
  win.webContents.on('did-finish-load', () => {
    // Depois de recarregar, a página volta ao estado atual da janela.
    if (clickThrough) win?.setIgnoreMouseEvents(true);
  });

  void win.loadFile(indexPath);
}

function start(): void {
  Menu.setApplicationMenu(null);
  app.setAppUserModelId(APP_ID);

  const dir = app.getPath('userData');
  const onWriteError = (err: unknown): void => logError('gravação', err);
  stateFile = new JsonFile<AppState>(join(dir, 'state.json'), 400, onWriteError);
  settingsFile = new JsonFile<Settings>(join(dir, 'window.json'), 400, onWriteError);
  const loadedState = loadJson(join(dir, 'state.json'), sanitizeState);
  state = loadedState.value;
  stateSource = loadedState.source;
  settings = loadJson(join(dir, 'window.json'), sanitizeSettings).value;

  lockDown();
  registerIpc();
  createWindow();
  registerShortcuts();
  syncShopKey();
  warmShop();
  createTray();
  routes = new RouteLog(join(dir, 'trajetos'), logError);
  if (wantReceiver()) runProbe();
  // Versão nova pelo app. Os testes automáticos não falam com a internet: neles o atualizador não existe, e o
  // que o GitHub responderia é fingido por __circoTest.update (createTray).
  if (process.env.CIRCO_TEST !== '1') {
    updater = new Updater({ dir, version: app.getVersion(), head: () => text().update.logHead });
    scheduleUpdateCheck(settings.updateSeen ? UPDATE_OPEN_MS : UPDATE_INTRO_MS);
  }

  const refit = (): void => {
    if (!gesture) settleBounds();
  };
  screen.on('display-removed', refit);
  screen.on('display-metrics-changed', refit);
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', showWindow);
  // O app vive na bandeja: fechar a janela não encerra.
  app.on('window-all-closed', () => {});
  app.on('before-quit', () => {
    quitting = true;
    if (win && !win.isDestroyed()) settings.bounds[settings.mode] = win.getBounds();
    settingsFile?.save(settings);
    settingsFile?.flush();
    stateFile?.flush();
    // Fecha a escuta e grava o resumo do que chegou.
    void probe?.stop();
  });
  app.on('will-quit', () => globalShortcut.unregisterAll());
  void app.whenReady().then(start).catch((err: unknown) => {
    logError('start', err);
    app.quit();
  });
}
