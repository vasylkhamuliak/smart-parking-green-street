'use client';
import { useTranslations } from 'next-intl';
import { Moon, Sun } from 'lucide-react';
import { THEME_COOKIE, barColors, pickTheme, type Theme } from './theme';

function toggle() {
  const root = document.documentElement;
  const system: Theme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  const shown = pickTheme(root.dataset.theme) ?? system;
  const next = shown === 'dark' ? 'light' : 'dark';
  // Going back to the system theme clears the choice. Storing it would silently stop following the system.
  const chosen = next === system ? undefined : next;
  if (chosen) root.dataset.theme = chosen;
  else delete root.dataset.theme;
  document.cookie = `${THEME_COOKIE}=${chosen ?? ''}; path=/; max-age=${chosen ? 31536000 : 0}; samesite=lax`;
  for (const { media, color } of barColors(chosen))
    document
      .querySelector<HTMLMetaElement>(`meta[name="theme-color"][media="${media}"]`)
      ?.setAttribute('content', color);
}

/** Holds both names, and CSS shows one. The server does not know the system setting, so it cannot choose. */
export function ThemeSwitch() {
  const t = useTranslations('header');
  return (
    <button className="theme" onClick={toggle}>
      <span className="to-dark" role="img" aria-label={t('dark')} title={t('dark')}>
        <Moon />
      </span>
      <span className="to-light" role="img" aria-label={t('light')} title={t('light')}>
        <Sun />
      </span>
    </button>
  );
}
