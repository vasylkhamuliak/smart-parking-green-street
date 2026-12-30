'use client';
import { useState } from 'react';
import Link from 'next/link';
import { UserRound } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { Account } from '@spgs/shared';
import { Dialog } from './Dialogs';
import { failure, post } from './access-client';

/** The signed-in person in the header of the pages outside a yard: where to go, and sign-out. */
export function AccountButton({ account }: { account: Account }) {
  const t = useTranslations('access');
  const home = useTranslations('home');
  const yards = useTranslations('yards');
  const [open, show] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ReturnType<typeof failure> | null>(null);

  async function signOut() {
    setBusy(true);
    setError(null);
    try {
      await post('auth/sign-out', {});
      location.replace('/');
    } catch (error) {
      setError(failure(error));
      setBusy(false);
    }
  }

  return (
    <>
      <button className="account-button" aria-label={t('account')} title={t('account')} onClick={() => show(true)}>
        <UserRound />
        <span>{account.name}</span>
      </button>
      {open && (
        <Dialog
          title={t('account')}
          close={() => {
            show(false);
            setError(null);
          }}
        >
          <p>{account.name}</p>
          {account.username !== account.name && <p>{account.username}</p>}
          <Link className="access-link" href="/" onClick={() => show(false)}>
            {home('back')}
          </Link>
          <Link className="access-link" href="/yards">
            {yards('title')}
          </Link>
          {account.appAdmin && (
            <Link className="access-link" href="/admin" onClick={() => show(false)}>
              {t('adminLink')}
            </Link>
          )}
          {error && <p role="alert">{t(error)}</p>}
          <button disabled={busy} onClick={() => void signOut()}>
            {t('signOut')}
          </button>
        </Dialog>
      )}
    </>
  );
}
