/**
 * Receptor do Game State Integration (GSI), o canal oficial em que o próprio Dota envia o
 * estado da partida para um endereço que o jogador configura.
 *
 * O app não se conecta a lugar nenhum: ele só ESCUTA em 127.0.0.1 (este PC), e só no PC
 * onde a integração foi instalada. Cada pacote, sem a chave, sem o nome e os
 * identificadores do jogador e sem o texto do chat, vai para o preenchimento automático.
 * Com a opção "Gravar o que o jogo envia" ligada (desligada por padrão), ele também é
 * guardado em arquivo, para estudar o que um patch novo mudou.
 *
 * Este arquivo não conhece nenhuma pasta do jogo: a porta e o token vêm de um arquivo
 * na pasta de dados do app.
 */
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { join } from 'node:path';

/** Único endereço em que o receptor escuta: a própria máquina. */
const LOOPBACK = '127.0.0.1';
const REDACTED = '[omitido]';

export interface GsiConfig {
  port: number;
  token: string;
}

export const GSI_LIMITS = {
  /** Tamanho máximo de um pacote do jogo. */
  maxBody: 1024 * 1024,
  /** Teto do que a sonda guarda em disco, somando todas as sessões. */
  maxFiles: 1200,
  maxBytes: 80 * 1024 * 1024,
  /** Durante a partida, mesmo sem mudança, guarda um retrato a cada tanto (para ver o ouro andando). */
  snapshotEveryMs: 30_000,
  /** Intervalo mínimo entre dois retratos, para uma rajada de mudanças não encher o disco. */
  snapshotMinGapMs: 2_000,
  /** Intervalo mínimo entre gravações do mapa de campos. */
  flushEveryMs: 5_000,
  /** Profundidade do mapa de campos. */
  keyDepth: 5,
};

export interface GsiCounters {
  /** Pacotes aceitos (token certo). */
  packets: number;
  /** Retratos completos gravados. */
  saved: number;
  /** Pedidos recusados, por motivo. */
  rejected: Record<string, number>;
  /** O teto de disco foi atingido: segue contando, mas não grava mais retratos. */
  full: boolean;
  /** Momento do último pacote aceito. */
  lastAt: number | null;
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

export function sanitizeGsiConfig(raw: unknown): GsiConfig | undefined {
  if (!isObject(raw)) return undefined;
  const { port, token } = raw;
  if (typeof port !== 'number' || !Number.isInteger(port) || port < 1024 || port > 65535) return undefined;
  if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{16,128}$/.test(token)) return undefined;
  return { port, token };
}

/** Lê a porta e o token. O app nunca escreve esse arquivo: quem cria é quem instala a integração. */
export function loadGsiConfig(path: string): GsiConfig | undefined {
  try {
    return sanitizeGsiConfig(JSON.parse(readFileSync(path, 'utf8')));
  } catch {
    return undefined;
  }
}

/** Comparação que leva o mesmo tempo acerte ou erre, para o token não vazar pelo relógio. */
function sameToken(given: unknown, expected: string): boolean {
  if (typeof given !== 'string') return false;
  let diff = given.length ^ expected.length;
  for (let i = 0; i < expected.length; i++) diff |= (given.charCodeAt(i) || 0) ^ expected.charCodeAt(i);
  return diff === 0;
}

const ID_KEY = /^(steam_?id|account_?id)$/i;
const NAME_KEY = /^(name|player_?name|persona_?name)$/i;
const PLAYER_KEY = /^player\d*$/i;

/**
 * Tira do pacote o que identifica a pessoa: os identificadores da Steam, e o nome onde
 * ele é o de um jogador (dentro de um bloco "player" ou ao lado de um identificador).
 * Nomes de herói e de item ficam.
 */
export function redact(value: unknown, depth = 0, inPlayer = false): unknown {
  if (depth > 12) return REDACTED;
  if (Array.isArray(value)) return value.map((v) => redact(v, depth + 1, inPlayer));
  if (!isObject(value)) return value;
  const out: Record<string, unknown> = {};
  const personal = inPlayer || Object.keys(value).some((k) => ID_KEY.test(k));
  for (const [key, v] of Object.entries(value)) {
    if (ID_KEY.test(key) || (personal && NAME_KEY.test(key))) out[key] = REDACTED;
    else out[key] = redact(v, depth + 1, inPlayer || PLAYER_KEY.test(key));
  }
  return out;
}

