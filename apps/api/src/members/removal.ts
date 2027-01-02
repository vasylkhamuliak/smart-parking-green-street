/** Taking a person out of one yard or out of the application. Both end the marks of the cars that go. */
import type { Prisma } from '../../generated/prisma/client.ts';
import { notFound } from '../errors.ts';
import { forbidden } from '../sessions/sessions.ts';

type Tx = Prisma.TransactionClient;

/** Marks stay in the history without the car, as it names its owner. The yards are locked by the caller. */
async function removeCars(tx: Tx, owned: Prisma.CarWhereInput) {
  const cars = await tx.car.findMany({ where: owned, select: { yardId: true, id: true } });
  if (!cars.length) return;
  // The id of a car is unique only within its yard.
  const theirs = cars.map((car) => ({ yardId: car.yardId, carId: car.id }));
  await tx.parkingSession.updateMany({ where: { OR: theirs, endedAt: null }, data: { endedAt: new Date() } });
  await tx.parkingSession.updateMany({ where: { OR: theirs }, data: { carId: null } });
  await tx.car.deleteMany({ where: owned });
}

/**
 * Removes the account with its cars and ends its marks. The database takes the name of the reporter off everything else.
 * `check` sees the account as it is under the lock, and throws to keep it.
 */
export async function removeAccount(
  tx: Tx,
  id: string,
  check?: (user: { passwordHash: string }) => void,
): Promise<void> {
  // The lock of a change of marks, for the yards where this account has cars or marks.
  await tx.$queryRaw`
    SELECT id FROM yards WHERE id IN (
      SELECT yard_id FROM cars WHERE owner_id = ${id}::uuid
      UNION SELECT yard_id FROM parking_sessions WHERE reported_by_id = ${id}::uuid AND ended_at IS NULL
    ) ORDER BY id FOR UPDATE`;
  // Yards before the account, as parking locks them. Then no car can be added and no role granted.
  await tx.$queryRaw`SELECT 1 FROM users WHERE id = ${id}::uuid FOR UPDATE`;
  const user = await tx.user.findUnique({ where: { id }, select: { isAdmin: true, passwordHash: true } });
  if (!user) throw notFound();
  if (user.isAdmin) throw forbidden();
  check?.(user);
  await removeCars(tx, { ownerId: id });
  await endMarks(tx, { reportedById: id });
  await tx.user.delete({ where: { id } });
}

/** Marks without a car end as well: nobody is left to confirm them. */
async function endMarks(tx: Tx, reported: { reportedById: string; yardId?: string }) {
  await tx.parkingSession.updateMany({ where: { ...reported, endedAt: null }, data: { endedAt: new Date() } });
}

/** Takes a member out of a yard with the cars there. The answered request goes too, so the person can ask again. */
export async function removeMember(tx: Tx, yardId: string, userId: string, role?: 'RESIDENT'): Promise<void> {
  await tx.$queryRaw`SELECT id FROM yards WHERE id = ${yardId}::uuid FOR UPDATE`;
  const { count } = await tx.membership.deleteMany({ where: { yardId, userId, ...(role && { role }) } });
  if (!count) throw notFound();
  await removeCars(tx, { yardId, ownerId: userId });
  await endMarks(tx, { yardId, reportedById: userId });
  await tx.joinRequest.deleteMany({ where: { yardId, userId } });
}
