/**
 * Aviso de versão nova. São dois jeitos, e este arquivo só faz as contas dos dois (nada de rede aqui):
 *
 * 1. Sem internet: o app sabe o dia em que foi montado e, passados alguns dias, lembra de conferir. O botão abre
 *    no navegador a página com a versão mais nova (o endereço fixo fica em src/main/main.ts). "Depois" esconde o
 *    aviso pelo mesmo número de dias. Vale quando "Procurar versão nova sozinho" está desligado ou o GitHub não
 *    respondeu nos últimos dias.
 * 2. Com "Procurar versão nova sozinho" ligado, src/main/updater.ts pergunta ao GitHub do projeto qual é a versão
 *    mais nova e, se o jogador pedir, baixa e instala. Daqui saem a comparação de versões e a leitura da ficha
 *    assinada que acompanha cada instalador.
 */

/** Dias da montagem até o primeiro aviso, e de um "Depois" até o aviso voltar (pedido: de 3 a 5 dias). */
export const UPDATE_EVERY_DAYS = 4;

/** Um dia no formato "AAAA-MM-DD". */
export function isDay(v: unknown): v is string {
  if (typeof v !== 'string') return false;
  const m = v.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === mo - 1 && date.getUTCDate() === d;
}

/** O dia de uma data no relógio do PC, "AAAA-MM-DD". */
export function localDay(date: Date): string {
  const two = (n: number): string => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

function utc(day: string): number {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  return Date.UTC(y, m - 1, d);
}

/** Dias inteiros de `from` até `to` (negativo se `to` vem antes). */
export function daysBetween(from: string, to: string): number {
  return Math.round((utc(to) - utc(from)) / 86_400_000);
}

/**
 * O aviso pela idade aparece quando a versão tem UPDATE_EVERY_DAYS dias ou mais, o último "Depois" foi há
 * UPDATE_EVERY_DAYS dias ou mais e o GitHub não respondeu nesse meio tempo (`checkedOn`: o dia da última resposta).
 * Um "Depois" com data no futuro (relógio do PC mudou) não segura o aviso.
 */
export function updateDue(builtOn: string, today: string, laterOn?: string, checkedOn?: string): boolean {
  if (!isDay(builtOn) || !isDay(today)) return false;
  if (daysBetween(builtOn, today) < UPDATE_EVERY_DAYS) return false;
  // O GitHub respondeu há pouco: quem diz se há versão nova é a resposta dele, não o palpite pela idade.
  if (recent(checkedOn, today)) return false;
  return !recent(laterOn, today);
}

/** `day` foi há menos de UPDATE_EVERY_DAYS dias? Dia no futuro (relógio do PC mudou) não conta. */
function recent(day: string | undefined, today: string): boolean {
  if (!isDay(day) || !isDay(today)) return false;
  const since = daysBetween(day, today);
  return since >= 0 && since < UPDATE_EVERY_DAYS;
}

/** O jogador pediu "Depois" há poucos dias: o cartão da versão nova fica guardado (o ponto na bandeja continua). */
export function laterHolds(today: string, laterOn?: string): boolean {
  return recent(laterOn, today);
}

/**
 * Como a versão instalada está diante do GitHub do projeto: `behind` (saiu uma mais nova), `latest` (é a mais
 * nova) ou `unknown` (o app não sabe).
 */
export type VersionStanding = 'behind' | 'latest' | 'unknown';

/**
 * O que o app pode afirmar sobre a própria versão. `latest`: a versão mais nova que o GitHub mostrou, quando é
 * maior que a instalada. `answeredOn`: o dia em que o GitHub respondeu **a esta abertura do app** (a resposta dada
 * a uma versão anterior, ou de antes de fechar e abrir, não vale: entre uma e outra pode ter saído versão).
 * "É a mais nova" só com resposta de poucos dias; sem ela, o app não afirma nada.
 */
export function versionStanding(latest: string | undefined, answeredOn: string | undefined, today: string): VersionStanding {
  if (latest) return 'behind';
  return recent(answeredOn, today) ? 'latest' : 'unknown';
}

/* ------------------------------------------------------------------ versões e a ficha assinada */

/** Versão "1.2.3": três números e mais nada. */
export function parseVersion(v: unknown): [number, number, number] | undefined {
  if (typeof v !== 'string') return undefined;
  const m = v.match(/^(0|[1-9]\d{0,3})\.(0|[1-9]\d{0,3})\.(0|[1-9]\d{0,3})$/);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : undefined;
}

/** `a` é mais nova que `b`? Versão ilegível nunca é "mais nova". */
export function isNewer(a: string, b: string): boolean {
  const x = parseVersion(a);
  const y = parseVersion(b);
  if (!x || !y) return false;
  for (let i = 0; i < 3; i++) {
    if (x[i] !== y[i]) return x[i]! > y[i]!;
  }
  return false;
}

/** Nome do instalador de uma versão (o mesmo de electron-builder.yml). */
export function installerName(version: string): string {
  return `Pocket-Circus-Setup-${version}.exe`;
}

/** Nome da ficha assinada que acompanha o instalador de cada versão. */
export const MANIFEST_NAME = 'update.json';
/** A ficha é um texto pequeno: maior que isto, não é a ficha. */
export const MANIFEST_MAX_BYTES = 4096;
/** Teto do instalador (hoje ele tem uns 110 MB). */
export const INSTALLER_MAX_BYTES = 400 * 1024 * 1024;

/**
 * A ficha de uma versão: qual instalador, de que tamanho, com que soma, e a assinatura do projeto sobre isso
 * tudo. Quem escreve é scripts/update-manifest.mjs, na montagem da versão pelo GitHub.
 */
export interface UpdateManifest {
  v: 1;
  version: string;
  file: string;
  size: number;
  sha256: string;
  /** Assinatura ed25519 de manifestText(), em base64. */
  signature: string;
}

/** Lê a ficha. Qualquer coisa fora do formato exato dá `undefined`. */
export function parseManifest(text: string): UpdateManifest | undefined {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return undefined;
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return undefined;
  const m = raw as Record<string, unknown>;
  if (m.v !== 1 || typeof m.version !== 'string' || !parseVersion(m.version)) return undefined;
  if (m.file !== installerName(m.version)) return undefined;
  if (typeof m.size !== 'number' || !Number.isInteger(m.size) || m.size <= 0 || m.size > INSTALLER_MAX_BYTES) return undefined;
  if (typeof m.sha256 !== 'string' || !m.sha256.match(/^[0-9a-f]{64}$/)) return undefined;
  if (typeof m.signature !== 'string' || !m.signature.match(/^[A-Za-z0-9+/]{86}==$/)) return undefined;
  return { v: 1, version: m.version, file: m.file, size: m.size, sha256: m.sha256, signature: m.signature };
}

/**
 * O texto que a assinatura cobre. A versão entra junto: um instalador antigo, mesmo assinado, não passa por
 * versão nova.
 */
export function manifestText(m: Pick<UpdateManifest, 'version' | 'file' | 'size' | 'sha256'>): string {
  return `pocket-circus-update\nv1\n${m.version}\n${m.file}\n${m.size}\n${m.sha256}\n`;
}
