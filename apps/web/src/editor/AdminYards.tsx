'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import type { YardReview, YardReviewPage } from '@spgs/shared';
import { Admin } from './Admin';
import { Dialog } from './Dialogs';
import { failure, post } from './access-client';

export function AdminYards() {
  const t = useTranslations('admin');
  return (
    <Admin section="yards" title={t('section.yards')}>
      {(_, refresh) => <Yards changed={refresh} />}
    </Admin>
  );
}

/** Every yard of the application, with the way into it and the button that deletes it. */
function Yards({ changed }: { changed: () => void }) {
  const t = useTranslations('admin');
  const app = useTranslations('app');
  const access = useTranslations('access');
  const review = useTranslations('review');
  const [items, setItems] = useState<YardReview[] | null>(null);
  const [after, setAfter] = useState<string | null>(null);
  const [query, load] = useState<{ cursor?: string }>({});
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const [doomed, setDoomed] = useState<YardReview | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const abort = new AbortController();
    setError('');
    const params = new URLSearchParams({ status: 'ALL', ...(query.cursor && { after: query.cursor }) });
    fetch('/api/admin/yards?' + params, { cache: 'no-store', signal: abort.signal })
      .then((response) => (response.ok ? response.json() : Promise.reject()))
      .then((page: YardReviewPage) => {
        setItems((previous) => [...(query.cursor ? (previous ?? []) : []), ...page.items]);
        setAfter(page.nextAfter);
      })
      .catch(() => {
        if (!abort.signal.aborted) setError(t('yardsFailed'));
      });
    return () => abort.abort();
    // t does not change the request.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  async function remove(item: YardReview) {
    setBusy(true);
    setError('');
    try {
      await post('admin/yards/' + encodeURIComponent(item.id), {}, 'DELETE');
      setDone(t('deleted', { name: item.name }));
      // The first page again: the counters and the cursor changed with the deletion.
      load({});
      changed();
    } catch (error) {
      setError(access(failure(error)));
    }
    setDoomed(null);
    setBusy(false);
  }

  return (
    <div className="card">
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
        !error && (
          <p role="status" className="card-note">
            {app('loading')}
          </p>
        )
      ) : !items.length ? (
        <p className="card-note">{t('noYards')}</p>
      ) : (
        <ul className="people">
          {items.map((item) => (
            <li key={item.id}>
              <span className="person">
                {item.name}
                {item.creator && <small>{`${item.creator.name}, ${item.creator.username}`}</small>}
                <small>
                  {item.status !== 'APPROVED' && review(`badge.${item.status}`) + ' · '}
                  {t('members', { count: item.members })}
                </small>
              </span>
              <div className="actions">
                <Link
                  className="access-link"
                  href={'/yards/' + encodeURIComponent(item.id)}
                  aria-label={t('open') + ': ' + item.name}
                >
                  {t('open')}
                </Link>
                <Link
                  className="access-link"
                  href={'/yards/' + encodeURIComponent(item.id) + '/edit'}
                  aria-label={t('edit') + ': ' + item.name}
                >
                  {t('edit')}
                </Link>
                <button
                  className="outline-btn"
                  aria-haspopup="dialog"
                  aria-label={t('delete') + ': ' + item.name}
                  onClick={() => setDoomed(item)}
                >
                  {t('delete')}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {after && (
        <button className="outline-btn card-more" onClick={() => load({ cursor: after })}>
          {t('more')}
        </button>
      )}
      {doomed && (
        <Dialog title={t('deleteTitle', { name: doomed.name })} close={() => setDoomed(null)}>
          <p>{t('deleteWarning')}</p>
          <button className="primary" disabled={busy} onClick={() => void remove(doomed)}>
            {t('deleteForever')}
          </button>
        </Dialog>
      )}
    </div>
  );
}
