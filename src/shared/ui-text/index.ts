/** Textos da tela na língua escolhida. */
import type { Lang } from '../i18n';
import { en } from './en';
import { es } from './es';
import { ptBR, type UiText } from './pt-BR';
import { ru } from './ru';

export type { UiText };

const TEXTS: Record<Lang, UiText> = { 'pt-BR': ptBR, en, es, ru };

export function uiText(lang: Lang): UiText {
  return TEXTS[lang] ?? ptBR;
}
