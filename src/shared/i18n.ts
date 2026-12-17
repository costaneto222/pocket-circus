/** Línguas do app: a da tela e a variante dos nomes do jogo, escolhidas pelas línguas do Windows. */

/** Língua da tela do app. */
export type Lang = 'pt-BR' | 'en' | 'es' | 'ru';

/** Variante dos nomes do jogo (itens, habilidades, chefes): o Dota separa o espanhol da Espanha e o da América Latina. */
export type NameLang = 'pt-BR' | 'en' | 'es-ES' | 'es-419' | 'ru';

/** Escolha guardada nas configurações: 'auto' segue o Windows. */
export type LangChoice = 'auto' | Lang;

export const LANGS: readonly Lang[] = ['pt-BR', 'en', 'es', 'ru'];

/** Nome de cada língua escrito nela mesma (aparece igual em qualquer idioma da tela). */
export const LANG_NAMES: Record<Lang, string> = {
  'pt-BR': 'Português (Brasil)',
  en: 'English',
  es: 'Español',
  ru: 'Русский',
};

export function isLangChoice(v: unknown): v is LangChoice {
  return v === 'auto' || LANGS.includes(v as Lang);
}

/** Partes de uma etiqueta de língua ("es-ES", "pt_BR", "es-Latn-MX"): língua e região, em minúsculas e maiúsculas. */
function parts(locale: string): { base: string; region: string | undefined } {
  const tags = locale.trim().split(/[-_]/);
  const base = (tags[0] ?? '').toLowerCase();
  const region = tags.slice(1).find((t) => /^([a-z]{2}|\d{3})$/i.test(t));
  return { base, region: region?.toUpperCase() };
}

const BY_BASE: Record<string, Lang> = { pt: 'pt-BR', es: 'es', ru: 'ru', en: 'en' };

/** A primeira língua da lista que o app tem; nenhuma serve: inglês. */
export function pickLang(locales: readonly string[]): Lang {
  for (const locale of locales) {
    const lang = BY_BASE[parts(locale).base];
    if (lang) return lang;
  }
  return 'en';
}

/** Variante dos nomes do jogo para a língua da tela: espanhol da Espanha só se o primeiro espanhol do Windows for es-ES. */
export function nameLang(lang: Lang, locales: readonly string[]): NameLang {
  if (lang !== 'es') return lang;
  const spanish = locales.map(parts).find((p) => p.base === 'es');
  return spanish?.region === 'ES' ? 'es-ES' : 'es-419';
}