/** O texto que os jogadores escrevem no chat não fica em lugar nenhum. */
export function dropChat(payload: Record<string, unknown>): void {
  if (!Array.isArray(payload.events)) return;
  for (const event of payload.events) {
    if (isObject(event) && 'message' in event) event.message = REDACTED;
  }
}

function example(v: unknown): string {
  const text = typeof v === 'string' ? v : JSON.stringify(v);
  return text.length > 60 ? `${text.slice(0, 57)}...` : text;
}

/** Anota cada campo visto ("hero.name", "items.slot0.name"...) com um exemplo do valor. */
function collectKeys(value: unknown, path: string, depth: number, into: Map<string, string>): void {
  if (Array.isArray(value)) {
    if (!into.has(`${path}[]`)) into.set(`${path}[]`, `lista com ${value.length}`);
    if (depth > 0 && value.length > 0) collectKeys(value[0], `${path}[]`, depth - 1, into);
    return;
  }
  if (!isObject(value)) {
    if (!into.has(path)) into.set(path, example(value));
    return;
  }
  if (depth <= 0) {
    if (!into.has(path)) into.set(path, '{...}');
    return;
  }
  for (const [key, v] of Object.entries(value)) collectKeys(v, path ? `${path}.${key}` : key, depth - 1, into);
}

function names(value: unknown, into: string[], depth = 0): void {
  if (depth > 4 || !isObject(value)) return;
  if (typeof value.name === 'string') into.push(value.name);
  for (const v of Object.values(value)) names(v, into, depth + 1);
}

/** Muda quando muda algo que vale um retrato novo: formato do pacote, fase do jogo, herói ou itens. */
export function signature(payload: Record<string, unknown>): string {
  const shape: string[] = [];
  for (const [key, v] of Object.entries(payload)) {
    if (key === 'previously' || key === 'added') continue;
    shape.push(isObject(v) ? `${key}(${Object.keys(v).sort().join(',')})` : key);
  }
  const map = isObject(payload.map) ? payload.map : {};
  const hero = isObject(payload.hero) ? payload.hero : {};
  const items: string[] = [];
  names(payload.items, items);
  return JSON.stringify([shape.sort(), map.name, map.customgamename, map.game_state, hero.name, hero.level, items.sort()]);
}

export interface ReceiverOptions {
  config: GsiConfig;
  /** Pasta da sonda (dentro da pasta de dados do app). */
  dir: string;
  /** Começa gravando em arquivo? (padrão: não) */
  record?: boolean;
  /** Um pacote aceito, já limpo (sem chave, identificadores e chat). */
  onPacket?: (payload: Record<string, unknown>) => void;
  /** Um pedido foi recusado (chave errada, pedido de navegador...). */
  onRefused?: () => void;
  onError?: (where: string, err: unknown) => void;
  limits?: Partial<typeof GSI_LIMITS>;
  now?: () => number;
}

export type StartResult = 'listening' | 'busy' | 'error';

export class GsiReceiver {
  readonly counters: GsiCounters = { packets: 0, saved: 0, rejected: {}, full: false, lastAt: null };
  private server: Server | undefined;
  private readonly limits: typeof GSI_LIMITS;
  private readonly now: () => number;
  private readonly keys = new Map<string, string>();
  private sessionDir = '';
  private files = 0;
  private bytes = 0;
  private lastSignature = '';
  private lastSnapshotAt = 0;
  private lastFlushAt = 0;
  private dirty = false;
  private startedAt = 0;
  private recording = false;

  constructor(private readonly options: ReceiverOptions) {
    this.limits = { ...GSI_LIMITS, ...options.limits };
    this.now = options.now ?? Date.now;
  }

  /** Porta em que está escutando (útil nos testes, que pedem uma porta livre qualquer). */
  get port(): number | undefined {
    const address = this.server?.address();
    return address && typeof address === 'object' ? address.port : undefined;
  }

  /** Endereço em que está escutando. */
  get address(): string | undefined {
    const address = this.server?.address();
    return address && typeof address === 'object' ? address.address : undefined;
  }

  /** Pedidos recusados, somando todos os motivos. */
  get refused(): number {
    return Object.values(this.counters.rejected).reduce((sum, n) => sum + n, 0);
  }

  get listening(): boolean {
    return Boolean(this.server?.listening);
  }

  /** Está guardando os pacotes em arquivo. */
  get isRecording(): boolean {
    return this.recording;
  }

