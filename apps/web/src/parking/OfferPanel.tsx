'use client';
import { useState, type FormEvent } from 'react';
import { useTranslations } from 'next-intl';
import type { AddCarRequest } from '@spgs/shared';
import type { Save } from './car-forms';
import type { Offer } from './use-offer';

interface Props {
  offer: Offer;
  /** The space number of a place, or null between spaces. */
  numberAt: (offer: NonNullable<Offer['draft']>) => string | null;
  usualNumber: string | null;
  blocked: boolean;
  busy: boolean;
  park: () => void;
  other: () => void;
}

/** One suggested place, one car, one button. */
export function OfferPanel({ offer, numberAt, usualNumber, blocked, busy, park, other }: Props) {
  const t = useTranslations('parking');
  const { car, away, draft, picked, moved } = offer;
  const number = draft && numberAt(draft);
  const title = () => {
    if (!draft) return t('whereAreYou');
    if (picked) return number ? t('atSpace', { number }) : t('atPoint');
    if (moved) return t('nearest', { number: number ?? '' });
    return number ? t('usual', { number }) : t('usualPoint');
  };
  return (
    <div className="parking-offer">
      {car && (
        <>
          <p className="offer-title" role="status">
            {title()}
          </p>
          {blocked && <p>{t('blocked')}</p>}
          {!draft && <p>{t('tapToPlace')}</p>}
          {draft && !picked && moved && usualNumber && <p>{t('usualTaken', { number: usualNumber })}</p>}
        </>
      )}
      {away.length > (car ? 1 : 0) && (
        <div className="car-chips" role="group" aria-label={t('choose')}>
          {away.map((item) => (
            <button key={item.id} aria-pressed={item === car} onClick={() => offer.choose(item.id)}>
              {item.label}
            </button>
          ))}
        </div>
      )}
      {car && draft && (
        <div className="row">
          <button onClick={other}>{t('other')}</button>
          <button className="primary" disabled={busy || blocked} onClick={park}>
            {t('parkNow')}
          </button>
        </div>
      )}
    </div>
  );
}

/** Asked once, before the first car can be offered a place. */
export function FirstCar({ busy, add }: { busy: boolean; add: Save<AddCarRequest> }) {
  const t = useTranslations('parking');
  const [label, setLabel] = useState('');
  function submit(event: FormEvent) {
    event.preventDefault();
    void add({ label: label.trim(), size: 'medium' });
  }
  return (
    <form className="first-car" onSubmit={submit}>
      <label className="field">
        {t('label')}
        <input pattern=".*\S.*" maxLength={40} required value={label} onChange={(e) => setLabel(e.target.value)} />
      </label>
      <button className="outline-btn" disabled={busy}>
        {t('save')}
      </button>
    </form>
  );
}
