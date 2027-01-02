'use client';
import type { ReactNode } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import type { Account } from '@spgs/shared';
import { SignedIn } from './SignedIn';

const sections = [
  { id: 'yards', href: '/yards' },
  { id: 'cars', href: '/cars' },
  { id: 'profile', href: '/profile' },
] as const;

/** The pages of a person: their yards, cars and profile. */
export function Cabinet({
  section,
  children,
}: {
  section: (typeof sections)[number]['id'];
  children: (account: Account) => ReactNode;
}) {
  const t = useTranslations('cabinet');
  return (
    <SignedIn
      nav={
        <nav className="sections" aria-label={t('sections')}>
          <div className="page">
            {sections.map(({ id, href }) => (
              <Link key={id} href={href} aria-current={id === section ? 'page' : undefined}>
                {t(`section.${id}`)}
              </Link>
            ))}
          </div>
        </nav>
      }
    >
      {children}
    </SignedIn>
  );
}