  /**
   * Liga ou desliga a gravação em arquivo. Cada vez que liga, nasce uma sessão nova.
   * Devolve se ficou gravando (falha ao ler a pasta deixa a gravação desligada).
   */
  setRecording(on: boolean): boolean {
    if (on === this.recording) return on;
    if (!on) {
      this.flush(true);
      this.recording = false;
      return false;
    }
    try {
      this.scanDisk();
    } catch (err) {
      this.options.onError?.('sonda: pasta', err);
      return false;
    }
    this.startedAt = this.now();
    this.keys.clear();
    this.lastSignature = '';
    this.lastSnapshotAt = 0;
    this.lastFlushAt = 0;
    this.dirty = false;
    this.recording = true;
    return true;
  }

  start(): Promise<StartResult> {
    if (this.server) return Promise.resolve('listening');
    const server = createServer((req, res) => {
      try {
        this.handle(req, res);
      } catch (err) {
        this.options.onError?.('sonda: pedido', err);
        if (!res.headersSent) res.writeHead(500, { Connection: 'close' });
        res.end();
      }
    });
    server.maxConnections = 8;
    server.requestTimeout = 5_000;
    server.headersTimeout = 5_000;
    server.keepAliveTimeout = 15_000;

    return new Promise<StartResult>((resolve) => {
      const failed = (err: NodeJS.ErrnoException): void => {
        if (err.code !== 'EADDRINUSE') this.options.onError?.('sonda: escuta', err);
        resolve(err.code === 'EADDRINUSE' ? 'busy' : 'error');
      };
      server.once('error', failed);
      // Só a própria máquina: nunca um endereço da rede.
      server.listen({ port: this.options.config.port, host: LOOPBACK, exclusive: true }, () => {
        server.off('error', failed);
        server.on('error', (err) => this.options.onError?.('sonda: servidor', err));
        this.server = server;
        if (this.options.record) this.setRecording(true);
        resolve('listening');
      });
    });
  }

  stop(): Promise<void> {
    const server = this.server;
    this.server = undefined;
    this.setRecording(false);
    if (!server) return Promise.resolve();
    return new Promise<void>((resolve) => {
      server.close(() => resolve());
      server.closeAllConnections();
    });
  }

  /** Soma o que já está guardado, para o teto valer entre uma sessão e outra. */
  private scanDisk(): void {
    const { dir } = this.options;
    mkdirSync(dir, { recursive: true });
    this.sessionDir = '';
    this.files = 0;
    this.bytes = 0;
    for (const session of readdirSync(dir, { withFileTypes: true })) {
      if (!session.isDirectory()) continue;
      for (const file of readdirSync(join(dir, session.name))) {
        this.files++;
        this.bytes += statSync(join(dir, session.name, file)).size;
      }
    }
    // Sobram sempre dois arquivos para o resumo e o mapa de campos da sessão.
    this.counters.full = this.files >= this.limits.maxFiles - 2 || this.bytes >= this.limits.maxBytes;
  }

  /** A pasta da sessão só nasce quando há o que guardar. */
  private session(): string {
    if (!this.sessionDir) {
      const stamp = new Date(this.startedAt).toISOString().replace(/[:.]/g, '-');
      this.sessionDir = join(this.options.dir, stamp);
      mkdirSync(this.sessionDir, { recursive: true });
    }
    return this.sessionDir;
  }

  private reject(res: ServerResponse, code: number, reason: string): void {
    this.counters.rejected[reason] = (this.counters.rejected[reason] ?? 0) + 1;
    this.dirty = this.recording;
    if (!res.headersSent) res.writeHead(code, { Connection: 'close' });
    res.end();
    this.flush(false);
    this.options.onRefused?.();
  }

