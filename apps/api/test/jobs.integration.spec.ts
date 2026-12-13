/**
 * Runs against a real PostgreSQL database (DATABASE_URL). Skipped when no database is configured.
 * CI provides one; locally run `npm run db:up` at the repo root first.
 */
import { randomUUID } from 'crypto';
import { ConflictException, ForbiddenException, UnprocessableEntityException } from '@nestjs/common';
import { PrismaService } from '../src/prisma/prisma.service';
import { JobsService } from '../src/jobs/jobs.service';

const run = process.env.DATABASE_URL ? describe : describe.skip;

run('JobsService against PostgreSQL', () => {
  const prisma = new PrismaService();
  const jobs = new JobsService(prisma);
  let jobId: string;
  let customer: { id: string; role: 'CUSTOMER' };
  let provider: { id: string; role: 'PROVIDER' };

  beforeAll(async () => {
    const tag = randomUUID().slice(0, 8);
    const c = await prisma.user.create({ data: { email: `c-${tag}@test.local`, displayName: 'C', passwordHash: '!', roles: ['CUSTOMER'] } });
    const p = await prisma.user.create({ data: { email: `p-${tag}@test.local`, displayName: 'P', passwordHash: '!', roles: ['PROVIDER'] } });
    const profile = await prisma.providerProfile.create({ data: { userId: p.id, bio: 'x', areaLat: 0, areaLng: 0, areaRadiusM: 1000 } });
    const cat = await prisma.serviceCategory.create({ data: { slug: `cat-${tag}`, name: 'Test' } });
    const req = await prisma.serviceRequest.create({
      data: { customerId: c.id, categoryId: cat.id, description: 'x', approxLat: 0, approxLng: 0, status: 'ACCEPTED' },
    });
    const q = await prisma.quote.create({
      data: {
        requestId: req.id, providerId: profile.id, revision: 1, scope: 'x', amountMinor: 1000,
        scheduledFor: new Date(), validUntil: new Date(), status: 'ACCEPTED', idempotencyKey: `q-${tag}`,
      },
    });
    const job = await prisma.job.create({ data: { requestId: req.id, acceptedQuoteId: q.id, customerId: c.id, providerId: profile.id } });
    jobId = job.id;
    customer = { id: c.id, role: 'CUSTOMER' };
    provider = { id: p.id, role: 'PROVIDER' };
  });

  afterAll(() => prisma.$disconnect());

  it('applies a transition and records job, audit and outbox events in one go', async () => {
    const res = await jobs.transition({ jobId, action: 'start', actor: provider, expectedVersion: 0, idempotencyKey: `k-${randomUUID()}` });
    expect(res.job.status).toBe('IN_PROGRESS');
    expect(res.job.version).toBe(1);
    expect(await prisma.jobEvent.count({ where: { jobId } })).toBe(1);
    expect(await prisma.auditEvent.count({ where: { entityId: jobId } })).toBe(1);
  });

  it('treats a retried request with the same idempotency key as a no-op', async () => {
    const key = `k-${randomUUID()}`;
    const first = await jobs.transition({ jobId, action: 'submitCompletion', actor: provider, expectedVersion: 1, idempotencyKey: key });
    const again = await jobs.transition({ jobId, action: 'submitCompletion', actor: provider, expectedVersion: 1, idempotencyKey: key });
    expect(first.replayed).toBe(false);
    expect(again.replayed).toBe(true);
    expect(again.job.version).toBe(2);
    expect(await prisma.jobEvent.count({ where: { jobId } })).toBe(2);
  });

  it('rejects a stale version', async () => {
    await expect(
      jobs.transition({ jobId, action: 'confirmCompletion', actor: customer, expectedVersion: 0, idempotencyKey: `k-${randomUUID()}` }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('rejects the wrong role and invalid states without changing anything', async () => {
    await expect(
      jobs.transition({ jobId, action: 'confirmCompletion', actor: { id: provider.id, role: 'PROVIDER' }, expectedVersion: 2, idempotencyKey: `k-${randomUUID()}` }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      jobs.transition({ jobId, action: 'start', actor: provider, expectedVersion: 2, idempotencyKey: `k-${randomUUID()}` }),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
    const job = await prisma.job.findUniqueOrThrow({ where: { id: jobId } });
    expect(job.status).toBe('COMPLETION_SUBMITTED');
    expect(job.version).toBe(2);
  });

  it('hides the job from people who are not parties to it', async () => {
    await expect(jobs.get(jobId, { id: randomUUID(), role: 'CUSTOMER' })).rejects.toBeInstanceOf(ForbiddenException);
    const view = await jobs.get(jobId, customer);
    expect(view.availableActions.sort()).toEqual(['confirmCompletion', 'openDispute', 'requestRework']);
  });

  it('lets the customer confirm completion', async () => {
    const res = await jobs.transition({ jobId, action: 'confirmCompletion', actor: customer, expectedVersion: 2, idempotencyKey: `k-${randomUUID()}` });
    expect(res.job.status).toBe('COMPLETED');
  });
});
