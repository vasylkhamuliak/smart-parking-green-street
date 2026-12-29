import { useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState, type RefObject } from 'react';
import { Check, ChevronDown, CloudOff, FolderOpen, Redo2, Save, TriangleAlert, Undo2 } from 'lucide-react';
import { WARNING_LIMIT, parseYardDocument } from '@spgs/yard';
import type { ApiError } from '@spgs/shared';
import { saveYard } from './save';
import { Canvas, type Controls } from './Canvas';
import { Dialog } from './Dialogs';
import { Inspector } from './Inspector';
import { Toolbar } from './Toolbar';
import { locate, messages } from './issues';
import { base, boundary, remove, translate, type Target } from './objects';
import { dirty, forServer, initial, reducer } from './state';
import type { Source } from './Workspace';
import { address } from './view';

interface Props {
  source: Source;
  busy: boolean;
  changed: RefObject<boolean>;
  open: (id: string) => void;
  reload: (id: string) => void;
  cancelNew: (name: string) => void;
}
const errors: Record<ApiError['error']['code'], string> = {
  invalid_request: 'Сервер не прийняв запит.',
  not_found: 'Цей двір видалено. Можна зберегти копію.',
  revision_conflict: 'На сервері вже є новіша версія двору. Якщо завантажити її, локальні зміни буде втрачено.',
  payload_too_large: 'Файл завеликий. Зменште кількість об’єктів.',
  invalid_yard: 'Перевірте позначені помилки.',
  internal: 'Не вдалося зберегти. Перевірте з’єднання.',
};
export function Editor({ source, busy, changed, open, reload, cancelNew }: Props) {
  const [state, send] = useReducer(reducer, source, (s) => initial(s.doc, s.revision));
  const { doc, target, tool, saving, revision, failure, drawing } = state;
  const creating = tool === 'boundary';
  const drawingTool = tool !== 'select' && tool !== 'pan';
  const canvas = useRef<Controls>(null);
  const active = useRef(false);
  const pending = useRef<AbortController | null>(null);
  useLayoutEffect(() => {
    active.current = !busy;
    return () => {
      active.current = false;
      pending.current?.abort();
    };
  }, [busy]);
  const [issues, show] = useState(false);
  const stable = state.drag?.doc ?? doc;
  const validation = useMemo(() => parseYardDocument(stable), [stable]);
  const blocking = creating
    ? []
    : validation.ok
      ? (failure?.issues?.filter((i) => i.severity === 'error') ?? [])
      : validation.errors;
  const notices = [...blocking, ...validation.warnings, ...(revision ? [] : source.warnings)];
  const unsaved = dirty(state);
  const untouched = !!source.demo && doc === source.doc && !revision && !state.uncertain.length;
  useLayoutEffect(() => {
    changed.current = unsaved && !untouched;
  }, [changed, unsaved, untouched]);
  const select = (target: Target) => send({ type: 'select', target });
  const jump = (t: Target) => {
    show(false);
    select(t);
    canvas.current?.jump(t);
  };
  function cancel() {
    if (creating && drawing.length >= 3 && !window.confirm('Скасувати малювання? Усі точки контуру буде втрачено.'))
      return;
    if (creating) cancelNew(doc.yard.name);
    else select(boundary);
  }
  async function save(version = revision, copy = false) {
    if (
      !active.current ||
      pending.current ||
      saving ||
      creating ||
      state.drag ||
      drawing.length ||
      (!unsaved && !failure)
    )
      return;
    if (!validation.ok) {
      show(true);
      return;
    }
    const controller = new AbortController();
    pending.current = controller;
    const id = copy ? crypto.randomUUID() : state.id;
    send(copy ? { type: 'saving', copyId: id } : { type: 'saving' });
    try {
      const result = await saveYard(forServer({ doc, id }), version, copy ? [] : state.uncertain, controller.signal);
      if (!active.current || controller.signal.aborted) return;
      send(result);
      if (result.type === 'saved') address(result.record.id);
      else if (result.adopted) address(result.adopted.id);
    } finally {
      pending.current = null;
    }
  }
  const saveNow = useRef(save);
  useLayoutEffect(() => {
    saveNow.current = save;
  });
  const back = () => (drawing.length ? send({ type: 'draw', drawing: drawing.slice(0, -1) }) : send({ type: 'undo' }));
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (document.querySelector('dialog[open]') || e.defaultPrevented || e.isComposing) return;
      const command = e.metaKey || e.ctrlKey;
      const input =
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLSelectElement ||
        e.target instanceof HTMLTextAreaElement;
      const { code } = e;
      if (!active.current) {
        if (command && code === 'KeyS') e.preventDefault();
        return;
      }
      if (command && code === 'KeyS') {
        e.preventDefault();
        if (input) (e.target as HTMLElement).blur();
        setTimeout(() => void saveNow.current(), 0);
        return;
      }
      if (input) return;
      if (code === 'Escape' && canvas.current?.cancelDrag()) {
        e.preventDefault();
        return;
      }
      if (state.drag) return;
      if (command && (code === 'KeyZ' || code === 'KeyY')) {
        e.preventDefault();
        if (code === 'KeyY' || e.shiftKey) send({ type: 'redo' });
        else back();
        return;
      }
      if (command || e.altKey) return;
      if (code === 'Escape') {
        e.preventDefault();
        cancel();
        return;
      }
      if (drawingTool) {
        if (code === 'Backspace') {
          e.preventDefault();
          send({ type: 'draw', drawing: drawing.slice(0, -1) });
        }
        if (code === 'Enter' && !(e.target instanceof HTMLButtonElement)) {
          e.preventDefault();
          canvas.current?.finish();
        }
        return;
      }
      if (code === 'KeyV' || code === 'KeyH') send({ type: 'tool', tool: code === 'KeyV' ? 'select' : 'pan' });
      if (code === 'Backspace' || code === 'Delete') {
        e.preventDefault();
        send({
          type: 'edit',
          doc: remove(doc, target),
          target: target.vertex === undefined ? boundary : base(target),
        });
      }
      if (code.startsWith('Arrow')) {
        const step = (canvas.current?.snap || 0.01) * (e.shiftKey ? 10 : 1);
        const x = code === 'ArrowLeft' ? -step : code === 'ArrowRight' ? step : 0;
        const y = code === 'ArrowUp' ? -step : code === 'ArrowDown' ? step : 0;
        e.preventDefault();
        send({ type: 'edit', doc: translate(doc, target, { x, y }) });
      }
    }
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });
  const status = saving
    ? 'Збереження…'
    : failure
      ? 'Не збережено'
      : untouched
        ? 'Демо, не збережено'
        : unsaved
          ? 'Незбережені зміни'
          : 'Збережено';
  return (
    <>
      <header inert={busy}>
        <button
          className="yard-name"
          title={doc.yard.name}
          aria-label="Двори"
          onClick={() => open(revision ? state.id : '')}
          disabled={!!saving}
        >
          <FolderOpen />
          <span>{doc.yard.name}</span>
          <ChevronDown />
        </button>
        <i />
        <button
          aria-label="Скасувати"
          title="Скасувати (⌘/Ctrl Z)"
          disabled={!state.past.length && !drawing.length}
          onClick={back}
        >
          <Undo2 />
        </button>
        <button
          aria-label="Повторити"
          title="Повторити (⌘/Ctrl ⇧ Z)"
          disabled={!state.future.length || !!drawing.length}
          onClick={() => send({ type: 'redo' })}
        >
          <Redo2 />
        </button>
        <div className="spacer" />
        {!!notices.length && (
          <button className={blocking.length ? 'danger' : ''} aria-label="Зауваження" onClick={() => show(true)}>
            <TriangleAlert />
            {notices.length}
            {validation.warnings.length >= WARNING_LIMIT && '+'}
          </button>
        )}
        <span className="status" data-dirty={unsaved} role="status" aria-label={status} title={status}>
          {failure ? <CloudOff /> : !unsaved ? <Check /> : <b />}
          <span>{status}</span>
        </span>
        <button
          className="primary save"
          title="Зберегти (⌘/Ctrl S)"
          aria-label="Зберегти"
          disabled={!!saving || !unsaved || !!blocking.length || creating || !!drawing.length || !!state.drag}
          onClick={() => void save()}
        >
          <Save />
          <span>Зберегти</span>
        </button>
      </header>
      {failure && (
        <div className="failure floating" role="alert" inert={busy}>
          <span>{errors[failure.code]}</span>
          {failure.code === 'revision_conflict' ? (
            <>
              <button onClick={() => reload(state.id)}>Завантажити новішу версію</button>
              <button onClick={() => void save(failure.currentRevision)}>Перезаписати</button>
            </>
          ) : failure.code === 'not_found' ? (
            <button onClick={() => void save(0, true)}>Зберегти копію</button>
          ) : (
            <button onClick={() => void save()}>Спробувати ще раз</button>
          )}
        </div>
      )}
      <div className="work" inert={busy}>
        <Canvas ref={canvas} state={state} send={send} cancel={cancel} />
        <Toolbar state={state} send={send} />
        <Inspector state={state} send={send} jump={jump} />
      </div>
      {issues && (
        <Dialog title={blocking.length ? 'Виправте перед збереженням' : 'Зауваження'} close={() => show(false)}>
          <div className="object-list issues">
            {notices.map((issue, i) => {
              const target = locate(doc, issue);
              return (
                <button key={i} onClick={() => jump(target)}>
                  <TriangleAlert className={issue.severity === 'error' ? 'danger' : ''} />
                  <span>
                    {messages[issue.code]}{' '}
                    {target.vertex !== undefined
                      ? 'Вершина ' + (target.vertex + 1)
                      : target.edge !== undefined
                        ? 'Сторона ' + (target.edge + 1)
                        : ''}
                  </span>
                </button>
              );
            })}
          </div>
        </Dialog>
      )}
    </>
  );
}
