'use client';
import { useState, type FormEvent } from 'react';
import { useTranslations } from 'next-intl';
import { Plus, Pencil, Phone, Trash2 } from 'lucide-react';
import type { AddCarRequest, Contact, ParkingMark, YardCar } from '@spgs/shared';
import { Dialog } from '../editor/Dialogs';
import type { ParkingError } from './use-parking';

const SIZES = ['small', 'medium', 'large'] as const;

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

/** Sends a change and returns why it was refused. A form shows a wrong value next to its field itself. */
type Save<T> = (value: T) => Promise<ParkingError | null>;

function PlateField({ value, change, wrong }: { value: string; change: (value: string) => void; wrong: boolean }) {
  const t = useTranslations('parking');
  return (
    <>
      <label className="field">
        {t('plate')}
        <input
          value={value}
          maxLength={16}
          autoCapitalize="characters"
          autoComplete="off"
          aria-invalid={wrong}
          onChange={(e) => change(e.target.value)}
        />
      </label>
      {wrong && <p role="alert">{t('invalidPlate')}</p>}
    </>
  );
}

export function AddCar({ busy, add }: { busy: boolean; add: Save<AddCarRequest> }) {
  const t = useTranslations('parking');
  const [label, setLabel] = useState('');
  const [size, setSize] = useState<AddCarRequest['size']>('medium');
  const [plate, setPlate] = useState('');
  const [wrong, setWrong] = useState(false);
  function submit(event: FormEvent) {
    event.preventDefault();
    if (label.trim())
      void add({ label: label.trim(), size, plate }).then((refused) => {
        setWrong(refused === 'invalid_request');
        if (refused) return;
        setLabel('');
        setPlate('');
      });
  }
  return (
    <form className="add-car" onSubmit={submit}>
      <label className="field">
        {t('label')}
        <input value={label} maxLength={40} required onChange={(e) => setLabel(e.target.value)} />
      </label>
      <PlateField value={plate} change={setPlate} wrong={wrong} />
      <label className="field">
        {t('size')}
        <select value={size} onChange={(e) => setSize(e.target.value as AddCarRequest['size'])}>
          {SIZES.map((item) => (
            <option key={item} value={item}>
              {t(item)}
            </option>
          ))}
        </select>
      </label>
      <button className="outline-btn" disabled={busy}>
        <Plus />
        {t('addCar')}
      </button>
    </form>
  );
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

export function MarkDetails({
  mark,
  name,
  age,
  busy,
  error,
  close,
  act,
}: Actions & { mark: ParkingMark; name: string; age: string; act: (action: 'leave' | 'confirm') => void }) {
  const t = useTranslations('parking');
  return (
    <Dialog title={name} close={close}>
      <p>{mark.fresh ? age : `${age}. ${t('stale')}`}</p>
      {mark.plate && <p className="plate">{mark.plate}</p>}
      {mark.phone && (
        <a className="outline-btn call" href={'tel:' + mark.phone.replace(/[^\d+]/g, '')}>
          <Phone />
          {t('call', { phone: mark.phone })}
        </a>
      )}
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
      {error && <p role="alert">{t(error)}</p>}
    </Dialog>
  );
}

/** One own car in the list, with its plate to change in place. */
function OwnCar({
  car,
  busy,
  changePlate,
  remove,
}: {
  car: YardCar;
  busy: boolean;
  changePlate: (plate: string) => Promise<ParkingError | null>;
  remove: () => void;
}) {
  const t = useTranslations('parking');
  const [editing, setEditing] = useState(false);
  const [plate, setPlate] = useState(car.plate ?? '');
  const [wrong, setWrong] = useState(false);
  function submit(event: FormEvent) {
    event.preventDefault();
    void changePlate(plate).then((refused) => {
      setWrong(refused === 'invalid_request');
      if (!refused) setEditing(false);
    });
  }
  return (
    <li>
      <div className="row">
        <span>
          {car.label}
          {car.plate && <small className="plate">{car.plate}</small>}
        </span>
        <div className="spacer" />
        <button
          aria-label={t('editPlate', { label: car.label ?? '' })}
          aria-expanded={editing}
          onClick={() => {
            setPlate(car.plate ?? '');
            setWrong(false);
            setEditing(!editing);
          }}
        >
          <Pencil />
        </button>
        <button aria-label={t('remove', { label: car.label ?? '' })} disabled={busy} onClick={remove}>
          <Trash2 />
        </button>
      </div>
      {editing && (
        <form className="add-car" onSubmit={submit}>
          <PlateField value={plate} change={setPlate} wrong={wrong} />
          <button className="outline-btn" disabled={busy}>
            {t('savePlate')}
          </button>
        </form>
      )}
    </li>
  );
}

/** The own phone number, hidden from everyone until the person turns the switch on for this yard. */
function ContactForm({ busy, contact, save }: { busy: boolean; contact: Contact; save: Save<Contact> }) {
  const t = useTranslations('parking');
  const [phone, setPhone] = useState(contact.phone ?? '');
  const [share, setShare] = useState(contact.share);
  const [wrong, setWrong] = useState(false);
  const changed = phone.trim() !== (contact.phone ?? '') || share !== contact.share;
  function submit(event: FormEvent) {
    event.preventDefault();
    void save({ phone, share }).then((refused) => setWrong(refused === 'invalid_request'));
  }
  return (
    <form className="add-car" onSubmit={submit}>
      <label className="field">
        {t('phone')}
        <input
          type="tel"
          value={phone}
          maxLength={24}
          autoComplete="tel"
          aria-invalid={wrong}
          onChange={(e) => setPhone(e.target.value)}
        />
      </label>
      {wrong && <p role="alert">{t('invalidPhone')}</p>}
      <label className="check">
        <input type="checkbox" checked={share} onChange={(e) => setShare(e.target.checked)} />
        {t('sharePhone')}
      </label>
      <button className="outline-btn" disabled={busy || !changed}>
        {t('savePhone')}
      </button>
    </form>
  );
}

/** The same cars as on the plan, as text, and the cars of the signed-in person. */
export function YardList({
  marks,
  cars,
  busy,
  error,
  close,
  open,
  add,
  changePlate,
  contact,
  saveContact,
  remove,
}: Actions & {
  marks: { id: string; name: string; age: string; fresh: boolean }[];
  cars: YardCar[];
  open: (markId: string) => void;
  add: Save<AddCarRequest>;
  changePlate: (carId: string, plate: string) => Promise<ParkingError | null>;
  contact: Contact;
  saveContact: Save<Contact>;
  remove: (carId: string) => void;
}) {
  const t = useTranslations('parking');
  return (
    <Dialog title={t('list')} close={close}>
      <h3>{t('standing')}</h3>
      {marks.length === 0 && <p>{t('empty')}</p>}
      <ul className="mark-list">
        {marks.map((mark) => (
          <li key={mark.id}>
            <button onClick={() => open(mark.id)}>
              <span>{mark.name}</span>
              <small>{mark.fresh ? mark.age : `${mark.age}, ${t('unknown')}`}</small>
            </button>
          </li>
        ))}
      </ul>
      <h3>{t('cars')}</h3>
      <ul className="mark-list">
        {cars.map((car) => (
          <OwnCar
            key={car.id}
            car={car}
            busy={busy}
            changePlate={(plate) => changePlate(car.id, plate)}
            remove={() => remove(car.id)}
          />
        ))}
      </ul>
      <AddCar busy={busy} add={add} />
      <h3>{t('contact')}</h3>
      <ContactForm busy={busy} contact={contact} save={saveContact} />
      {error && <p role="alert">{t(error)}</p>}
    </Dialog>
  );
}
