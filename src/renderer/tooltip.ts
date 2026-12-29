/**
 * Balão "o que este item faz": aparece quando o mouse para em cima de um item (qualquer elemento com
 * `data-tip`) e some quando ele sai. Fica dentro da janela, não recebe clique e nunca pega o foco.
 */
import { $ } from './dom';

/** O conteúdo do balão de um item (nome em `data-tip`); `null` = este item não tem balão. */
export type TipContent = (name: string, el: HTMLElement) => Node[] | null;

/** Tempo com o mouse parado em cima do item até o balão aparecer. */
const SHOW_MS = 250;
/** Folga entre o item e o balão, e entre o balão e a borda da janela. */
const GAP = 6;
const MARGIN = 8;
const MAX_WIDTH = 340;
/** Depois de clique, rolagem ou tecla, o balão só volta quando o mouse anda de verdade (em pixels). */
const WAKE_PX = 4;

let content: TipContent = () => null;
/** O item debaixo do mouse. */
let target: HTMLElement | null = null;
/** O item do balão que está na tela. */
let shown: HTMLElement | null = null;
let timer = 0;
let mouse = { x: -1, y: -1 };
/** Onde o mouse estava quando o balão foi calado (clique, rolagem, tecla). */
let muted: { x: number; y: number } | null = null;

const tipOf = (el: Element | null): HTMLElement | null => el?.closest<HTMLElement>('[data-tip]') ?? null;

function hide(): void {
  window.clearTimeout(timer);
  timer = 0;
  if (!shown) return;
  shown = null;
  const box = $('tt');
  box.hidden = true;
  box.replaceChildren();
}

/**
 * Põe o balão embaixo do item ou, sem espaço, em cima; sempre dentro da janela. Se não cabe inteiro de nenhum
 * dos lados, usa a altura toda da janela a partir do lado mais folgado e passa por cima do item (o nome e o
 * ícone dele estão no cabeçalho do balão): texto cortado no meio da frase é pior. Só quando nem a janela
 * inteira dá, o fim do texto some num degradê (`cut`).
 */
function place(box: HTMLElement, at: DOMRect): void {
  const vw = document.documentElement.clientWidth;
  const vh = document.documentElement.clientHeight;
  const width = Math.min(MAX_WIDTH, vw - 2 * MARGIN);
  box.style.setProperty('width', `${width}px`);
  box.style.removeProperty('max-height');
  box.classList.remove('cut');
  const height = box.offsetHeight;
  const below = vh - at.bottom - GAP - MARGIN;
  const above = at.top - GAP - MARGIN;
  const whole = Math.max(48, vh - 2 * MARGIN);
  const used = Math.min(height, whole);
  let top: number;
  if (height <= below) top = at.bottom + GAP;
  else if (height <= above) top = at.top - GAP - height;
  else top = below >= above ? vh - MARGIN - used : MARGIN;
  box.classList.toggle('cut', height > whole);
  box.style.setProperty('max-height', `${whole}px`);
  box.style.setProperty('top', `${Math.max(MARGIN, Math.min(top, vh - MARGIN - used))}px`);
  box.style.setProperty('left', `${Math.max(MARGIN, Math.min(at.left, vw - MARGIN - width))}px`);
}

function show(el: HTMLElement): void {
  window.clearTimeout(timer);
  timer = 0;
  const nodes = el.isConnected ? content(el.dataset.tip ?? '', el) : null;
  if (!nodes?.length) {
    hide();
    return;
  }
  const box = $('tt');
  box.replaceChildren(...nodes);
  box.hidden = false;
  place(box, el.getBoundingClientRect());
  shown = el;
}

/** O mouse está em cima deste item (ou de nenhum). */
function over(el: HTMLElement | null): void {
  if (el === target) return;
  target = el;
  window.clearTimeout(timer);
  timer = 0;
  if (!el) hide();
  // Com um balão já aberto, passar para o item do lado troca na hora.
  else if (shown) show(el);
  else timer = window.setTimeout(() => show(el), SHOW_MS);
}

/**
 * Cala o balão até o mouse andar de novo: o clique e a rolagem mexem na tela debaixo do mouse parado, e com o
 * "clique atravessa" ligado a janela deixa de receber o mouse (o balão ficaria na tela para sempre).
 */
export function hideTip(): void {
  muted = { ...mouse };
  target = null;
  hide();
}

/**
 * Depois de a tela ser refeita: o item do balão pode ter sido trocado por outro elemento igual. Se o mouse
 * continua em cima do mesmo item, o balão fica; senão, some.
 */
export function refreshTip(): void {
  if (!shown || shown.isConnected) return;
  const name = shown.dataset.tip;
  const el = tipOf(document.elementFromPoint(mouse.x, mouse.y));
  if (el && el.dataset.tip === name) {
    shown = el;
    target = el;
  } else {
    target = null;
    hide();
  }
}

export function wireTips(build: TipContent): void {
  content = build;
  document.addEventListener('mousemove', (e) => {
    mouse = { x: e.clientX, y: e.clientY };
    if (muted) {
      if (Math.abs(mouse.x - muted.x) < WAKE_PX && Math.abs(mouse.y - muted.y) < WAKE_PX) return;
      muted = null;
    }
    over(tipOf(e.target as Element));
  });
  document.documentElement.addEventListener('mouseleave', () => over(null));
  for (const type of ['pointerdown', 'wheel', 'scroll', 'keydown']) document.addEventListener(type, hideTip, { capture: true, passive: true });
  window.addEventListener('blur', hideTip);
  document.addEventListener('visibilitychange', hideTip);
}
