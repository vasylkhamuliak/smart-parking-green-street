import { useCallback, useEffect, useRef, useState } from 'react';
import type { ApiError, ParkingState, StoredYard } from '@spgs/shared';

/** How often an open map asks for news, until live events arrive. */
const REFRESH_MS = 60_000;

export type ParkingError =
  'space_taken' | 'does_not_fit' | 'limit_reached' | 'forbidden' | 'not_found' | 'invalid_request' | 'internal';

const known: ParkingError[] = [
  'space_taken',
  'does_not_fit',
  'limit_reached',
  'forbidden',
  'not_found',
  'invalid_request',
];

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch('/api/yards/' + path, { cache: 'no-store', ...init });
  if (response.status === 401) location.replace('/login');
  if (!response.ok) {
    const error: ApiError | null = await response.json().catch(() => null);
    throw Error(error?.error.code ?? 'internal');
  }
  return response.json();
}

export function useParking(yardId: string) {
  const id = encodeURIComponent(yardId);
  const [yard, setYard] = useState<StoredYard | null>(null);
  const [state, setState] = useState<ParkingState | null>(null);
  const [failure, setFailure] = useState<'notFound' | 'offline' | null>(null);
  const [busy, setBusy] = useState(false);
  const revision = useRef(0);
  /** Answers can return out of order; an older one must not replace a newer one. */
  const latest = useRef('');

  const accept = useCallback(
    async (next: ParkingState) => {
      if (next.now < latest.current) return;
      latest.current = next.now;
      if (next.layoutRevision !== revision.current) {
        const record = await request<StoredYard>(id);
        revision.current = record.revision;
        setYard(record);
      }
      setState(next);
      setFailure(null);
    },
    [id],
  );
  const reload = useCallback(async () => {
    try {
      await accept(await request<ParkingState>(id + '/parking'));
    } catch (error) {
      setFailure(error instanceof Error && error.message === 'not_found' ? 'notFound' : 'offline');
    }
  }, [id, accept]);

  useEffect(() => {
    void reload();
    const timer = setInterval(() => void reload(), REFRESH_MS);
    const focus = () => void reload();
    window.addEventListener('focus', focus);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', focus);
    };
  }, [reload]);

  /** Sends one change. Returns the reason when it is refused. */
  async function change(path: string, body: object, method = 'POST'): Promise<ParkingError | null> {
    setBusy(true);
    try {
      await accept(
        await request<ParkingState>(id + '/' + path, {
          method,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        }),
      );
      return null;
    } catch (error) {
      void reload();
      const code = error instanceof Error ? error.message : '';
      return known.find((item) => item === code) ?? 'internal';
    } finally {
      setBusy(false);
    }
  }

  return { yard, state, failure, busy, reload, change };
}
