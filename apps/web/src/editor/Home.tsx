'use client';
import { useEffect } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import preview from '@spgs/yard/demo.json';
import { parseYardDocument } from '@spgs/yard';
import { PublicHeader } from './PublicHeader';
import { YardModel } from './YardModel';
import { inviteFromHash, useAccount } from './access-client';

const parsed = parseYardDocument(preview);
if (!parsed.ok) throw new Error('Invalid demo yard');
const { yard, snapshot } = parsed.document;
export function Home() {
  const t = useTranslations();
  // Unknown or unreachable counts as a guest: the public links always work.
  const { account } = useAccount();
  useEffect(() => {
    const invite = inviteFromHash(location.hash);
    if (invite) location.replace('/register#invite=' + invite);
  }, []);

  return (
    <main>
      <PublicHeader />
      <section className="start">
        <div className="home">
          <div className="home-copy">
            <h1>{t('home.title')}</h1>
            <p>{t('home.description')}</p>
          </div>
          <YardModel yard={yard} {...(snapshot && { snapshot })} label={t('home.plan')} />
          <div className="home-actions">
            <div className="actions">
              <Link className="public-action primary" href="/demo">
                {t('start.demo')}
              </Link>
              <Link className="public-action" href="/yards">
                {t('yards.title')}
              </Link>
            </div>
            <nav className="actions" aria-label={t('access.account')}>
              {account ? (
                <>
                  <p>{t('access.signedIn', { username: account.username })}</p>
                  {account.appAdmin && (
                    <Link className="public-action" href="/admin">
                      {t('access.adminLink')}
                    </Link>
                  )}
                </>
              ) : (
                <>
                  <Link className="public-action" href="/login">
                    {t('access.signIn')}
                  </Link>
                  <Link className="public-action" href="/register">
                    {t('access.registerTitle')}
                  </Link>
                </>
              )}
            </nav>
          </div>
        </div>
      </section>
    </main>
  );
}
