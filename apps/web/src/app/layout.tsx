import type { Metadata } from 'next';
import { cookies, headers } from 'next/headers';
import type { ReactNode } from 'react';
import { Language } from '../i18n/Language';
import { LOCALE_COOKIE, pickLocale } from '../i18n/locale';
import { catalogs } from '../i18n/messages';
import './style.css';

const requestLocale = async () =>
  pickLocale((await cookies()).get(LOCALE_COOKIE)?.value, (await headers()).get('accept-language'));

export async function generateMetadata(): Promise<Metadata> {
  return { title: catalogs[await requestLocale()].app.title };
}
export const viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  interactiveWidget: 'resizes-content',
};
export default async function RootLayout({ children }: { children: ReactNode }) {
  const locale = await requestLocale();
  return (
    <html lang={locale}>
      <body>
        <Language initial={locale}>{children}</Language>
      </body>
    </html>
  );
}
