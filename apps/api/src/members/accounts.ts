import type { Account } from '@spgs/shared';
import type { YardAccess } from '../../generated/prisma/client.ts';

/** The account fields that may leave the server. */
export const accountColumns = { id: true, username: true, yardAccess: true, isAdmin: true } as const;

export const toAccount = (user: {
  id: string;
  username: string;
  yardAccess: YardAccess;
  isAdmin: boolean;
}): Account => ({
  id: user.id,
  username: user.username,
  yardAccess: user.yardAccess,
  appAdmin: user.isAdmin,
});
