'use client';
import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import type { Account, AdminSummary } from '@spgs/shared';
import { useAccount } from '../editor/access-client';
import { PublicHeader } from '../editor/PublicHeader';
import { signInPath } from '../editor/return-path';

const sections = [
  { id: 'review', href: '/admin' },
  { id: 'yards', href: '/admin/yards' },
  { id: 'people', href: '/admin/users' },
] as const;

export interface AdminContext {
  account: Account;
  summary: AdminSummary | null;
  /** Counts again after an action. */
  recount: () => void;
}

/** The frame of administration: who may see it and the row of sections. */
export function AdminFrame({
  section,
  children,
}: {
  section: (typeof sections)[number]['id'];
  children: (context: AdminContext) => ReactNode;
}) {
  const t = useTranslations('admin');
  const app = useTranslations('app');
  const home = useTranslations('home');
  const access = useTranslations('access');
  const { account, unavailable, reload } = useAccount();
  const [summary, setSummary] = useState<AdminSummary | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (account === null) location.replace(signInPath());
  }, [account]);
  useEffect(() => {
    if (!account?.appAdmin) return;
    const abort = new AbortController();
    fetch('/api/admin/summary', { cache: 'no-store', signal: abort.signal })
      .then((response) => (response.ok ? response.json() : Promise.reject()))
      .then(setSummary)
      // Only the counts by the sections are missing then. The list reports its own failure.
      .catch(() => {});
    return () => abort.abort();
  }, [account?.appAdmin, version]);

  return (
    <main>
      <PublicHeader account={account} />
      {account?.appAdmin && (
        <nav className="sections" aria-label={t('sections')}>
          <div className="page">
            {sections.map(({ id, href }) => (
              <Link key={id} href={href} aria-current={id === section ? 'page' : undefined}>
                {t(`section.${id}`)}
                {id === 'review' && !!summary?.pending && <b>{summary.pending}</b>}
              </Link>
            ))}
          </div>
        </nav>
      )}
      {account?.appAdmin ? (
        children({ account, summary, recount: () => setVersion((previous) => previous + 1) })
      ) : (
        <section className="admin">
          <div className="page">
            {account ? (
              <>
                <p>{t('unavailable')}</p>
                <Link className="public-action" href="/">
                  {home('back')}
                </Link>
              </>
            ) : unavailable ? (
              <>
                <p role="alert">{access('internal')}</p>
                <button className="outline-btn" onClick={() => void reload()}>
                  {app('retry')}
                </button>
              </>
            ) : (
              <p role="status">{app('loading')}</p>
            )}
          </div>
        </section>
      )}
    </main>
  );
}
