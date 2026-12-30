'use client';
import { createContext, use, useState, type ReactNode } from 'react';
import { Languages } from 'lucide-react';
import { NextIntlClientProvider, useLocale, useTranslations } from 'next-intl';
import { LOCALE_COOKIE, type Locale } from './locale';
import { catalogs } from './messages';

const Choose = createContext<(locale: Locale) => void>(() => {});

/**
 * Holds the language on the client. A server refresh would load the route from the current address,
 * which the editor changes itself, and mount the editor again without its unsaved edits.
 */
export function Language({ initial, children }: { initial: Locale; children: ReactNode }) {
  const [locale, set] = useState(initial);
  function choose(next: Locale) {
    set(next);
    document.cookie = `${LOCALE_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
    document.documentElement.lang = next;
    document.title = catalogs[next].app.title;
  }
  return (
    <Choose value={choose}>
      <NextIntlClientProvider locale={locale} messages={catalogs[locale]} timeZone="Europe/Kyiv">
        {children}
      </NextIntlClientProvider>
    </Choose>
  );
}

// Each name is written in its own language, so it is the same in both message files and stays out of them.
const names = { uk: ['УКР', 'Українська'], en: ['EN', 'English'] } as const;

/**
 * Both languages with the current one marked, so the switch cannot be read the other way round. A narrow editor header
 * shows only an icon that changes the language.
 */
export function LanguageSwitch() {
  const choose = use(Choose);
  const current = useLocale();
  const t = useTranslations('app');
  return (
    <div className="languages" role="group" aria-label={t('language')}>
      {Object.entries(names).map(([locale, [short, name]]) => (
        <button
          key={locale}
          lang={locale}
          aria-label={name}
          title={name}
          aria-pressed={locale === current}
          onClick={() => choose(locale as Locale)}
        >
          <Languages />
          <span>{short}</span>
        </button>
      ))}
    </div>
  );
}
