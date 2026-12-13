import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as argon2 from 'argon2';
import { randomUUID } from 'crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { PrismaService } from '../src/prisma/prisma.service';

export const key = () => `test-${randomUUID()}`;
export const inDays = (d: number) => new Date(Date.now() + d * 86_400_000).toISOString();
export const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
export const BASE = { lat: 12.925, lng: 77.5938 };

export async function startApp(): Promise<INestApplication> {
  process.env.OUTBOX_POLL_MS = '0'; // tests flush the outbox explicitly
  const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = mod.createNestApplication();
  configureApp(app);
  await app.init();
  return app;
}

/** Builds customer, two providers, an admin and a SCHEDULED job for `amountMinor`. */
export async function scheduledJob(app: INestApplication, amountMinor = 200000) {
  const http = request(app.getHttpServer());
  const prisma = app.get(PrismaService);
  const tag = randomUUID().slice(0, 8);
  const category = `cat-${tag}`;
  await prisma.serviceCategory.create({ data: { slug: category, name: 'Test' } });

  const reg = async (role: 'CUSTOMER' | 'PROVIDER', name: string) =>
    (await http.post('/api/v1/auth/register').send({ email: `${name}-${tag}@test.local`, password: 'longpassword1', displayName: name, role }).expect(201)).body as {
      accessToken: string;
      userId: string;
    };
  const customer = await reg('CUSTOMER', 'cust');
  const provider = await reg('PROVIDER', 'prov');
  const rival = await reg('PROVIDER', 'rival');
  const bystander = await reg('PROVIDER', 'bystander');

  await prisma.user.create({
    data: { email: `admin-${tag}@test.local`, displayName: 'Admin', passwordHash: await argon2.hash('longpassword1'), roles: ['ADMIN'] },
  });
  const admin = (await http.post('/api/v1/auth/login').send({ email: `admin-${tag}@test.local`, password: 'longpassword1' }).expect(200)).body as {
    accessToken: string;
  };

  for (const p of [provider, rival, bystander]) {
    await http.put('/api/v1/providers/me').set(auth(p.accessToken)).send({ bio: 'Experienced cleaner', areaLat: BASE.lat, areaLng: BASE.lng, areaRadiusM: 5000 }).expect(200);
    const l = await http.post('/api/v1/listings').set(auth(p.accessToken)).send({ categorySlug: category, title: 'Cleaning', description: 'Home cleaning service', basePriceMinor: 1000 }).expect(201);
    await http.patch(`/api/v1/listings/${l.body.id}`).set(auth(p.accessToken)).send({ published: true }).expect(200);
  }
  const req = await http.post('/api/v1/requests').set(auth(customer.accessToken))
    .send({ categorySlug: category, description: 'Clean my 2BHK please', approxLat: BASE.lat, approxLng: BASE.lng, exactAddress: '42, 4th Cross' }).expect(201);
  const q = await http.post(`/api/v1/requests/${req.body.id}/quotes`).set(auth(provider.accessToken)).set('Idempotency-Key', key())
    .send({ scope: 'Full clean', amountMinor, scheduledFor: inDays(2), validUntil: inDays(1) }).expect(201);
  await http.post(`/api/v1/requests/${req.body.id}/quotes`).set(auth(rival.accessToken)).set('Idempotency-Key', key())
    .send({ scope: 'Full clean', amountMinor: amountMinor + 1, scheduledFor: inDays(2), validUntil: inDays(1) }).expect(201);
  const job = await http.post(`/api/v1/quotes/${q.body.id}/accept`).set(auth(customer.accessToken)).set('Idempotency-Key', key()).expect(200);

  return {
    http,
    prisma,
    requestId: req.body.id as string,
    jobId: job.body.id as string,
    customer: customer.accessToken,
    provider: provider.accessToken,
    rival: rival.accessToken,
    bystander: bystander.accessToken,
    admin: admin.accessToken,
  };
}
