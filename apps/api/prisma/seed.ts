/* Synthetic demo data only. No real people, addresses or payments. */
import { PrismaClient, Role } from '@prisma/client';
import * as argon2 from 'argon2';

const prisma = new PrismaClient();

const CATEGORIES = [
  ['house-cleaning', 'House cleaning'],
  ['home-cooking', 'Home cooking'],
  ['bike-taxi', 'Bike taxi'],
  ['phone-help', 'Phone and tech help'],
  ['video-editing', 'Video editing'],
  ['ui-ux-design', 'UI/UX design'],
] as const;

async function main(): Promise<void> {
  for (const [slug, name] of CATEGORIES) {
    await prisma.serviceCategory.upsert({ where: { slug }, update: { name }, create: { slug, name } });
  }
  const cleaning = await prisma.serviceCategory.findUniqueOrThrow({ where: { slug: 'house-cleaning' } });

  // Demo accounts all use the password below. Never reuse it anywhere real.
  const passwordHash = await argon2.hash('sahaiya-demo-1', { type: argon2.argon2id });
  const customer = await prisma.user.upsert({
    where: { email: 'customer@example.org' },
    update: {},
    create: { email: 'customer@example.org', displayName: 'Demo Customer', passwordHash, roles: [Role.CUSTOMER] },
  });
  const providerUser = await prisma.user.upsert({
    where: { email: 'provider@example.org' },
    update: {},
    create: { email: 'provider@example.org', displayName: 'Demo Provider', passwordHash, roles: [Role.PROVIDER] },
  });
  await prisma.user.upsert({
    where: { email: 'admin@example.org' },
    update: {},
    create: { email: 'admin@example.org', displayName: 'Demo Admin', passwordHash, roles: [Role.ADMIN] },
  });
  const provider = await prisma.providerProfile.upsert({
    where: { userId: providerUser.id },
    update: {},
    create: { userId: providerUser.id, bio: 'Deep cleaning for 1-3 BHK homes.', areaLat: 12.9081, areaLng: 77.5666, areaRadiusM: 5000 },
  });

  const existing = await prisma.serviceRequest.findFirst({ where: { customerId: customer.id } });
  if (existing) return;

  const listing = await prisma.serviceListing.create({
    data: {
      providerId: provider.id,
      categoryId: cleaning.id,
      title: '2BHK house cleaning',
      description: 'Kitchen, two bathrooms, floors and dusting. Supplies included.',
      basePriceMinor: 149900,
      published: true,
    },
  });
  const request = await prisma.serviceRequest.create({
    data: {
      customerId: customer.id,
      categoryId: cleaning.id,
      listingId: listing.id,
      description: 'Full 2BHK clean before guests arrive.',
      approxLat: 12.91,
      approxLng: 77.57,
      status: 'ACCEPTED',
      conversation: { create: {} },
    },
  });
  const tomorrow = new Date(Date.now() + 24 * 3600 * 1000);
  const quote = await prisma.quote.create({
    data: {
      requestId: request.id,
      providerId: provider.id,
      revision: 1,
      scope: 'Kitchen, two bathrooms, floors, dusting',
      amountMinor: 149900,
      scheduledFor: tomorrow,
      validUntil: tomorrow,
      status: 'ACCEPTED',
      idempotencyKey: `seed-quote-${request.id}`,
    },
  });
  const job = await prisma.job.create({
    data: { requestId: request.id, acceptedQuoteId: quote.id, customerId: customer.id, providerId: provider.id },
  });
  // Same history the real accept path writes, so the timeline and the simulator have an event.
  await prisma.jobEvent.create({
    data: { jobId: job.id, toStatus: 'SCHEDULED', action: 'acceptQuote', actorId: customer.id, actorRole: 'CUSTOMER', idempotencyKey: `seed-accept-${job.id}` },
  });
  await prisma.consentRecord.create({ data: { userId: customer.id, purpose: 'LOCATION_SHARING', subjectId: job.id } });
  console.log(`Seeded job ${job.id} (customer ${customer.id}, provider user ${providerUser.id})`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
