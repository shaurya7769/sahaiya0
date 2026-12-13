/**
 * End-to-end: the full marketplace journey over HTTP against a real PostgreSQL + PostGIS database.
 * register -> provider profile -> listing -> discovery -> request -> quote revisions -> accept -> job -> complete.
 */
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { PrismaService } from '../src/prisma/prisma.service';

const run = process.env.DATABASE_URL ? describe : describe.skip;
const key = () => `e2e-${randomUUID()}`;
const inDays = (d: number) => new Date(Date.now() + d * 86_400_000).toISOString();

// Jayanagar, Bengaluru and two points: 2 km away (inside a 5 km area) and 30 km away (outside).
const BASE = { lat: 12.925, lng: 77.5938 };
const NEAR = { lat: 12.943, lng: 77.5938 };
const FAR = { lat: 13.195, lng: 77.5938 };

run('marketplace journey (HTTP)', () => {
  let app: INestApplication;
  let http: ReturnType<typeof request>;
  const tag = randomUUID().slice(0, 8);
  const category = `e2e-cleaning-${tag}`;
  let customer: string, provider: string, other: string, outsider: string;
  let listingId: string, requestId: string, quote1: string, quote2: string, jobId: string;

  const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

  async function register(role: 'CUSTOMER' | 'PROVIDER', name: string) {
    const res = await http.post('/api/v1/auth/register').send({ email: `${name}-${tag}@test.local`, password: 'longpassword1', displayName: name, role }).expect(201);
    return res.body.accessToken as string;
  }

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = mod.createNestApplication();
    configureApp(app);
    await app.init();
    http = request(app.getHttpServer()) as never;
    await app.get(PrismaService).serviceCategory.create({ data: { slug: category, name: 'E2E cleaning' } });
    customer = await register('CUSTOMER', 'cust');
    provider = await register('PROVIDER', 'prov');
    other = await register('PROVIDER', 'other');
    outsider = await register('PROVIDER', 'far');
  });

  afterAll(async () => {
    await app.close();
  });

  it('rejects weak passwords, duplicate emails, bad logins and missing tokens', async () => {
    await http.post('/api/v1/auth/register').send({ email: `x-${tag}@test.local`, password: 'short', displayName: 'x', role: 'CUSTOMER' }).expect(400);
    await http.post('/api/v1/auth/register').send({ email: `x-${tag}@test.local`, password: 'longpassword1', displayName: 'x', role: 'ADMIN' }).expect(400);
    await http.post('/api/v1/auth/register').send({ email: `cust-${tag}@test.local`, password: 'longpassword1', displayName: 'x', role: 'CUSTOMER' }).expect(409);
    await http.post('/api/v1/auth/login').send({ email: `cust-${tag}@test.local`, password: 'wrongpassword1' }).expect(401);
    const ok = await http.post('/api/v1/auth/login').send({ email: `cust-${tag}@test.local`, password: 'longpassword1' }).expect(200);
    expect(ok.body.roles).toEqual(['CUSTOMER']);
    await http.get('/api/v1/auth/me').expect(401);
    await http.get('/api/v1/auth/me').set(auth('not-a-token')).expect(401);
  });

  it('lets providers set up profiles and listings, and blocks customers from doing so', async () => {
    await http.put('/api/v1/providers/me').set(auth(customer)).send({ bio: 'I am not a provider', areaLat: 0, areaLng: 0, areaRadiusM: 1000 }).expect(403);
    await http.put('/api/v1/providers/me').set(auth(provider)).send({ bio: 'Deep cleaning, 5 years', areaLat: BASE.lat, areaLng: BASE.lng, areaRadiusM: 5000 }).expect(200);
    await http.put('/api/v1/providers/me').set(auth(other)).send({ bio: 'Also cleans homes', areaLat: BASE.lat, areaLng: BASE.lng, areaRadiusM: 5000 }).expect(200);
    await http.put('/api/v1/providers/me').set(auth(outsider)).send({ bio: 'Lives far away', areaLat: FAR.lat, areaLng: FAR.lng, areaRadiusM: 5000 }).expect(200);

    const created = await http.post('/api/v1/listings').set(auth(provider))
      .send({ categorySlug: category, title: '2BHK deep clean', description: 'Kitchen, bathrooms, floors', basePriceMinor: 149900 }).expect(201);
    listingId = created.body.id;
    expect(created.body.published).toBe(false);
    for (const t of [other, outsider]) {
      const l = await http.post('/api/v1/listings').set(auth(t)).send({ categorySlug: category, title: 'Home cleaning', description: 'General home cleaning', basePriceMinor: 99900 }).expect(201);
      await http.patch(`/api/v1/listings/${l.body.id}`).set(auth(t)).send({ published: true }).expect(200);
    }
    await http.patch(`/api/v1/listings/${listingId}`).set(auth(other)).send({ published: true }).expect(403);
    await http.patch(`/api/v1/listings/${listingId}`).set(auth(provider)).send({ published: true }).expect(200);
  });

  it('discovers only published listings whose provider area covers the customer', async () => {
    const res = await http.get('/api/v1/discovery').query({ category, ...NEAR }).expect(200);
    const names = res.body.map((r: { providerName: string }) => r.providerName).sort();
    expect(names).toEqual(['other', 'prov']);
    expect(res.body[0].distanceM % 500).toBe(0);
    const far = await http.get('/api/v1/discovery').query({ category, ...FAR }).expect(200);
    expect(far.body.map((r: { providerName: string }) => r.providerName)).toEqual(['far']);
  });

  it('creates a request whose exact address stays hidden from providers', async () => {
    await http.post('/api/v1/requests').set(auth(provider)).send({}).expect(403);
    const res = await http.post('/api/v1/requests').set(auth(customer)).send({
      categorySlug: category, description: 'Full 2BHK clean before guests arrive', approxLat: NEAR.lat + 0.0012, approxLng: NEAR.lng, exactAddress: '42, 4th Cross, Jayanagar',
    }).expect(201);
    requestId = res.body.id;

    const inbox = await http.get('/api/v1/me/inbox').set(auth(provider)).expect(200);
    const seen = inbox.body.find((r: { id: string }) => r.id === requestId);
    expect(seen.exactAddress).toBeNull();
    expect(seen.approxLat).toBeCloseTo(12.94, 5);

    const farInbox = await http.get('/api/v1/me/inbox').set(auth(outsider)).expect(200);
    expect(farInbox.body.find((r: { id: string }) => r.id === requestId)).toBeUndefined();
    await http.get(`/api/v1/requests/${requestId}`).set(auth(outsider)).expect(404);
  });

  it('keeps every quote revision and only the latest one is acceptable', async () => {
    await http.post(`/api/v1/requests/${requestId}/quotes`).set(auth(outsider)).set('Idempotency-Key', key())
      .send({ scope: 'x clean', amountMinor: 1, scheduledFor: inDays(2), validUntil: inDays(1) }).expect(403);
    await http.post(`/api/v1/requests/${requestId}/quotes`).set(auth(provider))
      .send({ scope: 'Kitchen and bathrooms', amountMinor: 179900, scheduledFor: inDays(2), validUntil: inDays(1) }).expect(400);

    const k1 = key();
    const q1 = await http.post(`/api/v1/requests/${requestId}/quotes`).set(auth(provider)).set('Idempotency-Key', k1)
      .send({ scope: 'Kitchen and bathrooms', amountMinor: 179900, scheduledFor: inDays(2), validUntil: inDays(1) }).expect(201);
    quote1 = q1.body.id;
    const retry = await http.post(`/api/v1/requests/${requestId}/quotes`).set(auth(provider)).set('Idempotency-Key', k1)
      .send({ scope: 'Kitchen and bathrooms', amountMinor: 179900, scheduledFor: inDays(2), validUntil: inDays(1) }).expect(201);
    expect(retry.body.id).toBe(quote1);

    const q2 = await http.post(`/api/v1/requests/${requestId}/quotes`).set(auth(provider)).set('Idempotency-Key', key())
      .send({ scope: 'Kitchen, bathrooms and floors', amountMinor: 159900, scheduledFor: inDays(2), validUntil: inDays(1) }).expect(201);
    quote2 = q2.body.id;
    expect(q2.body.revision).toBe(2);
    await http.post(`/api/v1/requests/${requestId}/quotes`).set(auth(other)).set('Idempotency-Key', key())
      .send({ scope: 'Whole home', amountMinor: 120000, scheduledFor: inDays(3), validUntil: inDays(1) }).expect(201);

    const all = await http.get(`/api/v1/requests/${requestId}/quotes`).set(auth(customer)).expect(200);
    expect(all.body.map((q: { status: string }) => q.status).sort()).toEqual(['PROPOSED', 'PROPOSED', 'SUPERSEDED']);
    const own = await http.get(`/api/v1/requests/${requestId}/quotes`).set(auth(other)).expect(200);
    expect(own.body).toHaveLength(1);

    await http.post(`/api/v1/quotes/${quote1}/accept`).set(auth(customer)).set('Idempotency-Key', key()).expect(422);
    await http.post(`/api/v1/quotes/${quote2}/accept`).set(auth(provider)).set('Idempotency-Key', key()).expect(403);
  });

  it('accepts a quote exactly once and creates the job', async () => {
    const k = key();
    const res = await http.post(`/api/v1/quotes/${quote2}/accept`).set(auth(customer)).set('Idempotency-Key', k).expect(200);
    jobId = res.body.id;
    expect(res.body.status).toBe('SCHEDULED');
    const replay = await http.post(`/api/v1/quotes/${quote2}/accept`).set(auth(customer)).set('Idempotency-Key', k).expect(200);
    expect(replay.body.id).toBe(jobId);
    await http.post(`/api/v1/quotes/${quote2}/accept`).set(auth(customer)).set('Idempotency-Key', key()).expect(422);

    const all = await http.get(`/api/v1/requests/${requestId}/quotes`).set(auth(customer)).expect(200);
    expect(all.body.map((q: { status: string }) => q.status).sort()).toEqual(['ACCEPTED', 'REJECTED', 'SUPERSEDED']);
  });

  it('reveals the address to the chosen provider only, and runs the job to completion', async () => {
    const forProvider = await http.get(`/api/v1/requests/${requestId}`).set(auth(provider)).expect(200);
    expect(forProvider.body.exactAddress).toBe('42, 4th Cross, Jayanagar');
    await http.get(`/api/v1/requests/${requestId}`).set(auth(other)).expect(404);

    const job = await http.get(`/api/v1/jobs/${jobId}`).set(auth(provider)).expect(200);
    expect(job.body.myRole).toBe('PROVIDER');
    expect(job.body.availableActions.sort()).toEqual(['cancel', 'start']);
    await http.get(`/api/v1/jobs/${jobId}`).set(auth(other)).expect(404);

    let v = job.body.version;
    for (const [t, action] of [[provider, 'start'], [provider, 'submitCompletion'], [customer, 'confirmCompletion']] as const) {
      const r = await http.post(`/api/v1/jobs/${jobId}/transitions`).set(auth(t)).set('Idempotency-Key', key()).send({ action, expectedVersion: v }).expect(200);
      v = r.body.job.version;
    }
    const done = await http.get(`/api/v1/jobs/${jobId}`).set(auth(customer)).expect(200);
    expect(done.body.status).toBe('COMPLETED');
    expect(done.body.events.map((e: { action: string }) => e.action)).toEqual(['acceptQuote', 'start', 'submitCompletion', 'confirmCompletion']);

    const after = await http.get(`/api/v1/requests/${requestId}`).set(auth(provider)).expect(200);
    expect(after.body.exactAddress).toBeNull();
  });

  it('rejects malformed input and unknown fields', async () => {
    await http.post(`/api/v1/jobs/${jobId}/transitions`).set(auth(customer)).set('Idempotency-Key', key()).send({ action: 'teleport', expectedVersion: 0 }).expect(400);
    await http.post(`/api/v1/jobs/${jobId}/transitions`).set(auth(customer)).set('Idempotency-Key', 'short').send({ action: 'cancel', expectedVersion: 0 }).expect(400);
    await http.post('/api/v1/requests').set(auth(customer)).send({ categorySlug: category, description: 'valid description', approxLat: 999, approxLng: 0, exactAddress: 'somewhere' }).expect(400);
    await http.put('/api/v1/providers/me').set(auth(provider)).send({ bio: 'Deep cleaning, 5 years', areaLat: 1, areaLng: 1, areaRadiusM: 5000, verifiedAt: '2026-01-01' }).expect(400);
  });
});
