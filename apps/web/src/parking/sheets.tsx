'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { ChevronRight, Pencil, Phone, Plus } from 'lucide-react';
import type { AddCarRequest, ChangeCarRequest, Contact, ParkingMark, YardCar } from '@spgs/shared';
import { Dialog } from '../editor/Dialogs';
import { AddCar, CarForm, ContactForm, MyDetailsForm, type Save } from './car-forms';
import type { ParkingError } from './use-parking';

export function useAge(now: number) {
  const t = useTranslations('parking');
  return (since: string) => {
    const minutes = Math.floor((now - Date.parse(since)) / 60_000);
    if (minutes < 1) return t('now');
    if (minutes < 60) return t('minutes', { n: minutes });
    if (minutes < 48 * 60) return t('hours', { n: Math.floor(minutes / 60) });
    return t('days', { n: Math.floor(minutes / (24 * 60)) });
  };
}

interface Actions {
  busy: boolean;
  error: ParkingError | null;
  close: () => void;
}

/** Which car goes to the chosen space. One button per car, so parking takes one more tap. */
export function ChooseCar({
  cars,
  busy,
  error,
  close,
  park,
  add,
}: Actions & {
  cars: YardCar[];
  park: (carId: string | null) => void;
  add: Save<AddCarRequest>;
}) {
  const t = useTranslations('parking');
  const [adding, setAdding] = useState(false);
  return (
    <Dialog title={t('choose')} close={close}>
      {cars.map((car) => (
        <button key={car.id} className="primary" disabled={busy} onClick={() => park(car.id)}>
          {car.label}
        </button>
      ))}
      <button className={cars.length ? 'outline-btn' : 'primary'} disabled={busy} onClick={() => park(null)}>
        {t(cars.length ? 'unknownCar' : 'park')}
      </button>
      {adding ? (
        <AddCar busy={busy} add={add} />
      ) : (
        <button onClick={() => setAdding(true)}>
          <Plus />
          {t('addCar')}
        </button>
      )}
      {error && <p role="alert">{t(error)}</p>}
    </Dialog>
  );
}

/** A car in the yard: what neighbours see of it, and for its owner the way to change that. */
export function MarkDetails({
  mark,
  title,
  space,
  age,
  car,
  contact,
  busy,
  error,
  close,
  act,
  changeCar,
  saveContact,
}: Actions & {
  mark: ParkingMark;
  title: string;
  space: string | null;
  age: string;
  /** The own saved car of this mark. */
  car: YardCar | undefined;
  contact: Contact;
  act: (action: 'leave' | 'confirm') => void;
  changeCar: Save<ChangeCarRequest>;
  saveContact: Save<Contact>;
}) {
  const t = useTranslations('parking');
  const [editing, setEditing] = useState(false);
  return (
    <Dialog title={title} close={close}>
      {(mark.own || mark.plate) && (
        <p className="car-head">
          {mark.plate && <span className="plate">{mark.plate}</span>}
          {mark.own && t('yourCar')}
        </p>
      )}
      {editing && car ? (
        <MyDetailsForm
          car={car}
          contact={contact}
          busy={busy}
          changeCar={changeCar}
          saveContact={saveContact}
          done={() => setEditing(false)}
        />
      ) : (
        <>
          <dl className="facts">
            {space && (
              <div>
                <dt>{t('spot')}</dt>
                <dd>{space}</dd>
              </div>
            )}
            <div>
              <dt>{t('confirmed')}</dt>
              <dd>{age}</dd>
            </div>
            {car && (
              <div>
                <dt>{t('neighbours')}</dt>
                <dd>{contact.share && contact.phone ? contact.phone : t(contact.phone ? 'hidden' : 'noPhone')}</dd>
              </div>
            )}
          </dl>
          {!mark.fresh && <p>{t('stale')}</p>}
          {mark.phone && (
            <a className="outline-btn call" href={'tel:' + mark.phone.replace(/[^\d+]/g, '')}>
              <Phone />
              {t('call', { phone: mark.phone })}
            </a>
          )}
          {!mark.own && !mark.phone && mark.label && mark.fresh && <p>{t('notShared')}</p>}
          {(mark.canConfirm || mark.canEnd) && (
            <div className="buttons">
              {mark.canConfirm && (
                <button className="outline-btn" disabled={busy} onClick={() => act('confirm')}>
                  {t('still')}
                </button>
              )}
              {mark.canEnd && (
                <button className="primary" disabled={busy} onClick={() => act('leave')}>
                  {t('leave')}
                </button>
              )}
            </div>
          )}
          {car && (
            <button onClick={() => setEditing(true)}>
              <Pencil />
              {t('editMine')}
            </button>
          )}
        </>
      )}
      {error && <p role="alert">{t(error)}</p>}
    </Dialog>
  );
}

