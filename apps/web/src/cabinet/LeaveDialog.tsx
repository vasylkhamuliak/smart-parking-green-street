import { useTranslations } from 'next-intl';
import type { Profile } from '@spgs/shared';
import { Dialog } from '../editor/Dialogs';
import { useLoad } from './use-load';
import { useSend } from './use-send';

/** Leaving takes the own cars out of the yard. Somebody who alone administers it learns what stays behind. */
export function LeaveDialog({
  yard,
  close,
  left,
}: {
  yard: { id: string; name: string; address: string | null };
  close: () => void;
  left: () => void;
}) {
  const t = useTranslations('cabinet');
  const app = useTranslations('app');
  const access = useTranslations('access');
  const { data: profile, failure, reload } = useLoad<Profile>('account/profile');
  const { busy, error, send } = useSend();
  const alone = profile?.onlyAdminOf.some(({ id }) => id === yard.id);
  return (
    <Dialog title={t('leaveTitle')} close={close}>
      <div className="identity">
        <span className="person">
          {yard.name}
          {yard.address && <small>{yard.address}</small>}
        </span>
      </div>
      <p>{t('leaveWarning')}</p>
      {alone && <p className="danger">{t('leaveAlone')}</p>}
      {(error || failure) && <p role="alert">{access(error ?? 'internal')}</p>}
      <div className="actions">
        <button className="outline-btn" onClick={close}>
          {t('stay')}
        </button>
        {failure ? (
          <button className="outline-btn" onClick={reload}>
            {app('retry')}
          </button>
        ) : (
          <button
            className="outline-btn delete"
            // Not before it is known who administers the yard.
            disabled={busy || !profile}
            onClick={() => void send('account/yards/' + yard.id, {}, 'DELETE').then((done) => done && left())}
          >
            {t('leaveNow')}
          </button>
        )}
      </div>
    </Dialog>
  );
}
