import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { AdminUser, NewPassword } from '@spgs/shared';
import { post } from '../editor/access-client';
import { Dialog } from '../editor/Dialogs';
import { adminFailure, type Failure } from './failure';

/** Makes a new password and shows it once. */
export function PasswordDialog({ user, close }: { user: AdminUser; close: () => void }) {
  const t = useTranslations('admin');
  const [password, setPassword] = useState('');
  const [copied, setCopied] = useState<'yes' | 'refused' | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);

  async function reset() {
    setBusy(true);
    setFailure(null);
    try {
      const response = await post('admin/users/' + user.id + '/password', {});
      setPassword(((await response.json()) as NewPassword).password);
    } catch (error) {
      setFailure(adminFailure(error));
    }
    setBusy(false);
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(password);
      setCopied('yes');
    } catch {
      setCopied('refused');
    }
  }

  return (
    <Dialog title={t('passwordTitle')} close={close} locked={busy}>
      <div className="identity">
        <span className="person">
          {user.name}
          <small>{user.username}</small>
        </span>
      </div>
      {password ? (
        <>
          <p role="status">{t('passwordReady')}</p>
          <output className="new-password">{password}</output>
          {copied === 'refused' && <p role="alert">{t('copyRefused')}</p>}
          <div className="actions">
            <button className="primary" onClick={() => void copy()}>
              {copied === 'yes' ? <Check /> : <Copy />}
              {t(copied === 'yes' ? 'copied' : 'copy')}
            </button>
            <button className="outline-btn" onClick={close}>
              {t('done')}
            </button>
          </div>
        </>
      ) : (
        <>
          <p>{t('passwordWarning')}</p>
          {failure && <p role="alert">{t(`error.${failure}`)}</p>}
          <div className="actions">
            <button className="outline-btn" disabled={busy} onClick={close}>
              {t('keepPassword')}
            </button>
            <button className="primary" disabled={busy} onClick={() => void reset()}>
              {t('makePassword')}
            </button>
          </div>
        </>
      )}
    </Dialog>
  );
}
