import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { IsOptional, IsString, IsUUID } from 'class-validator';
import { RequireRoles } from '../common/auth-user';
import { PrismaService } from '../prisma/prisma.service';

export class AuditQuery {
  @ApiPropertyOptional() @IsOptional() @IsUUID() entityId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() action?: string;
}

/** Operations console endpoints. Disputes are resolved through POST /jobs/:id/transitions. */
@ApiTags('admin')
@ApiBearerAuth()
@RequireRoles('ADMIN')
@Controller('admin')
export class AdminController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('disputes')
  disputes() {
    return this.prisma.job.findMany({
      where: { status: 'DISPUTED' },
      include: {
        acceptedQuote: true,
        customer: { select: { id: true, displayName: true } },
        provider: { select: { id: true, user: { select: { displayName: true } } } },
        events: { orderBy: { createdAt: 'asc' } },
        ledgerEntries: true,
      },
      orderBy: { updatedAt: 'asc' },
    });
  }

  @Get('audit')
  audit(@Query() q: AuditQuery) {
    return this.prisma.auditEvent.findMany({
      where: { entityId: q.entityId, action: q.action },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
  }
}
