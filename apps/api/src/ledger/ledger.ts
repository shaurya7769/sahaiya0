import { Prisma } from '@prisma/client';

/** Platform fee in basis points (1000 = 10%). Integer maths only: money is in paise. */
export const platformFeeBps = (): number => {
  const v = Number(process.env.PLATFORM_FEE_BPS ?? 1000);
  return Number.isInteger(v) && v >= 0 && v <= 5000 ? v : 1000;
};

export function splitCharge(amountMinor: number, feeBps = platformFeeBps()) {
  const fee = Math.floor((amountMinor * feeBps) / 10_000);
  return { charge: amountMinor, fee, payout: amountMinor - fee };
}

type Tx = Prisma.TransactionClient;

/** Written when the customer confirms completion. Keys make it impossible to charge a job twice. */
export async function recordCompletion(tx: Tx, jobId: string, amountMinor: number): Promise<void> {
  const { charge, fee, payout } = splitCharge(amountMinor);
  await tx.ledgerEntry.createMany({
    data: [
      { jobId, type: 'CUSTOMER_CHARGE', amountMinor: charge, idempotencyKey: `${jobId}:charge` },
      { jobId, type: 'PLATFORM_FEE', amountMinor: fee, idempotencyKey: `${jobId}:fee` },
      { jobId, type: 'PROVIDER_PAYOUT', amountMinor: payout, idempotencyKey: `${jobId}:payout` },
    ],
  });
}

/** A dispute refund comes out of the provider's payout, recorded as a negative adjustment. */
export async function recordRefund(tx: Tx, jobId: string, refundMinor: number, ref: string): Promise<void> {
  await tx.ledgerEntry.createMany({
    data: [
      { jobId, type: 'REFUND', amountMinor: refundMinor, idempotencyKey: `${jobId}:refund:${ref}` },
      { jobId, type: 'ADJUSTMENT', amountMinor: -refundMinor, idempotencyKey: `${jobId}:adjust:${ref}` },
    ],
  });
}

export async function balance(tx: Tx, jobId: string) {
  const rows = await tx.ledgerEntry.groupBy({ by: ['type'], where: { jobId }, _sum: { amountMinor: true } });
  const sum = (t: string) => rows.find((r) => r.type === t)?._sum.amountMinor ?? 0;
  return { charged: sum('CUSTOMER_CHARGE'), refunded: sum('REFUND') };
}
