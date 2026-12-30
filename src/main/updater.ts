/**
 * Versão nova pelo app (exceção aprovada pelo Costa em 29/12/2026).
 *
 * Este é o ÚNICO arquivo do app que liga para fora e o ÚNICO que roda outro programa. O que ele faz, e só isto:
 *
 * 1. Conferir: um pedido à página "versão mais nova" do projeto no GitHub. O GitHub responde com o endereço da
 *    versão mais nova, e o app lê só o número dela. Acontece sozinho (ao abrir e uma vez por dia) enquanto
 *    "Procurar versão nova sozinho" está ligado; quem liga e desliga é o jogador (src/main/main.ts).
 * 2. Baixar, só quando o jogador aperta "Atualizar agora": a ficha assinada da versão (update.json) e o
 *    instalador, os dois da página de versões do projeto.
 * 3. Conferir o que baixou: a assinatura da ficha (chaves de src/shared/update-key.ts), a versão, o nome, o
 *    tamanho e a soma SHA-256 do instalador.
 * 4. Rodar o instalador conferido, e nada mais: em silêncio, por cima da versão instalada, reabrindo o app.
 *
 * O que ele NÃO faz: não envia nada (os pedidos não têm corpo e levam só o nome fixo do app), não fala com
 * nenhum endereço fora do GitHub do projeto e de onde o GitHub guarda os arquivos (githubusercontent.com), não
 * roda nada que não tenha passado pela conferência, e não baixa nem instala sozinho.
 *
 * Cada pedido fica anotado em update-log.txt, na pasta de dados: dia, hora, endereço e, na linha seguinte, a
 * resposta. A anotação vem antes do pedido: sem conseguir anotar, o pedido não sai.
 *
 * Sem Electron, como gsi.ts: dá para testar sem abrir o app. Só os testes trocam as peças opcionais de
 * `UpdaterParts` (quem fala com a rede, quem roda o instalador, as chaves); tests/unit/safety.test.ts trava que
 * o app usa as de verdade.
 */
import { spawn } from 'node:child_process';
import { createHash, createPublicKey, verify } from 'node:crypto';
import {
  appendFileSync,
  closeSync,
  mkdirSync,
  openSync,
  readdirSync,
  readSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
  writeSync,
} from 'node:fs';
import { request } from 'node:https';
import { join } from 'node:path';
import {
  isNewer,
  MANIFEST_MAX_BYTES,
  MANIFEST_NAME,
  manifestText,
  parseManifest,
  parseVersion,
  type UpdateManifest,
} from '../shared/update';
import { UPDATE_KEYS } from '../shared/update-key';

/** O GitHub do projeto: todo pedido começa aqui. */
const HOST = 'github.com';
const REPO = '/costaneto222/pocket-circus';
/** A página "versão mais nova". A resposta é o endereço da página da versão, e o app para aí. */
const LATEST = `https://${HOST}${REPO}/releases/latest`;
/** Começo do endereço da página de uma versão: o que vem depois é o número dela. */
const TAG = `https://${HOST}${REPO}/releases/tag/v`;
/** O GitHub entrega os arquivos de uma versão por um endereço dele mesmo, terminado assim. */
const FILES = '.githubusercontent.com';

/** O nome fixo com que o app se apresenta. Nada sobre o PC, o jogador ou a partida vai junto. */
const AGENT = 'Pocket-Circus';
/** Sem resposta por este tempo, o pedido é abandonado. */
const QUIET_MS = 20_000;
/** O GitHub redireciona um arquivo uma vez; mais que isto, algo está errado. */
const MAX_HOPS = 4;
/** O registro recomeça quando passa deste tamanho (o anterior fica ao lado, com ".old"). */
const LOG_MAX_BYTES = 256 * 1024;
/** Como o instalador é chamado: atualização, em silêncio, e reabre o app no fim. */
const INSTALL_ARGS = ['--updated', '/S', '--force-run'];

export type Method = 'HEAD' | 'GET';

export interface Reply {
  status: number;
  /** Para onde a resposta manda ir (redirecionamento). */
  location?: string;
  body: AsyncIterable<Uint8Array>;
  close(): void;
}

