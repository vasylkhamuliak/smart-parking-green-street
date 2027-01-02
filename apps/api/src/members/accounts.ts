import type { Account, Person } from '@spgs/shared';
import { Prisma } from '../../generated/prisma/client.ts';
import { RequestError } from '../errors.ts';

/** The account fields that may leave the server. */
export const accountColumns = { id: true, username: true, name: true, isAdmin: true, phoneNotice: true } as const;

export const toAccount = (user: Prisma.UserGetPayload<{ select: typeof accountColumns }>): Account => ({
  id: user.id,
  username: user.username,
  name: user.name ?? user.username,
  appAdmin: user.isAdmin,
  ...(user.phoneNotice && { phoneNotice: true }),
});

/** What the administrators of a yard see of a person. */
export const personColumns = { id: true, username: true, name: true } as const;

export const toPerson = (user: { id: string; username: string; name: string | null }): Person => ({
  id: user.id,
  username: user.username,
  name: user.name ?? user.username,
});

/** The answer to a sign-in name or an email that another account has. Any other error stays as it is. */
export const accountConflict = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002'
    ? new RequestError(409, 'account_conflict', 'Account already exists')
    : error;
