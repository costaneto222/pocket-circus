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
 * Da leitura saem só nomes de itens, os preços escritos ao lado deles e quais levam o selo de
 * desconto (aprovado pelo Costa em 30/12/2026) e, desde a 0.18.0 (aprovado pelo Costa em
 * 31/12/2026), o número da próxima fase escrita no alto da tela e os aprimoramentos à venda:
 * de qual habilidade do herói (um nome da lista fechada que vem com o app), a raridade, se tem
 * maldição e o preço do avulso. Nenhum texto é lido da foto.
 * Olhar sozinho, em sequência, a janela do jogo ou por outro caminho continua proibido em
 * todo o app.
 *
 * Exceção aprovada pelo Costa em 29/12/2026 (versão nova pelo app): um único arquivo,
 * src/main/updater.ts, pode LIGAR PARA FORA e RODAR UM PROGRAMA, e só assim:
 * - fala só com o GitHub do projeto (github.com/costaneto222/pocket-circus) e com o endereço de onde o
 *   GitHub entrega os arquivos (githubusercontent.com), sempre por https, com pedidos sem corpo que
 *   levam só o nome fixo do app. Nada sobre o jogador, o PC, o jogo ou a partida sai;
 * - conferir se há versão nova (um pedido) acontece sozinho só com "Procurar versão nova sozinho"
 *   ligado. A opção vem ligada (decisão do Costa em 29/12/2026): o menu do ícone da bandeja desliga,
 *   quem desliga continua desligado, e a primeira abertura explica antes do primeiro pedido;
 * - baixar e instalar só acontece quando o jogador aperta "Atualizar agora";
 * - o único programa que roda é o instalador que acabou de ser baixado, depois de conferidos a
 *   assinatura do projeto (chave pública em src/shared/update-key.ts), a versão, o tamanho e a soma;
 * - cada pedido é anotado, antes de sair, num registro na pasta de dados, que o menu da bandeja abre.
 * A página continua sem rede nenhuma, e qualquer outro uso de rede ou de programa externo continua
 * proibido em todo o app.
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
 * O único arquivo que pode ligar para fora e rodar um programa (o instalador conferido): as únicas formas de
 * importar e a única chamada que roda algo. Os três módulos abaixo só entram nele.
 */
