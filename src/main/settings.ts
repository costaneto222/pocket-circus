/** Configurações da janela (posição, tamanho, opacidade, modo) e contas de enquadramento na tela. */
import { isLangChoice, type LangChoice } from '../shared/i18n';
import { isDay } from '../shared/update';
import type { Mode, ResizeEdge } from '../shared/types';

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Settings {
  v: 2;
  mode: Mode;
  /** Opacidade do fundo do painel, de 0.3 a 1. */
  opacity: number;
  bounds: Partial<Record<Mode, Rect>>;
  /** A dica da primeira execução já foi vista. */
  tipSeen: boolean;
  /** Clicar no painel não tira o foco do jogo (só pega o teclado ao digitar). */
  keepGameFocus: boolean;
  /**
   * Preenche herói, ouro e itens com o que o Dota envia pelo canal oficial. Ligado por
   * padrão, mas só tem efeito no PC onde a integração foi instalada (existe o gsi.json).
   */
  gsiLive: boolean;
  /** Grava em arquivo tudo o que o Dota envia, para estudar um patch novo (desligado por padrão). */
  gsiProbe: boolean;
  /**
   * "Olhar a loja": com isto ligado, o app tira uma foto da tela quando o jogador aperta o atalho ou o botão,
   * para reconhecer os itens da loja do mercador. Vem ligado (decisão do Costa em 29/12/2026): o app continua
   * só olhando a pedido, e o interruptor da engrenagem desliga (src/main/shop-eye.ts).
   */
  shopEye: boolean;
  /**
   * O cartão que explica "Olhar a loja" já apareceu uma vez. Como a opção vem ligada, na primeira abertura o
   * jogador fica sabendo o que ela faz e como desligar.
   */
  shopSeen: boolean;
  /** Idioma da tela: 'auto' segue o Windows. */
  lang: LangChoice;
  /** Dia ("AAAA-MM-DD") do último "Depois" no aviso de versão nova (src/shared/update.ts). */
  updateLaterOn?: string;
  /**
   * "Procurar versão nova sozinho": ao abrir e uma vez por dia, o app pergunta ao GitHub do projeto qual é a
   * versão mais nova. Vem ligado (decisão do Costa em 29/12/2026); o menu do ícone da bandeja desliga. Baixar e
   * instalar só acontece quando o jogador aperta "Atualizar agora" (src/main/updater.ts).
   */
  updateCheck: boolean;
  /**
   * O cartão que explica "Procurar versão nova sozinho" já apareceu uma vez. Como a opção vem ligada, na
   * primeira abertura o jogador fica sabendo o que ela faz e como desligar, antes do primeiro pedido.
   */
  updateSeen: boolean;
  /** Dia ("AAAA-MM-DD") da última resposta do GitHub sobre a versão mais nova. */
  updateCheckedOn?: string;
}

export const OPACITY = { min: 0.3, max: 1 };

export const MIN_SIZE: Record<Mode, { width: number; height: number }> = {
  compact: { width: 280, height: 300 },
  full: { width: 720, height: 460 },
};

export const DEFAULT_SIZE: Record<Mode, { width: number; height: number }> = {
  compact: { width: 320, height: 700 },
  full: { width: 1060, height: 740 },
};

export function defaultSettings(): Settings {
  return {
    v: 2,
    mode: 'compact',
    opacity: 0.9,
    bounds: {},
    tipSeen: false,
    keepGameFocus: true,
    gsiLive: true,
    gsiProbe: false,
    shopEye: true,
    shopSeen: false,
    lang: 'auto',
    updateCheck: true,
    updateSeen: false,
  };
}

export function clampOpacity(v: unknown): number {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : defaultSettings().opacity;
  return Math.round(Math.min(OPACITY.max, Math.max(OPACITY.min, n)) * 100) / 100;
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function rect(v: unknown): Rect | undefined {
  if (!isObject(v)) return undefined;
  const nums = [v.x, v.y, v.width, v.height];
  if (!nums.every((n) => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) < 100_000)) return undefined;
  const [x, y, width, height] = nums as [number, number, number, number];
  if (width <= 0 || height <= 0) return undefined;
  return { x: Math.round(x), y: Math.round(y), width: Math.round(width), height: Math.round(height) };
}

