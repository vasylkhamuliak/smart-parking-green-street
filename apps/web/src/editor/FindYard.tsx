'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ChevronLeft, Plus, Search } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { TEXT_LIMIT } from '@spgs/yard';
import type { DirectoryPage, JoinState } from '@spgs/shared';
import { Cabinet } from '../cabinet/Cabinet';
import { failure, post } from './access-client';

type Items = DirectoryPage['items'];

export function FindYard() {
  return <Cabinet section="yards">{() => <Directory />}</Cabinet>;
}

/** The yards that their administrators show, by name, and the request to join one. */
function Directory() {
  const t = useTranslations('find');
  const app = useTranslations('app');
  const access = useTranslations('access');
  const cabinet = useTranslations('cabinet');
  const yards = useTranslations('yards');
  const [text, setText] = useState('');
  /** The results and the text they answer, which further pages continue. */
  const [found, setFound] = useState<{ query: string; items: Items; after: string | null } | null>(null);
  const [asking, setAsking] = useState(false);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<ReturnType<typeof failure> | null>(null);
  const [attempt, setAttempt] = useState(0);
  const query = text.trim();
  const latest = useRef<AbortController | null>(null);

  async function search(query: string, after: string | null) {
    latest.current?.abort();
    const abort = (latest.current = new AbortController());
    setSearching(true);
    setError(null);
    try {
      const params = new URLSearchParams({ query, ...(after && { after }) });
      const response = await fetch('/api/yards/directory?' + params, { cache: 'no-store', signal: abort.signal });
      if (!response.ok) throw Error((await response.json()).error.code);
      const page: DirectoryPage = await response.json();
      setFound((previous) => ({
        query,
        items: [...(after ? (previous?.items ?? []) : []), ...page.items],
        after: page.nextAfter,
      }));
    } catch (error) {
      if (abort.signal.aborted) return;
      setError(failure(error));
    }
    if (latest.current === abort) setSearching(false);
  }

  useEffect(() => {
    if (query.length < 2) {
      latest.current?.abort();
      setFound(null);
      setSearching(false);
      return;
    }
    // Long enough for a fast typist, as the server takes 30 searches in a minute.
    const timer = setTimeout(() => void search(query, null), 400);
    return () => clearTimeout(timer);
  }, [query, attempt]);
  useEffect(() => () => latest.current?.abort(), []);

  async function ask(id: string) {
    setAsking(true);
    setError(null);
    try {
      const response = await post('yards/' + encodeURIComponent(id) + '/join-requests', {});
      const { state } = (await response.json()) as { state: JoinState };
      setFound(
        (previous) =>
          previous && {
            ...previous,
            items: previous.items.map((item) => (item.id === id ? { ...item, state } : item)),
          },
      );
    } catch (error) {
      setError(failure(error));
    }
    setAsking(false);
  }

  return (
    <div className="cabinet-narrow">
      <Link className="access-link back" href="/yards">
        <ChevronLeft />
        {cabinet('section.yards')}
      </Link>
      <h1>{t('title')}</h1>
      <label className="field">
        {t('name')}
        <span className="search">
          <Search />
          <input
            type="search"
            value={text}
            maxLength={TEXT_LIMIT}
            autoComplete="off"
            spellCheck={false}
            onChange={(event) => setText(event.target.value)}
          />
        </span>
      </label>
      <p>{t('hint')}</p>
      {error && (
        <div className="desk-note">
          <p role="alert">{access(error)}</p>
          {(error === 'internal' || error === 'rate_limited') && (
            <button className="outline-btn" onClick={() => setAttempt((previous) => previous + 1)}>
              {app('retry')}
            </button>
          )}
        </div>
      )}
      <p role="status" className="cabinet-news">
        {searching && !found ? app('loading') : found && !found.items.length ? t('empty') : ''}
      </p>
      <ul className="people" aria-busy={searching}>
        {found?.items.map((item) => (
          <li key={item.id}>
            <span className="person">
              {item.name}
              <small>{item.address ?? t('noAddress')}</small>
              {item.state !== 'none' && <small role="status">{t(`state.${item.state}`)}</small>}
            </span>
            {item.state === 'member' ? (
              <Link className="public-action" href={'/yards/' + item.id}>
                {t('open')}
              </Link>
            ) : (
              item.state === 'none' && (
                <button
                  className="outline-btn"
                  disabled={asking}
                  aria-label={t('askOne', { name: item.name })}
                  onClick={() => void ask(item.id)}
                >
                  {t('ask')}
                </button>
              )
            )}
          </li>
        ))}
      </ul>
      {found?.after && (
        <button className="outline-btn" disabled={searching} onClick={() => void search(found.query, found.after)}>
          {yards('more')}
        </button>
      )}
      <section className="cabinet-group">
        <p>{t('notHere')}</p>
        <div className="cabinet-actions">
          <Link className="public-action" href="/register?invited=1">
            {access('haveInvite')}
          </Link>
          <Link className="public-action" href="/yards/new">
            <Plus />
            {cabinet('create')}
          </Link>
        </div>
      </section>
    </div>
  );
}