/** The same cars as on the plan, as text, and the cars and phone of the signed-in person. */
export function YardList({
  marks,
  cars,
  busy,
  error,
  close,
  open,
  add,
  changeCar,
  contact,
  saveContact,
  remove,
}: Actions & {
  marks: { id: string; name: string; plate: string | null; detail: string }[];
  cars: (YardCar & { status: string })[];
  open: (markId: string) => void;
  add: Save<AddCarRequest>;
  changeCar: (carId: string, change: ChangeCarRequest) => Promise<ParkingError | null>;
  contact: Contact;
  saveContact: Save<Contact>;
  remove: (carId: string) => void;
}) {
  const t = useTranslations('parking');
  /** One form is open at a time: a car id, a new car or the phone. */
  const [form, setForm] = useState<string | null>(null);
  const done = () => setForm(null);
  return (
    <Dialog title={t('list')} close={close}>
      <div className="resident-list">
        <section className="group">
          <h3>{t('standing')}</h3>
          {marks.length === 0 && <p>{t('empty')}</p>}
          <ul className="mark-list">
            {marks.map((mark) => (
              <li key={mark.id}>
                <button className="entry" onClick={() => open(mark.id)}>
                  <span>
                    <span>{mark.name}</span>
                    <small>{mark.detail}</small>
                  </span>
                  {mark.plate && <span className="plate">{mark.plate}</span>}
                  <ChevronRight />
                </button>
              </li>
            ))}
          </ul>
        </section>
        <div className="resident-details">
          <section className="group">
            <h3>{t('cars')}</h3>
            {cars.length === 0 && <p>{t('noCars')}</p>}
            <ul className="mark-list">
              {cars.map((car) => (
                <li key={car.id}>
                  {form === car.id ? (
                    <CarForm
                      car={car}
                      busy={busy}
                      change={(change) => changeCar(car.id, change)}
                      remove={() => remove(car.id)}
                      done={done}
                    />
                  ) : (
                    <div className="entry">
                      <span>
                        <span>{car.label}</span>
                        <small>{car.status}</small>
                      </span>
                      {car.plate && <span className="plate">{car.plate}</span>}
                      <button aria-label={t('editCar', { label: car.label ?? '' })} onClick={() => setForm(car.id)}>
                        <Pencil />
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
            {form === 'new' ? (
              <AddCar busy={busy} add={add} done={done} />
            ) : (
              <button className="outline-btn" onClick={() => setForm('new')}>
                <Plus />
                {t('addCar')}
              </button>
            )}
          </section>
          <section className="group">
            <h3>{t('contact')}</h3>
            {form === 'phone' ? (
              <ContactForm busy={busy} contact={contact} save={saveContact} done={done} />
            ) : (
              <div className="entry">
                <span>
                  <span>{contact.phone ?? t('noPhone')}</span>
                  {contact.phone && <small>{t(contact.share ? 'visible' : 'hidden')}</small>}
                </span>
                <button className="outline-btn" onClick={() => setForm('phone')}>
                  {t(contact.phone ? 'editPhone' : 'addPhone')}
                </button>
              </div>
            )}
          </section>
        </div>
      </div>
      {error && <p role="alert">{t(error)}</p>}
    </Dialog>
  );
}
