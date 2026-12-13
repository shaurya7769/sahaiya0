import { Global, Module } from '@nestjs/common';
import { EventBus } from './event-bus';
import { OutboxRelay } from './outbox-relay.service';

@Global()
@Module({ providers: [EventBus, OutboxRelay], exports: [EventBus, OutboxRelay] })
export class EventsModule {}
