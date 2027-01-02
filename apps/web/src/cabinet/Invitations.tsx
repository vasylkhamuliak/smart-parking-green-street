'use client';
import { useEffect, useState } from 'react';
import { Check, Copy, Share2 } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import type { ActiveInvitation, ActiveInvitations, InvitationLink, StoredYard } from '@spgs/shared';
import { Dialog } from '../editor/Dialogs';
import { Manage } from './Manage';
import { Failed } from './SignedIn';
import { useLoad } from './use-load';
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
  const time = useTime();
  const path = `yards/${yard.id}/invitations`;
  const list = useLoad<ActiveInvitations>(path);
  const { busy, error, send } = useSend();
  const [invitation, setInvitation] = useState<{ id: string; link: string; until: string } | null>(null);
  const [revoking, setRevoking] = useState<ActiveInvitation | null>(null);
  const [news, setNews] = useState('');
  const [copied, setCopied] = useState<'yes' | 'refused' | null>(null);
  const { name } = yard.document.yard;

  async function create() {
    setNews('');
    const response = await send(path, {});
    if (!response) return;
    const { id, token, expiresAt } = (await response.json()) as InvitationLink;
    setInvitation({ id, link: location.origin + '/register#invite=' + token, until: time(expiresAt) });
    setCopied(null);
    list.reload();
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
    <>
      <p role="status" className="cabinet-news">
        {news}
      </p>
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
      {list.failure && <Failed text={t('invitationsFailed')} retry={list.reload} />}
      {!!list.data?.total && (
        <section className="cabinet-group">
          <h2>{t('working', { count: list.data.total })}</h2>
          <ul className="people">
            {list.data.items.map((item) => (
              <li key={item.id}>
                <span className="person">
                  {t('created', { time: time(item.createdAt) })}
                  <small>{t('worksUntil', { time: time(item.expiresAt) })}</small>
                  {item.id === invitation?.id && <small>{t('shownAbove')}</small>}
                </span>
                <button
                  className="text-btn"
                  aria-haspopup="dialog"
                  aria-label={t('revokeOne', { time: time(item.createdAt) })}
                  onClick={() => setRevoking(item)}
                >
                  {t('revoke')}
                </button>
              </li>
            ))}
          </ul>
          {list.data.total > list.data.items.length && <p>{t('newest')}</p>}
        </section>
      )}
      {revoking && (
        <RevokeDialog
          path={path}
          invitation={revoking}
          close={() => setRevoking(null)}
          gone={list.reload}
          revoked={() => {
            setRevoking((now) => (now === revoking ? null : now));
            setInvitation((now) => (now?.id === revoking.id ? null : now));
            setNews(t('revoked'));
            list.reload();
          }}
        />
      )}
    </>
  );
}

function useTime() {
  const format = new Intl.DateTimeFormat(useLocale(), { dateStyle: 'medium', timeStyle: 'short' });
  return (instant: string) => format.format(new Date(instant));
}

function RevokeDialog({
  path,
  invitation,
  close,
  gone,
  revoked,
}: {
  path: string;
  invitation: ActiveInvitation;
  close: () => void;
  /** The link ended before it was revoked. */
  gone: () => void;
  revoked: () => void;
}) {
  const t = useTranslations('manage');
  const access = useTranslations('access');
  const time = useTime();
  const { busy, error, send } = useSend();
  const ended = error === 'not_found';
  useEffect(() => {
    if (ended) gone();
  }, [ended, gone]);
  return (
    <Dialog title={t('revokeTitle')} close={close}>
      <div className="identity">
        <span className="person">
          {t('created', { time: time(invitation.createdAt) })}
          <small>{t('worksUntil', { time: time(invitation.expiresAt) })}</small>
        </span>
      </div>
      <p>{t('revokeWarning')}</p>
      {error && <p role="alert">{ended ? t('linkGone') : access(error)}</p>}
      <div className="actions">
        <button className="outline-btn" onClick={close}>
          {t('keepLink')}
        </button>
        <button
          className="outline-btn delete"
          disabled={busy || ended}
          onClick={() => void send(`${path}/${invitation.id}`, {}, 'DELETE').then((done) => done && revoked())}
        >
          {t('revokeNow')}
        </button>
      </div>
    </Dialog>
  );
}
