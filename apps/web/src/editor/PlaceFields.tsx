'use client';
import { useEffect, useState, type FormEvent } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { LocateFixed } from 'lucide-react';
import type { Place, StoredYard } from '@spgs/shared';
import { Dialog } from './Dialogs';
import { failure, post } from './access-client';
import { parseNumber } from './view';

export interface PlaceText {
  address: string;
  lat: string;
  lng: string;
}

export const noPlace: PlaceText = { address: '', lat: '', lng: '' };

/** Six decimals are about ten centimetres. */
const degrees = (value: number) => String(Math.round(value * 1e6) / 1e6);

const toText = ({ address, point }: Place): PlaceText => ({
  address: address ?? '',
  lat: point ? degrees(point.lat) : '',
  lng: point ? degrees(point.lng) : '',
});

/** null when only half of a point is typed, or a number is out of range. */
export function toPlace({ address, lat, lng }: PlaceText, locale: Parameters<typeof parseNumber>[1]): Place | null {
  const text = address.trim() || null;
  if (!lat.trim() && !lng.trim()) return { address: text, point: null };
  const y = parseNumber(lat, locale);
  const x = parseNumber(lng, locale);
  if (y === undefined || x === undefined || Math.abs(y) > 90 || Math.abs(x) > 180) return null;
  return { address: text, point: { lat: y, lng: x } };
}

/** The address and point of a yard. Both are optional. The browser is asked for the location only on the button. */
export function PlaceFields({ value, change }: { value: PlaceText; change: (next: PlaceText) => void }) {
  const t = useTranslations('place');
  const [locating, setLocating] = useState(false);
  const [refused, setRefused] = useState(false);
  function locate() {
    setRefused(false);
    if (!navigator.geolocation) return setRefused(true);
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setLocating(false);
        change({ ...value, lat: degrees(coords.latitude), lng: degrees(coords.longitude) });
      },
      () => {
        setLocating(false);
        setRefused(true);
      },
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  }
  return (
    <>
      <label className="field">
        {t('address')}
        <input
          value={value.address}
          maxLength={200}
          autoComplete="street-address"
          onChange={(event) => change({ ...value, address: event.target.value })}
        />
      </label>
      <div className="pair">
        {(['lat', 'lng'] as const).map((key) => (
          <label key={key} className="field">
            {t(key)}
            <input
              value={value[key]}
              inputMode="decimal"
              onChange={(event) => change({ ...value, [key]: event.target.value })}
            />
          </label>
        ))}
      </div>
      <button type="button" className="outline-btn" disabled={locating} onClick={locate}>
        <LocateFixed />
        {t(locating ? 'locating' : 'locate')}
      </button>
      {refused && <p role="alert">{t('refused')}</p>}
    </>
  );
}

/** The form of where a saved yard is, changed by its administrator apart from the plan. */
export function usePlaceForm(yardId: string, saved: () => void) {
  const t = useTranslations('place');
  const app = useTranslations('app');
  const access = useTranslations('access');
  const locale = useLocale();
  const [value, change] = useState<PlaceText | null>(null);
  const [stored, setStored] = useState<PlaceText | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<'badPoint' | ReturnType<typeof failure> | null>(null);
  const [version, setVersion] = useState(0);
  const url = 'yards/' + encodeURIComponent(yardId);

  useEffect(() => {
    const abort = new AbortController();
    setError(null);
    fetch('/api/' + url, { cache: 'no-store', signal: abort.signal })
      .then((response) => (response.ok ? response.json() : Promise.reject()))
      .then((yard: StoredYard) => {
        change(toText(yard.place));
        setStored(toText(yard.place));
      })
      .catch(() => {
        if (!abort.signal.aborted) setError('internal');
      });
    return () => abort.abort();
  }, [url, version]);

  async function save(event: FormEvent) {
    event.preventDefault();
    const place = value && toPlace(value, locale);
    if (!place) return setError('badPoint');
    setBusy(true);
    setError(null);
    try {
      await post(url + '/place', place, 'PUT');
      setStored(value);
      saved();
    } catch (error) {
      setError(failure(error));
    }
    setBusy(false);
  }

  const keys = ['address', 'lat', 'lng'] as const;
  const dirty = !!value && !!stored && keys.some((key) => value[key] !== stored[key]);
  const alert = error && <p role="alert">{error === 'badPoint' ? t('badPoint') : access(error)}</p>;
  const form = value ? (
    <form onSubmit={(event) => void save(event)}>
      <p>{t('privacy')}</p>
      <PlaceFields value={value} change={change} />
      {alert}
      <button className="primary" disabled={busy}>
        {t('save')}
      </button>
    </form>
  ) : error ? (
    <div className="desk-note">
      {alert}
      <button className="outline-btn" onClick={() => setVersion((previous) => previous + 1)}>
        {app('retry')}
      </button>
    </div>
  ) : (
    <p role="status">{app('loading')}</p>
  );
  return { form, dirty };
}

export function PlaceDialog({ yardId, close, saved }: { yardId: string; close: () => void; saved?: () => void }) {
  const t = useTranslations('place');
  const { form, dirty } = usePlaceForm(yardId, () => {
    saved?.();
    close();
  });
  return (
    <Dialog title={t('title')} close={close} dirty={dirty}>
      {form}
    </Dialog>
  );
}
