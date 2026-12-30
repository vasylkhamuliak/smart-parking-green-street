import type { ApiError, StoredYard } from '@spgs/shared';
import type { Point, YardDocument } from '@spgs/yard';
import { boundary, type Target, type Tool } from './objects';

interface Frame {
  doc: YardDocument;
  target: Target;
}
export interface State extends Frame {
  past: Frame[];
  future: Frame[];
  drag: Frame | null;
  tool: Tool;
  drawing: Point[];
  /** The document the editor was opened with. */
  origin: YardDocument;
  saved: YardDocument | null;
  saving: YardDocument | null;
  uncertain: YardDocument[];
  revision: number;
  id: string;
  failure: ApiError['error'] | null;
}
export function initial(doc: YardDocument, revision = 0): State {
  return {
    doc,
    target: boundary,
    past: [],
    future: [],
    drag: null,
    tool: doc.yard.boundary.vertices.length ? 'select' : 'boundary',
    drawing: [],
    origin: doc,
    saved: revision ? doc : null,
    saving: null,
    uncertain: [],
    revision,
    id: doc.yard.id,
    failure: null,
  };
}
export type Action =
  | { type: 'select'; target: Target }
  | { type: 'tool'; tool: Tool }
  | { type: 'draw'; drawing: Point[] }
  | { type: 'translate'; translate: (doc: YardDocument) => YardDocument }
  | { type: 'edit'; doc: YardDocument; target?: Target }
  | { type: 'preview'; apply: (base: YardDocument) => YardDocument }
  | { type: 'commit' | 'cancel' | 'undo' | 'redo' }
  | { type: 'saving'; copyId?: string }
  | { type: 'saved'; record: StoredYard }
  | { type: 'failed'; failure: ApiError['error']; uncertain?: YardDocument[]; adopted?: StoredYard };
export type Send = (action: Action) => void;
const frame = ({ doc, target }: Frame) => ({ doc, target });
export const dirty = (s: State) => s.doc !== s.saved || s.drawing.length > 0 || s.uncertain.length > 0;
export function forServer({ doc, id }: Pick<State, 'doc' | 'id'>): YardDocument {
  if (doc.yard.id === id) return doc;
  return {
    ...doc,
    yard: { ...doc.yard, id },
    ...(doc.snapshot ? { snapshot: { ...doc.snapshot, yardId: id } } : {}),
  };
}
/** Rewrites every held document. One that is held twice stays one object, so "unchanged" still holds. */
function translated(s: State, translate: (doc: YardDocument) => YardDocument): State {
  const done = new Map<YardDocument, YardDocument>();
  const doc = (value: YardDocument) => done.get(value) ?? done.set(value, translate(value)).get(value)!;
  const each = (value: Frame) => ({ ...value, doc: doc(value.doc) });
  return {
    ...s,
    doc: doc(s.doc),
    origin: doc(s.origin),
    past: s.past.map(each),
    future: s.future.map(each),
    drag: s.drag && each(s.drag),
  };
}
export function reducer(s: State, a: Action): State {
  switch (a.type) {
    case 'select':
      return { ...s, target: a.target, tool: 'select', drawing: [] };
    case 'tool':
      return { ...s, tool: a.tool, drawing: [] };
    case 'draw':
      return { ...s, drawing: a.drawing };
    case 'translate':
      return translated(s, a.translate);
    case 'preview': {
      // Blur may commit a field between pointerdown and the first move.
      const drag = s.drag ?? frame(s);
      return { ...s, drag, doc: a.apply(drag.doc) };
    }
    case 'cancel':
      return { ...s, ...s.drag, drag: null };
    case 'commit':
      return s.drag ? reducer({ ...s, ...s.drag, drag: null }, { type: 'edit', doc: s.doc }) : s;
    case 'edit': {
      if (a.doc === s.doc) return s;
      const past = s.doc.yard.boundary.vertices.length ? [...s.past.slice(-99), frame(s)] : [];
      return {
        ...s,
        doc: a.doc,
        target: a.target ?? s.target,
        past,
        future: [],
        tool: 'select',
        drawing: [],
        failure: s.failure?.code === 'invalid_yard' ? null : s.failure,
      };
    }
    case 'undo':
    case 'redo': {
      if (s.drag) return s;
      const undo = a.type === 'undo',
        stack = undo ? s.past : s.future,
        previous = stack.at(-1);
      if (!previous) return s;
      return {
        ...s,
        ...previous,
        tool: 'select',
        drawing: [],
        failure: s.failure?.code === 'invalid_yard' ? null : s.failure,
        past: undo ? stack.slice(0, -1) : [...s.past, frame(s)],
        future: undo ? [...s.future, frame(s)] : stack.slice(0, -1),
      };
    }
    case 'saving':
      if (s.saving) return s;
      return {
        ...s,
        saving: s.doc,
        failure: null,
        ...(a.copyId ? { id: a.copyId, revision: 0, saved: null, uncertain: [] } : {}),
      };
    case 'saved':
      return {
        ...s,
        saved: s.saving,
        saving: null,
        uncertain: [],
        id: a.record.id,
        revision: a.record.revision,
        failure: null,
      };
    case 'failed':
      return {
        ...s,
        saving: null,
        uncertain: a.uncertain ?? s.uncertain,
        ...(a.adopted ? { revision: a.adopted.revision, saved: a.adopted.document } : {}),
        failure: a.failure.code === 'invalid_yard' && s.saving !== s.doc ? null : a.failure,
      };
  }
}
