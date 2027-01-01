import type { ApiError, Place, StoredYard } from '@spgs/shared';
import type { YardDocument } from '@spgs/yard';

type SaveResult =
  | { type: 'saved'; record: StoredYard }
  | { type: 'failed'; failure: ApiError['error']; uncertain: YardDocument[]; adopted?: StoredYard };

// JSONB and the validator can reorder keys. Array order is part of the geometry.
function canonical(doc: YardDocument) {
  return JSON.stringify(doc, (_, value) =>
    value && typeof value === 'object' && !Array.isArray(value)
      ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
      : value,
  );
}

async function readError(response: Response): Promise<ApiError['error']> {
  const body: ApiError | null = await response.json().catch(() => null);
  const fallback: ApiError['error']['code'] =
    response.status === 413
      ? 'payload_too_large'
      : response.status === 404
        ? 'not_found'
        : response.status === 422
          ? 'invalid_yard'
          : 'internal';
  return body?.error ?? { code: fallback, message: '' };
}

export async function saveYard(
  document: YardDocument,
  revision: number,
  uncertain: YardDocument[],
  signal: AbortSignal,
  /** Stored with a new yard. Later it changes apart from the plan. */
  place?: Place,
): Promise<SaveResult> {
  const url = '/api/yards/' + encodeURIComponent(document.yard.id);
  const unknown = (): SaveResult => ({
    type: 'failed',
    failure: { code: 'internal', message: '' },
    uncertain: uncertain.includes(document) ? uncertain : [...uncertain, document],
  });
  let reading = false;
  try {
    const response = await fetch(revision ? url : '/api/yards', {
      method: revision ? 'PUT' : 'POST',
      signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(revision ? { revision, document } : { document, ...(place && { place }) }),
    });
    if (response.ok) return { type: 'saved', record: await response.json() };
    if (response.status >= 500) return unknown();
    if (response.status !== 409) return { type: 'failed', failure: await readError(response), uncertain };

    reading = true;
    const failure = await readError(response);
    const recordUrl = failure.currentId ? '/api/yards/' + encodeURIComponent(failure.currentId) : url;
    const latest = await fetch(recordUrl, { cache: 'no-store', signal });
    if (!latest.ok) return { type: 'failed', failure: await readError(latest), uncertain };
    const record: StoredYard = await latest.json();
    const content = canonical(record.document);
    function atStoredId(doc: YardDocument): YardDocument {
      return {
        yard: { ...doc.yard, id: record.id },
        ...(doc.snapshot && { snapshot: { ...doc.snapshot, yardId: record.id } }),
      };
    }
    if (content === canonical(atStoredId(document))) return { type: 'saved', record };

    // Only a confirmed earlier write lets us advance without asking. A concurrent
    // change during this PUT is checked again, without reusing that permission.
    if (uncertain.some((previous) => canonical(atStoredId(previous)) === content)) {
      const next = await saveYard(atStoredId(document), record.revision, [], signal);
      return next.type === 'failed' ? { ...next, adopted: record } : next;
    }
    return {
      type: 'failed',
      failure: { code: 'revision_conflict', currentId: record.id, currentRevision: record.revision, message: '' },
      uncertain: [],
    };
  } catch {
    return reading ? { type: 'failed', failure: { code: 'internal', message: '' }, uncertain } : unknown();
  }
}
