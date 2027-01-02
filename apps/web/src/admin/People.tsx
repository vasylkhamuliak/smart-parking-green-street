'use client';
import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import type { Account, AdminUser } from '@spgs/shared';
import { Avatar } from '../editor/Avatar';
import { Unsaved } from '../editor/Dialogs';
import { post } from '../editor/access-client';
import { AdminFrame } from './AdminFrame';
import { DeleteDialog } from './DeleteDialog';
import { Desk, type News } from './Desk';
import { PasswordDialog } from './PasswordDialog';
import { Fact } from './YardParts';
import { useDesk } from './use-desk';
import { useAsked } from './use-asked';
import { useLeaveGuard } from './use-leave-guard';
import { useWork } from './use-work';

export function People() {
  return (
    <AdminFrame section="people">
      {({ account, recount }) => <PeopleDesk account={account} recount={recount} />}
    </AdminFrame>
  );
}

interface Draft {
  name: string;
  email: string;
}
const stored = (user: AdminUser): Draft => ({ name: user.name, email: user.email ?? '' });
const same = (a: Draft, b: Draft) => a.name === b.name && a.email === b.email;

function PeopleDesk({ account, recount }: { account: Account; recount: () => void }) {
  const t = useTranslations('admin');
  const desk = useDesk<AdminUser>('people', 'admin/users');
  const work = useWork(desk.refresh);
  const [news, setNews] = useState<News | null>(null);
  const [asked, setAsked, close] = useAsked<{ user: AdminUser; what: 'password' | 'delete' }>();
  /** Typed and not saved, by account. The Back button of a phone keeps it here. */
  const [drafts, setDrafts] = useState<Readonly<Record<string, Draft>>>({});
  const forget = (id: string) =>
    setDrafts((previous) => Object.fromEntries(Object.entries(previous).filter(([key]) => key !== id)));

  const open = desk.record;
  const draft = open && drafts[open.id];
  const guard = useLeaveGuard(!!open && !!draft && !same(draft, stored(open)));

  function save(user: AdminUser, sent: Draft) {
    void work.run(user.id, async () => {
      const body = { name: sent.name.trim(), email: sent.email.trim() || null };
      const response = await post('admin/users/' + user.id, body, 'PUT');
      const next = (await response.json()) as AdminUser;
      desk.put(next);
      // What was typed while the answer was on its way stays.
      setDrafts((previous) => {
        const now = previous[user.id];
        if (!now || !same(now, sent)) return previous;
        return Object.fromEntries(Object.entries(previous).filter(([key]) => key !== user.id));
      });
      setNews({ text: t('saved', { name: next.name }) });
    });
  }

  return (
    <>
      <Desk
        desk={desk}
        heading={t('section.people')}
        searchLabel={t('searchPeople')}
        row={(user) => <PersonRow user={user} />}
        empty={null}
        narrowed={!!desk.search}
        clear={() => desk.setText('')}
        backLabel={t('section.people')}
        news={news}
        setNews={setNews}
      >
        {(user) => (
          <PersonRecord
            key={user.id}
            user={user}
            self={user.id === account.id}
            draft={drafts[user.id] ?? stored(user)}
            busy={work.busy(user.id)}
            failure={work.failure(user.id)}
            change={(next) => {
              // The first record is open by default. An edited one is held by the address.
              if (!desk.openId) desk.open(user.id);
              setDrafts((previous) => ({ ...previous, [user.id]: next }));
            }}
            save={(sent) => save(user, sent)}
            reset={() => {
              forget(user.id);
              work.clear(user.id);
            }}
            ask={(what) => setAsked({ user, what })}
          />
        )}
      </Desk>
      {guard.asking && (
        <Unsaved
          back={guard.stay}
          discard={() => {
            if (open) forget(open.id);
            guard.go();
          }}
        />
      )}
      {asked?.what === 'password' && <PasswordDialog user={asked.user} close={close} />}
      {asked?.what === 'delete' && (
        <DeleteDialog
          title={t('deleteUserTitle')}
          path={'admin/users/' + asked.user.id}
          identity={
            <>
              <Avatar name={asked.user.name} />
              <span className="person">
                {asked.user.name}
                <small>{asked.user.username}</small>
              </span>
            </>
          }
          warning={t('deleteUserWarning')}
          close={close}
          deleted={() => {
            forget(asked.user.id);
            desk.leave(asked.user.id, 'list');
            recount();
            setNews({ text: t('deleted', { name: asked.user.name }) });
          }}
        >
          <Orphans user={asked.user} />
        </DeleteDialog>
      )}
    </>
  );
}

