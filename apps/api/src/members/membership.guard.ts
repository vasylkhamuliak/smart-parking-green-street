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

export type YardRequest = AuthenticatedRequest & { yardRole: YardRole };

@Injectable()
export class MembershipGuard implements CanActivate {
  constructor(
    private readonly database: Database,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest & { yardRole?: YardRole }>();
    const raw = request.params.id;
    const yardId = readId(typeof raw === 'string' ? raw : '');
    const member = await this.database.client.membership.findUnique({
      where: { yardId_userId: { yardId, userId: request.account.id } },
      select: { role: true },
    });
    if (!member) throw notFound();
    if (this.reflector.get<boolean>(ADMIN_REQUIRED, context.getHandler()) && member.role !== 'ADMIN') throw forbidden();
    request.yardRole = member.role;
    return true;
  }
}
