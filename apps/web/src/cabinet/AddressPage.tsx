'use client';
import { useState, type FormEvent } from 'react';
import { useTranslations } from 'next-intl';
import type { StoredYard, YardSearch } from '@spgs/shared';
import { usePlaceForm } from '../editor/PlaceFields';
import { Manage } from './Manage';
import { Failed } from './SignedIn';
import { useLoad } from './use-load';
import { useSend } from './use-send';

export function AddressPage({ yardId }: { yardId: string }) {
  return (
    <Manage yardId={yardId} section="address">
      {({ yard }) => (
        <>
          <Where yard={yard} />
          <Visibility yard={yard} />
        </>
      )}
    </Manage>
  );
}

function Where({ yard }: { yard: StoredYard }) {
  const t = useTranslations('place');
  const manage = useTranslations('manage');
  const [news, setNews] = useState('');
  const { form } = usePlaceForm(yard.id, () => setNews(manage('saved')));
  return (
    <section className="cabinet-group">
      <h2>{t('title')}</h2>
      {form}
      <p role="status">{news}</p>
    </section>
  );
}

/** Whether other people find the yard by its name, and see its address. Both are off until turned on. */
function Visibility({ yard }: { yard: StoredYard }) {
  const t = useTranslations('search');
  const app = useTranslations('app');
  const access = useTranslations('access');
  const manage = useTranslations('manage');
  const path = `yards/${yard.id}/search`;
  const { data, failure, reload } = useLoad<YardSearch>(path);
  const [draft, setDraft] = useState<YardSearch | null>(null);
  const [news, setNews] = useState('');
  const { busy, error, send } = useSend();
  const value = draft ?? data;
  const open = yard.review === 'APPROVED';
  async function save(event: FormEvent) {
    event.preventDefault();
    setNews('');
    if (value && (await send(path, value, 'PUT'))) {
      setNews(manage('saved'));
      reload();
    }
  }
  return (
    <section className="cabinet-group">
      <h2>{t('title')}</h2>
      <p>{t('hint')}</p>
      {!open && <p>{t('pending')}</p>}
      {value ? (
        <form onSubmit={(event) => void save(event)}>
          {(['listed', 'address'] as const).map((key) => (
            <label key={key} className="check">
              <input
                type="checkbox"
                checked={value[key]}
                disabled={busy || !open || (key === 'address' && !value.listed)}
                onChange={(event) => {
                  setNews('');
                  setDraft({ ...value, [key]: event.target.checked });
                }}
              />
              {t(key)}
            </label>
          ))}
          {error && <p role="alert">{error === 'yard_pending' ? t('pending') : access(error)}</p>}
          <button className="primary" disabled={busy || !open}>
            {t('save')}
          </button>
          <p role="status">{news}</p>
        </form>
      ) : failure ? (
        <Failed text={access('internal')} retry={reload} />
      ) : (
        <p role="status">{app('loading')}</p>
      )}
    </section>
  );
}
