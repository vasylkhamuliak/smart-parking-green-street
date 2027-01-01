'use client';

import { useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { ChevronRight, Pencil, Phone, Plus, Move } from 'lucide-react';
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

export function ChooseCar({
  cars,
  parked,
  last,
  busy,
  error,
  close,
  park,
  add,
}: Actions & {
  cars: YardCar[];
  parked: Set<string | null>;
  last: string | null;
  park: (carId: string | null) => void;
  add: Save<AddCarRequest>;
}) {
  const t = useTranslations('parking');
  const returnToChoice = useRef(false);
  const [adding, setAdding] = useState(false);
  const [choice, setChoice] = useState<string | { label: string } | null>(() => {
    const available = cars.filter((car) => !parked.has(car.id));
    return (available.find((car) => car.id === last) ?? available[0])?.id ?? null;
  });
  const selected = cars.find((car) =>
    choice && typeof choice === 'object' ? car.label === choice.label : car.id === choice,
  );
  return (
    <Dialog title={t('choose')} close={close}>
      {adding ? (
        <AddCar
          busy={busy}
          add={add}
          added={(label) => setChoice({ label })}
          done={() => {
            returnToChoice.current = true;
            setAdding(false);
          }}
        />
      ) : (
        <>
          <div className="car-choices">
            {cars.map((car) => (
              <button
                key={car.id}
                className="outline-btn"
                aria-pressed={selected === car}
                onClick={() => setChoice(car.id)}
              >
                {car.label}
                {parked.has(car.id) && <small>{t('inYard')}</small>}
              </button>
            ))}
            <button className="outline-btn" aria-pressed={!selected} onClick={() => setChoice(null)}>
              {t('unknownCar')}
            </button>
            <button onClick={() => setAdding(true)}>
              <Plus />
              {t('other')}
            </button>
          </div>
          <button
            ref={(node) => {
              if (node && returnToChoice.current) {
                node.focus();
                returnToChoice.current = false;
              }
            }}
            className="primary"
            disabled={busy}
            onClick={() => park(selected?.id ?? null)}
          >
            {t('park')}
          </button>
        </>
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
  move,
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
  move: () => void;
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
          {mark.canMove && (
            <button className="outline-btn" disabled={busy} onClick={move}>
              <Move />
              {t('move')}
            </button>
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

export function ParkedCars({
  marks,
  close,
  open,
}: {
  marks: { id: string; name: string; plate: string | null; detail: string }[];
  close: () => void;
  open: (markId: string) => void;
}) {
  const t = useTranslations('parking');
  return (
    <Dialog title={t('standing')} close={close}>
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
    </Dialog>
  );
}

export function MyCars({
  cars,
  busy,
  error,
  close,
  add,
  changeCar,
  contact,
  saveContact,
  remove,
}: Actions & {
  cars: (YardCar & { status: string })[];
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
    <Dialog title={t('cars')} close={close}>
      <div className="resident-details">
        <section className="group">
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
                  <button
                    className="entry"
                    aria-label={t('editCar', { label: car.label ?? '' })}
                    onClick={() => setForm(car.id)}
                  >
                    <span>
                      <span>{car.label}</span>
                      <small>{car.status}</small>
                    </span>
                    {car.plate && <span className="plate">{car.plate}</span>}
                    <Pencil />
                  </button>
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
      {error && <p role="alert">{t(error)}</p>}
    </Dialog>
  );
}
