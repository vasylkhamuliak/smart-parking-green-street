import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import Link from 'next/link';
import { CarFront, Check, FileUp, Map, Plus, Search, X } from 'lucide-react';
import { PlaceFields, noPlace, toPlace, type PlaceText } from './PlaceFields';
import { TEXT_LIMIT, createYard, rectangle, type YardDocument } from '@spgs/yard';
import type { Place, YardListItem, YardPage } from '@spgs/shared';
import { parseNumber } from './view';
/**
 * A `dirty` dialog holds something typed, so it asks before it closes. A `locked` one waits for an answer that is shown
 * only once, so nothing closes it.
 */
export function Dialog({
  title,
  close,
  dirty = false,
  locked = false,
  children,
}: {
  title: string;
  close: () => void;
  dirty?: boolean;
  locked?: boolean;
  children: ReactNode;
}) {
  const t = useTranslations('app');
  const node = useRef<HTMLDialogElement>(null);
  const [asking, ask] = useState(false);
  // Close before removal so the browser can return focus to the opener.
  useLayoutEffect(() => {
    const el = node.current!;
    el.showModal();
    // A question starts at its first answer, which changes nothing.
    const start = ['input, textarea', '.actions > :first-child', 'button'];
    start
      .map((selector) => el.querySelector<HTMLElement>(selector))
      .find(Boolean)
      ?.focus();
    return () => el.close();
  }, []);
  const leave = () => {
    if (locked) return;
    if (dirty) ask(true);
    else close();
  };
  return (
    <dialog
      ref={node}
      aria-label={title}
      onCancel={(e) => {
        if (e.target !== e.currentTarget || !(dirty || locked)) return;
        e.preventDefault();
        leave();
      }}
      onClose={(e) => {
        const el = e.currentTarget;
        if (e.target !== el || el.open) return;
        // A browser closes a dialog on the second Escape in a row, whatever the first one was told.
        if (dirty || locked) el.showModal();
        leave();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) leave();
      }}
    >
      <div className="dialog-body">
        <div className="dialog-head">
          <h2>{title}</h2>
          <button type="button" disabled={locked} onClick={leave} aria-label={t('close')}>
            <X />
          </button>
        </div>
        {children}
        {asking && <Unsaved back={() => ask(false)} discard={close} />}
      </div>
    </dialog>
  );
}

