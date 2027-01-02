import { useCallback, useEffect, useState } from 'react';
import { toSignIn } from '../editor/access-client';

/** Reads one address of the API. The last answer stays on the screen while it is read again. */
export function useLoad<T>(path: string) {
  const [data, setData] = useState<T | null>(null);
  const [failure, setFailure] = useState<'closed' | 'failed' | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const abort = new AbortController();
    setFailure(null);
    fetch('/api/' + path, { cache: 'no-store', signal: abort.signal })
      .then(async (response) => {
        if (response.status === 401) return toSignIn();
        if (response.status === 403 || response.status === 404) return setFailure('closed');
        if (!response.ok) throw Error('internal');
        const next = (await response.json()) as T;
        if (!abort.signal.aborted) setData(next);
      })
      .catch(() => {
        if (!abort.signal.aborted) setFailure('failed');
      });
    return () => abort.abort();
  }, [path, version]);

  const reload = useCallback(() => setVersion((previous) => previous + 1), []);
  return { data, failure, reload };
}