export type Send = (method: Method, url: string) => Promise<Reply>;
export type Launch = (file: string) => Promise<void>;

/** O que o GitHub respondeu sobre a versão mais nova. */
export type Check = { state: 'newer'; version: string } | { state: 'current' } | { state: 'unknown' };

export interface UpdaterParts {
  /** Pasta de dados do app: o registro e o instalador baixado ficam aqui. */
  dir: string;
  /** A versão instalada. */
  version: string;
  /** A explicação no alto do registro, na língua da tela. */
  head: () => string;
  /** Só os testes passam as três abaixo. */
  keys?: readonly string[];
  send?: Send;
  launch?: Launch;
}

/**
 * O único ponto do app que liga para fora: um pedido https sem corpo, só com o nome fixo do app.
 * Quem chama é ask(), depois de conferir o endereço em reachable().
 */
const online: Send = (method, url) =>
  new Promise((resolve, reject) => {
    const req = request(url, { method, agent: false, timeout: QUIET_MS, headers: { 'user-agent': AGENT } }, (res) => {
      resolve({ status: res.statusCode ?? 0, location: res.headers.location, body: res, close: () => res.destroy() });
    });
    req.once('timeout', () => req.destroy(new Error('timeout')));
    req.once('error', reject);
    req.end();
  });

/**
 * O único ponto do app que roda outro programa: o instalador que install() acabou de conferir.
 * Solto do app (que fecha em seguida, para o instalador trocar os arquivos).
 */
const runInstaller: Launch = (file) =>
  new Promise((resolve, reject) => {
    const child = spawn(file, INSTALL_ARGS, { detached: true, stdio: 'ignore' });
    child.once('error', reject);
    child.once('spawn', () => {
      child.unref();
      resolve();
    });
  });

/**
 * Só dois lugares, sempre por https: o repositório do projeto no GitHub e o endereço de onde o GitHub entrega
 * os arquivos. Devolve o endereço limpo, ou nada se ele não for de um dos dois.
 */
export function reachable(address: string | undefined): string | undefined {
  if (!address) return undefined;
  let url: URL;
  try {
    url = new URL(address);
  } catch {
    return undefined;
  }
  if (url.protocol !== 'https:' || url.port !== '' || url.username !== '' || url.password !== '') return undefined;
  const project = url.hostname === HOST && url.pathname.startsWith(`${REPO}/`);
  const files = url.hostname.endsWith(FILES);
  return project || files ? url.href : undefined;
}

/** Da resposta da página "versão mais nova", o número da versão. */
export function latestVersion(location: string | undefined): string | undefined {
  if (!location || !location.startsWith(TAG)) return undefined;
  const version = location.slice(TAG.length);
  return parseVersion(version) ? version : undefined;
}

/** Endereço de um arquivo de uma versão, na página de versões do projeto. */
export function assetUrl(version: string, file: string): string {
  return `https://${HOST}${REPO}/releases/download/v${version}/${file}`;
}

/** A ficha foi assinada por uma das chaves do projeto? */
export function signedBy(manifest: UpdateManifest, keys: readonly string[]): boolean {
  const text = Buffer.from(manifestText(manifest), 'utf8');
  const signature = Buffer.from(manifest.signature, 'base64');
  return keys.some((key) => {
    try {
      return verify(null, text, createPublicKey({ key: Buffer.from(key, 'base64'), format: 'der', type: 'spki' }), signature);
    } catch {
      return false;
    }
  });
}

/** Soma SHA-256 de um arquivo, lida do disco. */
export function fileSha256(file: string): string {
  const hash = createHash('sha256');
  const fd = openSync(file, 'r');
  try {
    const buf = Buffer.allocUnsafe(1 << 20);
    for (;;) {
      const n = readSync(fd, buf, 0, buf.length, null);
      if (n === 0) break;
      hash.update(buf.subarray(0, n));
    }
  } finally {
    closeSync(fd);
  }
  return hash.digest('hex');
}

