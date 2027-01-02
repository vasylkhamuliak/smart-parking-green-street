'use client';
import { useState } from 'react';
import { Check, Copy, Share2 } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import type { InvitationLink, StoredYard } from '@spgs/shared';
import { Manage } from './Manage';
import { useSend } from './use-send';

export function Invitations({ yardId }: { yardId: string }) {
  return (
    <Manage yardId={yardId} section="invitations">
      {({ yard }) => <Invite yard={yard} />}
    </Manage>
  );
}

/** One link for one person. It is shown once, because the server keeps only its digest. */
function Invite({ yard }: { yard: StoredYard }) {
  const t = useTranslations('manage');
  const access = useTranslations('access');
  const locale = useLocale();
  const { busy, error, send } = useSend();
  const [invitation, setInvitation] = useState<{ link: string; until: string } | null>(null);
  const [copied, setCopied] = useState<'yes' | 'refused' | null>(null);
  const { name } = yard.document.yard;

  async function create() {
    const response = await send(`yards/${yard.id}/invitations`, {});
    if (!response) return;
    const { token, expiresAt } = (await response.json()) as InvitationLink;
    const until = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' });
    setInvitation({ link: location.origin + '/register#invite=' + token, until: until.format(new Date(expiresAt)) });
    setCopied(null);
  }
  async function copy(link: string) {
    try {
      await navigator.clipboard.writeText(link);
      setCopied('yes');
    } catch {
      setCopied('refused');
    }
  }
  const shares = typeof navigator !== 'undefined' && !!navigator.share;

  return (
    <section className="cabinet-group">
      <h2>{t('inviteTitle')}</h2>
      <p>{t('inviteHint')}</p>
      {invitation && (
        <>
          <label className="field">
            {access('inviteLink')}
            <input readOnly value={invitation.link} onFocus={(event) => event.currentTarget.select()} />
          </label>
          <p>{t('inviteUntil', { time: invitation.until })}</p>
          <div className="cabinet-actions">
            <button className="primary" onClick={() => void copy(invitation.link)}>
              {copied === 'yes' ? <Check /> : <Copy />}
              {t(copied === 'yes' ? 'copied' : 'copy')}
            </button>
            {shares && (
              <button
                className="outline-btn"
                // Closing the sheet of the phone is no failure.
                onClick={() => void navigator.share({ title: name, url: invitation.link }).catch(() => {})}
              >
                <Share2 />
                {t('share')}
              </button>
            )}
          </div>
          {copied === 'refused' && <p role="alert">{t('copyRefused')}</p>}
        </>
      )}
      {error && <p role="alert">{access(error)}</p>}
      {yard.review === 'APPROVED' ? (
        <button
          className={invitation ? 'outline-btn cabinet-start' : 'primary cabinet-start'}
          disabled={busy}
          onClick={() => void create()}
        >
          {t(invitation ? 'oneMoreLink' : 'createLink')}
        </button>
      ) : (
        <p>{access('yard_pending')}</p>
      )}
    </section>
  );
}
