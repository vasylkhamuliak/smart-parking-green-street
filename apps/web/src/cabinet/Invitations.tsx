'use client';
import { useCallback, useEffect, useState } from 'react';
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
  const [copying, setCopying] = useState<{ id: string; done: boolean } | null>(null);
  const [unread, setUnread] = useState(false);
  /** Revoked or ended here. The list may still show them when it cannot be read again. */
  const [ended, setEnded] = useState<string[]>([]);
  const copied = copying?.id === invitation?.id ? copying?.done : undefined;
  const items = list.data?.items.filter(({ id }) => !ended.includes(id)) ?? [];
  const total = list.data ? list.data.total - (list.data.items.length - items.length) : 0;
  const { name } = yard.document.yard;

  async function create() {
    setNews('');
    setUnread(false);
    const response = await send(path, {});
    if (!response) return;
    const created = (await response.json().catch(() => null)) as InvitationLink | null;
    setUnread(!created);
    setInvitation(
      created && {
        id: created.id,
        link: location.origin + '/register#invite=' + created.token,
        until: time(created.expiresAt),
      },
    );
    list.reload();
  }
  // The browser may ask first, and another link may be on the page by then.
  async function copy({ id, link }: { id: string; link: string }) {
    const done = await navigator.clipboard.writeText(link).then(
      () => true,
      () => false,
    );
    setCopying({ id, done });
  }
  const { reload } = list;
  const end = useCallback(
    (id: string) => {
      setEnded((before) => [...before, id]);
      setInvitation((now) => (now?.id === id ? null : now));
      reload();
    },
    [reload],
  );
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
              <button className="primary" onClick={() => void copy(invitation)}>
                {copied ? <Check /> : <Copy />}
                {t(copied ? 'copied' : 'copy')}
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
            {copied === false && <p role="alert">{t('copyRefused')}</p>}
          </>
        )}
        {(error || unread) && <p role="alert">{access(error ?? 'internal')}</p>}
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
      {list.data && total > 0 && (
        <section className="cabinet-group">
          <h2>{t('working', { count: total })}</h2>
          <ul className="people">
            {items.map((item) => (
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
          {total > items.length && <p>{t('newest')}</p>}
        </section>
      )}
      {revoking && (
        <RevokeDialog
          path={path}
          invitation={revoking}
          close={() => setRevoking(null)}
          gone={end}
          revoked={() => {
            setRevoking((now) => (now === revoking ? null : now));
            end(revoking.id);
            setNews(t('revoked'));
          }}
        />
      )}
    </>
  );
}

function useTime() {
  const format = new Intl.DateTimeFormat(useLocale(), { dateStyle: 'medium', timeStyle: 'medium' });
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
  gone: (id: string) => void;
  revoked: () => void;
}) {
  const t = useTranslations('manage');
  const access = useTranslations('access');
  const time = useTime();
  const { busy, error, send } = useSend();
  const ended = error === 'not_found';
  async function revoke() {
    if (await send(`${path}/${invitation.id}`, {}, 'DELETE')) revoked();
  }
  // The page drops the link, and this question stays to explain why.
  useEffect(() => {
    if (ended) gone(invitation.id);
  }, [ended, gone, invitation.id]);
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
        <button className="outline-btn delete" disabled={busy || ended} onClick={() => void revoke()}>
          {t('revokeNow')}
        </button>
      </div>
    </Dialog>
  );
}
