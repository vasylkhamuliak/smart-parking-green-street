import { Injectable } from '@nestjs/common';
import type { Request, Response } from 'express';
import type { Account, InvitationLink } from '@spgs/shared';
import { Prisma } from '../../generated/prisma/client.ts';
import { Database } from '../database.ts';
import { exactBody, invalid } from '../envelope.ts';
import { RequestError } from '../errors.ts';
import { digest, newToken, Sessions, unauthorized, validToken } from '../sessions/sessions.ts';
import { accountColumns, toAccount } from './accounts.ts';
import { hashPassword, readCredentials, readRegistration, verifyPassword } from './credentials.ts';

const identityOf = ({ username, name, email }: ReturnType<typeof readRegistration>) => ({ username, name, email });

/** Bounds what open registration can put into the queue. */
const PENDING_LIMIT = 100;
const invalidInvitation = () => new RequestError(404, 'invalid_invitation', 'Invalid or expired invitation');

const accountConflict = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002'
    ? new RequestError(409, 'account_conflict', 'Account already exists')
    : error;

@Injectable()
export class Members {
  constructor(
    private readonly database: Database,
    private readonly sessions: Sessions,
  ) {}

  async signIn(body: unknown, request: Request, response: Response): Promise<Account> {
    const { username, password } = readCredentials(body);
    const account = await this.database.client.user.findUnique({ where: { username } });
    const valid = await verifyPassword(password, account?.passwordHash);
    if (!account || !valid) throw unauthorized();
    const token = await this.database.client.$transaction((tx) => this.sessions.rotate(tx, request, account.id));
    this.sessions.setCookie(response, token);
    return toAccount(account);
  }

  async register(body: unknown, request: Request, response: Response): Promise<Account> {
    const { password, ...identity } = readRegistration(body);
    if (await this.sessions.account(request, response)) throw invalid('Already signed in');
    await this.roomInQueue(this.database.client);
    const passwordHash = await hashPassword(password);
    try {
      const { account, token } = await this.database.client.$transaction(async (tx) => {
        const account = await tx.user.create({
          data: { ...identity, passwordHash, yardAccess: 'PENDING', accessRequestedAt: new Date() },
          select: accountColumns,
        });
        return { account, token: await this.sessions.rotate(tx, request, account.id) };
      });
      this.sessions.setCookie(response, token);
      return toAccount(account);
    } catch (error) {
      throw accountConflict(error);
    }
  }

  /** Changes only an account that never asked. Any other keeps its state. */
  async requestAccess(userId: string, body: unknown): Promise<Account> {
    exactBody(body, []);
    const where = { id: userId, yardAccess: 'NONE' as const };
    if (await this.database.client.user.count({ where })) {
      await this.roomInQueue(this.database.client);
      await this.database.client.user.updateMany({
        where,
        data: { yardAccess: 'PENDING', accessRequestedAt: new Date() },
      });
    }
    const account = await this.database.client.user.findUniqueOrThrow({
      where: { id: userId },
      select: accountColumns,
    });
    return toAccount(account);
  }

  private async roomInQueue(client: Prisma.TransactionClient): Promise<void> {
    if ((await client.user.count({ where: { yardAccess: 'PENDING' } })) >= PENDING_LIMIT) {
      throw new RequestError(429, 'rate_limited', 'Too many requests are waiting');
    }
  }

  async signOut(body: unknown, request: Request, response: Response): Promise<void> {
    exactBody(body, []);
    await this.sessions.revoke(this.database.client, request);
    this.sessions.clearCookie(response);
  }

  async invite(yardId: string, body: unknown): Promise<InvitationLink> {
    exactBody(body, []);
    const token = newToken();
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    await this.database.client.invitation.create({ data: { digest: digest(token), yardId, expiresAt } });
    return { token, expiresAt: expiresAt.toISOString() };
  }

  async join(body: unknown, request: Request, response: Response): Promise<{ yardId: string }> {
    const { token, account: registration } = exactBody(body, ['token', 'account']);
    if (!validToken(token)) throw invalid('Invalid invitation token');
    const key = digest(token);
    const available = await this.database.client.invitation.findUnique({
      where: { digest: key, usedAt: null, expiresAt: { gt: new Date() } },
      select: { yardId: true },
    });
    if (!available) throw invalidInvitation();

    const signedIn = await this.sessions.account(request, response);
    const signup = registration === null ? undefined : readRegistration(registration);
    if (signedIn && signup) throw invalid('Already signed in');
    if (!signedIn && !signup) throw unauthorized();
    const passwordHash = signup ? await hashPassword(signup.password) : undefined;

    try {
      const { session, yardId } = await this.database.client.$transaction(async (tx) => {
        const now = new Date();
        const claim = await tx.invitation.updateMany({
          where: { digest: key, usedAt: null, expiresAt: { gt: now } },
          data: { usedAt: now },
        });
        if (!claim.count) throw invalidInvitation();
        const { yardId } = available;
        const userId =
          signedIn?.id ??
          (
            await tx.user.create({
              data: { ...identityOf(signup!), passwordHash: passwordHash! },
              select: { id: true },
            })
          ).id;
        await tx.membership.createMany({ data: [{ yardId, userId, role: 'RESIDENT' }], skipDuplicates: true });
        const session = await this.sessions.rotate(tx, request, userId);
        return { session, yardId };
      });
      this.sessions.setCookie(response, session);
      return { yardId };
    } catch (error) {
      throw accountConflict(error);
    }
  }
}