export function sanitizeSettings(raw: unknown): Settings {
  const s = defaultSettings();
  if (!isObject(raw)) return s;
  if (raw.mode === 'compact' || raw.mode === 'full') s.mode = raw.mode;
  if (raw.opacity !== undefined) s.opacity = clampOpacity(raw.opacity);
  if (isObject(raw.bounds)) {
    for (const mode of ['compact', 'full'] as const) {
      const r = rect(raw.bounds[mode]);
      if (r) s.bounds[mode] = r;
    }
  }
  if (typeof raw.tipSeen === 'boolean') s.tipSeen = raw.tipSeen;
  if (typeof raw.keepGameFocus === 'boolean') s.keepGameFocus = raw.keepGameFocus;
  if (typeof raw.gsiLive === 'boolean') s.gsiLive = raw.gsiLive;
  // Na versão 1, "gsiProbe" era a sonda que precedeu o preenchimento. Ao atualizar, a gravação
  // em arquivo começa desligada: o preenchimento não precisa dela.
  if (raw.v === 2 && typeof raw.gsiProbe === 'boolean') s.gsiProbe = raw.gsiProbe;
  if (typeof raw.shopEye === 'boolean') s.shopEye = raw.shopEye;
  if (typeof raw.shopSeen === 'boolean') s.shopSeen = raw.shopSeen;
  if (isLangChoice(raw.lang)) s.lang = raw.lang;
  if (isDay(raw.updateLaterOn)) s.updateLaterOn = raw.updateLaterOn;
  if (typeof raw.updateCheck === 'boolean') s.updateCheck = raw.updateCheck;
  if (typeof raw.updateSeen === 'boolean') s.updateSeen = raw.updateSeen;
  if (isDay(raw.updateCheckedOn)) s.updateCheckedOn = raw.updateCheckedOn;
  return s;
}

function overlap(a: Rect, b: Rect): number {
  const w = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? w * h : 0;
}

/** Posição inicial: compacto na lateral esquerda, completo no centro. */
export function defaultBounds(mode: Mode, area: Rect): Rect {
  const size = DEFAULT_SIZE[mode];
  const width = Math.min(size.width, area.width);
  if (mode === 'compact') {
    const top = Math.min(96, Math.round(area.height * 0.1));
    // Deixa livre a parte de baixo, onde ficam o minimapa e a barra do herói.
    const height = Math.max(MIN_SIZE.compact.height, Math.min(size.height, Math.round(area.height * 0.62)));
    return { x: area.x + 12, y: area.y + top, width, height: Math.min(height, area.height - top) };
  }
  const height = Math.min(size.height, area.height);
  return {
    x: area.x + Math.round((area.width - width) / 2),
    y: area.y + Math.round((area.height - height) / 2),
    width,
    height,
  };
}

/**
 * Garante que a janela cabe inteira num monitor que existe agora.
 * `areas` são os retângulos dos monitores; o primeiro é o principal.
 */
export function fitBounds(wanted: Rect | undefined, mode: Mode, areas: Rect[]): Rect {
  const primary = areas[0];
  if (!primary) return wanted ?? { x: 0, y: 0, ...DEFAULT_SIZE[mode] };
  if (!wanted) return defaultBounds(mode, primary);

  let area = primary;
  let best = 0;
  for (const a of areas) {
    const o = overlap(wanted, a);
    if (o > best) {
      best = o;
      area = a;
    }
  }
  if (best === 0) return defaultBounds(mode, primary);

  const min = MIN_SIZE[mode];
  const width = Math.min(area.width, Math.max(min.width, wanted.width));
  const height = Math.min(area.height, Math.max(min.height, wanted.height));
  const x = Math.min(area.x + area.width - width, Math.max(area.x, wanted.x));
  const y = Math.min(area.y + area.height - height, Math.max(area.y, wanted.y));
  return { x, y, width, height };
}

/** Novo retângulo ao arrastar uma borda por (dx, dy), respeitando o tamanho mínimo. */
export function resizeRect(start: Rect, edge: ResizeEdge, dx: number, dy: number, mode: Mode): Rect {
  const min = MIN_SIZE[mode];
  let { x, y, width, height } = start;
  if (edge.includes('e')) width = Math.max(min.width, start.width + dx);
  if (edge.includes('s')) height = Math.max(min.height, start.height + dy);
  if (edge.includes('w')) {
    width = Math.max(min.width, start.width - dx);
    x = start.x + start.width - width;
  }
  if (edge.includes('n')) {
    height = Math.max(min.height, start.height - dy);
    y = start.y + start.height - height;
  }
  return { x, y, width, height };
}
