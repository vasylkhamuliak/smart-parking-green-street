import { useCallback, useEffect, useRef, useState } from 'react';

interface Page<T> {
  items: T[];
  nextAfter: string | null;
  total: number;
}

interface Shown<T> {
  /** The filter these items answer. */
  query: string;
  items: T[];
  total: number;
  more: boolean;
}

async function read<T>(url: string, signal?: AbortSignal): Promise<T | null> {
  const response = await fetch('/api/' + url, { cache: 'no-store', signal: signal ?? null });
  if (response.status === 404) return null;
  if (!response.ok) throw Error('internal');
  return response.json() as Promise<T>;
}

export const readRecord = <T>(path: string, id: string, signal?: AbortSignal) =>
  read<T>(path + '/' + encodeURIComponent(id), signal);

/**
 * The records of one section, page by page. An action changes its own record in place, so the list keeps its length,
 * and reloading fetches as many rows as were shown. `length` is how many were shown when the person left.
 */
export function useRecords<T extends { id: string }>(path: string, query: string, length: number) {
  const [shown, setShown] = useState<Shown<T> | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [version, setVersion] = useState(0);
  const wanted = useRef({ query, length });
  /** Changed rows, whose place on the server may differ from their place here. */
  const moved = useRef(new Set<string>());
  /** The latest request. An answer to an older one is dropped. */
  const latest = useRef<AbortController | null>(null);

  const fetchPages = useCallback(
    async (count: number, after: string | null, signal: AbortSignal): Promise<Page<T>> => {
      const items: T[] = [];
      let cursor = after;
      for (;;) {
        const page = await read<Page<T>>(path + '?' + query + (cursor ? '&after=' + cursor : ''), signal);
        if (!page) throw Error('internal');
        items.push(...page.items);
        cursor = page.nextAfter;
        if (!cursor || items.length >= count) return { items, nextAfter: cursor, total: page.total };
      }
    },
    [path, query],
  );

  const start = useCallback(async (request: (signal: AbortSignal) => Promise<void>) => {
    latest.current?.abort();
    const abort = (latest.current = new AbortController());
    setLoading(true);
    setFailed(false);
    try {
      await request(abort.signal);
    } catch {
      if (!abort.signal.aborted) setFailed(true);
    }
    if (!abort.signal.aborted) setLoading(false);
  }, []);

  useEffect(() => {
    if (wanted.current.query !== query) wanted.current = { query, length: 0 };
    void start(async (signal) => {
      const { items, nextAfter, total } = await fetchPages(wanted.current.length, null, signal);
      if (signal.aborted) return;
      moved.current.clear();
      setShown({ query, items, total, more: !!nextAfter });
    });
    return () => latest.current?.abort();
  }, [fetchPages, query, start, version]);

  const items = shown?.items;
  useEffect(() => {
    if (items && shown.query === query) wanted.current = { query, length: items.length };
  }, [items, query, shown?.query]);

  /** A failed first read is repeated. A failed further page is asked for again. */
  const more = () =>
    void start(async (signal) => {
      const last = items?.findLast(({ id }) => !moved.current.has(id));
      const page = await fetchPages(1, last?.id ?? null, signal);
      if (signal.aborted) return;
      setShown((previous) => {
        const known = new Set(previous?.items.map(({ id }) => id));
        const fresh = page.items.filter(({ id }) => !known.has(id));
        return { query, items: [...(previous?.items ?? []), ...fresh], total: page.total, more: !!page.nextAfter };
      });
    });

  const change = (next: (items: T[]) => T[]) =>
    setShown((previous) => {
      if (!previous) return previous;
      const items = next(previous.items);
      return { ...previous, items, total: previous.total + items.length - previous.items.length };
    });

  return {
    /** null while the answer to this filter is not known. The rows of another filter stay during a search. */
    items: failed && shown?.query !== query ? null : (items ?? null),
    /** Whether the rows answer the filter on the screen. */
    settled: shown?.query === query,
    total: shown?.total ?? 0,
    hasMore: !!shown?.more && shown.query === query,
    loading,
    failed,
    more,
    reload: () => setVersion((previous) => previous + 1),
    put: (record: T) => {
      moved.current.add(record.id);
      change((all) => all.map((item) => (item.id === record.id ? record : item)));
    },
    drop: (id: string) => change((all) => all.filter((item) => item.id !== id)),
    /** Returns a dropped record to its place. */
    restore: (record: T, index: number) =>
      change((all) => all.filter(({ id }) => id !== record.id).toSpliced(index, 0, record)),
  };
}

export type Records<T extends { id: string }> = ReturnType<typeof useRecords<T>>;
