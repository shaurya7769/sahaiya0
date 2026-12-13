import { Module } from '@nestjs/common';
import { HealthController } from './health/health.controller';
import { JobsController } from './jobs/jobs.controller';
import { JobsService } from './jobs/jobs.service';
import { PrismaService } from './prisma/prisma.service';

@Module({
  controllers: [HealthController, JobsController],
  providers: [PrismaService, JobsService],
})
export class AppModule {}
