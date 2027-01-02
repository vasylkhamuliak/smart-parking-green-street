import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { readRecord, useRecords } from './records';

const ID = /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i;

/** Below this width the list and the record are separate pages, as in the styles. */
const narrow = () => matchMedia('(max-width: 860px)').matches;

interface Place {
  text: string;
  length: number;
  top: number;
}

/** What a person looked for stays in this tab only: a search can name people, so it is not in the address. */
function placeOf(key: string): Place {
  try {
    const { text, length, top } = JSON.parse(sessionStorage.getItem(key) ?? '{}') as Partial<Place>;
    return { text: String(text ?? ''), length: Number(length) || 0, top: Number(top) || 0 };
  } catch {
    return { text: '', length: 0, top: 0 };
  }
}

function keepPlace(key: string, place: Partial<Place>) {
  try {
    sessionStorage.setItem(key, JSON.stringify({ ...placeOf(key), ...place }));
  } catch {
    // Without storage the list starts from its beginning.
  }
}

/** A list beside one record. The open record is in the address, so a link, Back and a reload return to it. */
export function useDesk<T extends { id: string }>(
  /** Each section keeps a place of its own, also when two of them read one path. */
  section: string,
  path: string,
  filter: Record<string, string> = {},
) {
  const key = 'spgs.admin.' + section;
  const [place] = useState(() => placeOf(key));
  const [text, setText] = useState(place.text);
  const [search, setSearch] = useState(place.text.trim());
  useEffect(() => {
    const timer = setTimeout(() => setSearch(text.trim()), 250);
    return () => clearTimeout(timer);
  }, [text]);

  const query = new URLSearchParams({ ...filter, ...(search && { query: search }) }).toString();
  const list = useRecords<T>(path, query, place.length);
  const shown = list.items?.length;
  /** The rows on the screen now, for an answer that arrives after they changed. */
  const rows = useRef(list.items);
  useEffect(() => {
    rows.current = list.items;
  }, [list.items]);
  useEffect(() => {
    if (shown !== undefined) keepPlace(key, { text, length: shown });
  }, [key, shown, text]);

  const param = useSearchParams().get('id');
  const openId = param && ID.test(param) ? param : null;
  /** The open record when the list does not hold it: a link, or a record that left the filter. */
  const [single, setSingle] = useState<{ id: string; record: T | null } | null>(null);
  const [singleFailed, setSingleFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const listed = openId ? list.items?.find(({ id }) => id === openId) : undefined;
  const known = single && single.id === openId ? single : null;
  const absent = !!openId && !listed && !known && !(list.loading && !list.items);
  useEffect(() => {
    if (!absent) return;
    const abort = new AbortController();
    setSingleFailed(false);
    readRecord<T>(path, openId, abort.signal)
      .then((record) => setSingle({ id: openId, record }))
      .catch(() => {
        if (!abort.signal.aborted) setSingleFailed(true);
      });
    return () => abort.abort();
  }, [absent, attempt, openId, path]);
  // A record that leaves the list while it is open stays on the screen.
  useEffect(() => {
    if (listed) setSingle({ id: listed.id, record: listed });
  }, [listed]);

  /** On a phone opening a record is a step that Back undoes. */
  const stepped = useRef(false);
  function open(id: string | null) {
    const url = new URL(location.href);
    if (id) url.searchParams.set('id', id);
    else url.searchParams.delete('id');
    if (id && !openId && narrow()) {
      stepped.current = true;
      history.pushState(null, '', url);
    } else history.replaceState(null, '', url);
  }
  function back() {
    if (stepped.current) history.back();
    else open(null);
    stepped.current = false;
  }

  /** Nothing is chosen in the address, so a wide screen shows the first record. */
  const record = openId ? (listed ?? known?.record ?? null) : (list.items?.[0] ?? null);
  return {
    path,
    text,
    setText,
    search,
    list,
    openId,
    record,
    /** The address leads to a record that is gone. */
    missing: !!known && !known.record && !listed,
    singleFailed: absent && singleFailed,
    retrySingle: () => setAttempt((previous) => previous + 1),
    open,
    back,
    top: place.top,
    keepTop: (top: number) => keepPlace(key, { top }),
    put: (next: T) => {
      list.put(next);
      setSingle((previous) => (previous?.id === next.id ? { id: next.id, record: next } : previous));
    },
    /** Reads everything again after somebody else changed it. */
    refresh: () => {
      setSingle(null);
      list.reload();
    },
    /**
     * Takes a record out and returns where it stood. Its neighbour opens: always on a wide screen, and on a phone
     * only for the next decision.
     */
    leave: (id: string, follow: 'record' | 'list'): number => {
      const all = rows.current ?? [];
      const index = all.findIndex((item) => item.id === id);
      const next = index < 0 ? undefined : (all[index + 1] ?? all[index - 1]);
      list.drop(id);
      const current = new URLSearchParams(location.search).get('id') ?? all[0]?.id;
      // The person may be reading another record by now.
      if (current === id) open(next && (follow === 'record' || !narrow()) ? next.id : null);
      return Math.max(index, 0);
    },
    reopen: (item: T, index: number) => {
      list.restore(item, index);
      open(item.id);
    },
  };
}

export type DeskState<T extends { id: string }> = ReturnType<typeof useDesk<T>>;
