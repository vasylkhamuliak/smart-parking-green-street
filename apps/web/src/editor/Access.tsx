'use client';
import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { ChevronDown, Map as MapIcon } from 'lucide-react';
import type { Account, InvitationLink, YardPage } from '@spgs/shared';
import { Avatar } from './Avatar';
import { Dialog } from './Dialogs';
import { ApprovalStatus } from './ApprovalStatus';
import { Workspace } from './Workspace';
import { failure, post, useAccount } from './access-client';
import { PublicHeader } from './PublicHeader';
import { ParkingMap } from '../parking/ParkingMap';

/** Without `edit` an id opens the parking map of the yard. */
export function Access({ id, edit }: { id?: string; edit?: boolean }) {
  const t = useTranslations('access');
  const app = useTranslations('app');
  const { account, unavailable, reload } = useAccount();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ReturnType<typeof failure> | null>(null);
  useEffect(() => {
    if (account === null) {
      const next = id ? '?yard=' + encodeURIComponent(id) : '';
      location.replace('/login' + next);
    }
  }, [account, id]);

  // The list of yards starts at the map of the latest one. Without a yard it stays here to create the first.
  const [recent, setRecent] = useState<'checking' | 'none'>('checking');
  const signedIn = !!account;
  useEffect(() => {
    if (id || !signedIn) return;
    const abort = new AbortController();
    void fetch('/api/yards?recent=1', { cache: 'no-store', signal: abort.signal })
      .then((response) => (response.ok ? (response.json() as Promise<YardPage>) : null))
      .then((page) => {
        const latest = page?.items[0]?.id;
        if (latest) location.replace('/yards/' + encodeURIComponent(latest));
        else setRecent('none');
      })
      .catch(() => !abort.signal.aborted && setRecent('none'));
    return () => abort.abort();
  }, [id, signedIn]);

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

  if (account && id && !edit) return <ParkingMap key={id} yardId={id} account={account} />;
  if (account && (id || recent === 'none'))
    return (
      <Workspace
        {...(id && { id })}
        blocked={
          account.yardAccess === 'APPROVED' ? null : <ApprovalStatus state={account.yardAccess} reload={reload} />
        }
        accountMenu={(yardId, canLeave, controls) => (
          <AccountMenu
            controls={controls}
            account={account}
            yardId={yardId}
            canLeave={canLeave}
            signOut={signOut}
            busy={busy}
            error={error}
            clearError={() => setError(null)}
          />
        )}
      />
    );
  return (
    <main>
      <PublicHeader />
      <section className="start">
        {unavailable ? (
          <div>
            <p role="alert">{t('internal')}</p>
            <button onClick={() => void reload()}>{app('retry')}</button>
          </div>
        ) : (
          <p role="status">{app('loading')}</p>
        )}
      </section>
    </main>
  );
}

function AccountMenu({
  account,
  yardId,
  controls,
  canLeave,
  signOut,
  busy,
  error,
  clearError,
}: {
  account: Account;
  yardId: string;
  controls: ReactNode;
  canLeave: () => boolean;
  signOut: () => Promise<void>;
  busy: boolean;
  error: ReturnType<typeof failure> | null;
  clearError: () => void;
}) {
  const t = useTranslations('access');
  const home = useTranslations('home');
  const parking = useTranslations('parking');
  const [open, show] = useState(false);
  const [link, setLink] = useState('');
  const [issuing, setIssuing] = useState(false);
  const [issueError, setIssueError] = useState<ReturnType<typeof failure> | null>(null);
  async function invite() {
    setIssuing(true);
    setIssueError(null);
    try {
      const { token }: InvitationLink = await (
        await post('yards/' + encodeURIComponent(yardId) + '/invitations', {})
      ).json();
      setLink(location.origin + '/register#invite=' + token);
    } catch (error) {
      setIssueError(failure(error));
    } finally {
      setIssuing(false);
    }
  }
  return (
    <>
      {yardId && (
        <Link
          className="access-link parking-link"
          href={'/yards/' + encodeURIComponent(yardId)}
          aria-label={parking('title')}
          title={parking('title')}
          onClick={(event) => !canLeave() && event.preventDefault()}
        >
          <MapIcon className="lucide" />
        </Link>
      )}
      {controls}
      <button className="account-button" aria-label={t('account')} title={t('account')} onClick={() => show(true)}>
        <Avatar name={account.name} />
        <ChevronDown />
      </button>
      {open && (
        <Dialog
          title={t('account')}
          close={() => {
            show(false);
            clearError();
            setLink('');
            setIssueError(null);
          }}
        >
          <p>{account.name}</p>
          {yardId && (
            <Link
              className="access-link parking-shortcut"
              href={'/yards/' + encodeURIComponent(yardId)}
              onClick={(event) => !canLeave() && event.preventDefault()}
            >
              <MapIcon />
              {parking('title')}
            </Link>
          )}
          <Link className="access-link" href="/" onClick={(event) => !canLeave() && event.preventDefault()}>
            {home('back')}
          </Link>
          {account.appAdmin && (
            <Link className="access-link" href="/admin" onClick={(event) => !canLeave() && event.preventDefault()}>
              {t('adminLink')}
            </Link>
          )}
          {yardId && !link && (
            <button className="primary" disabled={issuing} onClick={() => void invite()}>
              {t('invite')}
            </button>
          )}
          {link && (
            <label className="field">
              {t('inviteLink')}
              <input readOnly value={link} onFocus={(event) => event.currentTarget.select()} />
            </label>
          )}
          {(issueError || error) && <p role="alert">{t(issueError ?? error!)}</p>}
          <button
            disabled={busy}
            onClick={() => {
              if (canLeave()) void signOut();
            }}
          >
            {t('signOut')}
          </button>
        </Dialog>
      )}
    </>
  );
}
