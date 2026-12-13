import { BadRequestException, Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { IsIn, IsInt, IsOptional, IsString, Length, Min } from 'class-validator';
import { AuthUser, CurrentUser } from '../common/auth-user';
import { IdempotencyKey } from '../common/idempotency-key';
import { TRANSITIONS } from './job-state';
import { JobsService } from './jobs.service';

const ACTIONS = [...new Set(TRANSITIONS.map((t) => t.action))];

export class TransitionDto {
  @ApiProperty({ enum: ACTIONS }) @IsIn(ACTIONS) action!: string;
  @ApiProperty({ description: 'The job version you last read' }) @IsInt() @Min(0) expectedVersion!: number;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(1, 1000) note?: string;
  @ApiPropertyOptional({ description: 'resolveDispute only: refund to the customer in paise' })
  @IsOptional() @IsInt() @Min(0) refundMinor?: number;
}

@ApiTags('jobs')
@ApiBearerAuth()
@Controller()
export class JobsController {
  constructor(private readonly jobs: JobsService) {}

  @Get('me/jobs')
  mine(@CurrentUser() user: AuthUser) {
    return this.jobs.myJobs(user);
  }

  @Get('jobs/:id')
  get(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.jobs.get(id, user);
  }

  @ApiHeader({ name: 'Idempotency-Key', required: true })
  @HttpCode(200)
  @Post('jobs/:id/transitions')
  transition(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: TransitionDto,
    @IdempotencyKey() idempotencyKey: string,
    @CurrentUser() user: AuthUser,
  ) {
    if (!body) throw new BadRequestException('Body required');
    return this.jobs.transition({ jobId: id, action: body.action, expectedVersion: body.expectedVersion, idempotencyKey, user, note: body.note, refundMinor: body.refundMinor });
  }
}
