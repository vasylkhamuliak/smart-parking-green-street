import { describe, it, expect } from 'vitest';
import { createYard, parseYardDocument, rectangle, placeOpening, type YardDocument } from '@spgs/yard';
import { dirty, forServer, initial, reducer } from '../src/editor/state';
import { locate } from '../src/editor/issues';
import { boundary, moveTo, translate, remove } from '../src/editor/objects';
import { fit, format, parseNumber, screen, step, world, zoom } from '../src/editor/view';

const path = rectangle({ x: 10, y: 5 }, 20, 10);
const yard = createYard('local', 'Двір', path);
yard.entrances.push({ id: 'entry', kind: 'entry', ...placeOpening(path, { x: 6, y: 0 }, 4) });
const doc: YardDocument = { yard, snapshot: { schemaVersion: 1, yardId: yard.id, vehicles: [], positions: [] } };
const vertex = { ...boundary, vertex: 1 };
const moved = moveTo(doc, vertex, { x: 14, y: 1 });
describe('history', () => {
  it('restores the saved frame and clears redo on a new branch', () => {
    const changed = reducer(initial(doc, 1), { type: 'edit', doc: moved });
    expect(dirty(changed)).toBe(true);
    const restored = reducer(changed, { type: 'undo' });
    expect(dirty(restored)).toBe(false);
    expect(reducer(restored, { type: 'redo' }).doc).toBe(moved);
    expect(reducer(restored, { type: 'edit', doc: moved }).future).toHaveLength(0);
  });
  it('records one frame for a drag and retains the original opening', () => {
    const start = initial(doc);
    const a = reducer(start, { type: 'preview', apply: (base) => moveTo(base, vertex, { x: 1, y: 0 }) });
    const b = reducer(a, { type: 'preview', apply: (base) => moveTo(base, vertex, { x: 14, y: 1 }) });
    expect(reducer(b, { type: 'cancel' }).doc).toBe(doc);
    const done = reducer(b, { type: 'commit' });
    expect(done.past).toHaveLength(1);
    expect(done.doc).toEqual(moved);
    expect(parseYardDocument(done.doc).ok).toBe(true);
    expect(reducer(done, { type: 'undo' }).doc).toBe(doc);
  });
  it('keeps edits during POST dirty and rebases ids on undo', () => {
    const saving = reducer(initial(doc), { type: 'saving' });
    const edited = reducer(saving, { type: 'edit', doc: moved });
    expect(reducer(edited, { type: 'saving' })).toBe(edited);
    const done = reducer(edited, {
      type: 'saved',
      record: {
        document: doc,
        role: 'ADMIN',
        review: 'APPROVED',
        reviewNote: null,
        place: { address: null, point: null },
        viewer: false,
        id: 'remote',
        revision: 1,
        createdAt: '',
        updatedAt: '',
        warnings: [],
      },
    });
    expect(dirty(done)).toBe(true);
    expect(forServer(done).snapshot?.yardId).toBe('remote');
    expect(forServer(done).yard.boundary).toBe(moved.yard.boundary);
    const undo = reducer(done, { type: 'undo' });
    expect(dirty(undo)).toBe(false);
    expect(forServer(undo).yard.id).toBe('remote');
  });
  it('retains revision and edits on conflict', () => {
    const state = reducer(initial(doc, 3), { type: 'edit', doc: moved });
    const failed = reducer(reducer(state, { type: 'saving' }), {
      type: 'failed',
      failure: { code: 'revision_conflict', currentRevision: 5, message: '' },
    });
    expect(failed.doc).toBe(moved);
    expect(failed.revision).toBe(3);
    expect(failed.saving).toBeNull();
    expect(dirty(failed)).toBe(true);
  });
});
describe('numbers', () => {
  it.each(['3,5', '3.5', '  3,5 '])('accepts %s', (raw) =>
    expect([parseNumber(raw, 'uk'), parseNumber(raw, 'en')]).toEqual([3.5, 3.5]),
  );
  it.each(['', '-', '1,2,3', 'Infinity', '5m', '1e5', '1.2,3'])('rejects %s', (raw) =>
    expect(parseNumber(raw, 'en')).toBeUndefined(),
  );
  it('does not read an English thousands separator as a decimal comma', () => {
    expect(parseNumber('1,200', 'en')).toBeUndefined();
    expect(parseNumber('1,200', 'uk')).toBe(1.2);
    expect(parseNumber('0,125', 'en')).toBe(0.125);
  });
  it('round trips tiny negative coordinates', () => expect(parseNumber(format(-0.000002, 'uk'), 'uk')).toBe(-0.000002));
});
describe('view', () => {
  const v = fit(path, { width: 320, height: 440 });
  it('centres the outline', () => expect(screen(v, { x: 10, y: 5 })).toEqual({ x: 160, y: 220 }));
  it('keeps the pointer fixed through zoom and translates the pinch midpoint', () => {
    const anchor = { x: 125, y: 109 },
      point = world(v, anchor);
    expect(screen(zoom(v, anchor, 2), point)).toEqual(anchor);
    expect(screen(zoom(v, anchor, 0.5, { x: 55, y: 215 }), point)).toEqual({ x: 55, y: 215 });
  });
  it.each([0.0001, 1, 50, 1e5])('selects a readable grid at %s px/m', (scale) => {
    expect(step(scale) * scale).toBeGreaterThanOrEqual(18);
    expect(step(scale) * scale).toBeLessThan(46);
  });
});
it('locates boundary errors', () => {
  const result = parseYardDocument(moveTo(doc, vertex, path[0]!));
  if (result.ok) throw Error('Expected duplicate vertex');
  expect(locate(doc, result.errors[0]!)).toEqual(vertex);
});

