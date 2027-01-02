'use client';
import { useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { openingYard } from '../editor/opening-yard';
import { SignedIn } from './SignedIn';

/** Leads to the map of the own yard, where the application starts. Without a yard it leads to the cabinet. */
export function Opening() {
  return <SignedIn>{(account) => <Lead accountId={account.id} />}</SignedIn>;
}

function Lead({ accountId }: { accountId: string }) {
  const app = useTranslations('app');
  useEffect(() => {
    void openingYard(accountId)
      .catch(() => null)
      .then((yard) => location.replace(yard ? '/yards/' + encodeURIComponent(yard) : '/yards'));
  }, [accountId]);
  return <p role="status">{app('loading')}</p>;
}
