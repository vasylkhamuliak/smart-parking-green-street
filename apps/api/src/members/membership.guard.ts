import type { YardRole } from '@spgs/shared';
import { Injectable, SetMetadata } from '@nestjs/common';
import type { CanActivate, ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Database } from '../database.ts';
import { readId } from '../envelope.ts';
import { notFound } from '../errors.ts';
import { forbidden } from '../sessions/sessions.ts';
import type { AuthenticatedRequest } from '../sessions/sessions.ts';

const ADMIN_REQUIRED = Symbol('yard admin required');
export const YardAdmin = () => SetMetadata(ADMIN_REQUIRED, true);

const APP_ADMIN_WRITES = Symbol('application administrator may write');
/** A route that an application administrator may also use in a yard of others. The service decides who else. */
export const AppAdminWrites = () => SetMetadata(APP_ADMIN_WRITES, true);

export type YardRequest = AuthenticatedRequest & {
  yardRole: YardRole;
  /** An application administrator who is not a member. */
  viewer: boolean;
};

@Injectable()
export class MembershipGuard implements CanActivate {
  constructor(
    private readonly database: Database,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context
      .switchToHttp()
      .getRequest<AuthenticatedRequest & { yardRole?: YardRole; viewer?: boolean }>();
    const raw = request.params.id;
    const yardId = readId(typeof raw === 'string' ? raw : '');
    const member = await this.database.client.membership.findUnique({
      where: { yardId_userId: { yardId, userId: request.account.id } },
      select: { role: true },
    });
    const { appAdmin } = request.account;
    const adminRoute = this.reflector.get<boolean>(ADMIN_REQUIRED, context.getHandler());
    // An application administrator has the rights of the yard administrator in every yard.
    if (!member) {
      // Without living there it reads, uses the routes of an administrator and what else is marked.
      const writes = adminRoute || this.reflector.get<boolean>(APP_ADMIN_WRITES, context.getHandler());
      if (!appAdmin || (request.method !== 'GET' && !writes)) throw notFound();
      if (!(await this.database.client.yard.count({ where: { id: yardId } }))) throw notFound();
    } else if (adminRoute && member.role !== 'ADMIN' && !appAdmin) {
      throw forbidden();
    }
    request.yardRole = appAdmin ? 'ADMIN' : member!.role;
    request.viewer = !member;
    return true;
  }
}
