/** The phone of a person and the consent of each yard to show it. Every change of them goes through here. */
import type { Prisma } from '../../generated/prisma/client.ts';
import { invalid } from '../envelope.ts';
import { notFound } from '../errors.ts';

type Tx = Prisma.TransactionClient;

/**
 * Without a number nothing is left to show, so a later one is not shown by an old consent of any yard. `told` is true for
 * a form that says who sees the number. A page opened before that change does not, and its person still gets the notice.
 */
export async function storePhone(tx: Tx, userId: string, phone: string | null, told: boolean): Promise<void> {
  await tx.user.update({ where: { id: userId }, data: { phone, ...(told && { phoneTold: true }) } });
  if (!phone) await tx.membership.updateMany({ where: { userId }, data: { sharePhone: false } });
}

/** A consent sent before the number was removed must not outlive it, so it waits for that change and is refused. */
export async function storeConsent(tx: Tx, userId: string, yardId: string, share: boolean): Promise<void> {
  await tx.$queryRaw`SELECT 1 FROM users WHERE id = ${userId}::uuid FOR NO KEY UPDATE`;
  const where = { yardId_userId: { yardId, userId } };
  const member = await tx.membership.findUnique({ where, select: { user: { select: { phone: true } } } });
  if (!member) throw notFound();
  if (share && !member.user.phone) throw invalid('There is no phone number to show');
  await tx.membership.update({ where, data: { sharePhone: share } });
}
