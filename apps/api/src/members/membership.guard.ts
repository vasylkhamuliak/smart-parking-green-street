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

export type YardRequest = AuthenticatedRequest & {
  yardRole: YardRole;
  /** An application administrator who is not a member and only reads. */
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
    if (!member) {
      // An application administrator reads any yard as its administrator does, and changes nothing.
      if (!request.account.appAdmin || request.method !== 'GET') throw notFound();
      if (!(await this.database.client.yard.count({ where: { id: yardId } }))) throw notFound();
    } else if (this.reflector.get<boolean>(ADMIN_REQUIRED, context.getHandler()) && member.role !== 'ADMIN') {
      throw forbidden();
    }
    request.yardRole = member?.role ?? 'ADMIN';
    request.viewer = !member;
    return true;
  }
}
