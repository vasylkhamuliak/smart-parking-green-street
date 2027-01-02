'use client';

import { useState, type FormEvent, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { Plus, Trash2 } from 'lucide-react';
import type { AddCarRequest, ChangeCarRequest, Contact, YardCar } from '@spgs/shared';
import { CAR_SIZES, type CarSize } from '@spgs/yard';
import type { ParkingError } from './use-parking';

/** Sends a change and returns why it was refused. A form shows a wrong value next to its field itself. */
export type Save<T> = (value: T) => Promise<ParkingError | null>;

const SIZES = Object.keys(CAR_SIZES) as CarSize[];
const sizeOf = (car: YardCar) =>
  SIZES.find((size) => CAR_SIZES[size].length === car.length && CAR_SIZES[size].width === car.width);

interface CarDraft {
  label: string;
  plate: string;
  size: CarSize | undefined;
}
const draftOf = (car: YardCar): CarDraft => ({ label: car.label ?? '', plate: car.plate ?? '', size: sizeOf(car) });

/** Only what differs from the saved car, so an untouched size is never rewritten. */
function carChanges(car: YardCar, draft: CarDraft): ChangeCarRequest | null {
  const saved = draftOf(car);
  const changes: ChangeCarRequest = {
    ...(draft.label.trim() !== saved.label && { label: draft.label.trim() }),
    ...(draft.plate.trim() !== saved.plate && { plate: draft.plate }),
    ...(draft.size !== saved.size && draft.size && { size: draft.size }),
  };
  return Object.keys(changes).length ? changes : null;
}

function CarFields({
  draft,
  change,
  wrong,
  optional,
}: {
  optional?: boolean;
  draft: CarDraft;
  change: (next: CarDraft) => void;
  wrong: boolean;
}) {
  const t = useTranslations('parking');
  return (
    <>
      <label className="field">
        {t('label')}
        <input
          autoFocus
          pattern=".*\S.*"
          value={draft.label}
          maxLength={40}
          required
          onChange={(e) => change({ ...draft, label: e.target.value })}
        />
      </label>
      <details open={!optional || wrong} className="car-options">
        <summary>{t('optional')}</summary>
        <label className="field">
          {t('plate')}
          <input
            value={draft.plate}
            maxLength={16}
            autoCapitalize="characters"
            autoComplete="off"
            aria-invalid={wrong}
            onChange={(e) => change({ ...draft, plate: e.target.value })}
          />
        </label>
        {wrong && <p role="alert">{t('invalidPlate')}</p>}
        <label className="field">
          {t('size')}
          <select value={draft.size ?? ''} onChange={(e) => change({ ...draft, size: e.target.value as CarSize })}>
            {!draft.size && <option value="" />}
            {SIZES.map((size) => (
              <option key={size} value={size}>
                {t(size)}
              </option>
            ))}
          </select>
        </label>
      </details>
    </>
  );
}

function ContactFields({
  draft,
  change,
  wrong,
  focus,
}: {
  focus?: boolean;
  draft: Contact;
  change: (next: Contact) => void;
  wrong: boolean;
}) {
  const t = useTranslations('parking');
  return (
    <>
      <label className="field">
        {t('phone')}
        <input
          autoFocus={focus}
          type="tel"
          value={draft.phone ?? ''}
          maxLength={24}
          autoComplete="tel"
          aria-invalid={wrong}
          onChange={(e) => change({ ...draft, phone: e.target.value })}
        />
      </label>
      {wrong && <p role="alert">{t('invalidPhone')}</p>}
      <small className="phone-hint">{t('phoneHint')}</small>
      <label className="check">
        <input type="checkbox" checked={draft.share} onChange={(e) => change({ ...draft, share: e.target.checked })} />
        {t('sharePhone')}
      </label>
    </>
  );
}

const contactChanged = (saved: Contact, draft: Contact) =>
  (draft.phone ?? '').trim() !== (saved.phone ?? '') || draft.share !== saved.share;

function Buttons({ busy, submit, stop }: { busy: boolean; submit: ReactNode; stop: () => void }) {
  const t = useTranslations('parking');
  return (
    <div className="buttons">
      <button type="button" className="outline-btn" onClick={stop}>
        {t('cancel')}
      </button>
      <button className="primary" disabled={busy}>
        {submit}
      </button>
    </div>
  );
}

export function AddCar({
  busy,
  add,
  done,
  added,
  cancel = done,
  touched,
}: {
  busy: boolean;
  add: Save<AddCarRequest>;
  done: () => void;
  added?: (label: string) => void;
  /** Closes the form without a change. */
  cancel?: () => void;
  /** Something was typed. */
  touched?: () => void;
}) {
  const t = useTranslations('parking');
  const empty: CarDraft = { label: '', plate: '', size: 'medium' };
  const [draft, setDraft] = useState(empty);
  const [wrong, setWrong] = useState(false);
  function edit(next: CarDraft) {
    setDraft(next);
    touched?.();
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    const label = draft.label.trim();
    if (label)
      void add({ label, size: draft.size ?? 'medium', plate: draft.plate }).then((refused) => {
        setWrong(refused === 'invalid_request');
        if (refused) return;
        added?.(label);
        done();
      });
  }
  return (
    <form className="add-car" onSubmit={submit}>
      <CarFields optional draft={draft} change={edit} wrong={wrong} />
      <Buttons
        busy={busy}
        stop={cancel}
        submit={
          <>
            <Plus />
            {t('addCar')}
          </>
        }
      />
    </form>
  );
}

export function CarForm({
  car,
  busy,
  change,
  remove,
  done,
  cancel = done,
  touched,
}: {
  car: YardCar;
  busy: boolean;
  change: Save<ChangeCarRequest>;
  remove: () => void;
  done: () => void;
  cancel?: () => void;
  touched?: () => void;
}) {
  const t = useTranslations('parking');
  const [draft, setDraft] = useState(() => draftOf(car));
  const [removing, setRemoving] = useState(false);
  const [wrong, setWrong] = useState(false);
  function edit(next: CarDraft) {
    setDraft(next);
    touched?.();
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    const changes = carChanges(car, draft);
    const refused = changes && (await change(changes));
    setWrong(refused === 'invalid_request');
    if (!refused) done();
  }
  return removing ? (
    <div className="add-car">
      <p>{t('confirmRemove', { label: car.label ?? '' })}</p>
      <div className="buttons">
        <button autoFocus className="outline-btn" onClick={() => setRemoving(false)}>
          {t('cancel')}
        </button>
        <button className="delete" disabled={busy} onClick={remove}>
          {t('removeCar')}
        </button>
      </div>
    </div>
  ) : (
    <form className="add-car" onSubmit={submit}>
      <CarFields draft={draft} change={edit} wrong={wrong} />
      <Buttons busy={busy} stop={cancel} submit={t('save')} />
      <button type="button" className="delete" disabled={busy} onClick={() => setRemoving(true)}>
        <Trash2 />
        {t('removeCar')}
      </button>
    </form>
  );
}

export function ContactForm({
  busy,
  contact,
  save,
  done,
}: {
  busy: boolean;
  contact: Contact;
  save: Save<Contact>;
  done: () => void;
}) {
  const t = useTranslations('parking');
  const [draft, setDraft] = useState(contact);
  const [wrong, setWrong] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault();
    const refused = contactChanged(contact, draft) ? await save(draft) : null;
    setWrong(refused === 'invalid_request');
    if (!refused) done();
  }
  return (
    <form className="add-car" onSubmit={submit}>
      <ContactFields focus draft={draft} change={setDraft} wrong={wrong} />
      <Buttons busy={busy} stop={done} submit={t('savePhone')} />
      {contact.phone && draft.phone && (
        <button
          type="button"
          className="delete"
          disabled={busy}
          onClick={() => setDraft({ phone: null, share: false })}
        >
          <Trash2 />
          {t('removePhone')}
        </button>
      )}
    </form>
  );
}

