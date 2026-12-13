import { ConflictException, ForbiddenException, Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { Actor, availableActions, decideTransition, JobStatus } from './job-state';

export interface TransitionCommand {
  jobId: string;
  action: string;
  actor: Actor;
  /** The job version the client last read. Stale versions are rejected. */
  expectedVersion: number;
  /** Retrying with the same key returns the original result instead of applying twice. */
  idempotencyKey: string;
  note?: string;
}

@Injectable()
export class JobsService {
  constructor(private readonly prisma: PrismaService) {}

  async get(jobId: string, actor: Actor) {
    const job = await this.prisma.job.findUnique({
      where: { id: jobId },
      include: { provider: true, events: { orderBy: { createdAt: 'asc' } } },
    });
    if (!job) throw new NotFoundException('Job not found');
    const party =
      actor.role === 'ADMIN' ||
      (actor.role === 'CUSTOMER' && actor.id === job.customerId) ||
      (actor.role === 'PROVIDER' && actor.id === job.provider.userId);
    if (!party) throw new ForbiddenException('Not a party to this job');
    return { ...job, availableActions: availableActions(job.status as JobStatus, actor.role) };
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

      const job = await tx.job.findUnique({ where: { id: cmd.jobId }, include: { provider: true } });
      if (!job) throw new NotFoundException('Job not found');

      const decision = decideTransition(job.status as JobStatus, cmd.action, cmd.actor, {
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

      await tx.jobEvent.create({
        data: {
          jobId: job.id,
          fromStatus: job.status,
          toStatus: decision.to,
          action: cmd.action,
          actorId: cmd.actor.id,
          actorRole: cmd.actor.role,
          note: cmd.note,
          idempotencyKey: cmd.idempotencyKey,
        },
      });
      await tx.auditEvent.create({
        data: {
          actorId: cmd.actor.id,
          action: `job.${cmd.action}`,
          entityType: 'Job',
          entityId: job.id,
          data: { from: job.status, to: decision.to } as Prisma.InputJsonValue,
        },
      });
      await tx.outboxEvent.create({
        data: { type: 'job.status_changed', payload: { jobId: job.id, from: job.status, to: decision.to, action: cmd.action } },
      });

      return { replayed: false, job: await tx.job.findUniqueOrThrow({ where: { id: job.id } }) };
    });
  }
}
