import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthUser, CurrentUser, RequireRoles } from '../common/auth-user';
import { AnalyticsService } from './analytics.service';

@ApiTags('analytics')
@ApiBearerAuth()
@Controller('me/analytics')
export class AnalyticsController {
  constructor(private readonly analytics: AnalyticsService) {}

  @RequireRoles('PROVIDER')
  @Get()
  mine(@CurrentUser() user: AuthUser) {
    return this.analytics.forProvider(user.id);
  }
}
