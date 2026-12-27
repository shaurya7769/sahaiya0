import { ConflictException, ForbiddenException, Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { balance, recordCompletion, recordRefund } from '../ledger/ledger';
import { AuthUser } from '../common/auth-user';
import { Actor, availableActions, decideTransition, JobStatus, Role } from './job-state';

/**
 * A user's role *in this job* comes from their relationship to it, not from what they claim:
 * the job's customer acts as CUSTOMER, its provider as PROVIDER, anyone else only as ADMIN if they hold that role.
 */
export function roleInJob(user: AuthUser, job: { customerId: string; provider: { userId: string } }): Role | null {
  if (user.id === job.customerId) return 'CUSTOMER';
  if (user.id === job.provider.userId) return 'PROVIDER';
  if (user.roles.includes('ADMIN')) return 'ADMIN';
  return null;
}

export interface TransitionCommand {
  jobId: string;
  action: string;
  user: AuthUser;
  /** The job version the client last read. Stale versions are rejected. */
  expectedVersion: number;
  /** Retrying with the same key returns the original result instead of applying twice. */
  idempotencyKey: string;
  note?: string;
  /** Only for resolveDispute: amount to refund the customer, in paise. */
  refundMinor?: number;
}

@Injectable()
export class JobsService {
  constructor(private readonly prisma: PrismaService) {}

  async get(jobId: string, user: AuthUser) {
    const job = await this.prisma.job.findUnique({
      where: { id: jobId },
      include: {
        provider: { select: { id: true, userId: true, user: { select: { displayName: true } } } },
        customer: { select: { id: true, displayName: true } },
        acceptedQuote: true,
        request: { select: { description: true, category: true } },
        review: true,
        events: { orderBy: { createdAt: 'asc' } },
      },
    });
    const role = job && roleInJob(user, job);
    if (!job || !role) throw new NotFoundException('Job not found');
    return { ...job, myRole: role, availableActions: availableActions(job.status as JobStatus, role) };
  }

  myJobs(user: AuthUser) {
    return this.prisma.job.findMany({
      where: { OR: [{ customerId: user.id }, { provider: { userId: user.id } }] },
      include: {
        acceptedQuote: true,
        request: { select: { description: true, category: true } },
        provider: { select: { id: true, user: { select: { displayName: true } } } },
        customer: { select: { id: true, displayName: true } },
      },
      orderBy: { updatedAt: 'desc' },
    });
  }

  async transition(cmd: TransitionCommand) {
    return this.prisma.$transaction(async (tx) => {
      const replay = await tx.jobEvent.findUnique({ where: { idempotencyKey: cmd.idempotencyKey } });
      if (replay) {
        if (replay.jobId !== cmd.jobId || replay.action !== cmd.action) {
          throw new ConflictException('Idempotency key was already used for a different command');
        }
        return { replayed: true, job: await tx.job.findUniqueOrThrow({ where: { id: cmd.jobId } }) };
      }

      const job = await tx.job.findUnique({ where: { id: cmd.jobId }, include: { provider: true, acceptedQuote: true } });
      if (!job) throw new NotFoundException('Job not found');

      const role = roleInJob(cmd.user, job);
      if (!role) throw new NotFoundException('Job not found');
      const actor: Actor = { id: cmd.user.id, role };
      const decision = decideTransition(job.status as JobStatus, cmd.action, actor, {
        customerId: job.customerId,
        providerUserId: job.provider.userId,
      });
      if (!decision.ok) {
        if (decision.reason === 'NOT_A_PARTY' || decision.reason === 'ROLE_NOT_ALLOWED') throw new ForbiddenException(decision.message);
        throw new UnprocessableEntityException(decision.message);
      }

      // Optimistic concurrency: only update if nobody changed the job since the client read it.
      const updated = await tx.job.updateMany({
        where: { id: job.id, version: cmd.expectedVersion },
        data: { status: decision.to, version: { increment: 1 } },
      });
      if (updated.count !== 1) throw new ConflictException('Job changed since you last loaded it; reload and try again');

      // Money side effects commit in the same transaction as the state change.
      if (decision.to === 'COMPLETED') await recordCompletion(tx, job.id, job.acceptedQuote.amountMinor);
      if (cmd.refundMinor && cmd.action !== 'resolveDispute') throw new UnprocessableEntityException('refundMinor is only allowed when resolving a dispute');
      if (cmd.action === 'resolveDispute' && cmd.refundMinor) {
        const { charged, refunded } = await balance(tx, job.id);
        if (cmd.refundMinor > charged - refunded) throw new UnprocessableEntityException(`Refund exceeds the refundable amount (${charged - refunded} paise)`);
        await recordRefund(tx, job.id, cmd.refundMinor, cmd.idempotencyKey);
      }

      await tx.jobEvent.create({
        data: {
          jobId: job.id,
          fromStatus: job.status,
          toStatus: decision.to,
          action: cmd.action,
          actorId: actor.id,
          actorRole: actor.role,
          note: cmd.note,
          idempotencyKey: cmd.idempotencyKey,
        },
      });
      await tx.auditEvent.create({
        data: {
          actorId: actor.id,
          action: `job.${cmd.action}`,
          entityType: 'Job',
          entityId: job.id,
          data: { from: job.status, to: decision.to, refundMinor: cmd.refundMinor ?? null } as Prisma.InputJsonValue,
        },
      });
      await tx.outboxEvent.create({
        data: { type: 'job.status_changed', payload: { jobId: job.id, from: job.status, to: decision.to, action: cmd.action } },
      });

      return { replayed: false, job: await tx.job.findUniqueOrThrow({ where: { id: job.id } }) };
    });
  }
}
