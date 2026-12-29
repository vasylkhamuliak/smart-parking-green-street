import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Check, ChevronDown, FileUp, Map, Plus, X } from 'lucide-react';
import { TEXT_LIMIT, createYard, rectangle, type YardDocument } from '@spgs/yard';
import type { YardListItem } from '@spgs/shared';
import { looks, parseNumber, type Look } from './view';
export function Dialog({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const node = useRef<HTMLDialogElement>(null);
  // Close before removal so the browser can return focus to the opener.
  useLayoutEffect(() => {
    const el = node.current!;
    el.showModal();
    (el.querySelector('input') ?? el.querySelector('button'))?.focus();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={node}
      aria-label={title}
      onClose={(e) => {
        if (!e.currentTarget.open) close();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="dialog-body">
        <div className="row">
          <h2>{title}</h2>
          <button onClick={close} aria-label="Закрити">
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
export function Looks({ look, change }: { look: Look; change: (l: Look) => void }) {
  return (
    <label className="looks">
      Вигляд <strong>{looks[look]}</strong>
      <ChevronDown />
      <select aria-label="Вигляд" value={look} onChange={(e) => change(e.target.value as Look)}>
        {Object.entries(looks).map(([key, name]) => (
          <option key={key} value={key}>
            {name}
          </option>
        ))}
      </select>
    </label>
  );
}
export function Start({ create, upload }: { create: () => void; upload: () => void }) {
  return (
    <div className="actions">
      <button className="primary" onClick={create}>
        <Plus />
        Створити двір
      </button>
      <button className="outline-btn" onClick={upload}>
        <FileUp />
        Імпортувати JSON
      </button>
    </div>
  );
}
export function Yards({
  create,
  upload,
  open,
  id,
  close,
}: {
  create: () => void;
  upload: () => void;
  open: (id: string) => void;
  id: string;
  close: () => void;
}) {
  const [yards, set] = useState<YardListItem[] | null>(null);
  const [error, fail] = useState(false);
  useEffect(() => {
    const abort = new AbortController();
    fetch('/api/yards', { signal: abort.signal, cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(set)
      .catch(() => {
        if (!abort.signal.aborted) fail(true);
      });
    return () => abort.abort();
  }, []);
  return (
    <Dialog title="Двори" close={close}>
      <Start create={create} upload={upload} />
      <div className="object-list">
        {error ? (
          <p role="alert">Не вдалося завантажити список дворів.</p>
        ) : !yards ? (
          <p>Завантаження…</p>
        ) : (
          yards.map((y) => (
            <button key={y.id} onClick={() => open(y.id)}>
              <Map />
              <span>{y.name}</span>
              {y.id === id && <Check />}
            </button>
          ))
        )}
      </div>
    </Dialog>
  );
}
export function NewYard({
  name,
  start,
  close,
}: {
  name: string;
  start: (d: YardDocument) => void;
  close: () => void;
}) {
  const [rect, set] = useState(false);
  const [error, fail] = useState('');
  return (
    <Dialog title="Новий двір" close={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          const name = String(data.get('name')).trim();
          const w = parseNumber(String(data.get('width'))),
            h = parseNumber(String(data.get('depth')));
          if (!name) return fail('Вкажіть назву двору.');
          if (rect && (!w || !h || Math.min(w, h) <= 0 || Math.max(w, h) > 1e6))
            return fail('Вкажіть додатні розміри до 1 000 000 м.');
          start({
            yard: createYard(crypto.randomUUID(), name, rect ? rectangle({ x: w! / 2, y: h! / 2 }, w!, h!) : []),
          });
        }}
      >
        <label className="field">
          Назва двору
          <input name="name" defaultValue={name} maxLength={TEXT_LIMIT} required />
        </label>
        <div className="switch">
          <button type="button" aria-pressed={!rect} onClick={() => set(false)}>
            За точками
          </button>
          <button type="button" aria-pressed={rect} onClick={() => set(true)}>
            Прямокутник
          </button>
        </div>
        {rect && (
          <div className="pair">
            <label className="field">
              Ширина, м<input name="width" inputMode="decimal" required defaultValue="36" />
            </label>
            <label className="field">
              Глибина, м<input name="depth" inputMode="decimal" required defaultValue="24" />
            </label>
          </div>
        )}
        {error && <p role="alert">{error}</p>}
        <button className="primary">{rect ? 'Створити прямокутник' : 'Намалювати контур'}</button>
      </form>
    </Dialog>
  );
}
