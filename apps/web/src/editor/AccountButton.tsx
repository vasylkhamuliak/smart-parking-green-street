'use client';
import { useEffect, useId, useState, type MouseEvent } from 'react';
import Link from 'next/link';
import { Car, ChevronDown, LogOut, Map, Settings, UserRound, Users } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { Account, ManagedYard } from '@spgs/shared';
import { Avatar } from './Avatar';
import { PhoneNotice } from './PhoneNotice';
import { failure, signOut } from './access-client';

/** More yards than this are reached from the list of yards. */
const MANAGED = 3;

/** The signed-in person in the header of every page: the cabinet, the yards they administer, and sign-out. */
export function AccountButton({
  account,
  yardId,
  canLeave = () => true,
}: {
  account: Account;
  /** The yard on the screen. Its administrator manages this one from here. */
  yardId?: string;
  /** Asks before unsaved changes are lost. */
  canLeave?: () => boolean;
}) {
  const t = useTranslations('access');
  const cabinet = useTranslations('cabinet');
  const menu = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ReturnType<typeof failure> | null>(null);
  const [managed, setManaged] = useState<ManagedYard[]>([]);

  useEffect(() => {
    const abort = new AbortController();
    fetch('/api/account/managed', { cache: 'no-store', signal: abort.signal })
      .then((response) => (response.ok ? response.json() : Promise.reject()))
      .then(({ items }: { items: ManagedYard[] }) => setManaged(items))
      // The menu works without these links, which the page of a yard has too.
      .catch(() => {});
    return () => abort.abort();
  }, [account.id]);

  const here = managed.find(({ id }) => id === yardId);
  const shown = here ? [here] : managed.slice(0, MANAGED);
  const guard = (event: MouseEvent) => {
    if (!canLeave()) event.preventDefault();
  };
  async function leave() {
    if (!canLeave()) return;
    setBusy(true);
    setError(null);
    try {
      await signOut();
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
        <Link href="/yards" onClick={guard}>
          <Map />
          {cabinet('section.yards')}
        </Link>
        <Link href="/cars" onClick={guard}>
          <Car />
          {cabinet('section.cars')}
        </Link>
        <Link href="/profile" onClick={guard}>
          <UserRound />
          {cabinet('section.profile')}
        </Link>
        {(shown.length > 0 || account.appAdmin) && <hr />}
        {shown.map(({ id, name, pending }) => (
          <Link key={id} href={`/yards/${id}/manage`} onClick={guard}>
            <Users />
            <span>
              {cabinet('manage')}
              <small>{name}</small>
            </span>
            {pending > 0 && <b className="count">{pending}</b>}
          </Link>
        ))}
        {account.appAdmin && (
          <Link href="/admin" onClick={guard}>
            <Settings />
            {t('adminLink')}
          </Link>
        )}
        <hr />
        {error && <p role="alert">{t(error)}</p>}
        <button disabled={busy} onClick={() => void leave()}>
          <LogOut />
          {t('signOut')}
        </button>
      </div>
      {account.phoneNotice && <PhoneNotice accountId={account.id} guard={guard} />}
    </>
  );
}
