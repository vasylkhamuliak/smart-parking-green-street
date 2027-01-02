'use client';
import type { ReactNode } from 'react';
import Link from 'next/link';
import { ChevronLeft } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { sketchOf } from '@spgs/yard';
import type { Account, JoinRequestPage, StoredYard } from '@spgs/shared';
import { ReviewNote } from '../editor/ReviewNote';
import { PlanPicture } from '../parking/PlanPicture';
import { Failed, SignedIn } from './SignedIn';
import { useLoad } from './use-load';

const sections = [
  { id: 'people', path: '/manage' },
  { id: 'invitations', path: '/manage/invitations' },
  { id: 'address', path: '/manage/address' },
  { id: 'statistics', path: '/statistics' },
] as const;

export interface ManageContext {
  account: Account;
  yard: StoredYard;
  /** The first page of the waiting requests, null until it is known. */
  requests: JoinRequestPage | null;
  requestsFailed: boolean;
  reloadRequests: () => void;
}

/** One yard in the hands of its administrator: people, invitations, the address and statistics. */
export function Manage({
  yardId,
  section,
  children,
}: {
  yardId: string;
  section: (typeof sections)[number]['id'];
  children: (context: ManageContext) => ReactNode;
}) {
  const t = useTranslations('manage');
  const base = '/yards/' + encodeURIComponent(yardId);
  const requests = useLoad<JoinRequestPage>(base.slice(1) + '/join-requests');
  return (
    <SignedIn
      yardId={yardId}
      nav={
        <nav className="sections" aria-label={t('sections')}>
          <div className="page">
            {sections.map(({ id, path }) => (
              <Link key={id} href={base + path} aria-current={id === section ? 'page' : undefined}>
                {t(`section.${id}`)}
                {id === 'people' && !!requests.data?.pending && <b>{requests.data.pending}</b>}
              </Link>
            ))}
          </div>
        </nav>
      }
    >
      {(account) => (
        <Yard path={base} appAdmin={account.appAdmin}>
          {(yard) =>
            children({
              account,
              yard,
              requests: requests.data,
              requestsFailed: !!requests.failure,
              reloadRequests: requests.reload,
            })
          }
        </Yard>
      )}
    </SignedIn>
  );
}

function Yard({
  path,
  appAdmin,
  children,
}: {
  path: string;
  /** Has the rights of the administrator in every yard. */
  appAdmin: boolean;
  children: (yard: StoredYard) => ReactNode;
}) {
  const t = useTranslations('manage');
  const app = useTranslations('app');
  const parking = useTranslations('parking');
  const { data: yard, failure, reload } = useLoad<StoredYard>(path.slice(1));
  if (!yard && failure !== 'closed')
    return failure ? <Failed text={parking('loadFailed')} retry={reload} /> : <p role="status">{app('loading')}</p>;
  if (!yard || (yard.role !== 'ADMIN' && !appAdmin))
    return (
      <div className="desk-note">
        <p>{t('closed')}</p>
        <Link className="public-action" href="/yards">
          {t('toYards')}
        </Link>
      </div>
    );
  const { name } = yard.document.yard;
  return (
    <div className="cabinet-narrow">
      <header className="manage-head">
        <PlanPicture sketch={sketchOf(yard.document.yard)} />
        <div>
          <h1>{name}</h1>
          <Link className="access-link" href={path}>
            <ChevronLeft />
            {t('map')}
          </Link>
        </div>
        <Link className="public-action" href={path + '/edit'}>
          {parking('edit')}
        </Link>
      </header>
      {yard.review !== 'APPROVED' && (
        <ReviewNote yardId={yard.id} review={yard.review} reason={yard.reviewNote} viewer={yard.viewer} manages />
      )}
      {children(yard)}
    </div>
  );
}
