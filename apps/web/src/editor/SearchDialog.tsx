'use client';
import { useEffect, useState, type FormEvent } from 'react';
import { useTranslations } from 'next-intl';
import type { YardSearch } from '@spgs/shared';
import { Dialog } from './Dialogs';
import { failure, post } from './access-client';

/** Whether other people find the yard by its name, and see its address. Both are off until turned on. */
export function SearchDialog({ yardId, close }: { yardId: string; close: () => void }) {
  const t = useTranslations('search');
  const app = useTranslations('app');
  const access = useTranslations('access');
  const url = 'yards/' + encodeURIComponent(yardId) + '/search';
  const [value, change] = useState<YardSearch | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ReturnType<typeof failure> | null>(null);

  useEffect(() => {
    const abort = new AbortController();
    fetch('/api/' + url, { cache: 'no-store', signal: abort.signal })
      .then((response) => (response.ok ? response.json() : Promise.reject()))
      .then(change)
      .catch(() => {
        if (!abort.signal.aborted) setError('internal');
      });
    return () => abort.abort();
  }, [url]);

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!value) return;
    setBusy(true);
    setError(null);
    try {
      await post(url, value, 'PUT');
      close();
    } catch (error) {
      setError(failure(error));
      setBusy(false);
    }
  }

  return (
    <Dialog title={t('title')} close={close}>
      {value ? (
        <form onSubmit={(event) => void save(event)}>
          <p>{t('hint')}</p>
          {(['listed', 'address'] as const).map((key) => (
            <label key={key} className="check">
              <input
                type="checkbox"
                checked={value[key]}
                disabled={busy || (key === 'address' && !value.listed)}
                onChange={(event) => change({ ...value, [key]: event.target.checked })}
              />
              {t(key)}
            </label>
          ))}
          <button className="primary" disabled={busy}>
            {t('save')}
          </button>
        </form>
      ) : (
        !error && <p role="status">{app('loading')}</p>
      )}
      {error && <p role="alert">{error === 'yard_pending' ? t('pending') : access(error)}</p>}
    </Dialog>
  );
}
