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
  const yards = useTranslations('yards');
  const url = 'yards/' + encodeURIComponent(yardId) + '/join-requests';
  const [page, setPage] = useState<JoinRequestPage | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ReturnType<typeof failure> | null>(null);

  const read = useCallback(
    async (after?: string) => {
      const response = await fetch('/api/' + url + (after ? '?after=' + encodeURIComponent(after) : ''), {
        cache: 'no-store',
      });
      // A refusal means another account is signed in by now: the names and emails of the old one go.
      if (!response.ok) {
        if (response.status < 500) setPage(null);
        return null;
      }
      return (await response.json()) as JoinRequestPage;
    },
    [url],
  );
  const load = useCallback(
    () =>
      read()
        .then((next) => next && setPage(next))
        // The map works without this note, which comes back with the next look.
        .catch(() => {}),
    [read],
  );
  useEffect(() => {
    void load();
    const focus = () => void load();
    window.addEventListener('focus', focus);
    return () => window.removeEventListener('focus', focus);
  }, [load]);

  async function more(after: string) {
    setBusy(true);
    setError(null);
    try {
      const next = await read(after);
      if (next) setPage((previous) => previous && { ...next, items: [...previous.items, ...next.items] });
    } catch (error) {
      setError(failure(error));
    }
    setBusy(false);
  }

  async function decide({ userId, requestedAt }: JoinRequestPage['items'][number], status: 'APPROVED' | 'REJECTED') {
    setBusy(true);
    setError(null);
    try {
      await post(url + '/' + encodeURIComponent(userId), { status, requestedAt }, 'PUT');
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
                  onClick={() => void decide(item, 'REJECTED')}
                >
                  {t('decline')}
                </button>
                <button
                  className="primary"
                  disabled={busy}
                  aria-label={t('approveOne', { name: item.name })}
                  onClick={() => void decide(item, 'APPROVED')}
                >
                  {t('approve')}
                </button>
              </li>
            ))}
          </ul>
          {page.nextAfter && (
            <button className="outline-btn" disabled={busy} onClick={() => void more(page.nextAfter!)}>
              {yards('more')}
            </button>
          )}
          {error && <p role="alert">{access(error)}</p>}
        </Dialog>
      )}
    </div>
  );
}