describe('drag transactions', () => {
  it('uses the reducer frame after blur as the base, even when the pointer moved twice', () => {
    const renamed = { ...doc, yard: { ...yard, name: 'Нова назва' } };
    const start = reducer(initial(doc, 1), { type: 'edit', doc: renamed });
    const preview = reducer(start, { type: 'preview', apply: (base) => translate(base, vertex, { x: 1, y: 0 }) });
    const last = reducer(preview, { type: 'preview', apply: (base) => translate(base, vertex, { x: 2, y: 0 }) });
    expect(last.doc.yard.boundary.vertices[1]?.x).toBe(22);
    expect(last.doc.yard.name).toBe(renamed.yard.name);
    expect(reducer(last, { type: 'cancel' }).doc).toBe(renamed);
    const undo = reducer(reducer(last, { type: 'commit' }), { type: 'undo' });
    expect(undo.doc).toBe(renamed);
    expect(reducer(undo, { type: 'undo' }).doc).toBe(doc);
  });
  it('keeps redo when returning to the origin of a drag', () => {
    const start = reducer(reducer(initial(doc, 1), { type: 'edit', doc: moved }), { type: 'undo' });
    const preview = reducer(start, { type: 'preview', apply: () => moved });
    const back = reducer(preview, { type: 'preview', apply: (base) => translate(base, vertex, { x: 0, y: 0 }) });
    const done = reducer(back, { type: 'commit' });
    expect(dirty(done)).toBe(false);
    expect(done.past).toHaveLength(0);
    expect(reducer(done, { type: 'redo' }).doc).toBe(moved);
  });
  it('preserves exact imported opening coordinates on zero or perpendicular motion', () => {
    const entrance = { ...yard.entrances[0]!, start: { x: 3.1234567, y: 0 }, end: { x: 7.1234567, y: 0 } };
    const imported = { yard: { ...yard, entrances: [entrance] } };
    const target = { list: 'entrances' as const, id: entrance.id };
    expect(translate(imported, target, { x: 0, y: 0 })).toBe(imported);
    expect(translate(imported, target, { x: 0, y: -0.2 })).toBe(imported);
    expect(translate(imported, target, { x: 1, y: 0 })).not.toBe(imported);
  });
  it('does not delete an object through its side selection', () => {
    const building = { id: 'house', kind: 'building' as const, polygon: path };
    const plan = { yard: { ...yard, obstacles: [building] } };
    expect(remove(plan, { id: 'house', list: 'obstacles', edge: 1 })).toBe(plan);
  });
});
