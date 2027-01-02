'use client';
import { useEffect, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import type { Account } from '@spgs/shared';
import { toSignIn, useAccount } from '../editor/access-client';
import { PublicHeader } from '../editor/PublicHeader';

/** A page that needs an account: the header, the row of sections, and the content once the account is known. */
export function SignedIn({
  yardId,
  nav,
  children,
}: {
  /** The yard of the page, for the menu. */
  yardId?: string;
  nav?: ReactNode;
  children: (account: Account) => ReactNode;
}) {
  const app = useTranslations('app');
  const access = useTranslations('access');
  const { account, unavailable, reload } = useAccount();
  useEffect(() => {
    if (account === null) toSignIn();
  }, [account]);
  return (
    <main className="cabinet-page">
      <PublicHeader account={account} {...(yardId && { yardId })} />
      {nav}
      <section className="admin">
        <div className="page cabinet">
          {account ? (
            children(account)
          ) : unavailable ? (
            <Failed text={access('internal')} retry={() => void reload()} />
          ) : (
            <p role="status">{app('loading')}</p>
          )}
        </div>
      </section>
    </main>
  );
}

export function Failed({ text, retry }: { text: string; retry: () => void }) {
  const app = useTranslations('app');
  return (
    <div className="desk-note">
      <p role="alert">{text}</p>
      <button className="outline-btn" onClick={retry}>
        {app('retry')}
      </button>
    </div>
  );
}