const UPDATER_FILE = 'src/main/updater.ts';
const UPDATER_ONLY = new Set(['node:https', 'node:crypto', 'node:child_process']);
const UPDATER_NET_IMPORT = /import\s*\{\s*request\s*\}\s*from\s*["']node:https["'];?/;
const UPDATER_RUN_IMPORT = /import\s*\{\s*spawn\s*\}\s*from\s*["']node:child_process["'];?/;
const UPDATER_RUN_CALL = /spawn\(file, INSTALL_ARGS, \{ detached: true, stdio: ["']ignore["'] \}\)/;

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

test('o código só importa o Electron, arquivos do projeto e três módulos de arquivo do Node (a sonda, e só ela, importa o receptor; o atualizador, e só ele, importa o https, a conferência de assinatura e o que roda o instalador)', () => {
  const allowed = new Set(['electron', 'node:fs', 'node:path', 'node:url']);
  const found: [string, string][] = [];
  for (const file of codeFiles) {
    const code = stripComments(read(file));
    for (const m of code.matchAll(/\bfrom\s+['"]([^'"]+)['"]|\bimport\s*\(\s*['"]([^'"]+)['"]|\brequire\s*\(\s*['"]([^'"]+)['"]/g)) {
      const spec = (m[1] ?? m[2] ?? m[3])!;
      if (!spec.startsWith('.')) found.push([spec, rel(file)]);
    }
  }
  const extra = found.filter(
    ([spec, file]) => !allowed.has(spec) && !(spec === 'node:http' && file === PROBE_FILE) && !(UPDATER_ONLY.has(spec) && file === UPDATER_FILE),
  );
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
    // No atualizador, saem da busca só as duas linhas de import (https e rodar programa) e a única chamada que
    // roda o instalador conferido. Um segundo uso ali, ou qualquer uso em outro arquivo, continua barrado.
    if (rel(file) === UPDATER_FILE) code = code.replace(UPDATER_NET_IMPORT, '').replace(UPDATER_RUN_IMPORT, '').replace(UPDATER_RUN_CALL, '');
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
  // Do olho saem só os nomes lidos, os preços escritos ao lado deles, quais levam o selo de desconto e um sim ou
  // não (aprovado pelo Costa em 30/12/2026) e, desde a 0.18.0, o número da próxima fase e os aprimoramentos à
  // venda: a habilidade (um nome da lista fechada do app), a raridade, a maldição e o preço do avulso (aprovado
  // pelo Costa em 31/12/2026). A foto não é devolvida: o que sai só tem campos de texto, de número e
  // de sim ou não, nenhum que possa carregar pontos da imagem.
  assert.match(eye, /return sight \? \{ state: ["']seen["'], sight, covered \} : \{ state: ["']none["'] \};/);
  // (Os tipos somem na limpeza de comentários acima; aqui a leitura é do arquivo como está escrito.)
  const shapes = read(join(root, 'src', 'shared', 'shop-vision.ts')).replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
  for (const shape of ['ShopOffer', 'ShopSight']) {
    const body = shapes.match(new RegExp(`export interface ${shape} \\{([^}]*)\\}`))?.[1] ?? '';
    const fields = body.split(';').map((f) => f.trim()).filter(Boolean);
    assert.ok(fields.length >= 3, `${shape}: campos lidos`);
    for (const field of fields) {
      assert.match(field, /^\w+\??: (string|number|string\[\]|number\[\]|boolean\[\]|ShopOffer\[\])$/, `${shape}: ${field}`);
    }
  }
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
  // Aviso de versão nova pela idade (aprovado pelo Costa em 17/12/2026): este botão não consulta a rede, só abre
  // no navegador a lista de versões do repositório do projeto, um endereço fixo. (Quem pergunta ao GitHub, sem
  // navegador, é o atualizador: ver a exceção da versão nova, abaixo.)
  assert.match(all, /void\s+shell\.openExternal\(RELEASES_URL\)/);
  const releases = read(join(root, 'src', 'main', 'main.ts')).match(/const RELEASES_URL = (['"])([^'"]*)\1;/)?.[2];
  assert.equal(releases, 'https://github.com/costaneto222/pocket-circus/releases/latest');
  assert.doesNotMatch(all, /shell\.(showItemInFolder|trashItem|writeShortcutLink)/);
  // O único arquivo que o app manda o Windows abrir: o registro de conexões (um texto na pasta de dados), pelo
  // menu da bandeja.
  assert.equal(all.match(/shell\.openPath/g)?.length, 1, 'shell.openPath aparece uma vez só');
  assert.match(all, /void\s+shell\.openPath\(updater\.logFile\)/);
  assert.match(stripComments(read(join(root, UPDATER_FILE))), /this\.logFile = join\(parts\.dir, ["']update-log\.txt["']\);/);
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

test('exceção aprovada: versão nova pelo app. Um arquivo só fala com a internet (só o GitHub do projeto, sem enviar nada, cada pedido no registro) e só ele roda um programa (o instalador baixado e conferido); conferir vem ligado e desliga na bandeja; baixar e instalar, só a pedido do jogador', () => {
  const updater = stripComments(read(join(root, UPDATER_FILE)));
  const none = '(void 0|undefined)';

  // Só este arquivo conhece o https, a conferência de assinatura e o que roda programa. E ele não usa o Electron.
  for (const file of codeFiles.filter((f) => rel(f) !== UPDATER_FILE)) {
    assert.doesNotMatch(
      stripComments(read(file)),
      /node:https|node:crypto|node:child_process|\brequest\s*\(|\bspawn\b/,
      `${rel(file)} não liga para fora nem roda programa`,
    );
  }
  assert.doesNotMatch(updater, /from\s*["']electron["']/, 'o atualizador não usa o Electron');
  assert.match(updater, UPDATER_NET_IMPORT);
  assert.match(updater, UPDATER_RUN_IMPORT);
  // Nada ali age sozinho: sem relógio. Quem decide a hora é o processo principal (abaixo).
  assert.doesNotMatch(updater, /setInterval|setTimeout/);

  // ---- Rede: um ponto só, um pedido sem corpo, só com o nome fixo do app.
  assert.equal(updater.match(/\brequest\s*\(/g)?.length, 1, 'um pedido de rede só no código');
  assert.match(
    updater,
    /const req = request\(url, \{ method, agent: false, timeout: QUIET_MS, headers: \{ ["']user-agent["']: AGENT \} \}, \(res\) => \{/,
  );
  assert.match(updater, /const AGENT = ["']Pocket-Circus["'];/);
  assert.equal(updater.match(/\bAGENT\b/g)?.length, 2, 'o nome fixo não é trocado nem montado');
  assert.equal(updater.match(/\.end\s*\(/g)?.length, 1);
  assert.match(updater, /req\.end\(\);/, 'o pedido não leva corpo');
  assert.doesNotMatch(updater, /\.write\s*\(|\.setHeader\s*\(|headers\s*\[|cookie|authorization/i, 'nada é enviado junto');
  // Esse ponto só é usado como "quem fala com a rede" de verdade; os testes trocam por uma rede de mentira.
  assert.equal(updater.match(/\bonline\b/g)?.length, 2);
  assert.match(updater, /this\.send = parts\.send \?\? online;/);
  assert.equal(updater.match(/this\.send\s*\(/g)?.length, 1, 'um caminho só até a rede');

  // ---- Endereços fixos: o repositório do projeto e, para os arquivos, o endereço do próprio GitHub.
  assert.match(updater, /const HOST = ["']github\.com["'];/);
  assert.match(updater, /const REPO = ["']\/costaneto222\/pocket-circus["'];/);
  assert.match(updater, /const FILES = ["']\.githubusercontent\.com["'];/);
  for (const name of ['HOST', 'REPO', 'FILES']) {
    assert.equal(updater.match(new RegExp(`\\b${name}\\s*=[^=]`, 'g'))?.length, 1, `${name} não é trocado depois`);
  }
  assert.deepEqual(updater.match(/[a-z]+:\/\/[^\s"'`]*/g), [
    'https://${HOST}${REPO}/releases/latest',
    'https://${HOST}${REPO}/releases/tag/v',
    'https://${HOST}${REPO}/releases/download/v${version}/${file}',
  ]);
  // A porta: https, sem porta nem senha no endereço, e só esses dois lugares.
  assert.match(
    updater,
    new RegExp(
      String.raw`if \(url\.protocol !== ["']https:["'] \|\| url\.port !== ["']{2} \|\| url\.username !== ["']{2} \|\| url\.password !== ["']{2}\) return ${none};\s*` +
        String.raw`const project = url\.hostname === HOST && url\.pathname\.startsWith\(\`\$\{REPO\}\/\`\);\s*` +
        String.raw`const files = url\.hostname\.endsWith\(FILES\);\s*` +
        String.raw`return project \|\| files \? url\.href : ${none};`,
    ),
  );
  // Todo pedido passa pela porta e é anotado ANTES de sair (se a anotação falha, dá erro e o pedido não é feito).
  assert.match(
    updater,
    /async ask\(method, address\) \{\s*const url = reachable\(address\);\s*if \(!url\) \{\s*this\.note\([^;]*\);\s*throw new Error\([^;]*\);\s*\}\s*this\.note\(`\$\{method\} \$\{bare\(url\)\}`\);\s*let reply;\s*try \{\s*reply = await this\.send\(method, url\);/,
  );
  assert.doesNotMatch(updater.match(/note\(line\) \{[\s\S]*?\n {2}\}/)?.[0] ?? 'try', /\btry\b|\bcatch\b/, 'a anotação não engole erro');
  // Só dois tipos de pedido: perguntar a versão (sem baixar página) e baixar um arquivo da versão.
  assert.deepEqual(
    [...updater.matchAll(/this\.ask\(([^)]*)\)/g)].map((m) => m[1]),
    ['"HEAD", LATEST', '"GET", at'],
  );

  // ---- Conferência: assinatura do projeto, versão, tamanho e soma, nessa ordem, antes de qualquer coisa rodar.
  assert.match(updater, /this\.keys = parts\.keys \?\? UPDATE_KEYS;/);
  assert.match(updater, /return verify\(null, text, createPublicKey\(\{ key: Buffer\.from\(key, ["']base64["']\), format: ["']der["'], type: ["']spki["'] \}\), signature\);/);
  assert.match(
    updater,
    /if \(!isNewer\(version, this\.parts\.version\)\) throw new Error\([^;]*\);\s*const manifest = parseManifest\(await this\.small\(assetUrl\(version, MANIFEST_NAME\)\)\);\s*if \(!manifest \|\| manifest\.version !== version\) return this\.refuse\([^;]*\);\s*if \(!signedBy\(manifest, this\.keys\)\) return this\.refuse\([^;]*\);/,
  );
  assert.match(updater, /if \(size > manifest\.size\) throw new Error\(/);
  assert.match(updater, /if \(size !== manifest\.size \|\| sum !== manifest\.sha256\) throw new Error\(/);
  // O instalador só fica "pronto para rodar" num lugar: no fim do download, depois de tudo conferido.
  assert.equal(updater.match(/this\.ready = \{/g)?.length, 1);
  assert.match(updater, /this\.note\(`update \$\{version\}: installer checked[^;]*\);\s*this\.ready = \{ file, manifest \};\s*\}/);
  // A chave pública do projeto vai no código; a privada, nunca.
  const keyFile = read(join(root, 'src', 'shared', 'update-key.ts'));
  assert.match(keyFile, /export const UPDATE_KEYS: readonly string\[\] = \[(\s*'MCowBQYDK2VwAyEA[A-Za-z0-9+/]{43}=',?\s*)+\];/);
  for (const file of srcFiles) assert.doesNotMatch(read(file), /PRIVATE KEY/, `${rel(file)} não guarda chave privada`);

  // ---- Rodar: uma chamada só, do instalador que acabou de ser conferido, e nada mais.
  assert.equal(updater.match(/\bspawn\s*\(/g)?.length, 1, 'uma chamada só roda programa');
  assert.match(updater, UPDATER_RUN_CALL);
  assert.match(updater, /const INSTALL_ARGS = \[["']--updated["'], ["']\/S["'], ["']--force-run["']\];/);
  assert.equal(updater.match(/\brunInstaller\b/g)?.length, 2);
  assert.match(updater, /this\.launch = parts\.launch \?\? runInstaller;/);
  assert.equal(updater.match(/this\.launch\s*\(/g)?.length, 1);
  assert.match(
    updater,
    new RegExp(
      String.raw`async install\(\) \{\s*const ready = this\.ready;\s*this\.ready = ${none};\s*if \(!ready\) throw new Error\([^;]*\);\s*` +
        String.raw`const version = ready\.manifest\.version;\s*` +
        String.raw`if \(fileSha256\(ready\.file\) !== ready\.manifest\.sha256\) return this\.refuse\([^;]*\);\s*` +
        String.raw`this\.note\([^;]*\);\s*await this\.launch\(ready\.file\);\s*\}`,
    ),
  );

  // ---- A opção: vem ligada, quem desligou continua desligado, e só o jogador muda (menu da bandeja).
  const settings = stripComments(read(join(root, 'src', 'main', 'settings.ts')));
  assert.match(settings, /updateCheck:\s*true/, 'procurar versão nova sozinho vem ligado');
  assert.doesNotMatch(settings, /updateCheck:\s*false/);
  assert.match(settings, /if \(typeof raw\.updateCheck === ["']boolean["']\) s\.updateCheck = raw\.updateCheck;/, 'quem desligou continua desligado');

  const main = stripComments(read(join(root, 'src', 'main', 'main.ts')));
  const all = codeFiles.map((f) => stripComments(read(f))).join('\n');
  // O app usa o atualizador de verdade: sem trocar as chaves, a rede ou o que roda. Nos testes automáticos ele
  // nem existe (os testes não falam com a internet).
  assert.equal(all.match(/new Updater\(/g)?.length, 1);
  assert.match(
    main,
    /if \(process\.env\.CIRCO_TEST !== ["']1["']\) \{\s*updater = new Updater\(\{ dir, version: app\.getVersion\(\), head: \(\) => text\(\)\.update\.logHead \}\);/,
  );
  assert.equal(main.match(/settings\.updateCheck\s*=[^=]/g)?.length, 1);
  assert.equal(main.match(/\bsetUpdateCheck\b/g)?.length, 2, 'a função e um chamador: o interruptor da bandeja');
  assert.match(main, /click: \(\) => setUpdateCheck\(!settings\.updateCheck\)/);

  // ---- Conferir sozinho: só com a opção ligada, e o primeiro pedido espera a explicação da primeira abertura.
  assert.equal(main.match(/updater\.check\s*\(/g)?.length, 1);
  assert.match(main, /async function checkUpdate\(\) \{\s*if \(!updater \|\| !settings\.updateCheck \|\| /);
  assert.equal(main.match(/\bcheckUpdate\b/g)?.length, 2, 'a função e um chamador: o relógio');
  assert.match(
    main,
    new RegExp(String.raw`function scheduleUpdateCheck\(delay\) \{\s*clearTimeout\(updateTimer\);\s*updateTimer = ${none};\s*if \(!updater \|\| !settings\.updateCheck\) return;`),
  );
  assert.match(main, /const updateIntro = \(Boolean\(updater\) \|\| process\.env\.CIRCO_TEST_UPDATE === ["']1["']\) && settings\.updateCheck && !settings\.updateSeen;/, 'a primeira abertura explica a opção');
  assert.match(main, /scheduleUpdateCheck\(settings\.updateSeen \? UPDATE_OPEN_MS : UPDATE_INTRO_MS\);/);
  const wait = (name: string): number => Number(main.match(new RegExp(`const ${name} = ([\\d_.e]+);`))?.[1]?.replaceAll('_', ''));
  assert.ok(wait('UPDATE_INTRO_MS') >= 60_000, 'na primeira abertura dá tempo de ler e desligar antes do primeiro pedido');
  assert.ok(wait('UPDATE_OPEN_MS') >= 5_000);

  // ---- Baixar e instalar: só quando o jogador pede (o item da bandeja ou o botão do painel). Nunca sozinho.
  assert.equal(main.match(/updater\.download\s*\(/g)?.length, 1);
  assert.equal(main.match(/updater\.install\s*\(/g)?.length, 1);
  assert.match(main, /async function installUpdate\(\) \{[\s\S]*?await updater\.download\(version,[\s\S]*?await updater\.install\(\);/);
  assert.equal(main.match(/\binstallUpdate\b/g)?.length, 3, 'a função e dois chamadores');
  assert.match(main, /\{ label: t\.updateNow, click: \(\) => void installUpdate\(\) \}/);
  assert.match(main, /on\(IPC\.updateNow, \(\) => void installUpdate\(\)\)/);
  // A página só pede: pela ponte não passa endereço, versão nem arquivo.
  const preload = stripComments(read(join(root, 'src', 'preload', 'preload.ts')));
  assert.match(preload, /updateNow: \(\) => ipcRenderer\.send\(IPC\.updateNow\)/);

  // ---- A assinatura é feita na montagem da versão, com a chave guardada em segredo no repositório.
  const workflow = read(join(root, '.github', 'workflows', 'release.yml'));
  assert.equal(workflow.match(/secrets\.UPDATE_SIGNING_KEY/g)?.length, 1);
  assert.match(workflow, /UPDATE_SIGNING_KEY: \$\{\{ secrets\.UPDATE_SIGNING_KEY \}\}\s*\n\s*run: node scripts\/update-manifest\.mjs sign /);
  assert.match(workflow, /release\/update\.json/);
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
