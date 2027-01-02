'use client';
import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { OwnCars, OwnCarYard } from '@spgs/shared';
import { post } from '../editor/access-client';
import { Dialog } from '../editor/Dialogs';
import { AddCar, CarForm } from '../parking/car-forms';
import { parkingError, type ParkingError } from '../parking/use-parking';
import { Cabinet } from './Cabinet';
import { Failed } from './SignedIn';
import { useLoad } from './use-load';
import { useSend } from './use-send';

export function MyCars() {
  return <Cabinet section="cars">{() => <Cars />}</Cabinet>;
}

type Car = OwnCarYard['cars'][number];

function Cars() {
  const t = useTranslations('cabinet');
  const app = useTranslations('app');
  const access = useTranslations('access');
  const parking = useTranslations('parking');
  const { data, failure, reload } = useLoad<OwnCars>('account/cars');
  const consent = useSend();
  /** The choice on its way to the server, shown at once. */
  const [sharing, setSharing] = useState<Record<string, boolean>>({});
  const [asked, setAsked] = useState<{ yard: OwnCarYard; car?: Car } | { phone: string | null } | null>(null);
  // The server has the last word, also about a consent that went with the number.
  useEffect(() => setSharing({}), [data]);

  if (!data) return failure ? <Failed text={t('carsFailed')} retry={reload} /> : <p role="status">{app('loading')}</p>;
  const close = () => setAsked(null);
  async function share(yardId: string, value: boolean) {
    const show = (shared: boolean) => setSharing((previous) => ({ ...previous, [yardId]: shared }));
    show(value);
    // After a refusal the confirmed choice comes back. The data on the screen may be older than it.
    if (!(await consent.send(`account/yards/${yardId}/share`, { share: value }, 'PUT'))) show(!value);
    reload();
  }
  /** An answer that comes after its dialog was closed leaves the next dialog open. */
  const saved = () => {
    setAsked((now) => (now === asked ? null : now));
    reload();
  };
  return (
    <div className="cabinet-narrow">
      <h1>{t('section.cars')}</h1>
      {failure && <Failed text={t('carsFailed')} retry={reload} />}
      {!data.yards.length && (
        <div className="desk-note">
          <p>{t('carsNeedYard')}</p>
          <Link className="public-action" href="/yards/find">
            {t('find')}
          </Link>
        </div>
      )}
      {data.yards.map((yard) => (
        <section key={yard.id} className="cabinet-group">
          <div className="desk-head">
            <h2>
              {yard.name}
              {yard.address && <small>{yard.address}</small>}
            </h2>
            <button
              className="outline-btn"
              aria-haspopup="dialog"
              aria-label={t('addCarTo', { name: yard.name })}
              onClick={() => setAsked({ yard })}
            >
              <Plus />
              {parking('addCar')}
            </button>
          </div>
          <ul className="people">
            {!yard.cars.length && (
              <li>
                <p>{parking('noCars')}</p>
              </li>
            )}
            {yard.cars.map((car) => (
              <li key={car.id}>
                <span className="person">
                  {car.label}
                  <small>
                    {car.space ? parking('atSpot', { number: car.space }) : parking(car.parked ? 'inYard' : 'away')}
                  </small>
                </span>
                {car.plate && <span className="plate">{car.plate}</span>}
                <button
                  className="outline-btn"
                  aria-haspopup="dialog"
                  aria-label={parking('editCar', { label: car.label ?? '' })}
                  onClick={() => setAsked({ yard, car })}
                >
                  {t('change')}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <section className="cabinet-group">
        <div className="desk-head">
          <h2>{parking('contact')}</h2>
          <button className="outline-btn" aria-haspopup="dialog" onClick={() => setAsked({ phone: data.phone })}>
            {parking(data.phone ? 'editPhone' : 'addPhone')}
          </button>
        </div>
        <ul className="people">
          <li>
            <span className="person">
              {data.phone ?? parking('noPhone')}
              <small>{parking('phoneHint')}</small>
            </span>
          </li>
          {data.phone &&
            data.yards.map((yard) => (
              <li key={yard.id}>
                <label className="check">
                  <input
                    type="checkbox"
                    checked={sharing[yard.id] ?? yard.share}
                    disabled={consent.busy}
                    onChange={(event) => void share(yard.id, event.target.checked)}
                  />
                  <span className="person">
                    {t('shareIn', { name: yard.name })}
                    <small>{t('shareHint')}</small>
                  </span>
                </label>
              </li>
            ))}
        </ul>
        {consent.error && <p role="alert">{access(consent.error)}</p>}
      </section>
      {asked && 'phone' in asked ? (
        <PhoneDialog phone={asked.phone} close={close} saved={saved} />
      ) : (
        asked && <CarDialog yard={asked.yard} {...(asked.car && { car: asked.car })} close={close} saved={saved} />
      )}
    </div>
  );
}

function CarDialog({ yard, car, close, saved }: { yard: OwnCarYard; car?: Car; close: () => void; saved: () => void }) {
  const t = useTranslations('parking');
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState<ParkingError | null>(null);
  async function send(path: string, body: object, method: string): Promise<ParkingError | null> {
    setBusy(true);
    setError(null);
    try {
      await post('yards/' + yard.id + path, body, method);
      return null;
    } catch (reason) {
      const refused = parkingError(reason);
      // A wrong value is shown next to its field by the form.
      if (refused !== 'invalid_request') setError(refused);
      return refused;
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog title={car ? t('editCar', { label: car.label ?? '' }) : t('addCar')} close={close} dirty={dirty}>
      <p>{yard.name}</p>
      {car ? (
        <CarForm
          car={car}
          busy={busy}
          touched={() => setDirty(true)}
          change={(body) => send('/cars/' + car.id, body, 'PUT')}
          remove={() => void send('/cars/' + car.id, {}, 'DELETE').then((refused) => !refused && saved())}
          cancel={close}
          done={saved}
        />
      ) : (
        <AddCar
          busy={busy}
          touched={() => setDirty(true)}
          add={(body) => send('/cars', body, 'POST')}
          cancel={close}
          done={saved}
        />
      )}
      {error && <p role="alert">{t(error)}</p>}
    </Dialog>
  );
}

function PhoneDialog({ phone, close, saved }: { phone: string | null; close: () => void; saved: () => void }) {
  const t = useTranslations('parking');
  const access = useTranslations('access');
  const { busy, error, send } = useSend();
  const [value, setValue] = useState(phone ?? '');
  const save = (next: string | null) =>
    send('account/phone', { phone: next }, 'PUT').then((response) => response && saved());
  function submit(event: FormEvent) {
    event.preventDefault();
    void save(value.trim() || null);
  }
  const wrong = error === 'invalid_request';
  return (
    <Dialog title={t('contact')} close={close} dirty={value.trim() !== (phone ?? '')}>
      <form onSubmit={submit}>
        <label className="field">
          {t('phone')}
          <input
            type="tel"
            value={value}
            maxLength={24}
            autoComplete="tel"
            aria-invalid={wrong}
            onChange={(event) => setValue(event.target.value)}
          />
        </label>
        <p>{t('phoneHint')}</p>
        {error && <p role="alert">{wrong ? t('invalidPhone') : access(error)}</p>}
        <div className="buttons">
          {phone && (
            <button type="button" className="outline-btn delete" disabled={busy} onClick={() => void save(null)}>
              {t('removePhone')}
            </button>
          )}
          <button className="primary" disabled={busy}>
            {t('savePhone')}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