/** The yards that lose their only administrator with this account. */
function Orphans({ user }: { user: AdminUser }) {
  const t = useTranslations('admin');
  const yards = user.yards.filter(({ onlyAdmin }) => onlyAdmin);
  if (!yards.length) return null;
  return (
    <div>
      <p className="danger">{t('orphans')}</p>
      <ul className="orphans">
        {yards.map((yard) => (
          <li key={yard.id}>
            {yard.name}
            <small>{yard.address ?? t('noAddress')}</small>
          </li>
        ))}
      </ul>
    </div>
  );
}

function PersonRow({ user }: { user: AdminUser }) {
  const t = useTranslations('admin');
  const yards = user.yards.map(({ name, address }) => (address ? `${name}, ${address}` : name)).join('; ');
  return (
    <>
      <Avatar name={user.name} />
      <span className="person">
        {user.name}
        <small>{user.username}</small>
        <small>{user.appAdmin ? t('appAdmin') : yards || t('noYard')}</small>
      </span>
    </>
  );
}

function PersonRecord({
  user,
  self,
  draft,
  busy,
  failure,
  change,
  save,
  reset,
  ask,
}: {
  user: AdminUser;
  self: boolean;
  draft: Draft;
  busy: boolean;
  failure: ReturnType<ReturnType<typeof useWork>['failure']>;
  change: (next: Draft) => void;
  save: (draft: Draft) => void;
  reset: () => void;
  ask: (what: 'password' | 'delete') => void;
}) {
  const t = useTranslations('admin');
  const access = useTranslations('access');
  const clean = same(draft, stored(user));
  /** Another application administrator is changed by the operator only. */
  const closed = user.appAdmin && !self;
  function submit(event: FormEvent) {
    event.preventDefault();
    if (!clean) save(draft);
  }
  return (
    <article className="record person-record">
      <h2 tabIndex={-1}>{user.name}</h2>
      <div className="record-rest">
        {closed ? (
          <>
            <dl className="record-facts">
              <Fact name={t('fact.signIn')}>{user.username}</Fact>
            </dl>
            <p>{t('closed')}</p>
          </>
        ) : (
          <form onSubmit={submit}>
            <label className="field">
              {access('name')}
              <input
                value={draft.name}
                maxLength={60}
                required
                autoComplete="off"
                onChange={(event) => change({ ...draft, name: event.target.value })}
              />
            </label>
            <label className="field">
              {access('email')}
              <input
                type="email"
                value={draft.email}
                maxLength={254}
                required={user.email !== null}
                pattern=".+@.+\..+"
                autoComplete="off"
                onChange={(event) => change({ ...draft, email: event.target.value })}
              />
            </label>
            <p>{user.username === user.email ? t('emailHint') : t('usernameHint', { username: user.username })}</p>
            {failure && <p role="alert">{t(`error.${failure}`)}</p>}
            <div className="actions">
              <button className="primary" disabled={busy || clean}>
                {t('save')}
              </button>
              <button type="button" className="outline-btn" disabled={busy || clean} onClick={reset}>
                {t('restore')}
              </button>
            </div>
          </form>
        )}
        <section>
          <h3>{t('theirYards')}</h3>
          {user.yards.length ? (
            <ul className="people">
              {user.yards.map((yard) => (
                <li key={yard.id}>
                  <span className="person">
                    {yard.name}
                    <small>{yard.address ?? t('noAddress')}</small>
                    {yard.role === 'ADMIN' && <small>{t('yardAdmin')}</small>}
                  </span>
                  <Link
                    className="access-link"
                    href={'/admin/yards?id=' + yard.id}
                    aria-label={t('openOne', { name: yard.name })}
                  >
                    {t('open')}
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p>{t('noYard')}</p>
          )}
        </section>
        {!user.appAdmin && (
          <>
            <section>
              <div className="desk-head">
                <h3>{access('password')}</h3>
                <button className="outline-btn" aria-haspopup="dialog" disabled={busy} onClick={() => ask('password')}>
                  {t('newPassword')}
                </button>
              </div>
              <p>{t('passwordHint')}</p>
            </section>
            <div className="record-end">
              <button className="text-btn delete" aria-haspopup="dialog" disabled={busy} onClick={() => ask('delete')}>
                {t('deleteUser')}
              </button>
            </div>
          </>
        )}
      </div>
    </article>
  );
}
