import type { StoredYard, YardPage } from '@spgs/shared';
import { browserMemory, lastYard } from '../parking/memory';

async function read<T>(path: string): Promise<T | null> {
  const response = await fetch('/api/yards' + path, { cache: 'no-store' });
  return response.ok ? response.json() : null;
}

/**
 * The yard to open for an account: the one visited last on this device while it is still open to them,
 * else the one saved last. null without any yard.
 */
export async function openingYard(accountId: string): Promise<string | null> {
  const visited = lastYard(browserMemory, accountId);
  if (visited && (await read<StoredYard>('/' + encodeURIComponent(visited)))) return visited;
  return (await read<YardPage>('?recent=1'))?.items[0]?.id ?? null;
}
