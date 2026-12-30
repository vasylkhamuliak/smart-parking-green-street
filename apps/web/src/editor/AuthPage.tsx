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

export function AuthPage({ register = false, yard, admin }: { register?: boolean; yard?: string; admin?: boolean }) {
  const t = useTranslations('access');
  const app = useTranslations('app');
  const titles = useTranslations('yards');
  const { account, unavailable, reload } = useAccount();
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ReturnType<typeof failure> | 'badLink' | null>(null);
  const [pasting, setPasting] = useState(false);
  useEffect(() => setToken(inviteFromHash(location.hash)), []);
  const joining = register && (!!token || pasting);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const fields = new FormData(event.currentTarget);
    const credentials = {
      username: String(fields.get('username')).trim().toLowerCase(),
      password: String(fields.get('password')),
    };
    const invitation = token || parseInvitation(fields.get('invite'));
    if (joining && !invitation) return setError('badLink');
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
        location.replace(
          token
            ? '/register#invite=' + token
            : yard
              ? '/yards/' + encodeURIComponent(yard)
              : admin
                ? '/admin'
                : '/yards',
        );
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
      <PublicHeader />
      <Showcase>
        <div className="access-form">
          <h1>{t(register ? 'registerTitle' : 'signIn')}</h1>
          {register && (
            <p>
              {t(!account ? (joining ? 'registerHint' : 'requestHint') : joining ? 'joinAs' : 'signedIn', {
                username: account?.username ?? '',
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
              {titles('title')}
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
                  <label className="field">
                    {t('username')}
                    <input
                      name="username"
                      autoComplete="username"
                      autoCapitalize="none"
                      required
                      minLength={3}
                      maxLength={32}
                      pattern="[a-zA-Z0-9][a-zA-Z0-9._\-]{2,31}"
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
                </>
              )}
              <button className="primary" disabled={busy}>
                {t(joining ? (account ? 'join' : 'register') : register ? 'request' : 'signIn')}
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
