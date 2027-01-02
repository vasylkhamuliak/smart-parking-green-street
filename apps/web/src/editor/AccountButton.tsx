'use client';
import { useId, useState } from 'react';
import Link from 'next/link';
import { ChevronDown, House, LogOut, Map, Search, Settings } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { Account } from '@spgs/shared';
import { Avatar } from './Avatar';
import { failure, post } from './access-client';

/** The signed-in person in the header of the pages outside a yard: where to go, and sign-out. */
export function AccountButton({ account }: { account: Account }) {
  const t = useTranslations('access');
  const home = useTranslations('home');
  const yards = useTranslations('yards');
  const find = useTranslations('find');
  const menu = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ReturnType<typeof failure> | null>(null);

  async function signOut() {
    setBusy(true);
    setError(null);
    try {
      await post('auth/sign-out', {});
      // The searches of administration are kept there, and they name people.
      sessionStorage.clear();
      location.replace('/');
    } catch (error) {
      setError(failure(error));
      setBusy(false);
    }
  }

  return (
    <>
      <button className="account-button" aria-label={t('account')} title={t('account')} popoverTarget={menu}>
        <Avatar name={account.name} />
        <ChevronDown />
      </button>
      <div id={menu} className="menu" popover="auto">
        <p>
          {account.name}
          {account.username !== account.name && <small>{account.username}</small>}
        </p>
        <Link href="/">
          <House />
          {home('back')}
        </Link>
        <Link href="/yards">
          <Map />
          {yards('title')}
        </Link>
        <Link href="/yards/find">
          <Search />
          {find('title')}
        </Link>
        {account.appAdmin && (
          <Link href="/admin">
            <Settings />
            {t('adminLink')}
          </Link>
        )}
        {error && <p role="alert">{t(error)}</p>}
        <button disabled={busy} onClick={() => void signOut()}>
          <LogOut />
          {t('signOut')}
        </button>
      </div>
    </>
  );
}
