'use client';
import { useEffect, useState, type FormEvent } from 'react';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { failure, inviteFromHash, post, useAccount } from './access-client';
import { PublicHeader } from './PublicHeader';
import { Showcase } from './Showcase';

function parseInvitation(link: FormDataEntryValue | null) {
  if (typeof link !== 'string') return '';
  try {
    return inviteFromHash(new URL(link).hash);
  } catch {
    return '';
  }
}

/** `next` is the page to open after sign-in, checked by the caller. */
export function AuthPage({
  register = false,
  next = null,
  invited = false,
}: {
  register?: boolean;
  next?: string | null;
  /** Starts with the field for an invitation. */
  invited?: boolean;
}) {
  const t = useTranslations('access');
  const app = useTranslations('app');
  const titles = useTranslations('cabinet');
  const { account, unavailable, reload } = useAccount();
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ReturnType<typeof failure> | 'badLink' | 'mismatch' | null>(null);
  const [reveal, setReveal] = useState(false);
  const [pasting, setPasting] = useState(invited);
  useEffect(() => {
    const readInvitation = () => setToken(inviteFromHash(location.hash));
    readInvitation();
    window.addEventListener('hashchange', readInvitation);
    return () => window.removeEventListener('hashchange', readInvitation);
  }, []);
  const joining = register && (!!token || pasting);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const fields = new FormData(event.currentTarget);
    const value = (name: string) => String(fields.get(name) ?? '');
    const password = value('password');
    // A signed-in person joins without these fields.
    const credentials = register
      ? { name: value('name').trim(), email: value('email').trim().toLowerCase(), password }
      : { username: value('username').trim().toLowerCase(), password };
    const invitation = token || parseInvitation(fields.get('invite'));
    if (joining && !invitation) return setError('badLink');
    if (register && !account && value('repeat') !== password) return setError('mismatch');
    setBusy(true);
    setError(null);
    try {
      if (register && !joining) {
        await post('auth/register', credentials);
        location.replace('/yards');
      } else if (register) {
        const response = await post('auth/join', { token: invitation, account: account ? null : credentials });
        const { yardId }: { yardId: string } = await response.json();
        location.replace('/yards/' + encodeURIComponent(yardId));
      } else {
        await post('auth/sign-in', credentials);
        location.replace(token ? '/register#invite=' + token : (next ?? '/open'));
      }
    } catch (error) {
      setError(failure(error));
      setBusy(false);
    }
  }

  const hash = token ? '#invite=' + token : '';
  const needsCredentials = !register || !account;
  return (
    <main>
      <PublicHeader account={account} />
      <Showcase>
        <div className="access-form">
          <h1>{t(!register ? 'signIn' : account && joining ? 'join' : 'registerTitle')}</h1>
          {register && (
            <p>
              {t(!account ? (joining ? 'registerHint' : 'createHint') : joining ? 'joinAs' : 'signedIn', {
                username: account?.name ?? '',
              })}
            </p>
          )}
          {register && unavailable ? (
            <div>
              <p role="alert">{t('internal')}</p>
              <button onClick={() => void reload()}>{app('retry')}</button>
            </div>
          ) : register && account === undefined ? (
            <p role="status">{app('loading')}</p>
          ) : register && account && !joining ? (
            <Link className="public-action primary" href="/yards">
              {titles('section.yards')}
            </Link>
          ) : (
            <form onSubmit={(event) => void submit(event)}>
              {joining && !token && (
                <label className="field">
                  {t('invitation')}
                  <input name="invite" type="url" autoComplete="off" required />
                </label>
              )}
              {needsCredentials && (
                <>
                  {register ? (
                    <>
                      <label className="field">
                        {t('name')}
                        <input name="name" autoComplete="name" required maxLength={60} />
                      </label>
                      <label className="field">
                        {t('email')}
                        <input
                          name="email"
                          type="email"
                          autoComplete="email"
                          required
                          maxLength={254}
                          pattern=".+@.+\..+"
                        />
                      </label>
                    </>
                  ) : (
                    <label className="field">
                      {t('login')}
                      <input
                        name="username"
                        spellCheck={false}
                        autoComplete="username"
                        autoCapitalize="none"
                        required
                        maxLength={254}
                      />
                    </label>
                  )}
                  <label className="field">
                    {t('password')}
                    <input
                      name="password"
                      aria-describedby={register ? 'password-length' : undefined}
                      type={reveal ? 'text' : 'password'}
                      autoComplete={register ? 'new-password' : 'current-password'}
                      required
                      minLength={10}
                      maxLength={128}
                    />
                  </label>
                  {register && <small id="password-length">{t('minPassword')}</small>}
                  {register && (
                    <label className="field">
                      {t('repeatPassword')}
                      <input
                        name="repeat"
                        type={reveal ? 'text' : 'password'}
                        autoComplete="new-password"
                        required
                        maxLength={128}
                      />
                    </label>
                  )}
                  <label className="check">
                    <input type="checkbox" checked={reveal} onChange={(event) => setReveal(event.target.checked)} />
                    {t('showPassword')}
                  </label>
                </>
              )}
              <button className="primary" disabled={busy}>
                {t(joining ? (account ? 'join' : 'register') : register ? 'createAccount' : 'signIn')}
              </button>
            </form>
          )}
          {register && !token && (
            <button
              className="access-link"
              type="button"
              onClick={() => {
                setPasting(!pasting);
                setError(null);
              }}
            >
              {t(pasting ? 'noInvite' : 'haveInvite')}
            </button>
          )}
          {busy && <p role="status">{app('loading')}</p>}
          {error && <p role="alert">{t(error)}</p>}
          {(!register || !account) && (
            <Link className="access-link" href={(register ? '/login' : '/register') + hash}>
              {t(register ? 'existing' : 'registerTitle')}
            </Link>
          )}
        </div>
      </Showcase>
    </main>
  );
}
