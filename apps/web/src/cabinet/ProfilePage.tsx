'use client';
import { useState, type FormEvent } from 'react';
import { useTranslations } from 'next-intl';
import type { Profile, ProfileChange } from '@spgs/shared';
import { forgetSession, signOut } from '../editor/access-client';
import { Dialog } from '../editor/Dialogs';
import { Cabinet } from './Cabinet';
import { Failed } from './SignedIn';
import { useLoad } from './use-load';
import { useSend } from './use-send';

export function ProfilePage() {
  return <Cabinet section="profile">{() => <Loaded />}</Cabinet>;
}

function Loaded() {
  const t = useTranslations('cabinet');
  const app = useTranslations('app');
  const { data, failure, reload } = useLoad<Profile>('account/profile');
  if (!data)
    return failure ? <Failed text={t('profileFailed')} retry={reload} /> : <p role="status">{app('loading')}</p>;
  return <Details profile={data} reload={reload} />;
}

function Details({ profile, reload }: { profile: Profile; reload: () => void }) {
  const t = useTranslations('cabinet');
  const access = useTranslations('access');
  const [name, setName] = useState(profile.name);
  const [email, setEmail] = useState(profile.email ?? '');
  const [password, setPassword] = useState('');
  const [news, setNews] = useState('');
  const [asked, setAsked] = useState<'password' | 'delete' | null>(null);
  const { busy, error, send } = useSend();
  const leaving = useSend();

  const moves = email.trim().toLowerCase() !== (profile.email ?? '');
  const clean = !moves && name.trim() === profile.name;
  async function save(event: FormEvent) {
    event.preventDefault();
    setNews('');
    const change: ProfileChange = {
      name: name.trim(),
      email: email.trim() || null,
      password: moves ? password : null,
    };
    if (!(await send('account/profile', change, 'PUT'))) return;
    // What was typed while the answer was on its way stays.
    setName((now) => (now === name ? change.name : now));
    setEmail((now) => (now === email ? (change.email?.toLowerCase() ?? '') : now));
    setPassword((now) => (now === password ? '' : now));
    setNews(t('profileSaved'));
    reload();
  }

  return (
    <div className="cabinet-narrow">
      <h1>{t('section.profile')}</h1>
      <form className="profile-form" onSubmit={(event) => void save(event)}>
        <label className="field">
          {access('name')}
          <input
            value={name}
            maxLength={60}
            required
            pattern=".*\S.*"
            autoComplete="name"
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <label className="field">
          {access('email')}
          <input
            type="email"
            value={email}
            maxLength={254}
            required={profile.email !== null}
            pattern=".+@.+\..+"
            autoComplete="email"
            onChange={(event) => setEmail(event.target.value)}
          />
        </label>
        {moves && (
          <Password
            label={t('currentPassword')}
            value={password}
            change={setPassword}
            autoComplete="current-password"
          />
        )}
        {error && <p role="alert">{access(error)}</p>}
        <div className="form-end">
          <p>
            {profile.username === profile.email
              ? t('emailSignsIn')
              : t('usernameSignsIn', { username: profile.username })}
          </p>
          <button className="primary" disabled={busy || clean}>
            {t('save')}
          </button>
        </div>
        <p role="status">{news}</p>
      </form>
      <ul className="people">
        <li>
          <span className="person">
            {access('password')}
            <small>{t('passwordHint')}</small>
          </span>
          <button className="outline-btn" aria-haspopup="dialog" onClick={() => setAsked('password')}>
            {t('changePassword')}
          </button>
        </li>
        <li>
          <span className="person">{t('thisDevice')}</span>
          <button
            className="outline-btn"
            disabled={leaving.busy}
            onClick={() => void signOut().catch(() => leaving.send('auth/sign-out', {}))}
          >
            {access('signOut')}
          </button>
        </li>
      </ul>
      {leaving.error && <p role="alert">{access(leaving.error)}</p>}
      <div className="record-end">
        {profile.appAdmin ? (
          <p>{t('adminStays')}</p>
        ) : (
          <button className="text-btn delete" aria-haspopup="dialog" onClick={() => setAsked('delete')}>
            {t('deleteAccount')}
          </button>
        )}
      </div>
      {asked === 'password' && (
        <PasswordDialog
          username={profile.username}
          close={() => setAsked(null)}
          changed={() => {
            setAsked((now) => (now === 'password' ? null : now));
            setNews(t('passwordChanged'));
          }}
        />
      )}
      {asked === 'delete' && <DeleteDialog profile={profile} close={() => setAsked(null)} />}
    </div>
  );
}

