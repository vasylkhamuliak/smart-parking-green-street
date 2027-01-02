import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';
import { useTranslations } from 'next-intl';
import { LanguageSwitch } from '../i18n/Language';
import { ThemeSwitch } from '../theme/ThemeSwitch';
import { Check, ChevronDown, CloudOff, Layers, Redo2, Save, TriangleAlert, Undo2 } from 'lucide-react';
import { WARNING_LIMIT, parseYardDocument, type YardDocument } from '@spgs/yard';
import { EditorStage, demoScene } from '../scene3d/EditorStage';
import { LookBar } from '../look/LookBar';
import { LookDialog } from '../look/LookDialog';
import { useLook } from '../look/use-look';
import { saveYard } from './save';
import { ReviewNote } from './ReviewNote';
import { Canvas, type Controls } from './Canvas';
import { Dialog } from './Dialogs';
import { Inspector } from './Inspector';
import { Toolbar } from './Toolbar';
import { locate } from './issues';
import { base, boundary, remove, translate, type Target } from './objects';
import { translateDemo } from './demo';
import { dirty, forServer, initial, reducer } from './state';
import type { Source } from './Workspace';
import { address } from './view';

interface Props {
  source: Source;
  guest?: boolean;
  /** Renders the shared controls with what leads to other pages around them. */
  accountMenu: (yardId: string, controls: ReactNode) => ReactNode;
  busy: boolean;
  changed: RefObject<boolean>;
  open: (id: string) => void;
  reload: (id: string) => void;
  cancelNew: (name: string) => void;
  /** Takes every finished, valid plan. The demo has no server to save to. */
  keep?: (doc: YardDocument) => void;
}
export function Editor({ source, busy, changed, open, reload, cancelNew, accountMenu, keep, guest = false }: Props) {
  const t = useTranslations();
  const [state, send] = useReducer(reducer, source, (s) => initial(s.doc, s.revision));
  const { doc, target, tool, saving, revision, failure, drawing } = state;
  const creating = tool === 'boundary';
  const readOnly = guest || source.stored?.role === 'RESIDENT';
  const [review, setReview] = useState(source.stored?.review);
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
  const [looking, showLook] = useState(false);
  // Only the administrator of a stored yard has a look to edit.
  const lookId = !guest && revision && !readOnly ? state.id : '';
  const look = useLook(lookId);
  const stable = state.drag?.doc ?? doc;
  const validation = useMemo(() => parseYardDocument(stable), [stable]);
  const blocking = creating
    ? []
    : validation.ok
      ? (failure?.issues?.filter((i) => i.severity === 'error') ?? [])
      : validation.errors;
  const notices = [...blocking, ...validation.warnings, ...(revision ? [] : source.warnings)];
  const unsaved = dirty(state);
  const kept = !state.drag && validation.ok ? doc : null;
  useEffect(() => {
    if (kept) keep?.(kept);
  }, [kept, keep]);
  const untouched = !!source.demo && doc === state.origin && !revision && !state.uncertain.length;
  const demoText = useTranslations('demo');
  // Until it is saved, the fictional demo speaks the language of the interface. Saved names belong to the yard.
  const translating = !!source.demo && !revision;
  useEffect(() => {
    if (translating) send({ type: 'translate', translate: (value) => translateDemo(value, demoText) });
  }, [translating, demoText]);
  useLayoutEffect(() => {
    changed.current = unsaved && !untouched;
  }, [changed, unsaved, untouched]);
  const select = (target: Target) => send({ type: 'select', target });
  const jump = (target: Target) => {
    show(false);
    select(target);
    canvas.current?.jump(target);
  };
  function cancel() {
    if (creating && drawing.length >= 3 && !window.confirm(t('canvas.discard'))) return;
    if (creating) cancelNew(doc.yard.name);
    else select(boundary);
  }
  async function save(version = revision, copy = false) {
    if (
      readOnly ||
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
    const id = copy ? crypto.randomUUID() : (failure?.currentId ?? state.id);
    send(copy ? { type: 'saving', copyId: id } : { type: 'saving' });
    try {
      const result = await saveYard(
        forServer({ doc, id }),
        version,
        copy ? [] : state.uncertain,
        controller.signal,
        source.place,
      );
      if (!active.current || controller.signal.aborted) return;
      send(result);
      if (result.type === 'saved') {
        setReview(result.record.review);
        address(result.record.id);
      } else if (result.adopted) address(result.adopted.id);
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
  const status = t(
    `status.${saving ? 'saving' : failure ? 'failed' : untouched ? 'demo' : unsaved ? 'unsaved' : 'saved'}`,
  );
  const countKey = validation.warnings.length >= WARNING_LIMIT ? 'notices.countOrMore' : 'notices.count';
  return (
    <>
      <header inert={busy}>
        <button
          className="yard-name"
          title={doc.yard.name}
          aria-label={t(guest ? 'home.back' : 'yards.title')}
          onClick={() => open(revision ? state.id : '')}
          disabled={!!saving}
        >
          <Layers />
          <span>{doc.yard.name}</span>
          <ChevronDown />
        </button>
        <i />
        <button
          aria-label={t('header.undo')}
          title={t('header.undoHint')}
          disabled={!state.past.length && !drawing.length}
          onClick={back}
        >
          <Undo2 />
        </button>
        <button
          aria-label={t('header.redo')}
          title={t('header.redoHint')}
          disabled={!state.future.length || !!drawing.length}
          onClick={() => send({ type: 'redo' })}
        >
          <Redo2 />
        </button>
        <div className="spacer" />
        {!!notices.length && (
          <button
            className="notices danger"
            data-testid="notices"
            aria-label={t(countKey, { count: notices.length })}
            onClick={() => show(true)}
          >
            <TriangleAlert />
            {notices.length}
            {validation.warnings.length >= WARNING_LIMIT && '+'}
          </button>
        )}
        <span className="status" data-dirty={unsaved} role="status" aria-label={status} title={status}>
          {failure ? <CloudOff /> : !unsaved ? <Check /> : <b />}
          <span>{status}</span>
        </span>
        {!guest && (
          <button
            className="primary save"
            title={t(readOnly ? 'saveError.forbidden' : 'header.saveHint')}
            aria-label={t('header.save')}
            disabled={
              readOnly || !!saving || !unsaved || !!blocking.length || creating || !!drawing.length || !!state.drag
            }
            onClick={() => void save()}
          >
            <Save />
            <span>{t('header.save')}</span>
          </button>
        )}
        {accountMenu(
          revision && !readOnly ? state.id : '',
          <>
            <ThemeSwitch />
            <LanguageSwitch />
          </>,
        )}
      </header>
      {failure && (
        <div className="failure floating" role="alert" inert={busy}>
          <span>{t(`saveError.${failure.code}`)}</span>
          {failure.code === 'revision_conflict' ? (
            <>
              <button onClick={() => reload(failure.currentId ?? state.id)}>{t('saveError.load')}</button>
              <button onClick={() => void save(failure.currentRevision)}>{t('saveError.overwrite')}</button>
            </>
          ) : failure.code === 'not_found' ? (
            <button onClick={() => void save(0, true)}>{t('saveError.copy')}</button>
          ) : (
            <button onClick={() => void save()}>{t('saveError.again')}</button>
          )}
        </div>
      )}
      {review && !!revision && !guest && (
        <ReviewNote
          key={state.id + review}
          yardId={state.id}
          review={review}
          reason={source.stored?.reviewNote ?? null}
          viewer={!!source.stored?.viewer}
          // A yard that was just created belongs to who created it.
          manages={source.stored?.role !== 'RESIDENT'}
        />
      )}
      <div className="work" inert={busy}>
        <EditorStage doc={doc} scene={guest ? demoScene : (look.draft ?? look.scene)}>
          <Canvas ref={canvas} state={state} send={send} cancel={cancel} look={look} />
        </EditorStage>
        <Toolbar state={state} send={send} look={lookId ? () => showLook(true) : undefined} />
        <Inspector state={state} send={send} jump={jump} />
      </div>
      <LookBar look={look} />
      {looking && <LookDialog look={look} yard={doc.yard} close={() => showLook(false)} />}
      {issues && (
        <Dialog title={t(blocking.length ? 'notices.blocking' : 'notices.title')} close={() => show(false)}>
          <div className="object-list issues">
            {notices.map((issue, i) => {
              const target = locate(doc, issue);
              return (
                <button key={i} onClick={() => jump(target)}>
                  <TriangleAlert className="danger" />
                  <span>
                    {t(`issues.${issue.code}`)}{' '}
                    {target.vertex !== undefined
                      ? t('inspector.vertex', { n: target.vertex + 1 })
                      : target.edge !== undefined
                        ? t('inspector.side', { n: target.edge + 1 })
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
