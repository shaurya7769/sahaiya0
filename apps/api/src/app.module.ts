import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AdminModule } from './admin/admin.module';
import { AssistantModule } from './assistant/assistant.module';
import { AnalyticsModule } from './analytics/analytics.module';
import { AuthModule } from './auth/auth.module';
import { ChatModule } from './chat/chat.module';
import { CommonModule } from './common/common.module';
import { EventsModule } from './events/events.module';
import { TrustModule } from './trust/trust.module';
import { CatalogModule } from './catalog/catalog.module';
import { HealthController } from './health/health.controller';
import { JobsModule } from './jobs/jobs.module';
import { PrismaModule } from './prisma/prisma.module';
import { RequestsModule } from './requests/requests.module';

@Module({
  imports: [
    // 300 requests per minute per IP. THROTTLE_DISABLED=1 is only for the local evaluation harness.
    ThrottlerModule.forRoot({ throttlers: [{ ttl: 60_000, limit: 300 }], skipIf: () => process.env.THROTTLE_DISABLED === '1' && process.env.NODE_ENV !== 'production' }),
    PrismaModule,
    CommonModule,
    EventsModule,
    AuthModule,
    CatalogModule,
    RequestsModule,
    JobsModule,
    ChatModule,
    TrustModule,
    AnalyticsModule,
    AdminModule,
    AssistantModule,
  ],
  controllers: [HealthController],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
