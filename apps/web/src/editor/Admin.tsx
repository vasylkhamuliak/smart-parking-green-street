'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import type { AccessRequest, AccessRequestPage } from '@spgs/shared';
import { failure, post, useAccount } from './access-client';
import { PublicHeader } from './PublicHeader';

type Status = AccessRequest['status'];
type Decision = Exclude<Status, 'PENDING'>;
const tabs: Status[] = ['PENDING', 'APPROVED', 'REJECTED'];
const actions: Record<Status, Decision[]> = {
  PENDING: ['APPROVED', 'REJECTED'],
  APPROVED: ['REJECTED'],
  REJECTED: ['APPROVED'],
};

export function Admin() {
  const t = useTranslations('admin');
  const app = useTranslations('app');
  const home = useTranslations('home');
  const { account, unavailable, reload } = useAccount();
  const [tab, setTab] = useState<Status>('PENDING');
  const [pending, setPending] = useState<number | null>(null);
  useEffect(() => {
    if (account === null) location.replace('/login?next=admin');
  }, [account]);

  return (
    <main>
      <PublicHeader account={account} />
      <section className="admin">
        {account?.appAdmin ? (
          <div>
            <h1>{t('title')}</h1>
            <div className="tabs" role="group" aria-label={t('filter')}>
              {tabs.map((status) => (
                <button key={status} aria-pressed={tab === status} onClick={() => setTab(status)}>
                  {t(`tab.${status}`)}
                  {status === 'PENDING' && !!pending && ' ' + pending}
                </button>
              ))}
            </div>
            <Requests key={tab} status={tab} count={setPending} />
          </div>
        ) : account ? (
          <div>
            <p>{t('unavailable')}</p>
            <Link className="public-action" href="/">
              {home('back')}
            </Link>
          </div>
        ) : unavailable ? (
          <div>
            <p role="alert">{t('failed')}</p>
            <button onClick={() => void reload()}>{app('retry')}</button>
          </div>
        ) : (
          <p role="status">{app('loading')}</p>
        )}
      </section>
    </main>
  );
}

/** One tab. It is mounted again for another status, so an answer never lands in the wrong list. */
function Requests({ status, count }: { status: Status; count: (pending: number) => void }) {
  const t = useTranslations('admin');
  const app = useTranslations('app');
  const access = useTranslations('access');
  const locale = useLocale();
  const [items, setItems] = useState<AccessRequest[] | null>(null);
  const [after, setAfter] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [done, setDone] = useState('');
  const [error, setError] = useState('');
  const [query, load] = useState<{ cursor?: string }>({});
  const list = useRef<HTMLDivElement>(null);
  const date = new Intl.DateTimeFormat(locale, { dateStyle: 'medium' });

  useEffect(() => {
    const abort = new AbortController();
    setLoading(true);
    setError('');
    const cursor = query.cursor ? '&after=' + encodeURIComponent(query.cursor) : '';
    fetch('/api/admin/requests?status=' + status + cursor, { cache: 'no-store', signal: abort.signal })
      .then((response) => (response.ok ? response.json() : Promise.reject()))
      .then((page: AccessRequestPage) => {
        setItems((previous) => [...(query.cursor ? (previous ?? []) : []), ...page.items]);
        setAfter(page.nextAfter);
        count(page.pending);
        setLoading(false);
      })
      .catch(() => {
        if (abort.signal.aborted) return;
        setError(t('failed'));
        setLoading(false);
      });
    return () => abort.abort();
    // count and t do not change the request.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, query]);

  async function decide(item: AccessRequest, decision: Decision) {
    setBusy(item.id);
    setError('');
    setDone('');
    try {
      await post('admin/requests/' + encodeURIComponent(item.id), { status: decision }, 'PUT');
      setDone(t(`done.${decision}`, { username: item.name }));
      list.current?.focus();
      // Reload the first page: the counter and the cursor changed with the decision.
      load({});
    } catch (error) {
      setError(access(failure(error)));
    } finally {
      setBusy('');
    }
  }

  return (
    <div ref={list} tabIndex={-1} aria-busy={loading}>
      <p role="status">{done}</p>
      {error && (
        <div className="row">
          <p role="alert">{error}</p>
          <button onClick={() => load({})}>{app('retry')}</button>
        </div>
      )}
      {!items ? (
        loading && <p role="status">{app('loading')}</p>
      ) : !items.length ? (
        <p>{t(`empty.${status}`)}</p>
      ) : (
        <ul>
          {items.map((item) => {
            const when = status === 'PENDING' ? item.requestedAt : item.decidedAt;
            return (
              <li key={item.id}>
                <span>
                  {item.name}
                  {item.name !== item.username && <small>{item.username}</small>}
                  {when && (
                    <small>
                      {t(status === 'PENDING' ? 'requested' : 'decided', { date: date.format(new Date(when)) })}
                    </small>
                  )}
                </span>
                <div className="actions">
                  {actions[status].map((decision) => {
                    const label = t(status === 'APPROVED' ? 'withdraw' : `action.${decision}`);
                    return (
                      <button
                        key={decision}
                        className={status === 'PENDING' && decision === 'APPROVED' ? 'primary' : 'outline-btn'}
                        aria-label={
                          label + ': ' + item.name + (item.name === item.username ? '' : ', ' + item.username)
                        }
                        disabled={!!busy || loading}
                        onClick={() => void decide(item, decision)}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {after && !error && (
        <button className="outline-btn" disabled={loading} onClick={() => load({ cursor: after })}>
          {t('more')}
        </button>
      )}
    </div>
  );
}
