/**
 * Trava de segurança ("nada de ban"): o app é só uma janela por cima.
 * Estes testes falham se alguém adicionar ao código qualquer coisa que leia outro
 * processo, rode programa externo, use rede, carregue módulo nativo ou toque em
 * arquivo do jogo. Mudar esta lista exige decisão do dono do projeto.
 *
 * Exceção aprovada pelo Costa em 16/12/2026 (sonda da fase 3): um único arquivo,
 * src/main/gsi.ts, pode ESCUTAR em 127.0.0.1 o que o próprio Dota envia pelo canal
 * oficial de integração. Ligar para fora continua proibido em todo o app.
 *
 * Ampliada pelo Costa em 16/12/2026 (preenchimento automático): "Preencher sozinho" vem
 * ligado, mas só escuta no PC onde a integração foi instalada (o app só lê o gsi.json,
 * nunca o cria). Gravar em arquivo continua desligado por padrão, e o texto do chat nunca
 * é guardado nem chega à tela.
 *
 * Exceção aprovada pelo Costa em 29/12/2026 ("Olhar a loja"): um único arquivo,
 * src/main/shop-eye.ts, pode tirar UMA foto da tela inteira (a captura de tela do Windows,
 * nunca a janela do jogo), e só quando o jogador aperta o atalho ou o botão, com a opção
 * "Olhar a loja" ligada. Ela vem ligada (decisão do Costa em 29/12/2026): quem desliga na
 * engrenagem continua desligado, e a primeira abertura explica a opção e como desligar. A
 * foto é lida na memória e largada: não vira arquivo, não vai para a página e não sai do PC.
 * Olhar sozinho, em sequência, a janela do jogo ou por outro caminho continua proibido em
 * todo o app.
 */
import { transformSync } from 'esbuild';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { test } from 'node:test';

const root = process.cwd();

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

const srcFiles = walk(join(root, 'src'));
const codeFiles = srcFiles.filter((f) => f.endsWith('.ts'));
const rel = (f: string): string => relative(root, f).replaceAll('\\', '/');
const read = (f: string): string => readFileSync(f, 'utf8');

