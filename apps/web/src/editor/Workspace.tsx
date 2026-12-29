'use client';
import { useEffect, useRef, useState } from 'react';
import { importDraft, parseYardDocument, type YardDocument, type Issue } from '@spgs/yard';
import type { StoredYard, YardListItem } from '@spgs/shared';
import { Dialog, Looks, NewYard, Start, Yards } from './Dialogs';
import { forServer } from './state';
import { Editor } from './Editor';
import { address, looks, type Look } from './view';
import { messages } from './issues';

export interface Source {
  doc: YardDocument;
  revision: number;
  warnings: Issue[];
}

const isLook = (key: string | null): key is Look => !!key && Object.hasOwn(looks, key);
export function Workspace({ id }: { id?: string }) {
  const [source, set] = useState<Source | null>(null);
  const [key, reset] = useState(0);
  const [look, choose] = useState<Look>('plan');
  const [busy, wait] = useState(true);
  const [error, fail] = useState('');
  const [loadFailed, setLoadFailed] = useState(false);
  const [modal, show] = useState<'new' | 'list' | null>(null);
  const [current, select] = useState('');
  const [name, rename] = useState('');
  const file = useRef<HTMLInputElement>(null);
  const changed = useRef(false);
  const request = useRef<AbortController | null>(null);
  const guard = () => !changed.current || window.confirm('Є незбережені зміни. Відкинути їх і продовжити?');
  function activate(doc: YardDocument, revision = 0, warnings: Issue[] = []) {
    request.current?.abort();
    request.current = null;
    set({ doc, revision, warnings });
    reset((k) => k + 1);
    changed.current = false;
    show(null);
    fail('');
    wait(false);
  }
  async function load(target?: string) {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    const { signal } = controller;
    wait(true);
    fail('');
    show(null);
    setLoadFailed(false);
    try {
      const get = async (path: string) => {
        const r = await fetch(path, { signal, cache: 'no-store' });
        if (!r.ok) throw new Error(String(r.status));
        return r.json();
      };
      if (!target) {
        const list: YardListItem[] = await get('/api/yards');
        target = list[0]?.id;
        if (!target) return;
      }
      const record: StoredYard = await get('/api/yards/' + encodeURIComponent(target));
      if (signal.aborted) return;
      activate(record.document, record.revision);
      address(record.id);
    } catch (e) {
      if (!signal.aborted) {
        setLoadFailed(true);
        fail(
          e instanceof Error && e.message === '404'
            ? 'Цей двір не знайдено.'
            : 'Не вдалося відкрити двір. Перевірте з’єднання.',
        );
      }
    } finally {
      if (!signal.aborted) wait(false);
    }
  }
  useEffect(() => {
    const url = new URL(location.href);
    const selected = url.searchParams.get('look');
    let stored = null;
    try {
      stored = localStorage.getItem('spgs-look');
    } catch {}
    choose(isLook(selected) ? selected : isLook(stored) ? stored : 'plan');
    if (isLook(selected)) {
      try {
        localStorage.setItem('spgs-look', selected);
      } catch {}
    }
    void load(id);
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
  const picker = (
    <Looks
      look={look}
      change={(next) => {
        choose(next);
        try {
          localStorage.setItem('spgs-look', next);
        } catch {}
        const url = new URL(location.href);
        if (url.searchParams.has('look')) {
          url.searchParams.set('look', next);
          history.replaceState(null, '', url);
        }
      }}
    />
  );
  const actions = {
    create: () => {
      rename('');
      show('new');
    },
    upload: () => file.current?.click(),
  };
  async function read(input: File) {
    try {
      const value: unknown = JSON.parse(await input.text());
      const name =
        input.name
          .replace(/\.json$/i, '')
          .trim()
          .slice(0, 120) || 'Імпортований двір';
      const result =
        value && typeof value === 'object' && 'border' in value ? importDraft(value, name) : parseYardDocument(value);
      if (!result.ok) {
        fail('Файл містить помилки. ' + result.errors.map((i) => [i.path, messages[i.code]].join(' — ')).join('\n'));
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
      fail('Не вдалося прочитати файл. Виберіть коректний файл JSON.');
    }
  }
  return (
    <main data-look={look}>
      <input
        hidden
        type="file"
        accept=".json,application/json"
        ref={file}
        aria-label="Файл JSON"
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
          look={look}
          picker={picker}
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
            <strong>Green Street</strong>
            {picker}
          </header>
          <section className="start">
            {busy ? (
              <p role="status">Завантаження…</p>
            ) : (
              <div>
                <h1>{loadFailed ? 'Двори' : 'Створіть перший двір'}</h1>
                <Start {...actions} />
                {loadFailed && <button onClick={() => show('list')}>Відкрити інший двір</button>}
              </div>
            )}
          </section>
        </>
      )}
      {busy && source && (
        <div className="busy" role="status">
          Завантаження…
        </div>
      )}
      {modal === 'new' && (
        <NewYard
          name={name}
          close={() => show(null)}
          start={(doc) => {
            if (guard()) {
              address();
              activate(doc);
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
        <Dialog title="Не вдалося відкрити" close={() => fail('')}>
          <p role="alert">{error}</p>
          {!source && <button onClick={() => void load(id)}>Повторити</button>}
        </Dialog>
      )}
    </main>
  );
}
