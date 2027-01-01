'use client';
import Link from 'next/link';
import { Inbox, Plus, Users } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Admin } from './Admin';
import { PaperStack } from './PaperStack';
import { Requests } from './Requests';

export function AdminOverview() {
  const t = useTranslations('admin');
  const start = useTranslations('start');
  return (
    <Admin section="overview" title={t('section.overview')}>
      {(summary, refresh) => (
        <div className="columns">
          <div>
            <div className="card hero">
              <div>
                <h2>{summary ? t('waiting', { count: summary.pending }) : t('title')}</h2>
                <p>{t('waitingHint')}</p>
                <Link className="public-action" href="/yards?new=1">
                  <Plus />
                  {start('create')}
                </Link>
              </div>
              {summary && <PaperStack count={summary.pending} />}
            </div>
            <div className="card">
              <h2>
                <Inbox />
                {t('queue')}
              </h2>
              <Requests status="PENDING" limit={5} changed={refresh} />
              <Link className="public-action card-more" href="/admin/requests">
                {t('all')}
              </Link>
            </div>
          </div>
          <aside>
            <div className="card">
              <h2>
                <Users />
                {t('state')}
              </h2>
              <dl className="counts">
                {(['accounts', 'approved', 'rejected'] as const).map((key) => (
                  <div key={key}>
                    <dt>{t(`count.${key}`)}</dt>
                    <dd>{summary?.[key] ?? '…'}</dd>
                  </div>
                ))}
              </dl>
              <Link className="public-action card-more" href="/admin/users">
                {t('section.users')}
              </Link>
            </div>
          </aside>
        </div>
      )}
    </Admin>
  );
}
