'use client';
import Link from 'next/link';
import { useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { Map as MapIcon } from 'lucide-react';
import { Workspace } from './Workspace';
import { toSignIn, useAccount } from './access-client';
import { AccountButton } from './AccountButton';
import { PublicHeader } from './PublicHeader';
import { ParkingMap } from '../parking/ParkingMap';

/** One yard: its map, or with `edit` its plan. Without an id it is a new yard. */
export function Access({ id, edit }: { id?: string; edit?: boolean }) {
  const t = useTranslations('access');
  const app = useTranslations('app');
  const parking = useTranslations('parking');
  const { account, unavailable, reload } = useAccount();
  useEffect(() => {
    if (account === null) toSignIn();
  }, [account]);

  if (account && id && !edit) return <ParkingMap key={id} yardId={id} account={account} />;
  if (account)
    return (
      <Workspace
        {...(id && { id })}
        accountMenu={(yardId, canLeave, controls) => (
          <>
            {yardId && (
              <Link
                className="access-link parking-link"
                href={'/yards/' + encodeURIComponent(yardId)}
                aria-label={parking('title')}
                title={parking('title')}
                onClick={(event) => !canLeave() && event.preventDefault()}
              >
                <MapIcon className="lucide" />
              </Link>
            )}
            {controls}
            <AccountButton account={account} {...(yardId && { yardId })} canLeave={canLeave} />
          </>
        )}
      />
    );
  return (
    <main>
      <PublicHeader />
      <section className="start">
        {unavailable ? (
          <div>
            <p role="alert">{t('internal')}</p>
            <button onClick={() => void reload()}>{app('retry')}</button>
          </div>
        ) : (
          <p role="status">{app('loading')}</p>
        )}
      </section>
    </main>
  );
}
