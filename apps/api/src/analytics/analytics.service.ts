import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

export interface Metric {
  value: number | null;
  /** How the number is computed, shown to the provider next to it. */
  definition: string;
}

/**
 * Provider analytics computed only from committed records (JobEvent, LedgerEntry, Review, Quote),
 * never from display fields, so every number can be reconciled to the events behind it.
 */
@Injectable()
export class AnalyticsService {
  constructor(private readonly prisma: PrismaService) {}

  async forProvider(userId: string): Promise<Record<string, Metric>> {
    const profile = await this.prisma.providerProfile.findUnique({ where: { userId } });
    if (!profile) return {};
    const pid = profile.id;

    const [byStatus, reviews, ledger, held, responses, repeat] = await Promise.all([
      this.prisma.job.groupBy({ by: ['status'], where: { providerId: pid }, _count: true }),
      this.prisma.review.aggregate({ where: { providerId: pid }, _avg: { rating: true }, _count: true }),
      this.prisma.ledgerEntry.groupBy({ by: ['type'], where: { job: { providerId: pid } }, _sum: { amountMinor: true } }),
      this.prisma.ledgerEntry.aggregate({ where: { type: 'PROVIDER_PAYOUT', job: { providerId: pid, status: 'DISPUTED' } }, _sum: { amountMinor: true } }),
      this.prisma.$queryRaw<{ median: number | null }[]>`
        SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY mins)::float AS median FROM (
          SELECT EXTRACT(EPOCH FROM (MIN(q."createdAt") - r."createdAt")) / 60 AS mins
          FROM "Quote" q JOIN "ServiceRequest" r ON r.id = q."requestId"
          WHERE q."providerId" = ${pid} GROUP BY r.id, r."createdAt") t`,
      this.prisma.$queryRaw<{ n: number }[]>`
        SELECT COUNT(*)::int AS n FROM (
          SELECT "customerId" FROM "Job" WHERE "providerId" = ${pid} AND status = 'COMPLETED'
          GROUP BY "customerId" HAVING COUNT(*) > 1) t`,
    ]);

    const count = (s: string) => byStatus.find((b) => b.status === s)?._count ?? 0;
    const sum = (t: string) => ledger.find((l) => l.type === t)?._sum.amountMinor ?? 0;
    const completed = count('COMPLETED') + count('RESOLVED');
    const finished = completed + count('CANCELLED');

    return {
      jobsCompleted: { value: count('COMPLETED'), definition: 'Jobs whose customer confirmed completion' },
      jobsCancelled: { value: count('CANCELLED'), definition: 'Jobs cancelled before or during work' },
      jobsDisputed: { value: count('DISPUTED'), definition: 'Jobs with an open dispute' },
      activeJobs: { value: count('SCHEDULED') + count('IN_PROGRESS') + count('COMPLETION_SUBMITTED'), definition: 'Scheduled or in-progress jobs' },
      completionRate: {
        value: finished ? Math.round((completed / finished) * 1000) / 10 : null,
        definition: 'Completed or resolved jobs as a % of all finished jobs (null until one finishes)',
      },
      ratingAverage: { value: reviews._avg.rating ? Math.round(reviews._avg.rating * 10) / 10 : null, definition: 'Mean of 1-5 star reviews on completed jobs' },
      ratingCount: { value: reviews._count, definition: 'Number of reviews received' },
      earningsMinor: { value: sum('PROVIDER_PAYOUT') + sum('ADJUSTMENT'), definition: 'Payouts minus refund adjustments, in paise, from the ledger' },
      heldMinor: { value: held._sum.amountMinor ?? 0, definition: 'Payouts on jobs that are currently disputed, in paise' },
      medianResponseMinutes: {
        value: responses[0]?.median != null ? Math.round(responses[0].median) : null,
        definition: 'Median minutes from a request being posted to your first quote on it',
      },
      repeatCustomers: { value: repeat[0]?.n ?? 0, definition: 'Customers with more than one completed job with you' },
    };
  }
}
