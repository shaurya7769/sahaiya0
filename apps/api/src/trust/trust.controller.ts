import {
  Body,
  ConflictException,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { ConsentPurpose, Prisma } from '@prisma/client';
import { IsIn, IsInt, IsOptional, IsString, Length, Matches, Max, Min } from 'class-validator';
import { AuthUser, CurrentUser } from '../common/auth-user';
import { PrismaService } from '../prisma/prisma.service';

export class ReviewDto {
  @ApiProperty({ minimum: 1, maximum: 5 }) @IsInt() @Min(1) @Max(5) rating!: number;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(1, 2000) comment?: string;
}

export class ConsentDto {
  @ApiProperty({ enum: ['PROOF_MEDIA', 'RESEARCH_DATA'] }) @IsIn(['PROOF_MEDIA', 'RESEARCH_DATA']) purpose!: ConsentPurpose;
}

export class EvidenceDto {
  @ApiProperty({ description: 'Where the bytes live in object storage' }) @IsString() @Length(3, 300) storageKey!: string;
  @ApiProperty({ description: 'SHA-256 of the file, hex' }) @Matches(/^[a-f0-9]{64}$/) sha256!: string;
  @ApiProperty({ example: 'image/jpeg' }) @IsIn(['image/jpeg', 'image/png', 'video/mp4']) mimeType!: string;
}

const EVIDENCE_RETENTION_DAYS = 90;

@ApiTags('trust')
@ApiBearerAuth()
@Controller()
export class TrustController {
  constructor(private readonly prisma: PrismaService) {}

  /** One review per completed job, by its customer only. */
  @Post('jobs/:id/review')
  async review(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ReviewDto) {
    const job = await this.prisma.job.findUnique({ where: { id } });
    if (!job || job.customerId !== user.id) throw new NotFoundException('Job not found');
    if (job.status !== 'COMPLETED') throw new UnprocessableEntityException('Only completed jobs can be reviewed');
    try {
      return await this.prisma.$transaction(async (tx) => {
        const r = await tx.review.create({ data: { jobId: id, authorId: user.id, providerId: job.providerId, rating: dto.rating, comment: dto.comment } });
        await tx.auditEvent.create({ data: { actorId: user.id, action: 'review.created', entityType: 'Review', entityId: r.id, data: { jobId: id, rating: dto.rating } } });
        return r;
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') throw new ConflictException('This job already has a review');
      throw e;
    }
  }

  @Get('jobs/:id/consents')
  async consents(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    await this.jobForParty(user, id);
    return this.prisma.consentRecord.findMany({ where: { subjectId: id }, orderBy: { grantedAt: 'asc' } });
  }

  /** The customer grants a purpose-specific consent for this job only. */
  @Post('jobs/:id/consents')
  async grant(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ConsentDto) {
    const job = await this.jobForParty(user, id);
    if (job.customerId !== user.id) throw new ForbiddenException('Only the customer can grant consent');
    const existing = await this.prisma.consentRecord.findFirst({ where: { userId: user.id, subjectId: id, purpose: dto.purpose, revokedAt: null } });
    if (existing) return existing;
    const c = await this.prisma.consentRecord.create({ data: { userId: user.id, subjectId: id, purpose: dto.purpose } });
    await this.prisma.auditEvent.create({ data: { actorId: user.id, action: 'consent.granted', entityType: 'ConsentRecord', entityId: c.id, data: { jobId: id, purpose: dto.purpose } } });
    return c;
  }

  @Delete('consents/:id')
  @HttpCode(200)
  async revoke(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    const c = await this.prisma.consentRecord.findUnique({ where: { id } });
    if (!c || c.userId !== user.id) throw new NotFoundException('Consent not found');
    if (c.revokedAt) return c;
    const updated = await this.prisma.consentRecord.update({ where: { id }, data: { revokedAt: new Date() } });
    await this.prisma.auditEvent.create({ data: { actorId: user.id, action: 'consent.revoked', entityType: 'ConsentRecord', entityId: id } });
    return updated;
  }

  /** Provider attaches proof of work. Requires the customer's active PROOF_MEDIA consent. */
  @Post('jobs/:id/evidence')
  async addEvidence(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: EvidenceDto) {
    const job = await this.jobForParty(user, id);
    if (job.provider.userId !== user.id) throw new ForbiddenException('Only the job provider can attach evidence');
    if (!['IN_PROGRESS', 'COMPLETION_SUBMITTED'].includes(job.status)) throw new UnprocessableEntityException('Evidence can only be attached while the job is in progress');
    const consent = await this.prisma.consentRecord.findFirst({ where: { userId: job.customerId, subjectId: id, purpose: 'PROOF_MEDIA', revokedAt: null } });
    if (!consent) throw new ForbiddenException('The customer has not consented to proof media for this job');
    const retainUntil = new Date(Date.now() + EVIDENCE_RETENTION_DAYS * 86_400_000);
    const m = await this.prisma.evidenceManifest.create({ data: { jobId: id, ...dto, purpose: 'PROOF_MEDIA', consentId: consent.id, retainUntil } });
    await this.prisma.auditEvent.create({ data: { actorId: user.id, action: 'evidence.attached', entityType: 'EvidenceManifest', entityId: m.id, data: { jobId: id, sha256: dto.sha256 } } });
    return m;
  }

  /** Evidence is listed only while its consent is still active. */
  @Get('jobs/:id/evidence')
  async evidence(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    await this.jobForParty(user, id);
    const rows = await this.prisma.evidenceManifest.findMany({ where: { jobId: id, retainUntil: { gt: new Date() } }, orderBy: { createdAt: 'asc' } });
    const revoked = new Set(
      (await this.prisma.consentRecord.findMany({ where: { subjectId: id, revokedAt: { not: null } }, select: { id: true } })).map((c) => c.id),
    );
    return rows.filter((r) => !r.consentId || !revoked.has(r.consentId));
  }

  private async jobForParty(user: AuthUser, id: string) {
    const job = await this.prisma.job.findUnique({ where: { id }, include: { provider: { select: { userId: true } } } });
    const party = job && (job.customerId === user.id || job.provider.userId === user.id || user.roles.includes('ADMIN'));
    if (!job || !party) throw new NotFoundException('Job not found');
    return job;
  }
}
