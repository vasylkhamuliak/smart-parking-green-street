'use client';
import { useState, type MouseEvent } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Dialog } from './Dialogs';
import { post } from './access-client';

/** Accounts that closed the notice since the page was loaded. The header that shows it is mounted again on every page. */
const closed = new Set<string>();

/**
 * For people who saved a phone before the administrators could see it. Only the filled button lets them see it. Closed in
 * another way, the notice comes again on the next visit, unless the phone was changed or removed.
 */
export function PhoneNotice({ accountId, guard }: { accountId: string; guard: (event: MouseEvent) => void }) {
  const t = useTranslations('phoneNotice');
  const [open, setOpen] = useState(!closed.has(accountId));
  function close() {
    closed.add(accountId);
    setOpen(false);
  }
  function agree() {
    close();
    // Not stored means that the number stays hidden and the notice comes again.
    void post('account/phone-notice', { accountId }, 'PUT').catch(() => {});
  }
  if (!open) return null;
  return (
    <Dialog title={t('title')} close={close}>
      <p>{t('text')}</p>
      <p>{t('choice')}</p>
      <div className="actions">
        <Link
          className="public-action"
          href="/cars"
          onClick={(event) => {
            guard(event);
            if (!event.defaultPrevented) close();
          }}
        >
          {t('change')}
        </Link>
        <button className="primary" onClick={agree}>
          {t('read')}
        </button>
      </div>
    </Dialog>
  );
}
