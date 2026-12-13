import { BadRequestException, createParamDecorator, ExecutionContext } from '@nestjs/common';
import { Actor, Role } from './job-state';

const ROLES: Role[] = ['CUSTOMER', 'PROVIDER', 'ADMIN'];

/**
 * PHASE 1 ONLY: the caller identifies itself with x-actor-id / x-actor-role headers so the
 * state machine can be exercised end to end. Phase 2 replaces this with JWT authentication;
 * it must never be deployed publicly in this form.
 */
export const CurrentActor = createParamDecorator((_: unknown, ctx: ExecutionContext): Actor => {
  const req = ctx.switchToHttp().getRequest();
  const id = req.header('x-actor-id');
  const role = String(req.header('x-actor-role') ?? '').toUpperCase() as Role;
  if (!id || !ROLES.includes(role)) throw new BadRequestException('x-actor-id and x-actor-role headers are required');
  return { id, role };
});