/** O único arquivo que pode usar o módulo de rede do Node, e a única forma permitida de importar. */
const PROBE_FILE = 'src/main/gsi.ts';
const PROBE_IMPORT = /import\s*\{\s*createServer\s*\}\s*from\s*["']node:http["'];?/;

/** O único arquivo que pode usar o capturador de tela, a única forma de importar e a única chamada (de tela). */
const EYE_FILE = 'src/main/shop-eye.ts';
const EYE_IMPORT = /import\s*\{\s*desktopCapturer\s*,\s*nativeImage\s*\}\s*from\s*["']electron["'];?/;
const EYE_CALL = /desktopCapturer\.getSources\(\{\s*types:\s*\[["']screen["']\]\s*,\s*thumbnailSize:/;

/**
 * Código sem comentários e sem tipos, para a busca não tropeçar em explicações.
 * Quem tira os comentários é o esbuild, que entende textos e expressões regulares.
 */
function stripComments(code: string): string {
  return transformSync(code, {
    loader: 'ts',
    legalComments: 'none',
    tsconfigRaw: { compilerOptions: { verbatimModuleSyntax: true } },
  }).code;
}

test('o app não tem dependência de execução (nenhum módulo de terceiros vai no instalador)', () => {
  const pkg = JSON.parse(read(join(root, 'package.json'))) as Record<string, unknown>;
  assert.equal(pkg.dependencies, undefined);
  assert.equal(pkg.optionalDependencies, undefined);
  assert.equal(pkg.peerDependencies, undefined);
});

test('o código só importa o Electron, arquivos do projeto e três módulos de arquivo do Node (a sonda, e só ela, importa o receptor)', () => {
  const allowed = new Set(['electron', 'node:fs', 'node:path', 'node:url']);
  const found: [string, string][] = [];
  for (const file of codeFiles) {
    const code = stripComments(read(file));
    for (const m of code.matchAll(/\bfrom\s+['"]([^'"]+)['"]|\bimport\s*\(\s*['"]([^'"]+)['"]|\brequire\s*\(\s*['"]([^'"]+)['"]/g)) {
      const spec = (m[1] ?? m[2] ?? m[3])!;
      if (!spec.startsWith('.')) found.push([spec, rel(file)]);
    }
  }
  const extra = found.filter(([spec, file]) => !allowed.has(spec) && !(spec === 'node:http' && file === PROBE_FILE));
  assert.deepEqual(extra, [], 'import fora da lista permitida');
  assert.ok(found.some(([spec]) => spec === 'node:fs'), 'a busca achou os imports');
});

test('do Electron, só as peças de janela, atalho, bandeja e ponte são usadas (o capturador de tela, só no olho da loja)', () => {
  const allowed = new Set([
    'app', 'BrowserWindow', 'globalShortcut', 'ipcMain', 'Menu', 'nativeImage', 'screen', 'session', 'shell', 'Tray',
    'contextBridge', 'ipcRenderer', 'IpcMainEvent', 'IpcMainInvokeEvent',
  ]);
  const used = new Set<string>();
  const capturer: string[] = [];
  for (const file of codeFiles) {
    for (const m of stripComments(read(file)).matchAll(/import\s+(?:type\s+)?\{([^}]+)\}\s+from\s+['"]electron['"]/g)) {
      for (const name of m[1]!.split(',')) {
        const clean = name.replace(/\btype\b/, '').trim().split(/\s+as\s+/)[0]!;
        if (clean === 'desktopCapturer') capturer.push(rel(file));
        else if (clean) used.add(clean);
      }
    }
  }
  assert.ok(used.has('BrowserWindow'), 'a busca achou os imports');
  assert.deepEqual([...used].filter((n) => !allowed.has(n)), []);
  assert.deepEqual(capturer, [EYE_FILE], 'o capturador de tela entra num arquivo só');
});

test('nada de processo externo, memória de outro processo, módulo nativo, rede ou código montado em texto', () => {
  const forbidden: [string, RegExp][] = [
    ['rodar outro programa', /child_process|\bspawn(Sync)?\s*\(|\bexec(File)?(Sync)?\s*\(|\bfork\s*\(/],
    ['módulo nativo ou FFI', /process\.binding|process\.dlopen|\bdlopen\b|\.node['"`]|\bffi\b|koffi|node-gyp|\bnapi\b/i],
    ['ler outro processo', /ReadProcessMemory|WriteProcessMemory|OpenProcess|CreateRemoteThread|VirtualAllocEx|SetWindowsHookEx|FindWindow|GetForegroundWindow/],
    ['capturar a tela ou a janela do jogo', /desktopCapturer|getDisplayMedia|getUserMedia|capturePage/],
    ['depurar ou injetar', /\.debugger\b|executeJavaScript|insertCSS|webContents\.attach|setPreloads/],
    ['rede', /\bfetch\s*\(|XMLHttpRequest|WebSocket|EventSource|sendBeacon|node:(net|http|https|http2|dgram|tls|dns)\b|\bnet\.request/],
    ['código montado em texto', /\beval\s*\(|new\s+Function\b|setTimeout\s*\(\s*['"`]|setInterval\s*\(\s*['"`]/],
    ['HTML montado em texto', /innerHTML|outerHTML|insertAdjacentHTML|document\.write/],
    ['arquivos ou pastas do jogo', /steamapps|dota 2 beta|gamestate_integration|\bdota2\.exe\b|Program Files.*Steam/i],
    ['iniciar junto com o Windows ou mexer no registro', /setLoginItemSettings|\breg(edit)?\.exe|HKEY_|HKCU|HKLM/],
  ];
  const hits: string[] = [];
  for (const file of codeFiles) {
    let code = stripComments(read(file));
    // Na sonda, sai da busca só a linha que importa o receptor. Qualquer outro uso de rede ali continua barrado.
    if (rel(file) === PROBE_FILE) code = code.replace(PROBE_IMPORT, '');
    // No olho da loja, saem da busca só a linha que importa o capturador e a única chamada, de tela inteira.
    // Um segundo uso ali, ou qualquer uso em outro arquivo, continua barrado.
    if (rel(file) === EYE_FILE) code = code.replace(EYE_IMPORT, '').replace(EYE_CALL, '');
    for (const [what, re] of forbidden) {
      const m = re.exec(code);
      if (m) hits.push(`${rel(file)}: ${what} (${m[0]})`);
    }
  }
  assert.deepEqual(hits, []);
});

test('exceção aprovada: só escuta, só neste PC, só com a integração instalada; gravar vem desligado; nada mais abre porta', () => {
  const probe = stripComments(read(join(root, PROBE_FILE)));
  // Do módulo de rede entra só a peça que cria o receptor. Sem "request" nem "get", não há como ligar para fora.
  assert.equal(probe.match(/node:http/g)?.length, 1);
  assert.match(probe, PROBE_IMPORT);
  assert.doesNotMatch(probe, /from\s*["']electron["']/, 'o receptor não usa o Electron');

  // Uma escuta só, presa ao endereço da própria máquina.
  assert.match(probe, /const LOOPBACK = ["']127\.0\.0\.1["'];/);
  assert.equal(probe.match(/\bLOOPBACK\s*=[^=]/g)?.length, 1, 'o endereço não é trocado depois');
  assert.equal(probe.match(/\.listen\s*\(/g)?.length, 1);
  assert.match(probe, /\.listen\(\{\s*port:[^{}]*,\s*host:\s*LOOPBACK\s*,[^{}]*\}/);
  assert.doesNotMatch(probe, /0\.0\.0\.0|["']::["']|["']::1["']/);
  // Só responde a quem está neste PC, e não a páginas abertas no navegador.
  assert.match(probe, /remoteAddress\s*!==\s*LOOPBACK/);
  assert.match(probe, /headers\.origin\s*!==\s*(void 0|undefined)/);
  // A chave, os dados pessoais e o texto do chat não vão para o disco nem para a tela.
  assert.match(probe, /delete payload\.auth/);
  assert.match(probe, /redact\(payload\)/);
  assert.match(probe, /dropChat\(clean\)/);

  for (const file of codeFiles.filter((f) => rel(f) !== PROBE_FILE)) {
    assert.doesNotMatch(stripComments(read(file)), /createServer|\.listen\s*\(/, `${rel(file)} não abre porta`);
  }

  const settings = stripComments(read(join(root, 'src', 'main', 'settings.ts')));
  assert.match(settings, /gsiProbe:\s*false/, 'gravar em arquivo vem desligado');
  assert.match(settings, /gsiLive:\s*true/, 'preencher sozinho vem ligado');
  const main = stripComments(read(join(root, 'src', 'main', 'main.ts')));
  assert.equal(main.match(/new GsiReceiver\(/g)?.length, 1);
  assert.match(main, /return settings\.gsiLive \|\| settings\.gsiProbe;/, 'só escuta com uma das duas opções ligada');
  assert.match(main, /if \(probe \|\| probeStarting \|\| !wantReceiver\(\)\)\s*return;/);
  assert.match(main, /if \(wantReceiver\(\)\)\s*runProbe\(\);/);
  // Sem o arquivo da integração (criado só por "npm run gsi -- install", com o Costa), nada escuta.
  assert.match(
    main,
    /const config = loadGsiConfig\(join\(dir, ["']gsi\.json["']\)\);\s*if \(!config\) \{\s*probeState = ["']missing["'];\s*pushProbe\(\);\s*return;\s*\}/,
  );
  assert.equal(main.match(/gsi\.json/g)?.length, 1, 'o app só lê o arquivo da integração, num lugar');
  for (const file of codeFiles) {
    assert.doesNotMatch(stripComments(read(file)), /writeFile[^;\n]*gsi\.json/, `${rel(file)} não cria o arquivo da integração`);
  }
});

test('exceção aprovada: uma foto da tela por pedido do jogador, só com "Olhar a loja" ligada (vem ligada; a engrenagem desliga); a foto não vira arquivo, não vai para a página e não sai do PC', () => {
  const eye = stripComments(read(join(root, EYE_FILE)));
  // Só este arquivo conhece o capturador, e nele há o import e uma chamada só.
  for (const file of codeFiles.filter((f) => rel(f) !== EYE_FILE)) {
    assert.doesNotMatch(stripComments(read(file)), /desktopCapturer|getSources|thumbnail/, `${rel(file)} não tira foto da tela`);
  }
  assert.match(eye, EYE_IMPORT);
  assert.equal(eye.match(/desktopCapturer/g)?.length, 2, 'o import e uma chamada');
  assert.equal(eye.match(/getSources/g)?.length, 1);
  // A tela inteira, como o Windows entrega a qualquer programa. Nunca a janela do jogo.
  assert.match(eye, EYE_CALL);
  assert.doesNotMatch(eye, /["']window["']/);
  // Uma foto por chamada: nada ali repete a foto nem marca hora para outra.
  assert.doesNotMatch(eye, /setInterval|setTimeout|\bwhile\s*\(/);

  // A foto fica na memória. O arquivo não grava em disco, não fala com a página e não a transforma em imagem
  // que se possa guardar ou enviar; e o app inteiro não tem como fazer isso.
  const imports = [...eye.matchAll(/\bfrom\s+["']([^"']+)["']/g)].map((m) => m[1]!).sort();
  assert.deepEqual(imports, ['../shared/shop-vision', 'electron', 'node:path']);
  assert.doesNotMatch(eye, /writeFile|appendFile|createWriteStream|webContents|ipcMain|\.send\s*\(|\bglobalThis\b|\bprocess\./);
  for (const file of codeFiles) {
    assert.doesNotMatch(stripComments(read(file)), /toPNG|toJPEG|toDataURL|createFromBitmap|createFromBuffer/, `${rel(file)} não transforma nada em arquivo de imagem`);
  }
  // Quem recebe a foto é uma conta pura: sem nenhum import, não tem disco, rede nem ponte.
  const vision = stripComments(read(join(root, 'src', 'shared', 'shop-vision.ts')));
  assert.doesNotMatch(vision, /\bimport\b|\brequire\s*\(/, 'a leitura da foto não importa nada');
  // Do olho saem só os nomes lidos e um sim ou não. A foto não é devolvida.
  assert.match(eye, /return sight \? \{ state: ["']seen["'], sight, covered \} : \{ state: ["']none["'] \};/);
  assert.doesNotMatch(eye, /return[^;]*\b(frame|thumbnail|source|sources)\b/);

  const settings = stripComments(read(join(root, 'src', 'main', 'settings.ts')));
  // Vem ligada (decisão do Costa em 29/12/2026). Ligada, nada é fotografado sem o atalho ou o botão (abaixo);
  // quem desligou continua desligado, e a primeira abertura explica a opção e como desligar, uma vez só.
  assert.match(settings, /shopEye:\s*true/, 'olhar a loja vem ligado');
  assert.doesNotMatch(settings, /shopEye:\s*false/);
  assert.match(settings, /if \(typeof raw\.shopEye === ["']boolean["']\) s\.shopEye = raw\.shopEye;/, 'quem desligou continua desligado');

  const main = stripComments(read(join(root, 'src', 'main', 'main.ts')));
  assert.match(main, /const shopIntro = settings\.shopEye && !settings\.shopSeen;/, 'a primeira abertura explica a opção');
  // Um caminho só até a foto. Ele para na porta com a opção desligada ou com uma olhada em andamento.
  assert.equal(main.match(/lookAtShop\(/g)?.length, 1);
  assert.match(
    main,
    /async function lookShop\(\) \{\s*if \(!settings\.shopEye \|\| shopLooking \|\| !win \|\| win\.isDestroyed\(\)\)\s*return;\s*shopLooking = true;/,
  );
  // Quem pede a foto: o atalho e o botão da página. Nenhum relógio e nenhum pacote do jogo.
  assert.equal(main.match(/\blookShop\b/g)?.length, 3, 'a função e dois chamadores');
  assert.match(main, /globalShortcut\.register\(SHOP_KEY, \(\) => void lookShop\(\)\)/);
  assert.match(main, /on\(IPC\.shopLook, \(\) => void lookShop\(\)\)/);
  // O atalho só existe com a opção ligada, e sai quando ela é desligada.
  assert.equal(main.match(/globalShortcut\.register\(SHOP_KEY/g)?.length, 1);
  assert.match(
    main,
    /function syncShopKey\(\) \{\s*if \(!settings\.shopEye\) \{\s*if \(shopKeyOk\) globalShortcut\.unregister\(SHOP_KEY\);\s*shopKeyOk = false;\s*return;\s*\}/,
  );
  // Só o jogador liga a opção: um lugar só muda o valor, pelo interruptor da tela, e exige um "sim" de verdade.
  assert.equal(main.match(/settings\.shopEye\s*=[^=]/g)?.length, 1);
  assert.match(main, /on\(IPC\.shopEyeSet, \(value\) => setShopEye\(value === true\)\)/);

  // A página só pede a olhada; pela ponte não passa imagem em nenhum sentido.
  const preload = stripComments(read(join(root, 'src', 'preload', 'preload.ts')));
  assert.match(preload, /lookAtShop: \(\) => ipcRenderer\.send\(IPC\.shopLook\)/);
});

test('o app só abre, no navegador do usuário, uma fonte de dados em https, a página de doações, a de versões do projeto ou o Guia em Partida do midwaymadness.org', () => {
  const all = codeFiles.map((f) => stripComments(read(f))).join('\n');
  assert.equal(all.match(/openExternal/g)?.length, 4, 'openExternal aparece quatro vezes só');
  // Botão "Build" (pedido do Costa em 28/12/2026; entrou no lugar do link das builds de jogadores de 21/12): o app
  // não lê nada do midwaymadness.org (os termos do site proíbem, e o site respondeu que não aceita ser embutido em
  // outro app), só abre no navegador o Guia em Partida do site. É um endereço fixo por língua e nada mais: sem
  // herói, sem lembrança, sem nenhuma parte que venha da tela ou do jogo.
  assert.match(all, /void\s+shell\.openExternal\(ADVISOR_URL\[language\(\)\.ui\]\)/);
  const advisorBlock = read(join(root, 'src', 'main', 'main.ts')).match(/const ADVISOR_URL: Record<Lang, string> = \{([^}]*)\};/)?.[1] ?? '';
  const advisorUrls = advisorBlock.match(/['"][^'"]*:\/\/[^'"]*['"]/g)?.map((u) => u.slice(1, -1)) ?? [];
  assert.deepEqual(advisorUrls.sort(), [
    'https://midwaymadness.org/es/run-advisor',
    'https://midwaymadness.org/pt/run-advisor',
    'https://midwaymadness.org/ru/run-advisor',
    'https://midwaymadness.org/run-advisor',
  ]);
  assert.doesNotMatch(advisorBlock.replace(/['"][^'"]*['"]/g, ''), /[^\s:,'"a-zA-Z-]/, 'só endereços fixos, sem variável');
  assert.match(all, /source\.url\.startsWith\(["']https:\/\/["']\)\)\s*void\s+shell\.openExternal\(source\.url\)/);
  assert.match(all, /void\s+shell\.openExternal\(DONATE_URL\[language\(\)\.ui\]\)/);
  // Aviso de versão nova (aprovado pelo Costa em 17/12/2026): o app não consulta a rede, só abre no navegador
  // a lista de versões do repositório do projeto, um endereço fixo.
  assert.match(all, /void\s+shell\.openExternal\(RELEASES_URL\)/);
  const releases = read(join(root, 'src', 'main', 'main.ts')).match(/const RELEASES_URL = (['"])([^'"]*)\1;/)?.[2];
  assert.equal(releases, 'https://github.com/costaneto222/pocket-circus/releases/latest');
  assert.doesNotMatch(all, /shell\.(openPath|showItemInFolder|trashItem|writeShortcutLink)/);
  const meta = JSON.parse(read(join(root, 'data', 'meta.json'))) as { sources: { url: string }[] };
  for (const s of meta.sources) assert.ok(s.url.startsWith('https://'), s.url);
  // A página de doações: só os 4 endereços fixos da página do projeto, um por língua da tela.
  // (sem stripComments: o "//" dos endereços pareceria comentário)
  const donate = read(join(root, 'src', 'main', 'main.ts')).match(/const DONATE_URL: Record<Lang, string> = \{([^}]*)\};/)?.[1] ?? '';
  const urls = donate.match(/['"][^'"]*:\/\/[^'"]*['"]/g)?.map((u) => u.slice(1, -1)) ?? [];
  assert.deepEqual(urls.sort(), [
    'https://costaneto222.github.io/pocket-circus/#donate',
    'https://costaneto222.github.io/pocket-circus/es/#donate',
    'https://costaneto222.github.io/pocket-circus/pt-br/#donate',
    'https://costaneto222.github.io/pocket-circus/ru/#donate',
  ]);
  assert.doesNotMatch(donate.replace(/['"][^'"]*['"]/g, ''), /[^\s:,'"a-zA-Z-]/, 'só endereços fixos, sem conta nem variável');
});

test('a janela roda isolada: sem Node na página, com sandbox e sem rede', () => {
  const main = stripComments(read(join(root, 'src', 'main', 'main.ts')));
  assert.match(main, /contextIsolation:\s*true/);
  assert.match(main, /nodeIntegration:\s*false/);
  assert.match(main, /sandbox:\s*true/);
  assert.match(main, /webSecurity:\s*true/);
  assert.doesNotMatch(main, /webviewTag:\s*true|allowRunningInsecureContent|enableRemoteModule|nodeIntegrationInWorker:\s*true/);
  assert.match(main, /onBeforeRequest\([\s\S]*?["']http:\/\/\*\/\*["'],\s*["']https:\/\/\*\/\*["'],\s*["']ws:\/\/\*\/\*["'],\s*["']wss:\/\/\*\/\*["'][\s\S]*?cancel:\s*true/);
  assert.match(main, /setPermissionRequestHandler\([^)]*\)\s*=>\s*callback\(false\)\)/);
  assert.match(main, /setWindowOpenHandler\(\(\)\s*=>\s*\(\{\s*action:\s*["']deny["']\s*\}\)\)/);
  assert.match(main, /requestSingleInstanceLock/);
});

test('a página tem política de conteúdo fechada e nenhum recurso de fora', () => {
  const html = read(join(root, 'src', 'renderer', 'index.html'));
  const csp = /http-equiv="Content-Security-Policy"\s+content="([^"]+)"/.exec(html)?.[1] ?? '';
  assert.match(csp, /default-src 'none'/);
  assert.match(csp, /script-src 'self'(;|$)/);
  assert.match(csp, /style-src 'self'(;|$)/);
  assert.doesNotMatch(csp, /unsafe-inline|unsafe-eval|https?:|\*/);

  assert.doesNotMatch(html, /(src|href)\s*=\s*["']?\s*(https?:)?\/\//i, 'nenhum recurso remoto');
  assert.doesNotMatch(html, /<script(?![^>]*\bsrc=)[^>]*>/i, 'nenhum script embutido');
  assert.doesNotMatch(html, /\son[a-z]+\s*=/i, 'nenhum evento embutido no HTML');
  assert.doesNotMatch(html, /\sstyle\s*=/i, 'nenhum estilo embutido no HTML');
  assert.doesNotMatch(html, /<(iframe|object|embed|webview|form)\b/i);

  const css = read(join(root, 'src', 'renderer', 'styles.css'));
  assert.doesNotMatch(css, /@import|url\(\s*["']?\s*(https?:)?\/\//i, 'nenhuma fonte ou imagem remota');
});

test('a ponte com a página expõe só as funções do painel, sem dar acesso ao sistema', () => {
  const preload = stripComments(read(join(root, 'src', 'preload', 'preload.ts')));
  assert.equal(preload.match(/exposeInMainWorld/g)?.length, 1);
  assert.doesNotMatch(preload, /node:|require\(|process\.|:\s*ipcRenderer\s*[,}]|exposeInMainWorld\([^)]*ipcRenderer/);
  // Todo canal usado na ponte existe na lista fixa de canais.
  const channels = [...preload.matchAll(/IPC\.(\w+)/g)].map((m) => m[1]!);
  const ipc = read(join(root, 'src', 'shared', 'ipc.ts'));
  for (const c of channels) assert.match(ipc, new RegExp(`\\b${c}:\\s*['"]`), c);
});
