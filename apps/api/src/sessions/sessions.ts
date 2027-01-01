import { createHash, randomBytes } from 'node:crypto';
import { Injectable, Module } from '@nestjs/common';
import type { CanActivate, ExecutionContext } from '@nestjs/common';
import type { Request, Response } from 'express';
import type { Account } from '@spgs/shared';
import type { Prisma } from '../../generated/prisma/client.ts';
import { Database, DatabaseModule } from '../database.ts';
import { RequestError } from '../errors.ts';
import { accountColumns, toAccount } from '../members/accounts.ts';

const dayMs = 24 * 60 * 60 * 1000;
/** A renewal gives a session this long. It comes at most once a day, so the last use counts up to a day less. */
const sessionMs = 60 * dayMs;
const secure = process.env.SPGS_ORIGIN?.startsWith('https://') ?? false;
// Browsers share cookies between ports, so each local worktree stack adds its own suffix.
const cookie = secure ? '__Host-spgs_session' : 'spgs_session' + (process.env.SPGS_COOKIE_SUFFIX ?? '');
const options = { httpOnly: true, secure, sameSite: 'strict' as const, path: '/' };
export const validToken = (value: unknown): value is string => typeof value === 'string' && /^[\w-]{43}$/.test(value);
export const digest = (token: string): string => createHash('sha256').update(token).digest('hex');
export const newToken = (): string => randomBytes(32).toString('base64url');
const sessionToken = (request: Request): string | undefined => {
  const value = request.headers.cookie
    ?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(cookie + '='));
  const token = value?.slice(cookie.length + 1);
  return validToken(token) ? token : undefined;
};

export const unauthorized = () => new RequestError(401, 'unauthorized', 'Sign-in required');
export const forbidden = () => new RequestError(403, 'forbidden', 'Forbidden');
export type AuthenticatedRequest = Request & { account: Account };

@Injectable()
export class Sessions {
  constructor(private readonly database: Database) {}

  /** Reads who is signed in, and keeps a session in use alive. */
  async account(request: Request, response: Response): Promise<Account | undefined> {
    const token = sessionToken(request);
    if (!token) return undefined;
    const session = await this.database.client.loginSession.findUnique({
      where: { digest: digest(token), expiresAt: { gt: new Date() } },
      select: { expiresAt: true, user: { select: accountColumns } },
    });
    if (!session) return undefined;
    if (session.expiresAt.getTime() < Date.now() + sessionMs - dayMs) await this.renew(token, response);
    return toAccount(session.user);
  }

  /**
   * At most once a day. The update carries its own conditions, so an expired or revoked session stays so, and of
   * parallel requests only one renews.
   */
  private async renew(token: string, response: Response): Promise<void> {
    const now = Date.now();
    const { count } = await this.database.client.loginSession.updateMany({
      where: { digest: digest(token), expiresAt: { gt: new Date(now), lt: new Date(now + sessionMs - dayMs) } },
      data: { expiresAt: new Date(now + sessionMs) },
    });
    if (count) this.setCookie(response, token);
  }

  async rotate(tx: Prisma.TransactionClient, request: Request, userId: string): Promise<string> {
    await this.revoke(tx, request);
    const token = newToken();
    await tx.loginSession.create({
      data: { digest: digest(token), userId, expiresAt: new Date(Date.now() + sessionMs) },
    });
    return token;
  }

  async revoke(tx: Prisma.TransactionClient, request: Request): Promise<void> {
    const token = sessionToken(request);
    if (token) await tx.loginSession.deleteMany({ where: { digest: digest(token) } });
  }

  setCookie(response: Response, token: string): void {
    response.cookie(cookie, token, { ...options, maxAge: sessionMs });
  }

  clearCookie(response: Response): void {
    response.clearCookie(cookie, options);
  }
}

@Injectable()
export class SessionGuard implements CanActivate {
  constructor(private readonly sessions: Sessions) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request & { account?: Account }>();
    const account = await this.sessions.account(request, context.switchToHttp().getResponse<Response>());
    if (!account) throw unauthorized();
    request.account = account;
    return true;
  }
}

/** Runs after SessionGuard. */
@Injectable()
export class AppAdminGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    if (!context.switchToHttp().getRequest<AuthenticatedRequest>().account.appAdmin) throw forbidden();
    return true;
  }
}

/** Runs after SessionGuard. */
@Injectable()
export class ApprovedGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    if (context.switchToHttp().getRequest<AuthenticatedRequest>().account.yardAccess !== 'APPROVED') {
      throw new RequestError(403, 'approval_required', 'Creating yards needs approval');
    }
    return true;
  }
}

@Module({
  imports: [DatabaseModule],
  providers: [Sessions, SessionGuard, AppAdminGuard, ApprovedGuard],
  exports: [Sessions, SessionGuard, AppAdminGuard, ApprovedGuard],
})
export class SessionsModule {}
