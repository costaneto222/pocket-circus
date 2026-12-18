/**
 * Aviso de versão nova, sem internet. O app não pergunta a ninguém se saiu versão: ele sabe o dia em que foi
 * montado e, passados alguns dias, lembra de conferir. O botão abre no navegador a página com a versão mais
 * nova (o endereço fixo fica em src/main/main.ts). "Depois" esconde o aviso pelo mesmo número de dias.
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
 * O aviso aparece quando a versão tem UPDATE_EVERY_DAYS dias ou mais e o último "Depois" foi há
 * UPDATE_EVERY_DAYS dias ou mais. Um "Depois" com data no futuro (relógio do PC mudou) não segura o aviso.
 */
export function updateDue(builtOn: string, today: string, laterOn?: string): boolean {
  if (!isDay(builtOn) || !isDay(today)) return false;
  if (daysBetween(builtOn, today) < UPDATE_EVERY_DAYS) return false;
  if (!isDay(laterOn)) return true;
  const since = daysBetween(laterOn, today);
  return since < 0 || since >= UPDATE_EVERY_DAYS;
}