  private handle(req: IncomingMessage, res: ServerResponse): void {
    if (req.socket.remoteAddress !== LOOPBACK) return this.reject(res, 403, 'origem de fora do PC');
    if (req.method !== 'POST') return this.reject(res, 405, 'método');
    // Navegadores mandam "Origin"; o Dota não. Fecha a porta para páginas da web.
    if (req.headers.origin !== undefined) return this.reject(res, 403, 'pedido de navegador');
    const host = (req.headers.host ?? LOOPBACK).replace(/:\d+$/, '');
    if (host !== LOOPBACK && host !== 'localhost') return this.reject(res, 403, 'endereço');

    const chunks: Buffer[] = [];
    let size = 0;
    let done = false;
    const tooBig = (): void => {
      done = true;
      this.counters.rejected['pacote grande demais'] = (this.counters.rejected['pacote grande demais'] ?? 0) + 1;
      this.dirty = this.recording;
      // Responde e derruba a conexão, sem ler o resto.
      res.writeHead(413, { Connection: 'close' });
      res.end(() => req.socket.destroy());
      this.flush(false);
      this.options.onRefused?.();
    };
    if (Number(req.headers['content-length'] ?? 0) > this.limits.maxBody) return tooBig();
    req.on('data', (chunk: Buffer) => {
      if (done) return;
      size += chunk.length;
      if (size > this.limits.maxBody) return tooBig();
      chunks.push(chunk);
    });
    req.on('error', () => {
      done = true;
    });
    req.on('end', () => {
      if (done) return;
      done = true;
      let payload: unknown;
      try {
        payload = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      } catch {
        return this.reject(res, 400, 'não é JSON');
      }
      if (!isObject(payload)) return this.reject(res, 400, 'não é um objeto');
      const auth = isObject(payload.auth) ? payload.auth.token : undefined;
      if (!sameToken(auth, this.options.config.token)) return this.reject(res, 401, 'token');

      // Responde logo: o jogo só espera um "recebi".
      res.writeHead(200, { 'Content-Type': 'text/plain' });
      res.end('ok');
      delete payload.auth;
      const clean = redact(payload) as Record<string, unknown>;
      dropChat(clean);
      this.counters.packets++;
      this.counters.lastAt = this.now();
      if (this.recording) {
        try {
          this.record(clean);
        } catch (err) {
          this.options.onError?.('sonda: gravação', err);
        }
      }
      try {
        this.options.onPacket?.(clean);
      } catch (err) {
        this.options.onError?.('sonda: pacote', err);
      }
    });
  }

  private record(clean: Record<string, unknown>): void {
    const now = this.now();
    this.dirty = true;

    for (const [key, v] of Object.entries(clean)) {
      if (key === 'previously' || key === 'added') {
        if (!this.keys.has(key)) this.keys.set(key, '{...}');
      } else collectKeys(v, key, this.limits.keyDepth - 1, this.keys);
    }

    const sig = signature(clean);
    const since = now - this.lastSnapshotAt;
    // Fora de partida (menu do jogo) não há por que repetir o mesmo retrato.
    const due = isObject(clean.map) && since >= this.limits.snapshotEveryMs;
    const changed = sig !== this.lastSignature && (this.counters.saved === 0 || since >= this.limits.snapshotMinGapMs);
    if (!this.counters.full && (changed || due)) {
      const text = JSON.stringify({ recebido_em: new Date(now).toISOString(), pacote: clean }, null, 1);
      const file = `retrato-${String(this.counters.saved + 1).padStart(4, '0')}.json`;
      writeFileSync(join(this.session(), file), text);
      this.counters.saved++;
      this.files++;
      this.bytes += Buffer.byteLength(text);
      this.lastSignature = sig;
      this.lastSnapshotAt = now;
      if (this.files >= this.limits.maxFiles - 2 || this.bytes >= this.limits.maxBytes) this.counters.full = true;
    }
    this.flush(false);
  }

  /** Grava o resumo e o mapa de campos (de tempos em tempos, e ao parar). */
  private flush(force: boolean): void {
    if (!this.dirty || !this.recording) return;
    const now = this.now();
    if (!force && now - this.lastFlushAt < this.limits.flushEveryMs) return;
    this.lastFlushAt = now;
    this.dirty = false;
    try {
      const c = this.counters;
      const resumo = {
        iniciou_em: new Date(this.startedAt).toISOString(),
        ultimo_pacote_em: c.lastAt ? new Date(c.lastAt).toISOString() : null,
        pacotes_aceitos: c.packets,
        retratos_gravados: c.saved,
        recusados_por_motivo: c.rejected,
        limite_de_disco_atingido: c.full,
      };
      writeFileSync(join(this.session(), 'resumo.json'), JSON.stringify(resumo, null, 1));
      const campos = Object.fromEntries([...this.keys].sort(([a], [b]) => a.localeCompare(b)));
      writeFileSync(join(this.session(), 'campos.json'), JSON.stringify(campos, null, 1));
    } catch (err) {
      this.options.onError?.('sonda: resumo', err);
    }
  }
}
