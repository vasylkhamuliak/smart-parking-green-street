'use client';
import { useCallback, useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import type { JoinRequestPage } from '@spgs/shared';
import { failure, post } from '../editor/access-client';
import { Dialog } from '../editor/Dialogs';

/** Who waits to join the yard, for those who decide. Nothing is shown while nobody waits. */
export function JoinRequests({ yardId }: { yardId: string }) {
  const t = useTranslations('joinRequests');
  const access = useTranslations('access');
  const url = 'yards/' + encodeURIComponent(yardId) + '/join-requests';
  const [page, setPage] = useState<JoinRequestPage | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ReturnType<typeof failure> | null>(null);

  const load = useCallback(
    () =>
      fetch('/api/' + url, { cache: 'no-store' })
        .then((response) => (response.ok ? response.json() : Promise.reject()))
        .then(setPage)
        // The map works without this note, which comes back with the next look.
        .catch(() => {}),
    [url],
  );
  useEffect(() => {
    void load();
    const focus = () => void load();
    window.addEventListener('focus', focus);
    return () => window.removeEventListener('focus', focus);
  }, [load]);

  async function decide(userId: string, status: 'APPROVED' | 'REJECTED') {
    setBusy(true);
    setError(null);
    try {
      await post(url + '/' + encodeURIComponent(userId), { status }, 'PUT');
    } catch (error) {
      setError(failure(error));
    }
    // Also after a refusal: someone else may have decided in the meantime.
    await load();
    setBusy(false);
  }

  if (!page || (!page.pending && !open)) return null;
  return (
    <div className="review-note">
      <button className="outline-btn" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        {t('count', { count: page.pending })}
      </button>
      {open && (
        <Dialog title={t('title')} close={() => setOpen(false)}>
          {!page.items.length && <p role="status">{t('empty')}</p>}
          <ul className="requests">
            {page.items.map((item) => (
              <li key={item.userId}>
                <span className="person">
                  {item.name}
                  <small>{item.username}</small>
                </span>
                <button
                  className="outline-btn"
                  disabled={busy}
                  aria-label={t('declineOne', { name: item.name })}
                  onClick={() => void decide(item.userId, 'REJECTED')}
                >
                  {t('decline')}
                </button>
                <button
                  className="primary"
                  disabled={busy}
                  aria-label={t('approveOne', { name: item.name })}
                  onClick={() => void decide(item.userId, 'APPROVED')}
                >
                  {t('approve')}
                </button>
              </li>
            ))}
          </ul>
          {error && <p role="alert">{access(error)}</p>}
        </Dialog>
      )}
    </div>
  );
}
