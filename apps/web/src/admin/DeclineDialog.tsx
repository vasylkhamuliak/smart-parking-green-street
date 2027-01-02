import { useState, type FormEvent } from 'react';
import { useTranslations } from 'next-intl';
import type { AdminYard } from '@spgs/shared';
import { Dialog } from '../editor/Dialogs';
import { decide } from './decisions';
import { adminFailure, type Failure } from './failure';

export function DeclineDialog({
  yard,
  close,
  declined,
}: {
  yard: AdminYard;
  close: () => void;
  declined: (next: AdminYard) => void;
}) {
  const t = useTranslations('admin');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);

  async function send(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setFailure(null);
    try {
      const next = await decide(yard.id, { status: 'REJECTED', note: note.trim() || null });
      close();
      declined(next);
    } catch (error) {
      setFailure(adminFailure(error));
      setBusy(false);
    }
  }

  return (
    <Dialog title={t('declineTitle')} close={close} dirty={!!note.trim()}>
      <div className="identity">
        <span className="person">
          {yard.name}
          <small>{yard.address ?? t('noAddress')}</small>
        </span>
      </div>
      <form onSubmit={(event) => void send(event)}>
        <label className="field">
          {t('reason')}
          <textarea value={note} maxLength={300} rows={3} onChange={(event) => setNote(event.target.value)} />
        </label>
        <p>{t('reasonHint')}</p>
        {failure && <p role="alert">{t(`error.${failure}`)}</p>}
        <button className="primary" disabled={busy}>
          {t('decline')}
        </button>
      </form>
    </Dialog>
  );
}
