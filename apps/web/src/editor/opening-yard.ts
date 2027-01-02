import type { OwnYard, OwnYards, StoredYard } from '@spgs/shared';
import { browserMemory, lastYard } from '../parking/memory';

async function read<T>(path: string): Promise<T | null> {
  const response = await fetch('/api/' + path, { cache: 'no-store' });
  return response.ok ? response.json() : null;
}

/** The yard visited last on this device, else the first one: where an own car stands, or the one saved last. */
export function mainYard(yards: OwnYard[], accountId: string): OwnYard | null {
  const visited = lastYard(browserMemory, accountId);
  return yards.find(({ id }) => id === visited) ?? yards[0] ?? null;
}

/** The yard to open for an account. null without any yard. */
export async function openingYard(accountId: string): Promise<string | null> {
  const visited = lastYard(browserMemory, accountId);
  // An application administrator also returns to a yard of others.
  if (visited && (await read<StoredYard>('yards/' + encodeURIComponent(visited)))) return visited;
  return (await read<OwnYards>('account/yards'))?.items[0]?.id ?? null;
}
