'use client';
import { useState, type MouseEvent } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Dialog } from './Dialogs';
import { post } from './access-client';

/** Said once to people who saved a phone before the administrators of a yard could see it. */
export function PhoneNotice({ guard }: { guard: (event: MouseEvent) => void }) {
  const t = useTranslations('phoneNotice');
  const [open, setOpen] = useState(true);
  function read() {
    setOpen(false);
    // Not stored means that the notice comes again, and the number stays hidden until then.
    void post('account/phone-notice', {}, 'DELETE').catch(() => {});
  }
  if (!open) return null;
  return (
    <Dialog title={t('title')} close={read}>
      <p>{t('text')}</p>
      <p>{t('choice')}</p>
      <div className="actions">
        <Link
          className="public-action"
          href="/cars"
          onClick={(event) => {
            guard(event);
            if (!event.defaultPrevented) read();
          }}
        >
          {t('change')}
        </Link>
        <button className="primary" onClick={read}>
          {t('read')}
        </button>
      </div>
    </Dialog>
  );
}
