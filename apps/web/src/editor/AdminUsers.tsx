'use client';
import { useEffect, useState, type FormEvent } from 'react';
import { useTranslations } from 'next-intl';
import type { AdminUserPage } from '@spgs/shared';
import { Admin } from './Admin';
import { Avatar } from './Avatar';
import { Dialog } from './Dialogs';
import { failure, post } from './access-client';

export function AdminUsers() {
  const t = useTranslations('admin');
  return (
    <Admin section="users" title={t('section.users')}>
      {(_, refresh) => <UserList changed={refresh} />}
    </Admin>
  );
}

function UserList({ changed }: { changed: () => void }) {
  const t = useTranslations('admin');
  const app = useTranslations('app');
  const [chosen, setChosen] = useState<{ user: AdminUserPage['items'][number]; action: 'edit' | 'delete' } | null>(
    null,
  );
  const [done, setDone] = useState('');
  const [items, setItems] = useState<AdminUserPage['items']>([]);
  const [after, setAfter] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [query, load] = useState<{ cursor?: string }>({});

  useEffect(() => {
    const abort = new AbortController();
    setLoading(true);
    setFailed(false);
    fetch('/api/admin/users' + (query.cursor ? '?after=' + encodeURIComponent(query.cursor) : ''), {
      cache: 'no-store',
      signal: abort.signal,
    })
      .then((response) => (response.ok ? response.json() : Promise.reject()))
      .then((page: AdminUserPage) => {
        setItems((previous) => [...(query.cursor ? previous : []), ...page.items]);
        setAfter(page.nextAfter);
        setLoading(false);
      })
      .catch(() => {
        if (abort.signal.aborted) return;
        setFailed(true);
        setLoading(false);
      });
    return () => abort.abort();
  }, [query]);

  return (
    <div className="card" aria-busy={loading}>
      <p role="status" className="card-note">
        {done}
      </p>
      <ul className="people">
        {items.map((user) => (
          <li key={user.id}>
            <Avatar name={user.name} />
            <span className="person">
              {user.name}
              {user.name !== user.username && <small>{user.username}</small>}
            </span>
            {user.appAdmin ? (
              <span className="badge ADMIN">{t('appAdmin')}</span>
            ) : (
              <div className="actions">
                {(['edit', 'delete'] as const).map((action) => (
                  <button
                    key={action}
                    className="outline-btn"
                    aria-haspopup="dialog"
                    aria-label={t(action) + ': ' + user.name}
                    onClick={() => setChosen({ user, action })}
                  >
                    {t(action)}
                  </button>
                ))}
              </div>
            )}
          </li>
        ))}
      </ul>
      {loading && (
        <p role="status" className="card-note">
          {app('loading')}
        </p>
      )}
      {failed && (
        <div className="row card-note">
          <p role="alert">{t('usersFailed')}</p>
          <button onClick={() => load({})}>{app('retry')}</button>
        </div>
      )}
      {after && !failed && (
        <button className="outline-btn card-more" disabled={loading} onClick={() => load({ cursor: after })}>
          {t('more')}
        </button>
      )}
      {chosen && (
        <UserDialog
          {...chosen}
          close={() => setChosen(null)}
          saved={(message) => {
            setChosen(null);
            setDone(message);
            // The first page again: the counter and the cursor changed.
            load({});
            changed();
          }}
        />
      )}
    </div>
  );
}

/** Changes the name and email of an account, or deletes it after saying what goes. */
function UserDialog({
  user,
  action,
  close,
  saved,
}: {
  user: AdminUserPage['items'][number];
  action: 'edit' | 'delete';
  close: () => void;
  saved: (message: string) => void;
}) {
  const t = useTranslations('admin');
  const access = useTranslations('access');
  const [name, setName] = useState(user.name);
  const [email, setEmail] = useState(user.email ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ReturnType<typeof failure> | null>(null);
  const url = 'admin/users/' + encodeURIComponent(user.id);

  async function send(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (action === 'delete') await post(url, {}, 'DELETE');
      else await post(url, { name, email: email.trim() || null }, 'PUT');
      saved(t(action === 'delete' ? 'userDeleted' : 'userSaved', { name }));
    } catch (error) {
      setError(failure(error));
      setBusy(false);
    }
  }

  return (
    <Dialog title={t(action === 'delete' ? 'deleteUserTitle' : 'editUserTitle', { name: user.name })} close={close}>
      <form onSubmit={(event) => void send(event)}>
        {action === 'delete' ? (
          <p>{t('deleteUserWarning')}</p>
        ) : (
          <>
            <label className="field">
              {access('name')}
              <input value={name} maxLength={60} required onChange={(event) => setName(event.target.value)} />
            </label>
            <label className="field">
              {access('email')}
              <input type="email" value={email} maxLength={254} onChange={(event) => setEmail(event.target.value)} />
            </label>
          </>
        )}
        {error && <p role="alert">{access(error)}</p>}
        <button className="primary" disabled={busy}>
          {t(action === 'delete' ? 'deleteForever' : 'save')}
        </button>
      </form>
    </Dialog>
  );
}
