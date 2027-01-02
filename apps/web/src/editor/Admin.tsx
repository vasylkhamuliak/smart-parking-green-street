'use client';
import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { Inbox, LayoutGrid, Map, Users } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { AdminSummary } from '@spgs/shared';
import { useAccount } from './access-client';
import { PublicHeader } from './PublicHeader';

const sections = [
  { id: 'overview', href: '/admin', icon: LayoutGrid },
  { id: 'requests', href: '/admin/requests', icon: Inbox },
  { id: 'yards', href: '/admin/yards', icon: Map },
  { id: 'users', href: '/admin/users', icon: Users },
] as const;

export type Section = (typeof sections)[number]['id'];

/** The frame of administration: who may see it, the section row, the title and the footer. */
export function Admin({
  section,
  title,
  children,
}: {
  section: Section;
  title: string;
  children: (summary: AdminSummary | null, refresh: () => void) => ReactNode;
}) {
  const t = useTranslations('admin');
  const app = useTranslations('app');
  const home = useTranslations('home');
  const yards = useTranslations('yards');
  const { account, unavailable, reload } = useAccount();
  const [summary, setSummary] = useState<AdminSummary | null>(null);
  const [failed, setFailed] = useState(false);
  const [version, setVersion] = useState(0);
  const refresh = () => setVersion((previous) => previous + 1);

  useEffect(() => {
    if (account === null) location.replace('/login?next=admin');
  }, [account]);
  useEffect(() => {
    if (!account?.appAdmin) return;
    const abort = new AbortController();
    setFailed(false);
    fetch('/api/admin/summary', { cache: 'no-store', signal: abort.signal })
      .then((response) => (response.ok ? response.json() : Promise.reject()))
      .then(setSummary)
      .catch(() => {
        if (!abort.signal.aborted) setFailed(true);
      });
    return () => abort.abort();
  }, [account?.appAdmin, version]);

  return (
    <main>
      <PublicHeader account={account} />
      {account?.appAdmin && (
        <nav className="sections" aria-label={t('sections')}>
          <div className="page">
            {sections.map(({ id, href, icon: Icon }) => (
              <Link key={id} href={href} aria-current={id === section ? 'page' : undefined}>
                <Icon />
                {t(`section.${id}`)}
                {id === 'requests' && !!summary?.pending && <b>{summary.pending}</b>}
              </Link>
            ))}
          </div>
        </nav>
      )}
      <section className="admin">
        <div className="page">
          {account?.appAdmin ? (
            <>
              <h1>{title}</h1>
              {failed && (
                <div className="row">
                  <p role="alert">{t('failed')}</p>
                  <button onClick={refresh}>{app('retry')}</button>
                </div>
              )}
              {children(summary, refresh)}
            </>
          ) : account ? (
            <div>
              <p>{t('unavailable')}</p>
              <Link className="public-action" href="/">
                {home('back')}
              </Link>
            </div>
          ) : unavailable ? (
            <div>
              <p role="alert">{t('failed')}</p>
              <button onClick={() => void reload()}>{app('retry')}</button>
            </div>
          ) : (
            <p role="status">{app('loading')}</p>
          )}
        </div>
        <footer className="page">
          <Link href="/">{home('back')}</Link>
          <Link href="/yards">{yards('title')}</Link>
          <span>{'Green Street'}</span>
        </footer>
      </section>
    </main>
  );
}
