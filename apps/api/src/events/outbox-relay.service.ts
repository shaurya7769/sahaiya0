import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { DomainEvent, EventBus } from './event-bus';

/**
 * Transactional outbox relay. State changes write an OutboxEvent in the same transaction;
 * this relay publishes them afterwards and marks them published. If the process crashes
 * between commit and publish, the event is simply published on the next poll: nothing is lost.
 * FOR UPDATE SKIP LOCKED lets several API instances relay safely in parallel.
 */
@Injectable()
export class OutboxRelay implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger(OutboxRelay.name);
  private timer?: NodeJS.Timeout;
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly bus: EventBus,
  ) {}

  onModuleInit(): void {
    const ms = Number(process.env.OUTBOX_POLL_MS ?? 500);
    if (ms > 0) this.timer = setInterval(() => void this.flush().catch((e) => this.log.error(e)), ms);
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  /** Publishes up to `batch` pending events. Returns how many were published. */
  async flush(batch = 100): Promise<number> {
    if (this.running) return 0;
    this.running = true;
    try {
      const events = await this.prisma.$transaction(async (tx) => {
        const rows = await tx.$queryRaw<DomainEvent[]>`
          SELECT id, type, payload FROM "OutboxEvent"
          WHERE "publishedAt" IS NULL
          ORDER BY "createdAt" ASC
          LIMIT ${batch}
          FOR UPDATE SKIP LOCKED`;
        if (rows.length) {
          await tx.outboxEvent.updateMany({ where: { id: { in: rows.map((r) => r.id) } }, data: { publishedAt: new Date() } });
        }
        return rows;
      });
      for (const e of events) this.bus.publish(e);
      return events.length;
    } finally {
      this.running = false;
    }
  }
}
