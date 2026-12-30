'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import type { YardAccess } from '@spgs/shared';
import { failure, post } from './access-client';

/** What an account without the approval sees where it would create a yard. */
export function ApprovalStatus({
  state,
  reload,
}: {
  state: Exclude<YardAccess, 'APPROVED'>;
  reload: () => Promise<void>;
}) {
  const t = useTranslations('approval');
  const access = useTranslations('access');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ReturnType<typeof failure> | null>(null);
  async function send() {
    setBusy(true);
    setError(null);
    try {
      await post('auth/access-request', {});
      await reload();
    } catch (error) {
      setError(failure(error));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="approval">
      <p>
        <strong>{t(`${state}.title`)}</strong>
      </p>
      <p>{t(`${state}.text`)}</p>
      <div className="actions">
        {state === 'NONE' && (
          <button className="primary" disabled={busy} onClick={() => void send()}>
            {t('send')}
          </button>
        )}
        <Link className="public-action" href="/demo">
          {t('demo')}
        </Link>
      </div>
      {error && <p role="alert">{access(error)}</p>}
    </div>
  );
}
