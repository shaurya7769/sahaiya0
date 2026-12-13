import { BadRequestException, Body, Controller, Get, Headers, Param, Post } from '@nestjs/common';
import { Actor } from './job-state';
import { CurrentActor } from './actor';
import { JobsService } from './jobs.service';

interface TransitionBody {
  action?: string;
  expectedVersion?: number;
  note?: string;
}

@Controller('jobs')
export class JobsController {
  constructor(private readonly jobs: JobsService) {}

  @Get(':id')
  get(@Param('id') id: string, @CurrentActor() actor: Actor) {
    return this.jobs.get(id, actor);
  }

  @Post(':id/transitions')
  transition(
    @Param('id') id: string,
    @Body() body: TransitionBody,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @CurrentActor() actor: Actor,
  ) {
    if (!body?.action || typeof body.expectedVersion !== 'number') {
      throw new BadRequestException('action and expectedVersion are required');
    }
    if (!idempotencyKey) throw new BadRequestException('Idempotency-Key header is required');
    return this.jobs.transition({ jobId: id, action: body.action, expectedVersion: body.expectedVersion, idempotencyKey, actor, note: body.note });
  }
}
