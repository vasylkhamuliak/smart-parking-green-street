'use client';
import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { TEXT_LIMIT } from '@spgs/yard';
import type { DirectoryPage, JoinState } from '@spgs/shared';
import { failure, post, useAccount } from './access-client';
import { PublicHeader } from './PublicHeader';
import { signInPath } from './return-path';

type Items = DirectoryPage['items'];

/** The yards that their administrators show, by name, and the request to join one. */
export function FindYard() {
  const t = useTranslations('find');
  const app = useTranslations('app');
  const access = useTranslations('access');
  const home = useTranslations('home');
  const yards = useTranslations('yards');
  const { account, unavailable, reload } = useAccount();
  const [text, setText] = useState('');
  /** The text of the shown results, which further pages continue. */
  const [searched, setSearched] = useState('');
  const [items, setItems] = useState<Items | null>(null);
  const [after, setAfter] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ReturnType<typeof failure> | null>(null);

  useEffect(() => {
    if (account === null) location.replace(signInPath());
  }, [account]);

  async function search(query: string, cursor: string | null) {
    setBusy(true);
    setError(null);
    try {
      const params = new URLSearchParams({ query, ...(cursor && { after: cursor }) });
      const response = await fetch('/api/yards/directory?' + params, { cache: 'no-store' });
      if (!response.ok) throw Error((await response.json()).error.code);
      const page: DirectoryPage = await response.json();
      setItems((previous) => [...(cursor ? (previous ?? []) : []), ...page.items]);
      setAfter(page.nextAfter);
      setSearched(query);
    } catch (error) {
      setError(failure(error));
    } finally {
      setBusy(false);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (text.trim().length >= 2) void search(text.trim(), null);
  }

  async function ask(id: string) {
    setBusy(true);
    setError(null);
    try {
      const response = await post('yards/' + encodeURIComponent(id) + '/join-requests', {});
      const { state } = (await response.json()) as { state: JoinState };
      setItems((previous) => previous && previous.map((item) => (item.id === id ? { ...item, state } : item)));
    } catch (error) {
      setError(failure(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main>
      <PublicHeader account={account} />
      <section className="admin">
        <div className="page">
          {account ? (
            <div className="card">
              <h1>{t('title')}</h1>
              <p className="card-note">{t('hint')}</p>
              <form className="find" onSubmit={submit}>
                <label className="field">
                  {t('name')}
                  <input
                    value={text}
                    minLength={2}
                    maxLength={TEXT_LIMIT}
                    required
                    onChange={(event) => setText(event.target.value)}
                  />
                </label>
                <button className="primary" disabled={busy}>
                  {t('search')}
                </button>
              </form>
              {error && <p role="alert">{access(error)}</p>}
              {items && !items.length && <p className="card-note">{t('empty')}</p>}
              <ul className="people">
                {items?.map((item) => (
                  <li key={item.id}>
                    <span className="person">
                      {item.name}
                      {item.address && <small>{item.address}</small>}
                      {item.state !== 'none' && <small role="status">{t(`state.${item.state}`)}</small>}
                    </span>
                    {item.state === 'member' ? (
                      <Link className="public-action" href={'/yards/' + item.id}>
                        {t('open')}
                      </Link>
                    ) : (
                      item.state !== 'waiting' && (
                        <button className="outline-btn" disabled={busy} onClick={() => void ask(item.id)}>
                          {t('ask')}
                        </button>
                      )
                    )}
                  </li>
                ))}
              </ul>
              {after && (
                <button className="outline-btn" disabled={busy} onClick={() => void search(searched, after)}>
                  {yards('more')}
                </button>
              )}
            </div>
          ) : unavailable ? (
            <div>
              <p role="alert">{access('internal')}</p>
              <button onClick={() => void reload()}>{app('retry')}</button>
            </div>
          ) : (
            <p role="status">{app('loading')}</p>
          )}
        </div>
        <footer className="page">
          <Link href="/">{home('back')}</Link>
          <Link href="/yards">{yards('title')}</Link>
          <span>{'Green Street'}</span>
        </footer>
      </section>
    </main>
  );
}
