import { useState } from 'react';
import { adminFailure, type Failure } from './failure';

/**
 * Requests by the record they change, so a late answer or a failure stays with its own record.
 * `gone` runs when the record is not what the screen shows any more.
 */
export function useWork(gone: () => void) {
  const [running, setRunning] = useState<ReadonlySet<string>>(new Set());
  const [failures, setFailures] = useState<Readonly<Record<string, Failure>>>({});
  const without = (id: string) => (previous: Readonly<Record<string, Failure>>) =>
    Object.fromEntries(Object.entries(previous).filter(([key]) => key !== id));

  async function run(id: string, action: () => Promise<void>) {
    if (running.has(id)) return;
    setRunning((previous) => new Set(previous).add(id));
    setFailures(without(id));
    try {
      await action();
    } catch (error) {
      const failure = adminFailure(error);
      setFailures((previous) => ({ ...previous, [id]: failure }));
      if (failure === 'not_found') gone();
    }
    setRunning((previous) => new Set([...previous].filter((key) => key !== id)));
  }

  return {
    run,
    busy: (id: string) => running.has(id),
    failure: (id: string): Failure | null => failures[id] ?? null,
    clear: (id: string) => setFailures(without(id)),
  };
}
