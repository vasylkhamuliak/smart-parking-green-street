import { useCallback, useEffect, useRef, useState } from 'react';
import type { ApiError, ParkingState, StoredYard, YardSceneState } from '@spgs/shared';
import type { YardScene } from '@spgs/yard';
import { toSignIn } from '../editor/access-client';
import { browserMemory, type Memory } from './memory';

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

export const parkingError = (error: unknown): ParkingError =>
  known.find((code) => error instanceof Error && error.message === code) ?? 'internal';

/** Where the parking screen reads and changes a yard: the server, or the memory of the demo. */
export interface ParkingSource {
  memory: Memory;
  yard: () => Promise<StoredYard>;
  state: () => Promise<ParkingState>;
  /** null for the plain look. */
  scene: () => Promise<YardScene | null>;
  /** One change, by the path below the yard. A refusal is thrown with its code as the message. */
  change: (path: string, body: object, method: string) => Promise<ParkingState>;
}

export function apiSource(yardId: string): ParkingSource {
  const id = encodeURIComponent(yardId);
  return {
    memory: browserMemory,
    yard: () => request<StoredYard>(id),
    state: () => request<ParkingState>(id + '/parking'),
    scene: () =>
      request<YardSceneState>(id + '/scene').then(
        (state) => state.scene ?? null,
        () => null,
      ),
    change: (path, body, method) =>
      request<ParkingState>(id + '/' + path, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }),
  };
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch('/api/yards/' + path, { cache: 'no-store', ...init });
  if (response.status === 401) toSignIn();
  if (!response.ok) {
    const error: ApiError | null = await response.json().catch(() => null);
    throw Error(error?.error.code ?? 'internal');
  }
  return response.json();
}

export function useParking(source: ParkingSource) {
  const [yard, setYard] = useState<StoredYard | null>(null);
  const [scene, setScene] = useState<YardScene | null>(null);
  const [state, setState] = useState<ParkingState | null>(null);
  const [failure, setFailure] = useState<'notFound' | 'offline' | null>(null);
  const [busy, setBusy] = useState(false);
  const revision = useRef(0);
  /** Answers can return out of order; an older one must not replace a newer one. */
  const latest = useRef('');

  useEffect(() => {
    // Another source, such as the demo in another language, has its own plan to load.
    revision.current = 0;
    latest.current = '';
    let current = true;
    void source.scene().then((next) => current && setScene(next));
    return () => {
      current = false;
    };
  }, [source]);

  const accept = useCallback(
    async (next: ParkingState) => {
      if (next.now < latest.current) return;
      latest.current = next.now;
      if (next.layoutRevision !== revision.current) {
        const record = await source.yard();
        revision.current = record.revision;
        setYard(record);
      }
      setState(next);
      setFailure(null);
    },
    [source],
  );
  /** Reads the state again and returns it, or null when that fails. */
  const reload = useCallback(async () => {
    try {
      const next = await source.state();
      await accept(next);
      return next;
    } catch (error) {
      setFailure(error instanceof Error && error.message === 'not_found' ? 'notFound' : 'offline');
      return null;
    }
  }, [source, accept]);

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
      await accept(await source.change(path, body, method));
      return null;
    } catch (error) {
      void reload();
      return parkingError(error);
    } finally {
      setBusy(false);
    }
  }

  return { yard, scene, state, failure, busy, reload, change };
}
