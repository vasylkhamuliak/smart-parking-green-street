'use client';
import { useState } from 'react';
import { useTranslations } from 'next-intl';
import type { ReviewState } from '@spgs/shared';
import { failure, post } from './access-client';

/** Why a yard cannot invite yet, or why nothing in it can be changed. Nothing for an approved yard of a member. */
export function ReviewNote({
  yardId,
  review,
  reason,
  viewer,
  manages,
}: {
  yardId: string;
  review: ReviewState;
  /** Why the yard was rejected, if the decision says it. */
  reason: string | null;
  viewer: boolean;
  /** Administers the yard, so may send it again. */
  manages: boolean;
}) {
  const t = useTranslations('review');
  const access = useTranslations('access');
  /** The state after sending again, until the yard is loaded anew. */
  const [sent, setSent] = useState<ReviewState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ReturnType<typeof failure> | null>(null);
  const state = sent ?? review;
  if (state === 'APPROVED' && !viewer) return null;

  async function resubmit() {
    setBusy(true);
    setError(null);
    try {
      const response = await post('yards/' + encodeURIComponent(yardId) + '/review', {});
      setSent(((await response.json()) as { review: ReviewState }).review);
    } catch (error) {
      setError(failure(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="review-note" role="status">
      <p>{t(viewer ? `viewer.${state}` : manages || state === 'APPROVED' ? state : `resident.${state}`)}</p>
      {state === 'REJECTED' && reason && <p>{t('reason', { reason })}</p>}
      {state === 'REJECTED' && manages && !viewer && (
        <button className="outline-btn" disabled={busy} onClick={() => void resubmit()}>
          {t('resubmit')}
        </button>
      )}
      {error && <p role="alert">{access(error)}</p>}
    </div>
  );
}
