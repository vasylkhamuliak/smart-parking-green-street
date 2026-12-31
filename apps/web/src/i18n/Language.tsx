'use client';
import { createContext, use, useState, useId, useRef, type ReactNode } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { NextIntlClientProvider, useLocale, useTranslations } from 'next-intl';
import { catalogs, locales, LOCALE_COOKIE, type Locale } from './locale';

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

export function LanguageSwitch() {
  const choose = use(Choose);
  const current = useLocale();
  const t = useTranslations('app');
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        ref={trigger}
        className="languages"
        popoverTarget={id}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={t('language') + ', ' + t('languageName')}
        aria-controls={id}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            menu.current?.showPopover();
          }
        }}
      >
        {t('languageCode')}
        <ChevronDown />
      </button>
      <div
        ref={menu}
        id={id}
        className="language-menu"
        popover="auto"
        role="menu"
        aria-label={t('language')}
        onToggle={(event) => {
          const shown = event.newState === 'open';
          setOpen(shown);
          if (shown) event.currentTarget.querySelector<HTMLButtonElement>('[aria-checked="true"]')?.focus();
        }}
        onKeyDown={(event) => {
          event.stopPropagation();
          const items = Array.from(event.currentTarget.querySelectorAll('button'));
          const index = items.indexOf(document.activeElement as HTMLButtonElement);
          const target = {
            ArrowDown: (index + 1) % items.length,
            ArrowUp: (index + items.length - 1) % items.length,
            Home: 0,
            End: items.length - 1,
          }[event.key];
          if (target !== undefined) {
            event.preventDefault();
            items[target]?.focus();
          } else if (event.key === 'Tab' || event.key === 'Escape') {
            menu.current?.hidePopover();
            trigger.current?.focus();
          }
        }}
      >
        {locales.map((locale) => (
          <button
            key={locale}
            role="menuitemradio"
            tabIndex={-1}
            lang={locale}
            aria-checked={current === locale}
            onClick={() => {
              menu.current?.hidePopover();
              trigger.current?.focus();
              choose(locale);
            }}
          >
            {catalogs[locale].app.languageName}
            {locale === current && <Check />}
          </button>
        ))}
      </div>
    </>
  );
}