function Password({
  label,
  value,
  change,
  autoComplete,
}: {
  label: string;
  value: string;
  change: (next: string) => void;
  autoComplete: 'current-password' | 'new-password';
}) {
  return (
    <label className="field">
      {label}
      <input
        type="password"
        value={value}
        required
        minLength={10}
        maxLength={128}
        autoComplete={autoComplete}
        onChange={(event) => change(event.target.value)}
      />
    </label>
  );
}

function PasswordDialog({ username, close, changed }: { username: string; close: () => void; changed: () => void }) {
  const t = useTranslations('cabinet');
  const access = useTranslations('access');
  const { busy, error, send } = useSend();
  const [password, setPassword] = useState('');
  const [next, setNext] = useState('');
  const [repeat, setRepeat] = useState('');
  const [mismatch, setMismatch] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault();
    setMismatch(next !== repeat);
    if (next === repeat && (await send('account/password', { password, next }, 'PUT'))) changed();
  }
  return (
    <Dialog title={t('changePassword')} close={close} dirty={!!(password || next || repeat)}>
      <form onSubmit={(event) => void submit(event)}>
        {/* A password manager reads here whose password it stores. */}
        <input hidden readOnly value={username} autoComplete="username" />
        <Password label={t('currentPassword')} value={password} change={setPassword} autoComplete="current-password" />
        <Password label={t('nextPassword')} value={next} change={setNext} autoComplete="new-password" />
        <p>{access('minPassword')}</p>
        <Password label={t('repeatNext')} value={repeat} change={setRepeat} autoComplete="new-password" />
        {(mismatch || error) && <p role="alert">{mismatch ? access('mismatch') : access(error!)}</p>}
        <p>{t('passwordHint')}</p>
        <button className="primary" disabled={busy}>
          {t('changePassword')}
        </button>
      </form>
    </Dialog>
  );
}

function DeleteDialog({ profile, close }: { profile: Profile; close: () => void }) {
  const t = useTranslations('cabinet');
  const access = useTranslations('access');
  const { busy, error, send } = useSend();
  const [password, setPassword] = useState('');
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!(await send('account', { password }, 'DELETE'))) return;
    forgetSession();
    location.replace('/');
  }
  return (
    <Dialog title={t('deleteTitle')} close={close} dirty={!!password}>
      <div className="identity">
        <span className="person">
          {profile.name}
          <small>{profile.username}</small>
        </span>
      </div>
      <p>{t('deleteWarning')}</p>
      {profile.onlyAdminOf.length > 0 && (
        <div>
          <p className="danger">{t('deleteAlone')}</p>
          <ul className="orphans">
            {profile.onlyAdminOf.map((yard) => (
              <li key={yard.id}>
                {yard.name}
                {yard.address && <small>{yard.address}</small>}
              </li>
            ))}
          </ul>
        </div>
      )}
      <form onSubmit={(event) => void submit(event)}>
        <Password label={access('password')} value={password} change={setPassword} autoComplete="current-password" />
        {error && <p role="alert">{access(error)}</p>}
        <div className="actions">
          <button type="button" className="outline-btn" onClick={close}>
            {t('keepAccount')}
          </button>
          <button className="outline-btn delete" disabled={busy}>
            {t('deleteNow')}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
