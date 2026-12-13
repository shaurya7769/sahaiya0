import { Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConnectedSocket, MessageBody, OnGatewayConnection, SubscribeMessage, WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import { Role } from '@prisma/client';
import { Server, Socket } from 'socket.io';
import { AccessService } from '../common/access.service';
import { AuthUser } from '../common/auth-user';
import { DomainEvent, EventBus } from '../events/event-bus';
import { PrismaService } from '../prisma/prisma.service';

/**
 * Realtime delivery over socket.io at /realtime. Clients authenticate with their JWT in the
 * handshake (`auth: { token }`), then subscribe to `request:<id>` or `job:<id>` rooms. Access is
 * checked on every subscribe. Events come only from the outbox relay, so a client never sees a
 * change that was not committed.
 */
@WebSocketGateway({ namespace: '/realtime', cors: { origin: true } })
export class RealtimeGateway implements OnGatewayConnection, OnModuleInit, OnModuleDestroy {
  @WebSocketServer() server!: Server;
  private readonly log = new Logger(RealtimeGateway.name);
  private readonly onEvent = (e: DomainEvent) => void this.route(e).catch((err) => this.log.error(err));

  constructor(
    private readonly jwt: JwtService,
    private readonly access: AccessService,
    private readonly bus: EventBus,
    private readonly prisma: PrismaService,
  ) {}

  onModuleInit(): void {
    this.bus.on('event', this.onEvent);
  }

  onModuleDestroy(): void {
    this.bus.off('event', this.onEvent);
  }

  async handleConnection(client: Socket): Promise<void> {
    try {
      const token = String(client.handshake.auth?.token ?? '');
      const p = await this.jwt.verifyAsync<{ sub: string; roles: Role[] }>(token);
      client.data.user = { id: p.sub, roles: p.roles } satisfies AuthUser;
    } catch {
      client.emit('error', { message: 'Unauthorized' });
      client.disconnect(true);
    }
  }

  @SubscribeMessage('subscribe')
  async subscribe(@ConnectedSocket() client: Socket, @MessageBody() body: { room?: string }) {
    const user = client.data.user as AuthUser | undefined;
    const m = /^(request|job):([0-9a-f-]{36})$/.exec(String(body?.room ?? ''));
    if (!user || !m) return { ok: false, error: 'Bad room' };
    const allowed = m[1] === 'request' ? await this.access.canAccessConversation(user, m[2]) : await this.access.canAccessJob(user, m[2]);
    if (!allowed) return { ok: false, error: 'Not found' };
    await client.join(body.room!);
    return { ok: true };
  }

  private async route(e: DomainEvent): Promise<void> {
    if (!this.server) return;
    const p = e.payload as Record<string, string>;
    if (e.type === 'message.created') {
      const msg = await this.prisma.message.findUnique({ where: { id: p.messageId }, include: { sender: { select: { id: true, displayName: true } } } });
      if (msg) this.server.to(`request:${p.requestId}`).emit('message', msg);
    } else if (e.type === 'quote.proposed') {
      this.server.to(`request:${p.requestId}`).emit('quote', p);
    } else if (e.type === 'job.status_changed') {
      this.server.to(`job:${p.jobId}`).emit('job', p);
    }
  }
}
