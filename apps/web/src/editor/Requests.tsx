'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { Map as MapIcon } from 'lucide-react';
import type { ReviewState, YardReview, YardReviewPage } from '@spgs/shared';
import { failure, post } from './access-client';

export type Status = ReviewState;
type Decision = Exclude<Status, 'PENDING'>;
const actions: Record<Status, Decision[]> = {
  PENDING: ['REJECTED', 'APPROVED'],
  APPROVED: [],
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
  const [items, setItems] = useState<YardReview[] | null>(null);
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
    fetch('/api/admin/yards?' + params, { cache: 'no-store', signal: abort.signal })
      .then((response) => (response.ok ? response.json() : Promise.reject()))
      .then((page: YardReviewPage) => {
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

  async function decide(item: YardReview, decision: Decision) {
    setBusy(item.id);
    setError('');
    setDone('');
    try {
      await post('admin/yards/' + encodeURIComponent(item.id), { status: decision }, 'PUT');
      setDone(t(`done.${decision}`, { name: item.name }));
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
                <span className="person">
                  {item.name}
                  {item.creator && <small>{`${item.creator.name}, ${item.creator.username}`}</small>}
                  {item.address && <small>{item.address}</small>}
                  {item.point && <small>{`${item.point.lat}, ${item.point.lng}`}</small>}
                </span>
                {when && (
                  <small className="when">
                    {t(status === 'PENDING' ? 'requested' : 'decided', { date: date.format(new Date(when)) })}
                  </small>
                )}
                <div className="actions">
                  <Link
                    className="access-link"
                    href={'/yards/' + encodeURIComponent(item.id)}
                    aria-label={t('openPlan') + ': ' + item.name}
                  >
                    <MapIcon />
                    {t('openPlan')}
                  </Link>
                  {actions[status].map((decision) => (
                    <button
                      key={decision}
                      className={status === 'PENDING' && decision === 'APPROVED' ? 'primary' : 'outline-btn'}
                      aria-label={t(`action.${decision}`) + ': ' + item.name}
                      disabled={!!busy || loading}
                      onClick={() => void decide(item, decision)}
                    >
                      {t(`action.${decision}`)}
                    </button>
                  ))}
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
