import type { Metadata, Viewport } from 'next';
import { cookies, headers } from 'next/headers';
import type { ReactNode } from 'react';
import { Language } from '../i18n/Language';
import { LOCALE_COOKIE, pickLocale } from '../i18n/locale';
import { catalogs } from '../i18n/messages';
import { THEME_COOKIE, barColors, pickTheme } from '../theme/theme';
import './style.css';

const requestLocale = async () =>
  pickLocale((await cookies()).get(LOCALE_COOKIE)?.value, (await headers()).get('accept-language'));

const requestTheme = async () => pickTheme((await cookies()).get(THEME_COOKIE)?.value);

export async function generateMetadata(): Promise<Metadata> {
  return { title: catalogs[await requestLocale()].app.title };
}
export async function generateViewport(): Promise<Viewport> {
  return {
    width: 'device-width',
    initialScale: 1,
    viewportFit: 'cover',
    interactiveWidget: 'resizes-content',
    themeColor: barColors(await requestTheme()),
  };
}
export default async function RootLayout({ children }: { children: ReactNode }) {
  const locale = await requestLocale();
  return (
    <html lang={locale} data-theme={await requestTheme()}>
      <body>
        <Language initial={locale}>{children}</Language>
      </body>
    </html>
  );
}
