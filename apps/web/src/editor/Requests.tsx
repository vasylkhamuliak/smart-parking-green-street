'use client';
import { useEffect, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import type { AccessRequest, AccessRequestPage } from '@spgs/shared';
import { failure, post } from './access-client';
import { Avatar } from './Avatar';

export type Status = AccessRequest['status'];
type Decision = Exclude<Status, 'PENDING'>;
const actions: Record<Status, Decision[]> = {
  PENDING: ['REJECTED', 'APPROVED'],
  APPROVED: ['REJECTED'],
  REJECTED: ['APPROVED'],
};

/**
 * One list of requests. It is mounted again for another status, so an answer never lands in the wrong list.
 * `limit` keeps it to the first ones, without further pages.
 */
export function Requests({ status, limit, changed }: { status: Status; limit?: number; changed: () => void }) {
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
    const params = new URLSearchParams({
      status,
      ...(limit && { limit: String(limit) }),
      ...(query.cursor && { after: query.cursor }),
    });
    fetch('/api/admin/requests?' + params, { cache: 'no-store', signal: abort.signal })
      .then((response) => (response.ok ? response.json() : Promise.reject()))
      .then((page: AccessRequestPage) => {
        setItems((previous) => [...(query.cursor ? (previous ?? []) : []), ...page.items]);
        setAfter(page.nextAfter);
        setLoading(false);
      })
      .catch(() => {
        if (abort.signal.aborted) return;
        setError(t('failed'));
        setLoading(false);
      });
    return () => abort.abort();
    // t does not change the request.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, limit, query]);

  async function decide(item: AccessRequest, decision: Decision) {
    setBusy(item.id);
    setError('');
    setDone('');
    try {
      await post('admin/requests/' + encodeURIComponent(item.id), { status: decision }, 'PUT');
      setDone(t(`done.${decision}`, { username: item.name }));
      list.current?.focus();
      // Reload the first page: the counters and the cursor changed with the decision.
      load({});
      changed();
    } catch (error) {
      setError(access(failure(error)));
    } finally {
      setBusy('');
    }
  }

  return (
    <div ref={list} className="requests" tabIndex={-1} aria-busy={loading}>
      <p role="status" className="card-note">
        {done}
      </p>
      {error && (
        <div className="row card-note">
          <p role="alert">{error}</p>
          <button onClick={() => load({})}>{app('retry')}</button>
        </div>
      )}
      {!items ? (
        loading && (
          <p role="status" className="card-note">
            {app('loading')}
          </p>
        )
      ) : !items.length ? (
        <p className="card-note">{t(`empty.${status}`)}</p>
      ) : (
        <ul className="people">
          {items.map((item) => {
            const when = status === 'PENDING' ? item.requestedAt : item.decidedAt;
            return (
              <li key={item.id}>
                <Avatar name={item.name} />
                <span className="person">
                  {item.name}
                  {item.name !== item.username && <small>{item.username}</small>}
                </span>
                {when && (
                  <small className="when">
                    {t(status === 'PENDING' ? 'requested' : 'decided', { date: date.format(new Date(when)) })}
                  </small>
                )}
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
      {!limit && after && !error && (
        <button className="outline-btn card-more" disabled={loading} onClick={() => load({ cursor: after })}>
          {t('more')}
        </button>
      )}
    </div>
  );
}
