'use client';
import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Admin } from './Admin';
import { Requests, type Status } from './Requests';

const tabs: Status[] = ['PENDING', 'APPROVED', 'REJECTED'];

export function AdminRequests() {
  const t = useTranslations('admin');
  const [tab, setTab] = useState<Status>('PENDING');
  return (
    <Admin section="requests" title={t('title')}>
      {(summary, refresh) => (
        <div className="card">
          <div className="tabs" role="group" aria-label={t('filter')}>
            {tabs.map((status) => (
              <button key={status} aria-pressed={tab === status} onClick={() => setTab(status)}>
                {t(`tab.${status}`)}
                {status === 'PENDING' && !!summary?.pending && ' ' + summary.pending}
              </button>
            ))}
          </div>
          <Requests key={tab} status={tab} changed={refresh} />
        </div>
      )}
    </Admin>
  );
}
