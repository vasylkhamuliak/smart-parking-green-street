'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { UserRound } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { Account, InvitationLink } from '@spgs/shared';
import { Dialog } from './Dialogs';
import { ApprovalStatus } from './ApprovalStatus';
import { Workspace } from './Workspace';
import { failure, post, useAccount } from './access-client';
import { PublicHeader } from './PublicHeader';

export function Access({ id }: { id?: string }) {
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

  if (account)
    return (
      <Workspace
        {...(id && { id })}
        blocked={
          account.yardAccess === 'APPROVED' ? null : <ApprovalStatus state={account.yardAccess} reload={reload} />
        }
        accountMenu={(yardId, canLeave) => (
          <AccountMenu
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
  canLeave,
  signOut,
  busy,
  error,
  clearError,
}: {
  account: Account;
  yardId: string;
  canLeave: () => boolean;
  signOut: () => Promise<void>;
  busy: boolean;
  error: ReturnType<typeof failure> | null;
  clearError: () => void;
}) {
  const t = useTranslations('access');
  const home = useTranslations('home');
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
      <button aria-label={t('account')} title={t('account')} onClick={() => show(true)}>
        <UserRound />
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
          <p>{account.username}</p>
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
