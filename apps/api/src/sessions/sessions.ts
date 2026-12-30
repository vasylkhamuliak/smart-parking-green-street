import { createHash, randomBytes } from 'node:crypto';
import { Injectable, Module } from '@nestjs/common';
import type { CanActivate, ExecutionContext } from '@nestjs/common';
import type { Request, Response } from 'express';
import type { Account } from '@spgs/shared';
import type { Prisma } from '../../generated/prisma/client.ts';
import { Database, DatabaseModule } from '../database.ts';
import { RequestError } from '../errors.ts';
import { accountColumns, toAccount } from '../members/accounts.ts';

const sessionMs = 7 * 24 * 60 * 60 * 1000;
const secure = process.env.SPGS_ORIGIN?.startsWith('https://') ?? false;
const cookie = secure ? '__Host-spgs_session' : 'spgs_session';
const options = { httpOnly: true, secure, sameSite: 'strict' as const, path: '/' };
export const validToken = (value: unknown): value is string => typeof value === 'string' && /^[\w-]{43}$/.test(value);
export const digest = (token: string): string => createHash('sha256').update(token).digest('hex');
export const newToken = (): string => randomBytes(32).toString('base64url');
const sessionDigest = (request: Request): string | undefined => {
  const value = request.headers.cookie
    ?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(cookie + '='));
  const token = value?.slice(cookie.length + 1);
  return validToken(token) ? digest(token) : undefined;
};

export const unauthorized = () => new RequestError(401, 'unauthorized', 'Sign-in required');
export const forbidden = () => new RequestError(403, 'forbidden', 'Forbidden');
export type AuthenticatedRequest = Request & { account: Account };

@Injectable()
export class Sessions {
  constructor(private readonly database: Database) {}

  async account(request: Request): Promise<Account | undefined> {
    const key = sessionDigest(request);
    if (!key) return undefined;
    const session = await this.database.client.loginSession.findUnique({
      where: { digest: key, expiresAt: { gt: new Date() } },
      select: { user: { select: accountColumns } },
    });
    return session ? toAccount(session.user) : undefined;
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
    const key = sessionDigest(request);
    if (key) await tx.loginSession.deleteMany({ where: { digest: key } });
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
    const account = await this.sessions.account(request);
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
