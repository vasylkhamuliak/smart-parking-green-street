import { useState } from 'react';
import { failure, post } from '../editor/access-client';

/** One change at a time, with the reason when it is refused. Returns the answer, or null after a refusal. */
export function useSend() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ReturnType<typeof failure> | null>(null);

  async function send(path: string, body: object, method = 'POST'): Promise<Response | null> {
    setBusy(true);
    setError(null);
    try {
      return await post(path, body, method);
    } catch (reason) {
      setError(failure(reason));
      return null;
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, send, clear: () => setError(null) };
}
