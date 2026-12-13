import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser } from './auth-user';

/** Who may see a request's conversation or a job. Used by HTTP routes and the realtime gateway. */
@Injectable()
export class AccessService {
  constructor(private readonly prisma: PrismaService) {}

  async canAccessConversation(user: AuthUser, requestId: string): Promise<boolean> {
    if (user.roles.includes('ADMIN')) return true;
    const r = await this.prisma.serviceRequest.findUnique({
      where: { id: requestId },
      select: { customerId: true, job: { select: { provider: { select: { userId: true } } } } },
    });
    if (!r) return false;
    if (r.customerId === user.id) return true;
    // Once a job exists, only its provider stays in the conversation.
    if (r.job) return r.job.provider.userId === user.id;
    // Before that, any provider who has quoted may discuss their quote.
    const quoted = await this.prisma.quote.count({ where: { requestId, provider: { userId: user.id } } });
    return quoted > 0;
  }

  async canAccessJob(user: AuthUser, jobId: string): Promise<boolean> {
    if (user.roles.includes('ADMIN')) return true;
    const n = await this.prisma.job.count({ where: { id: jobId, OR: [{ customerId: user.id }, { provider: { userId: user.id } }] } });
    return n > 0;
  }
}
