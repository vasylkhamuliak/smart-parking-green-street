import type { Account } from '@spgs/shared';
import type { YardAccess } from '../../generated/prisma/client.ts';

/** The account fields that may leave the server. */
export const accountColumns = { id: true, username: true, name: true, yardAccess: true, isAdmin: true } as const;

export const toAccount = (user: {
  id: string;
  username: string;
  name: string | null;
  yardAccess: YardAccess;
  isAdmin: boolean;
}): Account => ({
  id: user.id,
  username: user.username,
  name: user.name ?? user.username,
  yardAccess: user.yardAccess,
  appAdmin: user.isAdmin,
});
