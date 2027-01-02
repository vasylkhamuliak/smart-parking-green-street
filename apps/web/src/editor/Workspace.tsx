'use client';
import Link from 'next/link';
import { Layers } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { LanguageSwitch } from '../i18n/Language';
import { ThemeSwitch } from '../theme/ThemeSwitch';
import { importDraft, parseYardDocument, type YardDocument, type Issue } from '@spgs/yard';
import type { ParkingState, Place, StoredYard, YardPage } from '@spgs/shared';
import { Dialog, NewYard, Start, Yards } from './Dialogs';
import { forServer } from './state';
import { demoYard } from './demo';
import { Editor } from './Editor';
import { address } from './view';

export interface Source {
  doc: YardDocument;
  revision: number;
  /** What the server said about a saved yard. */
  stored?: Pick<StoredYard, 'role' | 'review' | 'reviewNote' | 'viewer'>;
  /** Of a yard that was not saved yet. */
  place?: Place;
  warnings: Issue[];
  /** The untouched demo can be closed without a question. */
  demo?: boolean;
}

type Failure = 'notFound' | 'failed' | 'unreadable' | Issue[];

export function Workspace({
  id,
  accountMenu,
  creating,
}: {
  id?: string;
  /** Starts at the form of a new yard instead of the last one. */
  creating?: boolean;
  accountMenu: (yardId: string, canLeave: () => boolean, controls: ReactNode) => ReactNode;
}) {
  const t = useTranslations();
  const [source, set] = useState<Source | null>(null);
  const [key, reset] = useState(0);
  const [busy, wait] = useState(true);
  const [error, fail] = useState<Failure | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [modal, show] = useState<'new' | 'list' | null>(creating ? 'new' : null);
  const [current, select] = useState('');
  const [name, rename] = useState('');
  const demoText = useTranslations('demo');
  const file = useRef<HTMLInputElement>(null);
  const changed = useRef(false);
  const request = useRef<AbortController | null>(null);
  const guard = () => !changed.current || window.confirm(t('app.discard'));
  function activate(
    doc: YardDocument,
    revision = 0,
    warnings: Issue[] = [],
    demo = false,
    extra: Pick<Source, 'stored' | 'place'> = {},
  ) {
    request.current?.abort();
    request.current = null;
    set({ doc, revision, warnings, demo, ...extra });
    reset((k) => k + 1);
    changed.current = false;
    show(null);
    fail(null);
    wait(false);
  }
  async function load(target?: string) {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    const { signal } = controller;
    wait(true);
    fail(null);
    show(null);
    setLoadFailed(false);
    try {
      const get = async (path: string) => {
        const r = await fetch(path, { signal, cache: 'no-store' });
        if (!r.ok) throw new Error(String(r.status));
        return r.json();
      };
      if (!target) {
        const page: YardPage = await get('/api/yards?recent=1');
        target = page.items[0]?.id;
        if (!target) return;
      }
      const url = '/api/yards/' + encodeURIComponent(target);
      const [record, parking]: [StoredYard, ParkingState] = await Promise.all([get(url), get(url + '/parking')]);
      if (signal.aborted) return;
      // Once cars are marked on the map, the map is the one place for them: the plan drops its own copies.
      const plan: YardDocument = { yard: record.document.yard };
      const { role, review, reviewNote, viewer } = record;
      activate(parking.marks.length ? plan : record.document, record.revision, [], false, {
        stored: { role, review, reviewNote, viewer },
      });
      address(record.id);
    } catch (e) {
      if (!signal.aborted) {
        setLoadFailed(true);
        fail(e instanceof Error && e.message === '404' ? 'notFound' : 'failed');
      }
    } finally {
      if (!signal.aborted) wait(false);
    }
  }
  useEffect(() => {
    if (creating) wait(false);
    else void load(id);
    return () => request.current?.abort();
    // load only uses refs and state setters, which never change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  useEffect(() => {
    function warn(e: BeforeUnloadEvent) {
      if (changed.current || document.querySelector('[data-editing=true]')) {
        e.preventDefault();
        e.returnValue = true;
      }
    }
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);
  const actions = {
    create: () => {
      rename('');
      show('new');
    },
    upload: () => file.current?.click(),
    demo: () => {
      if (!guard()) return;
      address();
      activate(demoYard(demoText), 0, [], true);
    },
  };
  async function read(input: File) {
    try {
      const value: unknown = JSON.parse(await input.text());
      const name =
        input.name
          .replace(/\.json$/i, '')
          .trim()
          .slice(0, 120) || t('start.imported');
      const result =
        value && typeof value === 'object' && 'border' in value ? importDraft(value, name) : parseYardDocument(value);
      if (!result.ok) {
        fail(result.errors);
        return;
      }
      if (!guard()) return;
      address();
      activate(
        forServer({ doc: result.document, id: crypto.randomUUID() }),
        0,
        result.warnings.filter((i) => i.code === 'draft_size_mismatch'),
      );
    } catch {
      fail('unreadable');
    }
  }
  return (
    <main>
      <input
        hidden
        type="file"
        accept=".json,application/json"
        ref={file}
        aria-label={t('start.file')}
        onChange={(e) => {
          const input = e.target.files?.[0];
          e.target.value = '';
          if (input) void read(input);
        }}
      />
      {source ? (
        <Editor
          key={key}
          source={source}
          busy={busy}
          accountMenu={(yardId, controls) => accountMenu(yardId, guard, controls)}
          changed={changed}
          open={(id) => {
            select(id);
            show('list');
          }}
          reload={(id) => void load(id)}
          cancelNew={(name) => {
            set(null);
            changed.current = false;
            rename(name);
            show('new');
          }}
        />
      ) : (
        <>
          <header>
            <Link className="brand" href="/">
              <Layers />
              {'Green Street'}
            </Link>
            <div className="spacer" />
            {accountMenu(
              '',
              guard,
              <>
                <ThemeSwitch />
                <LanguageSwitch />
              </>,
            )}
          </header>
          <section className="start">
            {busy ? (
              <p role="status">{t('app.loading')}</p>
            ) : (
              <div>
                <h1>{t(loadFailed ? 'yards.title' : creating ? 'start.create' : 'start.first')}</h1>
                <Start {...actions} />
                {loadFailed && <button onClick={() => show('list')}>{t('start.other')}</button>}
              </div>
            )}
          </section>
        </>
      )}
      {busy && source && (
        <div className="busy" role="status">
          <span className="floating">{t('app.loading')}</span>
        </div>
      )}
      {modal === 'new' && (
        <NewYard
          name={name}
          close={() => show(null)}
          start={(doc, place) => {
            if (guard()) {
              address();
              activate(doc, 0, [], false, { place });
            }
          }}
        />
      )}
      {modal === 'list' && (
        <Yards
          {...actions}
          id={current}
          close={() => show(null)}
          open={(id) => {
            if (guard()) void load(id);
          }}
        />
      )}
      {error && (
        <Dialog title={t('openError.title')} close={() => fail(null)}>
          <p role="alert">
            {typeof error === 'string'
              ? t(`openError.${error}`)
              : [t('openError.invalid'), ...error.map((i) => [i.path, t(`issues.${i.code}`)].join(' — '))].join('\n')}
          </p>
          {!source && <button onClick={() => void load(id)}>{t('app.retry')}</button>}
        </Dialog>
      )}
    </main>
  );
}
