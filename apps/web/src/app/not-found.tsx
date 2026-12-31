'use client';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { LanguageSwitch } from '../i18n/Language';
import { ThemeSwitch } from '../theme/ThemeSwitch';

/** Replaces the page of Next.js, whose inline styles the content security policy blocks. */
export default function NotFound() {
  const t = useTranslations('notFound');
  return (
    <main>
      <header>
        <strong>{'Green Street'}</strong>
        <ThemeSwitch />
        <LanguageSwitch />
      </header>
      <section className="start">
        <div>
          <h1>{t('title')}</h1>
          <p>{t('text')}</p>
          <Link className="public-action" href="/">
            {t('back')}
          </Link>
        </div>
      </section>
    </main>
  );
}
