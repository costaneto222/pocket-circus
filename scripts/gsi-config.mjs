// Instala, confere ou remove a integração oficial do Dota 2 (Game State Integration)
// usada pelas opções "Preencher sozinho" e "Gravar o que o jogo envia". O instalador faz o mesmo
// (build/installer.nsh), perguntando antes; este script serve para desenvolvimento e conserto.
//
// Só roda quando alguém chama, e sempre diz o caminho exato do que escreve. NÃO rode
// "install" sem a confirmação de quem usa o PC: um dos arquivos fica numa pasta do jogo.
//
//   node scripts/gsi-config.mjs status
//   node scripts/gsi-config.mjs install [--dota "<pasta do Dota 2>"] [--probe-on]
//   node scripts/gsi-config.mjs remove  [--dota "<pasta do Dota 2>"]
//
// O que "install" cria (e só isto):
//   <Dota 2>\game\dota\cfg\gamestate_integration\gamestate_integration_circo.cfg
//       O Dota lê ao abrir. Diz a ele para enviar o estado da partida para 127.0.0.1.
//   %APPDATA%\Pocket Circus\gsi.json (ou %APPDATA%\Circo de Bolso, de quem já usava)
//       O app lê. Guarda a porta e a chave que o Dota manda junto de cada pacote.
// Com --probe-on, também liga a opção no window.json do app (feche o app antes).
//
// A chave é sorteada na hora e nunca aparece na tela. Os arquivos de outros programas
// na mesma pasta do jogo não são lidos nem alterados.
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

// Mesma regra do app (src/main/data-dir.ts): a pasta nova, a não ser que só exista a do nome antigo.
function appDataDir() {
  const base = process.env.APPDATA ?? '';
  const current = join(base, 'Pocket Circus');
  const legacy = join(base, 'Circo de Bolso');
  return !existsSync(current) && existsSync(legacy) ? legacy : current;
}

const PORT = 38417;
const CFG_NAME = 'gamestate_integration_circo.cfg';
const DEFAULT_DOTA = 'C:\\Program Files (x86)\\Steam\\steamapps\\common\\dota 2 beta';

const [command, ...rest] = process.argv.slice(2);
const flag = (name) => rest.includes(name);
const option = (name) => {
  const i = rest.indexOf(name);
  return i >= 0 ? rest[i + 1] : undefined;
};

const dota = resolve(option('--dota') ?? DEFAULT_DOTA);
const cfgRoot = join(dota, 'game', 'dota', 'cfg');
const cfgDir = join(cfgRoot, 'gamestate_integration');
const cfgFile = join(cfgDir, CFG_NAME);
const dataDir = resolve(process.env.CIRCO_USER_DATA ?? appDataDir());
const gsiFile = join(dataDir, 'gsi.json');
const windowFile = join(dataDir, 'window.json');

function fail(message) {
  console.error(message);
  process.exit(1);
}

function readJson(file) {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return undefined;
  }
}

/** A chave que está no arquivo do jogo (só para comparar; nunca é mostrada). */
function cfgToken() {
  if (!existsSync(cfgFile)) return undefined;
  return /"token"\s+"([^"]+)"/.exec(readFileSync(cfgFile, 'utf8'))?.[1];
}

function cfgText(token) {
  // "minimap" e "wearables" ficam de fora: são grandes, mudam o tempo todo e não servem ao painel.
  const blocks = ['provider', 'map', 'player', 'hero', 'abilities', 'items', 'neutralitems', 'draft', 'events', 'buildings', 'roshan', 'couriers', 'league'];
  return [
    '"Pocket Circus"',
    '{',
    `\t"uri"\t\t"http://127.0.0.1:${PORT}/"`,
    '\t"timeout"\t"5.0"',
    '\t"buffer"\t"0.1"',
    '\t"throttle"\t"0.5"',
    '\t"heartbeat"\t"30.0"',
    '\t"data"',
    '\t{',
    ...blocks.map((b) => `\t\t"${b}"\t"1"`),
    '\t}',
    '\t"auth"',
    '\t{',
    `\t\t"token"\t"${token}"`,
    '\t}',
    '}',
    '',
  ].join('\r\n');
}

function status() {
  const gsi = readJson(gsiFile);
  const token = cfgToken();
  const settings = readJson(windowFile);
  const sonda = join(dataDir, 'sonda');
  const sessions = existsSync(sonda) ? readdirSync(sonda).filter((s) => statSync(join(sonda, s)).isDirectory()) : [];
  console.log(`Arquivo do jogo: ${cfgFile}`);
  console.log(`  ${existsSync(cfgFile) ? 'existe' : 'NÃO existe'}`);
  console.log(`Arquivo do app:  ${gsiFile}`);
  console.log(`  ${gsi ? `existe, porta ${gsi.port}` : 'NÃO existe ou está inválido'}`);
  console.log(`Chaves iguais nos dois arquivos: ${Boolean(token && gsi && token === gsi.token) ? 'sim' : 'NÃO'}`);
  console.log(`Opção "Gravar o que o jogo envia": ${settings?.gsiProbe === true ? 'ligada' : 'desligada'}`);
  console.log(`Sessões gravadas em ${sonda}: ${sessions.length}`);
}

function install() {
  if (!existsSync(cfgRoot)) fail(`Não achei a pasta de configuração do Dota 2 em:\n  ${cfgRoot}\nPasse a pasta do jogo com --dota "<pasta do Dota 2>".`);
  const gsi = readJson(gsiFile);
  const current = cfgToken();
  if (current && gsi && gsi.token === current && gsi.port === PORT) {
    console.log('A integração já está instalada. Nada foi alterado nos dois arquivos.');
  } else {
    const token = randomBytes(24).toString('base64url');
    mkdirSync(cfgDir, { recursive: true });
    mkdirSync(dataDir, { recursive: true });
    writeFileSync(cfgFile, cfgText(token), 'utf8');
    writeFileSync(gsiFile, `${JSON.stringify({ v: 1, port: PORT, token }, null, 2)}\n`, 'utf8');
    console.log(`Criado: ${cfgFile}`);
    console.log(`Criado: ${gsiFile}`);
    console.log(`Chave sorteada (${token.length} caracteres), gravada só nesses dois arquivos.`);
  }
  if (flag('--probe-on')) {
    const settings = readJson(windowFile);
    const next = settings && typeof settings === 'object' && !Array.isArray(settings) ? settings : { v: 1 };
    next.gsiProbe = true;
    writeFileSync(windowFile, `${JSON.stringify(next, null, 2)}\n`, 'utf8');
    console.log(`Opção "Gravar o que o jogo envia" ligada em: ${windowFile}`);
  }
  console.log('');
  status();
  console.log('\nO Dota só lê o arquivo ao abrir: feche e abra o jogo.');
}

function remove() {
  for (const file of [cfgFile, gsiFile]) {
    if (existsSync(file)) {
      rmSync(file);
      console.log(`Removido: ${file}`);
    } else console.log(`Não existia: ${file}`);
  }
  console.log('O que já foi gravado (pasta "sonda") continua onde está.');
}

if (command === 'status') status();
else if (command === 'install') install();
else if (command === 'remove') remove();
else fail('Uso: node scripts/gsi-config.mjs <status|install|remove> [--dota "<pasta do Dota 2>"] [--probe-on]');
