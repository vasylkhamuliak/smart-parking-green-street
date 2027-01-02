import { useEffect, useState, type FormEvent } from 'react';
import { useTranslations } from 'next-intl';
import type { AdminYard, Appointment, YardMembers } from '@spgs/shared';
import { post } from '../editor/access-client';
import { Dialog } from '../editor/Dialogs';
import { adminFailure, type Failure } from './failure';

type Member = YardMembers['items'][number];

/** The people of a yard, and the way to make one of them, or anybody by their sign-in, its administrator. */
export function AppointDialog({
  yard,
  close,
  appointed,
}: {
  yard: AdminYard;
  close: () => void;
  appointed: (next: AdminYard, name: string) => void;
}) {
  const t = useTranslations('admin');
  const app = useTranslations('app');
  const access = useTranslations('access');
  const [members, setMembers] = useState<Member[] | null>(null);
  const [membersFailed, setMembersFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [username, setUsername] = useState('');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const url = 'yards/' + encodeURIComponent(yard.id);

  useEffect(() => {
    const abort = new AbortController();
    setMembersFailed(false);
    fetch('/api/' + url + '/members', { cache: 'no-store', signal: abort.signal })
      .then((response) => (response.ok ? response.json() : Promise.reject()))
      .then(({ items }: YardMembers) => setMembers(items))
      .catch(() => {
        if (!abort.signal.aborted) setMembersFailed(true);
      });
    return () => abort.abort();
  }, [url, attempt]);

  async function appoint(who: Appointment) {
    setBusy(true);
    setFailure(null);
    try {
      const response = await post('admin/' + url + '/admins', who);
      const next = (await response.json()) as AdminYard;
      close();
      const one = next.admins.find((person) =>
        'userId' in who ? person.id === who.userId : person.username === who.username,
      );
      appointed(next, one?.name ?? ('username' in who ? who.username : ''));
    } catch (error) {
      setFailure(adminFailure(error));
      setBusy(false);
    }
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    void appoint({ username: username.trim().toLowerCase() });
  }

  return (
    <Dialog title={t('appointTitle')} close={close} dirty={!!username.trim()}>
      <div className="identity">
        <span className="person">
          {yard.name}
          <small>{yard.address ?? t('noAddress')}</small>
        </span>
      </div>
      <form onSubmit={submit}>
        <label className="field">
          {access('login')}
          <input
            value={username}
            maxLength={254}
            required
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            onChange={(event) => setUsername(event.target.value)}
          />
        </label>
        {failure && <p role="alert">{t(failure === 'not_found' ? 'nobody' : `error.${failure}`)}</p>}
        <button className="primary" disabled={busy}>
          {t('appoint')}
        </button>
      </form>
      <h3>{t('members')}</h3>
      {members ? (
        members.length ? (
          <ul className="people">
            {members.map((member) => (
              <li key={member.id}>
                <span className="person">
                  {member.name}
                  <small>{member.username}</small>
                </span>
                {member.role === 'ADMIN' ? (
                  <span className="when">{t('yardAdmin')}</span>
                ) : (
                  <button
                    className="outline-btn"
                    disabled={busy}
                    aria-label={t('appointOne', { name: member.name })}
                    onClick={() => void appoint({ userId: member.id })}
                  >
                    {t('appoint')}
                  </button>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p>{t('noMembers')}</p>
        )
      ) : membersFailed ? (
        <div className="desk-note">
          <p role="alert">{t('membersFailed')}</p>
          <button className="outline-btn" onClick={() => setAttempt((previous) => previous + 1)}>
            {app('retry')}
          </button>
        </div>
      ) : (
        <p role="status">{app('loading')}</p>
      )}
    </Dialog>
  );
}