/** The choice before typed changes are lost. */
export function Unsaved({ back, discard }: { back: () => void; discard: () => void }) {
  const t = useTranslations('unsaved');
  return (
    <Dialog title={t('title')} close={back}>
      <p>{t('hint')}</p>
      <div className="actions stacked">
        <button type="button" className="outline-btn" onClick={back}>
          {t('back')}
        </button>
        <button type="button" className="outline-btn" onClick={discard}>
          {t('discard')}
        </button>
      </div>
    </Dialog>
  );
}
interface Actions {
  create: () => void;
  upload: () => void;
  demo: () => void;
}
export function Start({ create, upload, demo }: Actions) {
  const t = useTranslations('start');
  const find = useTranslations('find');
  return (
    <div className="actions">
      <button className="primary" onClick={create}>
        <Plus />
        {t('create')}
      </button>
      <Link className="public-action" href="/yards/find">
        <Search />
        {find('title')}
      </Link>
      <button className="outline-btn" onClick={upload}>
        <FileUp />
        {t('import')}
      </button>
      <button className="outline-btn" onClick={demo}>
        <CarFront />
        {t('demo')}
      </button>
    </div>
  );
}
export function useYardPages() {
  const [yards, set] = useState<YardListItem[] | null>(null);
  const [error, fail] = useState(false);
  const [after, setAfter] = useState<string | null>(null);
  const [pending, setPending] = useState(true);
  const [query, setQuery] = useState<{ cursor: string | null }>({ cursor: null });
  const load = () => {
    fail(false);
    setPending(true);
    setQuery({ cursor: after });
  };

  useEffect(() => {
    const { cursor } = query;
    const abort = new AbortController();
    fetch('/api/yards' + (cursor ? '?after=' + encodeURIComponent(cursor) : ''), {
      signal: abort.signal,
      cache: 'no-store',
    })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((page: YardPage) => {
        if (!abort.signal.aborted) {
          set((previous) => [...(previous ?? []), ...page.items]);
          setAfter(page.nextAfter);
        }
      })
      .catch(() => {
        if (!abort.signal.aborted) fail(true);
      })
      .finally(() => {
        if (!abort.signal.aborted) setPending(false);
      });
    return () => abort.abort();
  }, [query]);
  return { yards, error, after, pending, load };
}
export function Yards({
  open,
  id,
  close,
  ...actions
}: Actions & {
  open: (id: string) => void;
  id: string;
  close: () => void;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const { yards, error, after, pending, load } = useYardPages();
  const date = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' });
  return (
    <Dialog title={t('yards.title')} close={close}>
      <Start {...actions} />
      <div className="object-list">
        {error ? (
          <p role="alert">{t('yards.failed')}</p>
        ) : !yards ? (
          <p>{t('app.loading')}</p>
        ) : (
          yards.map((y) => (
            <button key={y.id} onClick={() => open(y.id)}>
              <Map />
              <span>
                {y.name}
                <small>
                  {y.review !== 'APPROVED' && t(`review.badge.${y.review}`) + ' · '}
                  {t('yards.saved', { date: date.format(new Date(y.updatedAt)) })}
                </small>
              </span>
              {y.id === id && <Check />}
            </button>
          ))
        )}
        {after && !error && (
          <button disabled={pending} onClick={load}>
            {t('yards.more')}
          </button>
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
  /** The place goes with the first save of the plan. */
  start: (d: YardDocument, place: Place) => void;
  close: () => void;
}) {
  const t = useTranslations('newYard');
  const locale = useLocale();
  const [rect, set] = useState(false);
  const [error, fail] = useState<'noName' | 'badSize' | 'badPoint' | null>(null);
  const [placeText, changePlace] = useState<PlaceText>(noPlace);
  const where = useTranslations('place');
  return (
    <Dialog title={t('title')} close={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          const name = String(data.get('name')).trim();
          const w = parseNumber(String(data.get('width')), locale),
            h = parseNumber(String(data.get('depth')), locale);
          if (!name) return fail('noName');
          if (rect && (!w || !h || Math.min(w, h) <= 0 || Math.max(w, h) > 1e6)) return fail('badSize');
          const place = toPlace(placeText, locale);
          if (!place) return fail('badPoint');
          const vertices = rect ? rectangle({ x: w! / 2, y: h! / 2 }, w!, h!) : [];
          start({ yard: createYard(crypto.randomUUID(), name, vertices) }, place);
        }}
      >
        <label className="field">
          {t('name')}
          <input name="name" defaultValue={name} maxLength={TEXT_LIMIT} required />
        </label>
        <div className="switch">
          <button type="button" aria-pressed={!rect} onClick={() => set(false)}>
            {t('points')}
          </button>
          <button type="button" aria-pressed={rect} onClick={() => set(true)}>
            {t('rectangle')}
          </button>
        </div>
        {rect && (
          <div className="pair">
            <label className="field">
              {t('width')}
              <input name="width" inputMode="decimal" required defaultValue="36" />
            </label>
            <label className="field">
              {t('depth')}
              <input name="depth" inputMode="decimal" required defaultValue="24" />
            </label>
          </div>
        )}
        <details>
          <summary>{where('optional')}</summary>
          <p>{where('privacy')}</p>
          <PlaceFields value={placeText} change={changePlace} />
        </details>
        {error && <p role="alert">{error === 'badPoint' ? where('badPoint') : t(error)}</p>}
        <button className="primary">{t(rect ? 'submitRectangle' : 'submitPoints')}</button>
      </form>
    </Dialog>
  );
}
