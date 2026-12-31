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

/** Pasta dos desenhos das habilidades, a partir da página (dist/renderer -> dist/assets/abilities). */
const ABILITY_DIR = '../assets/abilities/';

/** Desenho de uma habilidade (nome interno, como em data/augments.json). Enfeite, como `icon`. */
export function abilityIcon(name: string | null | undefined, cls = 'ico sq'): HTMLImageElement | null {
  if (!name) return null;
  return h('img', { class: cls, src: `${ABILITY_DIR}${name}.png`, alt: '', draggable: 'false', decoding: 'async' });
}

const SVG_NS = 'http://www.w3.org/2000/svg';

/** Alfinete (fixar no topo da fila), em traço como os ícones da barra; o CSS pinta por dentro quando fixado. */
export function pinIcon(): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', 'M8 3h8M10 3v6l-3.5 4h11L14 9V3M12 13v8');
  svg.append(path);
  return svg;
}

/** Marca de ícone dentro de um texto montado pelas traduções: rich() troca pela imagem de número i. */
export const iconMark = (i: number): string => `\uE000${i}\uE001`;
const ICON_MARK = /\uE000(\d+)\uE001/;

/**
 * Texto com trechos em **negrito** e, se houver, marcas de ícone (iconMark) trocadas pelas imagens. O ícone
 * fica grudado na primeira palavra do nome: a linha nunca quebra entre os dois.
 */
export function rich(text: string, icons: (HTMLElement | null)[] = []): (string | HTMLElement)[] {
  const pieces = (s: string): (string | HTMLElement)[] => {
    const parts = s.split(ICON_MARK);
    const out: (string | HTMLElement)[] = [];
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i]!;
      if (i % 2 === 0) {
        if (p) out.push(p);
        continue;
      }
      const img = icons[Number(p)];
      if (!img) continue;
      const after = parts[i + 1] ?? '';
      const word = after.match(/^\S+/)?.[0] ?? '';
      out.push(h('span', { class: 'nw' }, img.cloneNode(true) as HTMLElement, word));
      parts[i + 1] = after.slice(word.length);
    }
    return out;
  };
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
