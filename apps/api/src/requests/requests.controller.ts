import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiTags } from '@nestjs/swagger';
import { AuthUser, CurrentUser, RequireRoles } from '../common/auth-user';
import { IdempotencyKey } from '../common/idempotency-key';
import { CreateRequestDto, ProposeQuoteDto } from './requests.dto';
import { RequestsService } from './requests.service';

@ApiTags('requests')
@ApiBearerAuth()
@Controller()
export class RequestsController {
  constructor(private readonly requests: RequestsService) {}

  @RequireRoles('CUSTOMER')
  @Post('requests')
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateRequestDto) {
    return this.requests.create(user, dto);
  }

  @RequireRoles('CUSTOMER')
  @Get('me/requests')
  mine(@CurrentUser() user: AuthUser) {
    return this.requests.myRequests(user);
  }

  @RequireRoles('PROVIDER')
  @Get('me/inbox')
  inbox(@CurrentUser() user: AuthUser) {
    return this.requests.inbox(user);
  }

  @Get('requests/:id')
  get(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.requests.get(user, id);
  }

  @RequireRoles('CUSTOMER')
  @HttpCode(200)
  @Post('requests/:id/withdraw')
  withdraw(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.requests.withdraw(user, id);
  }

  @RequireRoles('PROVIDER')
  @ApiHeader({ name: 'Idempotency-Key', required: true })
  @Post('requests/:id/quotes')
  propose(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ProposeQuoteDto,
    @IdempotencyKey() key: string,
  ) {
    return this.requests.proposeQuote(user, id, dto, key);
  }

  @Get('requests/:id/quotes')
  quotes(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.requests.quotes(user, id);
  }

  @RequireRoles('CUSTOMER')
  @ApiHeader({ name: 'Idempotency-Key', required: true })
  @HttpCode(200)
  @Post('quotes/:id/accept')
  accept(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @IdempotencyKey() key: string) {
    return this.requests.acceptQuote(user, id, key);
  }
}
