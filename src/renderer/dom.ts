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

/** Texto com trechos em **negrito**. */
export function rich(text: string): (string | HTMLElement)[] {
  return splitBold(text).map((part) => (part.bold ? h('b', null, part.text) : part.text));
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