/** The own car and phone in one form, for the details of the own parked car. */
export function MyDetailsForm({
  car,
  contact,
  busy,
  changeCar,
  saveContact,
  done,
}: {
  car: YardCar;
  contact: Contact;
  busy: boolean;
  changeCar: Save<ChangeCarRequest>;
  saveContact: Save<Contact>;
  done: () => void;
}) {
  const t = useTranslations('parking');
  const [draft, setDraft] = useState(() => draftOf(car));
  const [phone, setPhone] = useState(contact);
  const [wrong, setWrong] = useState<'plate' | 'phone' | null>(null);
  async function submit(event: FormEvent) {
    event.preventDefault();
    setWrong(null);
    const changes = carChanges(car, draft);
    const plate = changes && (await changeCar(changes));
    if (plate) return setWrong(plate === 'invalid_request' ? 'plate' : null);
    const number = contactChanged(contact, phone) ? await saveContact(phone) : null;
    if (number) return setWrong(number === 'invalid_request' ? 'phone' : null);
    done();
  }
  return (
    <form className="add-car" onSubmit={submit}>
      <CarFields draft={draft} change={setDraft} wrong={wrong === 'plate'} />
      <ContactFields draft={phone} change={setPhone} wrong={wrong === 'phone'} />
      <Buttons busy={busy} stop={done} submit={t('save')} />
    </form>
  );
}
