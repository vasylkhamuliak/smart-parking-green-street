'use client';
import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import type { Account, AdminUserPage } from '@spgs/shared';
import { Admin } from './Admin';
import { Avatar } from './Avatar';

export function AdminUsers() {
  const t = useTranslations('admin');
  return (
    <Admin section="users" title={t('section.users')}>
      {() => <UserList />}
    </Admin>
  );
}

function UserList() {
  const t = useTranslations('admin');
  const app = useTranslations('app');
  const [items, setItems] = useState<Account[]>([]);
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
      <ul className="people">
        {items.map((user) => (
          <li key={user.id}>
            <Avatar name={user.name} />
            <span className="person">
              {user.name}
              {user.name !== user.username && <small>{user.username}</small>}
            </span>
            <span className={'badge ' + (user.appAdmin ? 'ADMIN' : user.yardAccess)}>
              {t(`access.${user.appAdmin ? 'ADMIN' : user.yardAccess}`)}
            </span>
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
    </div>
  );
}
