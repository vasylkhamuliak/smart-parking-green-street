import { Injectable } from '@nestjs/common';
import type { Request, Response } from 'express';
import type { Account, ActiveInvitation, ActiveInvitations, InvitationLink, YardMembers } from '@spgs/shared';
import { Database } from '../database.ts';
import { exactBody, invalid } from '../envelope.ts';
import { notFound, RequestError } from '../errors.ts';
import { digest, newToken, Sessions, unauthorized, validToken } from '../sessions/sessions.ts';
import { ownColumns, accountConflict, personColumns, toOwnAccount, toPerson } from './accounts.ts';
import { hashPassword, readCredentials, readRegistration, verifyPassword } from './credentials.ts';
import { removeMember } from './removal.ts';

const identityOf = ({ username, name, email }: ReturnType<typeof readRegistration>) => ({ username, name, email });

const INVITATION_MS = 24 * 60 * 60 * 1000;
const INVITATION_PAGE = 100;
const INVITATION_ID = /^[0-9a-f]{64}$/;
const activeIn = (yardId: string) => ({ yardId, usedAt: null, expiresAt: { gt: new Date() } });
const toInvitation = ({ digest, expiresAt }: { digest: string; expiresAt: Date }): ActiveInvitation => ({
  id: digest,
  createdAt: new Date(expiresAt.getTime() - INVITATION_MS).toISOString(),
  expiresAt: expiresAt.toISOString(),
});

const invalidInvitation = () => new RequestError(404, 'invalid_invitation', 'Invalid or expired invitation');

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
    const token = await this.database.client.$transaction(async (tx) => {
      // A password that changed while this one was checked ends the sign-in, like the sessions of the old one.
      const current = await tx.$queryRaw<unknown[]>`
        SELECT 1 FROM users WHERE id = ${account.id}::uuid AND password_hash = ${account.passwordHash} FOR SHARE`;
      if (!current.length) throw unauthorized();
      return this.sessions.rotate(tx, request, account.id);
    });
    this.sessions.setCookie(response, token);
    return toOwnAccount(account);
  }

  async register(body: unknown, request: Request, response: Response): Promise<Account> {
    const { password, ...identity } = readRegistration(body);
    if (await this.sessions.account(request, response)) throw invalid('Already signed in');
    const passwordHash = await hashPassword(password);
    try {
      const { account, token } = await this.database.client.$transaction(async (tx) => {
        const account = await tx.user.create({
          data: { ...identity, passwordHash },
          select: ownColumns,
        });
        return { account, token: await this.sessions.rotate(tx, request, account.id) };
      });
      this.sessions.setCookie(response, token);
      return toOwnAccount(account);
    } catch (error) {
      throw accountConflict(error);
    }
  }

  async signOut(body: unknown, request: Request, response: Response): Promise<void> {
    exactBody(body, []);
    await this.sessions.revoke(this.database.client, request);
    this.sessions.clearCookie(response);
  }

  /** Administrators first, then by name. The numbers are for an administrator who has to reach the owner of a car. */
  async list(yardId: string): Promise<YardMembers> {
    const rows = await this.database.client.membership.findMany({
      where: { yardId },
      select: { role: true, user: { select: { ...personColumns, phone: true, phoneTold: true } } },
      orderBy: [{ role: 'asc' }, { user: { name: 'asc' } }, { userId: 'asc' }],
    });
    // A number saved under another promise waits until its owner has read the new one.
    const phoneOf = ({ phone, phoneTold }: { phone: string | null; phoneTold: boolean }) => (phoneTold ? phone : null);
    return { items: rows.map(({ role, user }) => ({ ...toPerson(user), role, phone: phoneOf(user) })) };
  }

  /** Takes a resident out of the yard. Another administrator is taken away by the application administrator. */
  async removeResident(yardId: string, userId: string): Promise<void> {
    await this.database.client.$transaction((tx) => removeMember(tx, yardId, userId, 'RESIDENT'));
  }

  async invite(yardId: string, body: unknown): Promise<InvitationLink> {
    exactBody(body, []);
    if (!(await this.database.client.yard.count({ where: { id: yardId, review: 'APPROVED' } }))) {
      throw new RequestError(409, 'yard_pending', 'The yard is not approved');
    }
    const token = newToken();
    const row = { digest: digest(token), yardId, expiresAt: new Date(Date.now() + INVITATION_MS) };
    await this.database.client.invitation.create({ data: row });
    return { ...toInvitation(row), token };
  }

  /** The links that still work, newest first. */
  async invitations(yardId: string): Promise<ActiveInvitations> {
    const where = activeIn(yardId);
    const rows = await this.database.client.invitation.findMany({
      where,
      orderBy: [{ expiresAt: 'desc' }, { digest: 'asc' }],
      take: INVITATION_PAGE,
    });
    // Counted only when there may be more, so a link used in between cannot make the number and the list disagree.
    const more = rows.length === INVITATION_PAGE ? await this.database.client.invitation.count({ where }) : 0;
    const total = Math.max(rows.length, more);
    return { total, items: rows.map(toInvitation) };
  }

  /** One statement, so a person who joins at the same moment either has the link or does not. */
  async revokeInvitation(yardId: string, id: string): Promise<void> {
    if (!INVITATION_ID.test(id)) throw invalid('Invalid invitation id');
    const { count } = await this.database.client.invitation.deleteMany({ where: { digest: id, ...activeIn(yardId) } });
    if (!count) throw notFound();
  }

  async join(body: unknown, request: Request, response: Response): Promise<{ yardId: string }> {
    const { token, account: registration } = exactBody(body, ['token', 'account']);
    if (!validToken(token)) throw invalid('Invalid invitation token');
    const key = digest(token);
    const available = await this.database.client.invitation.findUnique({
      where: { digest: key, usedAt: null, expiresAt: { gt: new Date() }, yard: { review: 'APPROVED' } },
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
        // The yard first: a deletion of it then waits, or has already taken the invitation.
        await tx.$queryRaw`SELECT 1 FROM yards WHERE id = ${available.yardId}::uuid FOR KEY SHARE`;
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
        // The invitation answers a request to join that still waits.
        await tx.joinRequest.updateMany({
          where: { yardId, userId, state: 'PENDING' },
          data: { state: 'APPROVED', decidedAt: now },
        });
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
