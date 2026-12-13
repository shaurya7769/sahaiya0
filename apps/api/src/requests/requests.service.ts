import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma, ServiceRequest } from '@prisma/client';
import { AuthUser } from '../common/auth-user';
import { PrismaService } from '../prisma/prisma.service';
import { CreateRequestDto, ProposeQuoteDto } from './requests.dto';

const ACTIVE_JOB = ['SCHEDULED', 'IN_PROGRESS', 'COMPLETION_SUBMITTED'] as const;
const OPEN_FOR_QUOTES = ['OPEN', 'QUOTED'] as const;

/** Approximate a coordinate to about 1 km so an open request does not reveal a home. */
const coarse = (v: number) => Math.round(v * 100) / 100;

@Injectable()
export class RequestsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(user: AuthUser, dto: CreateRequestDto) {
    const category = await this.prisma.serviceCategory.findUnique({ where: { slug: dto.categorySlug } });
    if (!category) throw new NotFoundException('Unknown category');
    if (dto.listingId) {
      const listing = await this.prisma.serviceListing.findFirst({ where: { id: dto.listingId, published: true, categoryId: category.id } });
      if (!listing) throw new NotFoundException('Listing not found in that category');
    }
    const request = await this.prisma.serviceRequest.create({
      data: {
        customerId: user.id,
        categoryId: category.id,
        listingId: dto.listingId,
        description: dto.description,
        approxLat: dto.approxLat,
        approxLng: dto.approxLng,
        exactAddress: dto.exactAddress,
        preferredAt: dto.preferredAt,
        conversation: { create: {} },
      },
    });
    await this.audit(user.id, 'request.created', request.id);
    return request;
  }

  myRequests(user: AuthUser) {
    return this.prisma.serviceRequest.findMany({
      where: { customerId: user.id },
      include: { category: true, job: { select: { id: true, status: true } }, _count: { select: { quotes: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  /** Open requests this provider is eligible to quote on, with coarse locations and no address. */
  async inbox(user: AuthUser) {
    const profile = await this.prisma.providerProfile.findUnique({ where: { userId: user.id } });
    if (!profile) return [];
    const ids = await this.prisma.$queryRaw<{ id: string }[]>`
      SELECT r.id FROM "ServiceRequest" r
      JOIN "ProviderProfile" p ON p.id = ${profile.id}
      WHERE r.status IN ('OPEN', 'QUOTED')
        AND EXISTS (SELECT 1 FROM "ServiceListing" l WHERE l."providerId" = p.id AND l.published AND l."categoryId" = r."categoryId")
        AND (r."listingId" IS NULL OR r."listingId" IN (SELECT id FROM "ServiceListing" WHERE "providerId" = p.id))
        AND ST_DWithin(
              ST_SetSRID(ST_MakePoint(p."areaLng", p."areaLat"), 4326)::geography,
              ST_SetSRID(ST_MakePoint(r."approxLng", r."approxLat"), 4326)::geography,
              p."areaRadiusM")
      ORDER BY r."createdAt" DESC LIMIT 50`;
    const rows = await this.prisma.serviceRequest.findMany({
      where: { id: { in: ids.map((i) => i.id) } },
      include: { category: true, quotes: { where: { providerId: profile.id }, orderBy: { revision: 'desc' }, take: 1 } },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((r) => this.redact(r, false));
  }

  async get(user: AuthUser, id: string) {
    const r = await this.prisma.serviceRequest.findUnique({
      where: { id },
      include: { category: true, job: { include: { provider: true } } },
    });
    if (!r) throw new NotFoundException('Request not found');
    if (user.roles.includes('ADMIN') || r.customerId === user.id) return r;

    const profile = await this.prisma.providerProfile.findUnique({ where: { userId: user.id } });
    if (profile) {
      const isJobProvider = r.job?.providerId === profile.id;
      if (isJobProvider) {
        const active = (ACTIVE_JOB as readonly string[]).includes(r.job!.status);
        const consent = active
          ? await this.prisma.consentRecord.count({ where: { subjectId: r.job!.id, purpose: 'LOCATION_SHARING', userId: r.customerId, revokedAt: null } })
          : 0;
        const revealed = active && consent > 0;
        return this.redact(r, revealed);
      }
      if (!r.job && (await this.isEligible(profile.id, r.id))) return this.redact(r, false);
    }
    throw new NotFoundException('Request not found');
  }

  async withdraw(user: AuthUser, id: string) {
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.serviceRequest.updateMany({
        where: { id, customerId: user.id, status: { in: [...OPEN_FOR_QUOTES] } },
        data: { status: 'WITHDRAWN' },
      });
      if (updated.count !== 1) throw new UnprocessableEntityException('Only your own open requests can be withdrawn');
      await tx.quote.updateMany({ where: { requestId: id, status: 'PROPOSED' }, data: { status: 'REJECTED' } });
      await tx.auditEvent.create({ data: { actorId: user.id, action: 'request.withdrawn', entityType: 'ServiceRequest', entityId: id } });
      return tx.serviceRequest.findUniqueOrThrow({ where: { id } });
    });
  }

  async proposeQuote(user: AuthUser, requestId: string, dto: ProposeQuoteDto, idempotencyKey: string) {
    const profile = await this.prisma.providerProfile.findUnique({ where: { userId: user.id } });
    if (!profile) throw new ForbiddenException('Create your provider profile first');

    const existing = await this.prisma.quote.findUnique({ where: { idempotencyKey } });
    if (existing) {
      if (existing.providerId !== profile.id || existing.requestId !== requestId) throw new ConflictException('Idempotency key already used');
      return existing;
    }
    if (dto.validUntil <= new Date()) throw new UnprocessableEntityException('validUntil must be in the future');
    if (dto.scheduledFor <= new Date()) throw new UnprocessableEntityException('scheduledFor must be in the future');
    if (!(await this.isEligible(profile.id, requestId))) throw new ForbiddenException('You are not eligible to quote on this request');

    try {
      return await this.prisma.$transaction(async (tx) => {
        const request = await tx.serviceRequest.findUniqueOrThrow({ where: { id: requestId } });
        if (!(OPEN_FOR_QUOTES as readonly string[]).includes(request.status)) throw new UnprocessableEntityException('Request is no longer open');

        const last = await tx.quote.findFirst({ where: { requestId, providerId: profile.id }, orderBy: { revision: 'desc' } });
        await tx.quote.updateMany({ where: { requestId, providerId: profile.id, status: 'PROPOSED' }, data: { status: 'SUPERSEDED' } });
        const quote = await tx.quote.create({
          data: {
            requestId,
            providerId: profile.id,
            revision: (last?.revision ?? 0) + 1,
            scope: dto.scope,
            amountMinor: dto.amountMinor,
            scheduledFor: dto.scheduledFor,
            validUntil: dto.validUntil,
            idempotencyKey,
          },
        });
        if (request.status === 'OPEN') await tx.serviceRequest.update({ where: { id: requestId }, data: { status: 'QUOTED' } });
        await tx.auditEvent.create({
          data: { actorId: user.id, action: 'quote.proposed', entityType: 'Quote', entityId: quote.id, data: { requestId, revision: quote.revision, amountMinor: quote.amountMinor } },
        });
        await tx.outboxEvent.create({ data: { type: 'quote.proposed', payload: { quoteId: quote.id, requestId, revision: quote.revision } } });
        return quote;
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') throw new ConflictException('A newer revision was submitted at the same time; reload');
      throw e;
    }
  }

  async quotes(user: AuthUser, requestId: string) {
    const request = await this.prisma.serviceRequest.findUnique({ where: { id: requestId } });
    if (!request) throw new NotFoundException('Request not found');
    if (request.customerId === user.id || user.roles.includes('ADMIN')) {
      return this.prisma.quote.findMany({
        where: { requestId },
        include: { provider: { select: { id: true, user: { select: { displayName: true } } } } },
        orderBy: [{ providerId: 'asc' }, { revision: 'asc' }],
      });
    }
    const profile = await this.prisma.providerProfile.findUnique({ where: { userId: user.id } });
    if (!profile) throw new NotFoundException('Request not found');
    return this.prisma.quote.findMany({ where: { requestId, providerId: profile.id }, orderBy: { revision: 'asc' } });
  }

  /** Customer accepts one exact quote revision. Creates the job atomically. */
  async acceptQuote(user: AuthUser, quoteId: string, idempotencyKey: string) {
    return this.prisma.$transaction(async (tx) => {
      const replay = await tx.jobEvent.findUnique({ where: { idempotencyKey }, include: { job: true } });
      if (replay) {
        if (replay.job.acceptedQuoteId !== quoteId) throw new ConflictException('Idempotency key already used');
        return replay.job;
      }

      const quote = await tx.quote.findUnique({ where: { id: quoteId }, include: { request: true } });
      if (!quote || quote.request.customerId !== user.id) throw new NotFoundException('Quote not found');
      if (quote.status !== 'PROPOSED') throw new UnprocessableEntityException(`This quote is ${quote.status.toLowerCase()} and cannot be accepted`);
      if (quote.validUntil <= new Date()) {
        await tx.quote.update({ where: { id: quote.id }, data: { status: 'EXPIRED' } });
        throw new UnprocessableEntityException('This quote has expired');
      }

      // Guarded updates: if two accepts race, only one sees the request still open.
      const req = await tx.serviceRequest.updateMany({
        where: { id: quote.requestId, status: { in: [...OPEN_FOR_QUOTES] } },
        data: { status: 'ACCEPTED' },
      });
      if (req.count !== 1) throw new ConflictException('This request already has an accepted quote');
      await tx.quote.update({ where: { id: quote.id }, data: { status: 'ACCEPTED' } });
      await tx.quote.updateMany({ where: { requestId: quote.requestId, status: 'PROPOSED' }, data: { status: 'REJECTED' } });

      const job = await tx.job.create({
        data: { requestId: quote.requestId, acceptedQuoteId: quote.id, customerId: user.id, providerId: quote.providerId },
      });
      await tx.jobEvent.create({
        data: { jobId: job.id, fromStatus: null, toStatus: 'SCHEDULED', action: 'acceptQuote', actorId: user.id, actorRole: 'CUSTOMER', idempotencyKey },
      });
      await tx.consentRecord.create({ data: { userId: user.id, purpose: 'LOCATION_SHARING', subjectId: job.id } });
      await tx.auditEvent.create({
        data: { actorId: user.id, action: 'quote.accepted', entityType: 'Job', entityId: job.id, data: { quoteId: quote.id, revision: quote.revision } },
      });
      await tx.outboxEvent.create({ data: { type: 'job.status_changed', payload: { jobId: job.id, from: null, to: 'SCHEDULED', action: 'acceptQuote' } } });
      return job;
    });
  }

  private async isEligible(providerId: string, requestId: string): Promise<boolean> {
    const rows = await this.prisma.$queryRaw<{ ok: boolean }[]>`
      SELECT EXISTS (
        SELECT 1 FROM "ServiceRequest" r, "ProviderProfile" p
        WHERE r.id = ${requestId} AND p.id = ${providerId}
          AND r."customerId" <> p."userId"
          AND EXISTS (SELECT 1 FROM "ServiceListing" l WHERE l."providerId" = p.id AND l.published AND l."categoryId" = r."categoryId")
          AND (r."listingId" IS NULL OR r."listingId" IN (SELECT id FROM "ServiceListing" WHERE "providerId" = p.id))
          AND ST_DWithin(
                ST_SetSRID(ST_MakePoint(p."areaLng", p."areaLat"), 4326)::geography,
                ST_SetSRID(ST_MakePoint(r."approxLng", r."approxLat"), 4326)::geography,
                p."areaRadiusM")
      ) AS ok`;
    return rows[0]?.ok === true;
  }

  private redact<T extends ServiceRequest>(r: T, revealAddress: boolean) {
    return {
      ...r,
      approxLat: revealAddress ? r.approxLat : coarse(r.approxLat),
      approxLng: revealAddress ? r.approxLng : coarse(r.approxLng),
      exactAddress: revealAddress ? r.exactAddress : null,
    };
  }

  private audit(actorId: string, action: string, entityId: string) {
    return this.prisma.auditEvent.create({ data: { actorId, action, entityType: 'ServiceRequest', entityId } });
  }
}
