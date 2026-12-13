import { Injectable } from '@nestjs/common';
import { EventEmitter } from 'events';

export interface DomainEvent {
  id: string;
  type: string;
  payload: Record<string, unknown>;
}

/** In-process fan-out for events that the outbox relay has committed and published. */
@Injectable()
export class EventBus extends EventEmitter {
  publish(event: DomainEvent): void {
    this.emit('event', event);
  }
}
