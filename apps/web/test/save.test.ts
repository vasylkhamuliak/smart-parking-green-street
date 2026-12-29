import { afterEach, describe, expect, it, vi } from 'vitest';
import { createYard, rectangle, type YardDocument } from '@spgs/yard';
import { saveYard } from '../src/editor/save';
import { initial, forServer, reducer, dirty } from '../src/editor/state';

const id = crypto.randomUUID();
const yard = createYard(id, 'Сад', rectangle({ x: 5, y: 5 }, 10, 10));
const original: YardDocument = { yard, snapshot: { schemaVersion: 1, yardId: id, vehicles: [], positions: [] } };
const updated = { ...original, yard: { ...yard, name: 'Зміна' } };
const response = (document: YardDocument, revision = 2) => Response.json({ revision, id, document, warnings: [] });
const conflict = () => Response.json({ error: { code: 'revision_conflict' } }, { status: 409 });
const signal = new AbortController().signal;
function server() {
  const fetch = vi.fn<typeof globalThis.fetch>();
  vi.stubGlobal('fetch', fetch);
  return fetch;
}
afterEach(() => vi.unstubAllGlobals());

describe('recovering writes', () => {
  it.each([0, 1])('recognizes reordered keys on conflict at revision %i', async (revision) => {
    const fetch = server()
      .mockResolvedValueOnce(conflict())
      .mockResolvedValueOnce(response({ snapshot: original.snapshot!, yard }));
    const result = await saveYard(original, revision, [], signal);
    expect(result).toMatchObject({ type: 'saved', record: { revision: 2 } });
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(fetch.mock.calls[1]![0]).toBe('/api/yards/' + id);
  });
  it.each(['network', 'server'])(
    'retains the uncertain document after %s failure and saves new edits',
    async (reason) => {
      const fetch = server();
      if (reason === 'network') fetch.mockRejectedValueOnce(new Error('offline'));
      else fetch.mockResolvedValueOnce(new Response('', { status: 503 }));
      const result = await saveYard(original, 0, [], signal);
      if (result.type !== 'failed') throw Error('expected lost response');
      expect(result.uncertain).toEqual([original]);
      fetch
        .mockResolvedValueOnce(conflict())
        .mockResolvedValueOnce(response(original, 1))
        .mockResolvedValueOnce(response(updated));
      const done = await saveYard(updated, 0, result.uncertain, signal);
      expect(done.type).toBe('saved');
      expect(fetch.mock.calls[3]![1]).toMatchObject({
        method: 'PUT',
        body: JSON.stringify({ revision: 1, document: updated }),
      });
    },
  );
  it('does not assume a matching write after a second concurrent update', async () => {
    const other = { yard: { ...yard, name: 'Інша зміна' } };
    const fetch = server()
      .mockResolvedValueOnce(conflict())
      .mockResolvedValueOnce(response(original))
      .mockResolvedValueOnce(conflict())
      .mockResolvedValueOnce(response(other, 3));
    const result = await saveYard(updated, 1, [original], signal);
    expect(result).toMatchObject({
      type: 'failed',
      failure: { code: 'revision_conflict', currentRevision: 3 },
      adopted: { revision: 2 },
    });
    expect(fetch).toHaveBeenCalledTimes(4);
  });
  it('does not forget an uncertain write if the comparison GET fails', async () => {
    server().mockResolvedValueOnce(conflict()).mockRejectedValueOnce(Error('offline'));
    const result = await saveYard(updated, 1, [original], signal);
    expect(result).toMatchObject({ type: 'failed', uncertain: [original] });
  });
  it('adopts the confirmed revision even if the follow-up PUT fails', async () => {
    server()
      .mockResolvedValueOnce(conflict())
      .mockResolvedValueOnce(response(original))
      .mockResolvedValueOnce(new Response('', { status: 500 }));
    const result = await saveYard(updated, 1, [original], signal);
    const next = reducer(reducer(initial(updated), { type: 'saving' }), result);
    expect(next.revision).toBe(2);
    expect(next.uncertain).toEqual([updated]);
    expect(dirty(next)).toBe(true);
  });
  it('binds a copy and its snapshot to one new id through failed saves and undo', () => {
    const copyId = crypto.randomUUID();
    const started = reducer(reducer(initial(original, 1), { type: 'edit', doc: updated }), {
      type: 'saving',
      copyId,
    });
    const failed = reducer(started, {
      type: 'failed',
      failure: { code: 'internal', message: '' },
      uncertain: [forServer(started)],
    });
    const undone = reducer(failed, { type: 'undo' });
    expect(undone.revision).toBe(0);
    expect(forServer(undone)).toMatchObject({ yard: { id: copyId }, snapshot: { yardId: copyId } });
    expect(dirty(undone)).toBe(true);
  });
});
