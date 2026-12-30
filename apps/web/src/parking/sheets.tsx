'use client';
import { useState, type FormEvent } from 'react';
import { useTranslations } from 'next-intl';
import { Plus, Trash2 } from 'lucide-react';
import type { AddCarRequest, ParkingMark, YardCar } from '@spgs/shared';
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

export function AddCar({ busy, add }: { busy: boolean; add: (car: AddCarRequest) => Promise<boolean> }) {
  const t = useTranslations('parking');
  const [label, setLabel] = useState('');
  const [size, setSize] = useState<AddCarRequest['size']>('medium');
  function submit(event: FormEvent) {
    event.preventDefault();
    if (label.trim())
      void add({ label: label.trim(), size }).then((saved) => {
        if (saved) setLabel('');
      });
  }
  return (
    <form className="add-car" onSubmit={submit}>
      <label className="field">
        {t('label')}
        <input value={label} maxLength={40} required onChange={(e) => setLabel(e.target.value)} />
      </label>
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
  add: (car: AddCarRequest) => Promise<boolean>;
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

/** The same cars as on the plan, as text, and the cars of the signed-in person. */
export function YardList({
  marks,
  cars,
  busy,
  error,
  close,
  open,
  add,
  remove,
}: Actions & {
  marks: { id: string; name: string; age: string; fresh: boolean }[];
  cars: YardCar[];
  open: (markId: string) => void;
  add: (car: AddCarRequest) => Promise<boolean>;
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
          <li key={car.id} className="row">
            <span>{car.label}</span>
            <div className="spacer" />
            <button aria-label={t('remove', { label: car.label ?? '' })} disabled={busy} onClick={() => remove(car.id)}>
              <Trash2 />
            </button>
          </li>
        ))}
      </ul>
      <AddCar busy={busy} add={add} />
      {error && <p role="alert">{t(error)}</p>}
    </Dialog>
  );
}
