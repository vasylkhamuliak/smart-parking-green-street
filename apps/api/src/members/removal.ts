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

/** Removes the account with its cars. The database takes the name of the reporter off everything else. */
export async function removeAccount(tx: Tx, id: string): Promise<void> {
  // The lock of a change of marks, for the yards where this account has cars.
  await tx.$queryRaw`
    SELECT id FROM yards WHERE id IN (SELECT yard_id FROM cars WHERE owner_id = ${id}::uuid) ORDER BY id FOR UPDATE`;
  // Yards before the account, as parking locks them. Then no car can be added and no role granted.
  await tx.$queryRaw`SELECT 1 FROM users WHERE id = ${id}::uuid FOR UPDATE`;
  const user = await tx.user.findUnique({ where: { id }, select: { isAdmin: true } });
  if (!user) throw notFound();
  if (user.isAdmin) throw forbidden();
  await removeCars(tx, { ownerId: id });
  await tx.user.delete({ where: { id } });
}

/** Takes a member out of a yard with the cars there. The answered request goes too, so the person can ask again. */
export async function removeMember(tx: Tx, yardId: string, userId: string, role?: 'RESIDENT'): Promise<void> {
  await tx.$queryRaw`SELECT id FROM yards WHERE id = ${yardId}::uuid FOR UPDATE`;
  const { count } = await tx.membership.deleteMany({ where: { yardId, userId, ...(role && { role }) } });
  if (!count) throw notFound();
  await removeCars(tx, { yardId, ownerId: userId });
  // Any other mark of this person ends as well: nobody is left to confirm it.
  await tx.parkingSession.updateMany({
    where: { yardId, reportedById: userId, endedAt: null },
    data: { endedAt: new Date() },
  });
  await tx.joinRequest.deleteMany({ where: { yardId, userId } });
}
