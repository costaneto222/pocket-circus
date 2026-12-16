/**
 * Leitura e gravação de JSON à prova de queda de energia e de arquivo corrompido:
 * grava num arquivo temporário, guarda a versão anterior como .bak e só então troca.
 */
import {
  closeSync,
  copyFileSync,
  existsSync,
  fsyncSync,
  mkdirSync,
  openSync,
  readFileSync,
  renameSync,
  rmSync,
  writeSync,
} from 'node:fs';
import { dirname } from 'node:path';

export type LoadSource = 'ok' | 'backup' | 'reset';

export interface Loaded<T> {
  value: T;
  /** ok = arquivo normal (ou primeira execução); backup = recuperado do .bak; reset = perdido, voltou ao padrão. */
  source: LoadSource;
}

function tryParse(path: string): { found: boolean; ok: boolean; raw?: unknown } {
  if (!existsSync(path)) return { found: false, ok: false };
  try {
    return { found: true, ok: true, raw: JSON.parse(readFileSync(path, 'utf8')) };
  } catch {
    return { found: true, ok: false };
  }
}

export function loadJson<T>(path: string, sanitize: (raw: unknown) => T): Loaded<T> {
  const main = tryParse(path);
  if (main.ok) return { value: sanitize(main.raw), source: 'ok' };

  const backup = tryParse(path + '.bak');
  if (backup.ok) return { value: sanitize(backup.raw), source: 'backup' };

  if (main.found) {
    // Guarda o arquivo estragado para não perder a chance de recuperar à mão.
    try {
      copyFileSync(path, path + '.corrupt');
    } catch {
      /* sem permissão: segue com o padrão */
    }
    return { value: sanitize(undefined), source: 'reset' };
  }
  return { value: sanitize(undefined), source: 'ok' };
}

function renameWithRetry(from: string, to: string): void {
  // No Windows, antivírus e indexador podem segurar o arquivo por um instante.
  let lastError: unknown;
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      renameSync(from, to);
      return;
    } catch (err) {
      lastError = err;
      const until = Date.now() + 20 * (attempt + 1);
      while (Date.now() < until) {
        /* espera curta e síncrona: o arquivo tem poucos KB */
      }
    }
  }
  throw lastError;
}

export function writeJsonAtomic(path: string, value: unknown): void {
  mkdirSync(dirname(path), { recursive: true });
  const tmp = path + '.tmp';
  const fd = openSync(tmp, 'w');
  try {
    writeSync(fd, JSON.stringify(value, null, 2) + '\n', null, 'utf8');
    fsyncSync(fd);
  } finally {
    closeSync(fd);
  }
  if (tryParse(path).ok) copyFileSync(path, path + '.bak');
  try {
    renameWithRetry(tmp, path);
  } catch (err) {
    rmSync(tmp, { force: true });
    throw err;
  }
}

/** Arquivo JSON com gravação adiada: junta várias mudanças seguidas numa gravação só. */
export class JsonFile<T> {
  private pending: { value: T } | undefined;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    private readonly path: string,
    private readonly delayMs = 400,
    private readonly onError: (err: unknown) => void = () => {},
  ) {}

  save(value: T): void {
    this.pending = { value };
    this.timer ??= setTimeout(() => this.flush(), this.delayMs);
  }

  /** Grava já o que estiver pendente (usado ao sair). */
  flush(): void {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = undefined;
    }
    if (!this.pending) return;
    const { value } = this.pending;
    this.pending = undefined;
    try {
      writeJsonAtomic(this.path, value);
    } catch (err) {
      this.onError(err);
    }
  }
}
