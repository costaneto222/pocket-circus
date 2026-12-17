/** Montagem de tela sem innerHTML: todo texto entra como texto, nunca como HTML. */
import { splitBold } from '../shared/engine';

export type Child = Node | string | number | false | null | undefined;

export function $<T extends HTMLElement = HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Elemento #${id} não existe`);
  return el as T;
}

/**
 * Cria um elemento. `class` vira className; `style` é um objeto aplicado pelo CSSOM
 * (permitido pela política de segurança da página); o resto vira atributo.
 */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props?: Record<string, unknown> | null,
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (props) {
    for (const [key, value] of Object.entries(props)) {
      if (value === undefined || value === null || value === false) continue;
      if (key === 'class') el.className = String(value);
      else if (key === 'style') {
        for (const [prop, v] of Object.entries(value as Record<string, string>)) el.style.setProperty(prop, v);
      } else if (value === true) el.setAttribute(key, '');
      else el.setAttribute(key, String(value));
    }
  }
  for (const child of children) {
    if (child === undefined || child === null || child === false) continue;
    el.append(typeof child === 'number' ? String(child) : child);
  }
  return el;
}

/** Pasta dos ícones dos itens e das lembranças, a partir da página (dist/renderer -> dist/assets/items). */
const ICON_DIR = '../assets/items/';

/**
 * Ícone de item ou lembrança (arquivo de data/icons.json, sem ".png"). Enfeite: o nome vem ao lado
 * em texto, então a imagem não tem texto alternativo. Sem arquivo, não mostra nada.
 */
export function icon(file: string | null | undefined, cls = 'ico'): HTMLImageElement | null {
  if (!file) return null;
  return h('img', { class: cls, src: `${ICON_DIR}${file}.png`, alt: '', draggable: 'false', decoding: 'async' });
}

/** Marca de ícone dentro de um texto montado pelas traduções: rich() troca pela imagem de número i. */
export const iconMark = (i: number): string => `${i}`;
const ICON_MARK = /(\d+)/;

/** Texto com trechos em **negrito** e, se houver, marcas de ícone (iconMark) trocadas pelas imagens. */
export function rich(text: string, icons: (HTMLElement | null)[] = []): (string | HTMLElement)[] {
  const pieces = (s: string): (string | HTMLElement)[] =>
    s.split(ICON_MARK).flatMap((p, i): (string | HTMLElement)[] => {
      if (i % 2 === 0) return p ? [p] : [];
      const img = icons[Number(p)];
      return img ? [img.cloneNode(true) as HTMLElement] : [];
    });
  return splitBold(text).flatMap((part) => (part.bold ? [h('b', null, ...pieces(part.text))] : pieces(part.text)));
}

export function isTextInput(el: Element | null): el is HTMLInputElement {
  return el instanceof HTMLInputElement && el.type !== 'range';
}

/** Só os dígitos de um campo numérico, como número limitado. */
export function digits(input: HTMLInputElement, max: number): number {
  const clean = input.value.replace(/\D+/g, '');
  if (clean !== input.value) input.value = clean;
  return Math.min(max, Number(clean) || 0);
}
