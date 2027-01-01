import type { Account } from '@spgs/shared';

/** The account fields that may leave the server. */
export const accountColumns = { id: true, username: true, name: true, isAdmin: true } as const;

export const toAccount = (user: { id: string; username: string; name: string | null; isAdmin: boolean }): Account => ({
  id: user.id,
  username: user.username,
  name: user.name ?? user.username,
  appAdmin: user.isAdmin,
});
