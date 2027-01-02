'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import type { JoinRequestPage, YardMembers } from '@spgs/shared';
import { Avatar } from '../editor/Avatar';
import { Dialog } from '../editor/Dialogs';
import { Failed } from './SignedIn';
import { Manage, type ManageContext } from './Manage';
import { useLoad } from './use-load';
import { useSend } from './use-send';

type Member = YardMembers['items'][number];
type Request = JoinRequestPage['items'][number];

export function People({ yardId }: { yardId: string }) {
  return (
    <Manage yardId={yardId} section="people">
      {(context) => <Lists {...context} />}
    </Manage>
  );
}

function Lists({ account, yard, requests, requestsFailed, reloadRequests }: ManageContext) {
  const t = useTranslations('manage');
  const app = useTranslations('app');
  const access = useTranslations('access');
  const join = useTranslations('joinRequests');
  const path = 'yards/' + yard.id;
  const members = useLoad<YardMembers>(path + '/members');
  const { busy, error, send } = useSend();
  const [news, setNews] = useState('');
  const [removing, setRemoving] = useState<Member | null>(null);

  async function decide({ userId, name, requestedAt }: Request, status: 'APPROVED' | 'REJECTED') {
    setNews('');
    if (await send(`${path}/join-requests/${userId}`, { status, requestedAt }, 'PUT')) {
      setNews(t(status === 'APPROVED' ? 'accepted' : 'declined', { name }));
    }
    // Also after a refusal: another administrator may have decided in the meantime.
    reloadRequests();
    members.reload();
  }

  return (
    <>
      <p role="status" className="cabinet-news">
        {news}
      </p>
      {error && <p role="alert">{error === 'not_found' ? t('alreadyDecided') : access(error)}</p>}
      {requestsFailed && <Failed text={t('requestsFailed')} retry={reloadRequests} />}
      {!!requests?.pending && (
        <section className="cabinet-group">
          <h2>{t('asking', { count: requests.pending })}</h2>
          <ul className="people">
            {requests.items.map((item) => (
              <li key={item.userId}>
                <Avatar name={item.name} />
                <span className="person">
                  {item.name}
                  <small>{item.username}</small>
                </span>
                <div className="cabinet-actions">
                  <button
                    className="outline-btn"
                    disabled={busy}
                    aria-label={join('declineOne', { name: item.name })}
                    onClick={() => void decide(item, 'REJECTED')}
                  >
                    {join('decline')}
                  </button>
                  <button
                    className="outline-btn"
                    disabled={busy}
                    aria-label={join('approveOne', { name: item.name })}
                    onClick={() => void decide(item, 'APPROVED')}
                  >
                    {join('approve')}
                  </button>
                </div>
              </li>
            ))}
          </ul>
          {requests.nextAfter && <p>{t('moreAfter')}</p>}
        </section>
      )}
      <section className="cabinet-group">
        <div className="desk-head">
          <h2>{members.data ? t('members', { count: members.data.items.length }) : t('section.people')}</h2>
          <Link className="public-action primary" href={`/${path}/manage/invitations`}>
            {t('invite')}
          </Link>
        </div>
        {members.failure && <Failed text={t('membersFailed')} retry={members.reload} />}
        {!members.data && !members.failure && <p role="status">{app('loading')}</p>}
        <ul className="people">
          {members.data?.items.map((member) => (
            <li key={member.id}>
              <Avatar name={member.name} />
              <span className="person">
                {member.name}
                <small>{member.username}</small>
                {member.role === 'ADMIN' && (
                  <small>{t(member.id === account.id ? 'administratorYou' : 'administrator')}</small>
                )}
                {member.phone && (
                  <a className="access-link" href={'tel:' + member.phone.replace(/[^+\d]/g, '')}>
                    {member.phone}
                  </a>
                )}
              </span>
              {member.role === 'RESIDENT' && (
                <button
                  className="text-btn"
                  aria-haspopup="dialog"
                  aria-label={t('removeOne', { name: member.name })}
                  onClick={() => setRemoving(member)}
                >
                  {t('remove')}
                </button>
              )}
            </li>
          ))}
        </ul>
      </section>
      {removing && (
        <RemoveDialog
          path={path}
          member={removing}
          close={() => setRemoving(null)}
          removed={() => {
            setRemoving((now) => (now === removing ? null : now));
            setNews(t('removed', { name: removing.name }));
            members.reload();
          }}
        />
      )}
    </>
  );
}

function RemoveDialog({
  path,
  member,
  close,
  removed,
}: {
  path: string;
  member: Member;
  close: () => void;
  removed: () => void;
}) {
  const t = useTranslations('manage');
  const access = useTranslations('access');
  const { busy, error, send } = useSend();
  return (
    <Dialog title={t('removeTitle')} close={close}>
      <div className="identity">
        <Avatar name={member.name} />
        <span className="person">
          {member.name}
          <small>{member.username}</small>
        </span>
      </div>
      <p>{t('removeWarning')}</p>
      {error && <p role="alert">{access(error)}</p>}
      <div className="actions">
        <button className="outline-btn" onClick={close}>
          {t('keepMember')}
        </button>
        <button
          className="outline-btn delete"
          disabled={busy}
          onClick={() => void send(`${path}/members/${member.id}`, {}, 'DELETE').then((done) => done && removed())}
        >
          {t('removeNow')}
        </button>
      </div>
    </Dialog>
  );
}
