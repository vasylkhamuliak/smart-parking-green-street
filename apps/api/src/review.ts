/** The review of a new yard, and where the yard is. */
import type { Place } from '@spgs/shared';
import type { Prisma } from '../generated/prisma/client.ts';
import { RequestError } from './errors.ts';

/** Waiting yards of one account, and of everyone, so open registration cannot flood the queue. */
const OWN_LIMIT = 3;
const QUEUE_LIMIT = 100;

export const placeColumns = { address: true, latitude: true, longitude: true } as const;

export const toPlace = (row: { address: string | null; latitude: number | null; longitude: number | null }): Place => ({
  address: row.address,
  point: row.latitude === null || row.longitude === null ? null : { lat: row.latitude, lng: row.longitude },
});

export const fromPlace = ({ address, point }: Place) => ({
  address,
  latitude: point?.lat ?? null,
  longitude: point?.lng ?? null,
});

/** Call after a yard of the account started to wait, in the same transaction. Throwing rolls it back. */
export async function limitWaiting(tx: Prisma.TransactionClient, creatorId: string): Promise<void> {
  // Concurrent requests of one account count one after another. This lock allows the foreign key of a new yard.
  await tx.$executeRaw`SELECT 1 FROM users WHERE id = ${creatorId}::uuid FOR NO KEY UPDATE`;
  if ((await tx.yard.count({ where: { creatorId, review: 'PENDING' } })) > OWN_LIMIT) {
    throw new RequestError(409, 'yard_limit', 'Three yards of this account are already waiting');
  }
  if ((await tx.yard.count({ where: { review: 'PENDING' } })) > QUEUE_LIMIT) {
    throw new RequestError(429, 'rate_limited', 'Too many yards are waiting');
  }
}