/** O endereço sem o que vem depois de "?" (no endereço dos arquivos, é uma senha temporária do GitHub). */
function bare(address: string): string {
  return (address.split(/[?#]/)[0] ?? '').slice(0, 300);
}

function reason(err: unknown): string {
  return (err instanceof Error ? err.message : String(err)).slice(0, 200);
}

function stamp(date: Date): string {
  const two = (n: number): string => String(n).padStart(2, '0');
  const day = `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
  return `${day} ${two(date.getHours())}:${two(date.getMinutes())}:${two(date.getSeconds())}`;
}

export class Updater {
  /** O registro de tudo o que o app pediu à internet. */
  readonly logFile: string;
  private readonly parts: UpdaterParts;
  private readonly folder: string;
  private readonly keys: readonly string[];
  private readonly send: Send;
  private readonly launch: Launch;
  /** O instalador que download() conferiu e install() pode rodar. */
  private ready: { file: string; manifest: UpdateManifest } | undefined;

  constructor(parts: UpdaterParts) {
    this.parts = parts;
    this.logFile = join(parts.dir, 'update-log.txt');
    this.folder = join(parts.dir, 'update');
    this.keys = parts.keys ?? UPDATE_KEYS;
    this.send = parts.send ?? online;
    this.launch = parts.launch ?? runInstaller;
  }

  /** Pergunta ao GitHub qual é a versão mais nova. Um pedido só, sem ler página nenhuma. */
  async check(): Promise<Check> {
    let reply: Reply;
    try {
      reply = await this.ask('HEAD', LATEST);
    } catch {
      return { state: 'unknown' };
    }
    reply.close();
    const version = latestVersion(reply.location);
    if (reply.status < 300 || reply.status >= 400 || !version) return { state: 'unknown' };
    return isNewer(version, this.parts.version) ? { state: 'newer', version } : { state: 'current' };
  }

  /**
   * Baixa a ficha e o instalador da versão e confere os dois. Só o pedido do jogador chega aqui.
   * Dá certo só com tudo batendo: assinatura, versão, nome, tamanho e soma. O instalador conferido fica
   * guardado para install().
   */
  async download(version: string, onProgress: (percent: number) => void): Promise<void> {
    this.ready = undefined;
    if (!isNewer(version, this.parts.version)) throw new Error(`a versão ${version} não é mais nova que a instalada`);

    const manifest = parseManifest(await this.small(assetUrl(version, MANIFEST_NAME)));
    if (!manifest || manifest.version !== version) return this.refuse(version, 'the manifest is not for this version');
    if (!signedBy(manifest, this.keys)) return this.refuse(version, 'the signature does not match');

    mkdirSync(this.folder, { recursive: true });
    const file = join(this.folder, manifest.file);
    const part = `${file}.part`;
    const reply = await this.open(assetUrl(version, manifest.file));
    let fd: number | undefined;
    let sum = '';
    try {
      if (reply.status !== 200) throw new Error(`resposta ${reply.status}`);
      fd = openSync(part, 'w');
      const hash = createHash('sha256');
      let size = 0;
      let shown = -1;
      for await (const chunk of reply.body) {
        size += chunk.length;
        if (size > manifest.size) throw new Error('instalador maior que o assinado');
        hash.update(chunk);
        writeSync(fd, chunk);
        const percent = Math.floor((size / manifest.size) * 100);
        if (percent !== shown) {
          shown = percent;
          onProgress(percent);
        }
      }
      closeSync(fd);
      fd = undefined;
      sum = hash.digest('hex');
      if (size !== manifest.size || sum !== manifest.sha256) throw new Error('instalador diferente do assinado');
      rmSync(file, { force: true });
      renameSync(part, file);
    } catch (err) {
      if (fd !== undefined) closeSync(fd);
      rmSync(part, { force: true });
      return this.refuse(version, `download failed (${reason(err)})`);
    } finally {
      reply.close();
    }
    this.note(`update ${version}: installer checked (${manifest.size} bytes, sha256 ${sum}, signature ok)`);
    this.ready = { file, manifest };
  }

  /** Roda o instalador que download() acabou de conferir. É a única coisa que este app roda. */
  async install(): Promise<void> {
    const ready = this.ready;
    this.ready = undefined;
    if (!ready) throw new Error('nenhum instalador conferido');
    const version = ready.manifest.version;
    // O arquivo que está no disco é conferido de novo, na hora de rodar.
    if (fileSha256(ready.file) !== ready.manifest.sha256) return this.refuse(version, 'the file changed on disk');
    this.note(`update ${version}: starting the installer`);
    await this.launch(ready.file);
  }

  /** Apaga instaladores que sobraram de uma atualização anterior. Só os arquivos que download() cria. */
  tidy(): void {
    let names: string[] = [];
    try {
      names = readdirSync(this.folder);
    } catch {
      return;
    }
    for (const name of names) {
      if (!name.match(/^Pocket-Circus-Setup-\d+\.\d+\.\d+\.exe(\.part)?$/)) continue;
      try {
        rmSync(join(this.folder, name), { force: true });
      } catch {
        /* ainda em uso: sai na próxima abertura */
      }
    }
  }

  /** Garante que o registro existe, para "Abrir o registro de conexões" ter o que mostrar. */
  touchLog(): void {
    if (this.logSize() === 0) this.startLog('');
  }

  /**
   * Todo pedido passa por aqui: só endereço da lista, anotado no registro ANTES de sair (se a anotação falha, o
   * pedido não é feito) e com a resposta anotada na linha seguinte.
   */
  private async ask(method: Method, address: string): Promise<Reply> {
    const url = reachable(address);
    if (!url) {
      this.note(`${method} ${bare(address)}  -> refused: not a project address`);
      throw new Error(`endereço fora da lista: ${bare(address)}`);
    }
    this.note(`${method} ${bare(url)}`);
    let reply: Reply;
    try {
      reply = await this.send(method, url);
    } catch (err) {
      this.note(`  -> error: ${reason(err)}`);
      throw err;
    }
    try {
      this.note(`  -> ${reply.status}${reply.location ? ` ${bare(reply.location)}` : ''}`);
    } catch (err) {
      reply.close();
      throw err;
    }
    return reply;
  }

  /** Um GET que segue os redirecionamentos do GitHub, cada um conferido na lista de endereços. */
  private async open(address: string): Promise<Reply> {
    let at = address;
    for (let hop = 0; hop <= MAX_HOPS; hop++) {
      const reply = await this.ask('GET', at);
      if (reply.status < 300 || reply.status >= 400) return reply;
      reply.close();
      if (!reply.location) throw new Error('redirecionamento sem endereço');
      at = reply.location;
    }
    throw new Error('redirecionamentos demais');
  }

  /** Lê um arquivo pequeno de texto (a ficha). Passou do tamanho, para. */
  private async small(address: string): Promise<string> {
    const reply = await this.open(address);
    try {
      if (reply.status !== 200) throw new Error(`resposta ${reply.status}`);
      const parts: Uint8Array[] = [];
      let size = 0;
      for await (const chunk of reply.body) {
        size += chunk.length;
        if (size > MANIFEST_MAX_BYTES) throw new Error('ficha maior que o esperado');
        parts.push(chunk);
      }
      return Buffer.concat(parts).toString('utf8');
    } finally {
      reply.close();
    }
  }

  private refuse(version: string, why: string): never {
    this.note(`update ${version}: refused, ${why}`);
    throw new Error(`atualização ${version} recusada: ${why}`);
  }

  private logSize(): number {
    try {
      return statSync(this.logFile).size;
    } catch {
      return 0;
    }
  }

  /** Começa o registro: a explicação no alto e, se houver, a primeira linha. */
  private startLog(first: string): void {
    mkdirSync(this.parts.dir, { recursive: true });
    // O "\uFEFF" faz o Bloco de Notas ler os acentos direito.
    writeFileSync(this.logFile, `\uFEFF${this.parts.head()}\n\n${first}`);
  }

  /** Uma linha no registro. Se não der para gravar, dá erro: sem registro, o app não fala com a internet. */
  private note(line: string): void {
    const text = `${stamp(new Date())}  ${line}\n`;
    const size = this.logSize();
    if (size > LOG_MAX_BYTES) renameSync(this.logFile, `${this.logFile}.old`);
    if (size === 0 || size > LOG_MAX_BYTES) this.startLog(text);
    else appendFileSync(this.logFile, text);
  }
}
