import * as catalogs from './messages';
export { catalogs };
export type Locale = keyof typeof catalogs;
export const locales = Object.keys(catalogs) as Locale[];

declare module 'next-intl' {
  interface AppConfig {
    Locale: Locale;
    Messages: typeof catalogs.uk;
  }
}

export const LOCALE_COOKIE = 'spgs-locale';

const isLocale = (value: string | undefined): value is Locale => locales.some((locale) => locale === value);

/** The stored choice wins, then the browser preference. English for every other language. */
export function pickLocale(cookie: string | undefined, acceptLanguage: string | null): Locale {
  if (isLocale(cookie)) return cookie;
  const preferred = (acceptLanguage ?? '')
    .split(',')
    .map((part) => {
      const [tag = '', ...params] = part.trim().toLowerCase().split(';');
      const quality = params.map((p) => p.trim()).find((p) => p.startsWith('q='));
      return { language: tag.split('-')[0], q: quality ? Number(quality.slice(2)) : 1 };
    })
    .filter(({ q }) => q > 0)
    .sort((a, b) => b.q - a.q)
    .find(({ language }) => isLocale(language));
  return (preferred?.language as Locale | undefined) ?? 'en';
}
