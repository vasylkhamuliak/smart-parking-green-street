'use client';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { UserRound } from 'lucide-react';
import type { Account, ApiError, InvitationLink } from '@spgs/shared';
import { LanguageSwitch } from '../i18n/Language';
import { ThemeSwitch } from '../theme/ThemeSwitch';
import { Dialog } from './Dialogs';
import { Workspace } from './Workspace';

async function post(path: string, body: object) {
  const response = await fetch('/api/' + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    const error: ApiError | null = await response.json().catch(() => null);
    throw Error(error?.error.code ?? 'internal');
  }
  return response;
}

type Action = 'signIn' | 'join' | 'register' | 'signOut' | 'invite';
const failure = (error: unknown) => {
  const code = error instanceof Error ? error.message : '';
  switch (code) {
    case 'unauthorized':
    case 'account_conflict':
    case 'invalid_invitation':
    case 'rate_limited':
    case 'forbidden':
      return code;
    default:
      return 'internal';
  }
};

function CredentialsForm({
  register,
  submit,
  busy,
}: {
  register: boolean;
  submit: (account: { username: string; password: string }) => void;
  busy: boolean;
}) {
  const t = useTranslations('access');
  function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    submit({ username: String(fields.get('username')).trim().toLowerCase(), password: String(fields.get('password')) });
  }
  return (
    <form onSubmit={signIn}>
      <label className="field">
        {t('username')}
        <input
          name="username"
          autoComplete="username"
          autoCapitalize="none"
          required
          minLength={3}
          maxLength={32}
          pattern="[a-zA-Z0-9][a-zA-Z0-9._\\-]{2,31}"
          title={t('usernameHint')}
        />
      </label>
      <label className="field">
        {t('password')}
        <input
          name="password"
          type="password"
          autoComplete={register ? 'new-password' : 'current-password'}
          required
          minLength={12}
          maxLength={128}
        />
      </label>
      <button className="primary" disabled={busy}>
        {t(register ? 'register' : 'signIn')}
      </button>
    </form>
  );
}

export function Access({ id }: { id?: string }) {
  const t = useTranslations('access');
  const app = useTranslations('app');
  const [account, setAccount] = useState<Account | null>();
  const [token, setToken] = useState('');
  const [register, setRegister] = useState(true);
  const [busy, setBusy] = useState<Action | null>(null);
  const [error, setError] = useState<ReturnType<typeof failure> | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  async function load(signal?: AbortSignal) {
    try {
      const response = await fetch('/api/auth/account', { cache: 'no-store', signal: signal ?? null });
      if (!response.ok) throw Error('internal');
      const state: { account: Account | null } = await response.json();
      setAccount(state.account);
      setUnavailable(false);
    } catch {
      if (!signal?.aborted) setUnavailable(true);
    }
  }
  useEffect(() => {
    const abort = new AbortController();
    setToken(new URLSearchParams(location.hash.slice(1)).get('invite') ?? '');
    void load(abort.signal);
    return () => abort.abort();
  }, []);

  async function run(action: Action, task: () => Promise<void>) {
    setBusy(action);
    setError(null);
    try {
      await task();
    } catch (error) {
      setError(failure(error));
    } finally {
      setBusy(null);
    }
  }

  function accountMenu(yardId: string, canLeave: () => boolean): ReactNode {
    return (
      <AccountMenu
        account={account!}
        yardId={yardId}
        canLeave={canLeave}
        signOut={() =>
          run('signOut', async () => {
            await post('auth/sign-out', {});
            setAccount(null);
            history.replaceState(null, '', '/');
          })
        }
        busy={busy === 'signOut'}
        error={error}
        clearError={() => setError(null)}
      />
    );
  }

  if (account && !token) return <Workspace {...(id && { id })} accountMenu={accountMenu} />;
  async function join(details: { username: string; password: string } | null) {
    const response = await post('auth/join', { token, account: details });
    const { yardId }: { yardId: string } = await response.json();
    location.replace('/yards/' + encodeURIComponent(yardId));
  }

  return (
    <main>
      <header>
        <strong>{'Green Street'}</strong>
        <div className="spacer" />
        <ThemeSwitch />
        <LanguageSwitch />
      </header>
      <section className="start">
        {unavailable ? (
          <div>
            <p role="alert">{t('internal')}</p>
            <button onClick={() => void load()}>{app('retry')}</button>
          </div>
        ) : account === undefined ? (
          <p role="status">{app('loading')}</p>
        ) : (
          <div className="access-form">
            <h1>{t(token ? 'join' : 'signIn')}</h1>
            {token && account ? (
              <button className="primary" disabled={!!busy} onClick={() => void run('join', () => join(null))}>
                {t('join')}
              </button>
            ) : (
              <CredentialsForm
                register={!!token && register}
                busy={!!busy}
                submit={(details) =>
                  void run(token && register ? 'register' : 'signIn', async () => {
                    if (token && register) return join(details);
                    setAccount((await (await post('auth/sign-in', details)).json()) as Account);
                  })
                }
              />
            )}
            {token && !account && (
              <button
                disabled={!!busy}
                onClick={() => {
                  setRegister(!register);
                  setError(null);
                }}
              >
                {t(register ? 'existing' : 'newAccount')}
              </button>
            )}
            {busy && <p role="status">{app('loading')}</p>}
            {error && <p role="alert">{t(error)}</p>}
            {token && (
              <button
                disabled={!!busy}
                onClick={() => {
                  history.replaceState(null, '', location.pathname);
                  setToken('');
                  setError(null);
                }}
              >
                {app('close')}
              </button>
            )}
          </div>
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
      setLink(location.origin + '/#invite=' + token);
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
