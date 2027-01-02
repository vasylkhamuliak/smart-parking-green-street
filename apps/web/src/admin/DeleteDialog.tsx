import { useState, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { post } from '../editor/access-client';
import { Dialog } from '../editor/Dialogs';
import { adminFailure, type Failure } from './failure';

/** Names the record, what goes with it and what is left behind. Nothing here can be taken back. */
export function DeleteDialog({
  title,
  path,
  identity,
  warning,
  children,
  close,
  deleted,
}: {
  title: string;
  path: string;
  identity: ReactNode;
  warning: string;
  children?: ReactNode;
  close: () => void;
  deleted: () => void;
}) {
  const t = useTranslations('admin');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);

  async function remove() {
    setBusy(true);
    setFailure(null);
    try {
      await post(path, {}, 'DELETE').catch((error) => {
        // Already gone, perhaps by the first try whose answer was lost.
        if (adminFailure(error) !== 'not_found') throw error;
      });
      close();
      deleted();
    } catch (error) {
      setFailure(adminFailure(error));
      setBusy(false);
    }
  }

  return (
    <Dialog title={title} close={close}>
      <div className="identity">{identity}</div>
      <p>{warning}</p>
      {children}
      {failure && <p role="alert">{t(`error.${failure}`)}</p>}
      <div className="actions">
        <button className="outline-btn" onClick={close}>
          {t('keep')}
        </button>
        <button className="outline-btn delete" disabled={busy} onClick={() => void remove()}>
          {t('deleteForever')}
        </button>
      </div>
    </Dialog>
  );
}
