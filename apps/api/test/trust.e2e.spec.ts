/** Phase 4: chat, realtime, consent-gated evidence and location, ledger, reviews, analytics, disputes. */
import { INestApplication } from '@nestjs/common';
import { AddressInfo } from 'net';
import { io, Socket } from 'socket.io-client';
import { OutboxRelay } from '../src/events/outbox-relay.service';
import { auth, key, scheduledJob, startApp } from './helpers';

const run = process.env.DATABASE_URL ? describe : describe.skip;

run('trust, money and analytics (HTTP + WebSocket)', () => {
  let app: INestApplication;
  let t: Awaited<ReturnType<typeof scheduledJob>>;
  let url: string;
  let version = 0;
  const sockets: Socket[] = [];

  const move = async (token: string, action: string, extra: Record<string, unknown> = {}, expectStatus = 200) => {
    const r = await t.http.post(`/api/v1/jobs/${t.jobId}/transitions`).set(auth(token)).set('Idempotency-Key', key()).send({ action, expectedVersion: version, ...extra }).expect(expectStatus);
    if (expectStatus === 200) version = r.body.job.version;
    return r;
  };
  const connect = (token: string) =>
    new Promise<Socket>((resolve, reject) => {
      const s = io(`${url}/realtime`, { auth: { token }, transports: ['websocket'], reconnection: false });
      sockets.push(s);
      s.on('connect', () => resolve(s));
      s.on('connect_error', reject);
    });

  beforeAll(async () => {
    app = await startApp();
    await app.listen(0, '127.0.0.1');
    url = `http://127.0.0.1:${(app.getHttpServer().address() as AddressInfo).port}`;
    t = await scheduledJob(app, 200000);
    version = (await t.http.get(`/api/v1/jobs/${t.jobId}`).set(auth(t.customer)).expect(200)).body.version;
  });

  afterAll(async () => {
    sockets.forEach((s) => s.close());
    await app.close();
  });

  it('keeps the conversation to the customer and the chosen provider once a job exists', async () => {
    await t.http.post(`/api/v1/requests/${t.requestId}/messages`).set(auth(t.customer)).send({ body: 'Please bring a ladder' }).expect(201);
    await t.http.post(`/api/v1/requests/${t.requestId}/messages`).set(auth(t.provider)).send({ body: 'Will do' }).expect(201);
    await t.http.post(`/api/v1/requests/${t.requestId}/messages`).set(auth(t.rival)).send({ body: 'Pick me' }).expect(404);
    await t.http.get(`/api/v1/requests/${t.requestId}/messages`).set(auth(t.bystander)).expect(404);
    const msgs = await t.http.get(`/api/v1/requests/${t.requestId}/messages`).set(auth(t.provider)).expect(200);
    expect(msgs.body.map((m: { body: string }) => m.body)).toEqual(['Please bring a ladder', 'Will do']);
  });

  it('pushes committed events to subscribed parties only', async () => {
    const bad = io(`${url}/realtime`, { auth: { token: 'nope' }, transports: ['websocket'], reconnection: false });
    sockets.push(bad);
    await new Promise<void>((resolve) => bad.on('disconnect', () => resolve()));

    const rival = await connect(t.rival);
    expect(await rival.emitWithAck('subscribe', { room: `job:${t.jobId}` })).toEqual({ ok: false, error: 'Not found' });

    const customer = await connect(t.customer);
    expect(await customer.emitWithAck('subscribe', { room: `job:${t.jobId}` })).toEqual({ ok: true });
    expect(await customer.emitWithAck('subscribe', { room: `request:${t.requestId}` })).toEqual({ ok: true });
    while ((await app.get(OutboxRelay).flush()) > 0); // drain earlier events

    const got = new Promise<{ to: string }>((resolve) => customer.on('job', (e: { to: string }) => e.to === 'IN_PROGRESS' && resolve(e)));
    const gotMsg = new Promise<{ body: string }>((resolve) => customer.on('message', (m: { body: string }) => m.body === 'On my way' && resolve(m)));
    await move(t.provider, 'start');
    await t.http.post(`/api/v1/requests/${t.requestId}/messages`).set(auth(t.provider)).send({ body: 'On my way' }).expect(201);
    // Other suites share the database, so the outbox may hold their events too.
    expect(await app.get(OutboxRelay).flush()).toBeGreaterThanOrEqual(2);
    expect((await got).to).toBe('IN_PROGRESS');
    expect((await gotMsg).body).toBe('On my way');
  });

  it('needs the customer’s consent for proof media and hides it once revoked', async () => {
    const ev = { storageKey: 'jobs/x/after.jpg', sha256: 'a'.repeat(64), mimeType: 'image/jpeg' };
    await t.http.post(`/api/v1/jobs/${t.jobId}/evidence`).set(auth(t.provider)).send(ev).expect(403);
    await t.http.post(`/api/v1/jobs/${t.jobId}/consents`).set(auth(t.provider)).send({ purpose: 'PROOF_MEDIA' }).expect(403);
    const c = await t.http.post(`/api/v1/jobs/${t.jobId}/consents`).set(auth(t.customer)).send({ purpose: 'PROOF_MEDIA' }).expect(201);
    await t.http.post(`/api/v1/jobs/${t.jobId}/evidence`).set(auth(t.customer)).send(ev).expect(403);
    await t.http.post(`/api/v1/jobs/${t.jobId}/evidence`).set(auth(t.provider)).send(ev).expect(201);
    expect((await t.http.get(`/api/v1/jobs/${t.jobId}/evidence`).set(auth(t.customer)).expect(200)).body).toHaveLength(1);
    await t.http.delete(`/api/v1/consents/${c.body.id}`).set(auth(t.provider)).expect(404);
    await t.http.delete(`/api/v1/consents/${c.body.id}`).set(auth(t.customer)).expect(200);
    expect((await t.http.get(`/api/v1/jobs/${t.jobId}/evidence`).set(auth(t.customer)).expect(200)).body).toHaveLength(0);
  });

  it('stops showing the address when the customer revokes location sharing', async () => {
    expect((await t.http.get(`/api/v1/requests/${t.requestId}`).set(auth(t.provider)).expect(200)).body.exactAddress).toBe('42, 4th Cross');
    const consents = (await t.http.get(`/api/v1/jobs/${t.jobId}/consents`).set(auth(t.customer)).expect(200)).body as { id: string; purpose: string }[];
    const loc = consents.find((c) => c.purpose === 'LOCATION_SHARING')!;
    await t.http.delete(`/api/v1/consents/${loc.id}`).set(auth(t.customer)).expect(200);
    expect((await t.http.get(`/api/v1/requests/${t.requestId}`).set(auth(t.provider)).expect(200)).body.exactAddress).toBeNull();
  });

  it('records the ledger on completion and allows exactly one review', async () => {
    await t.http.post(`/api/v1/jobs/${t.jobId}/review`).set(auth(t.customer)).send({ rating: 5 }).expect(422);
    await move(t.provider, 'submitCompletion');
    await move(t.customer, 'confirmCompletion');
    const ledger = await t.prisma.ledgerEntry.findMany({ where: { jobId: t.jobId } });
    const by = Object.fromEntries(ledger.map((l) => [l.type, l.amountMinor]));
    expect(by).toEqual({ CUSTOMER_CHARGE: 200000, PLATFORM_FEE: 20000, PROVIDER_PAYOUT: 180000 });

    await t.http.post(`/api/v1/jobs/${t.jobId}/review`).set(auth(t.provider)).send({ rating: 5 }).expect(404);
    await t.http.post(`/api/v1/jobs/${t.jobId}/review`).set(auth(t.customer)).send({ rating: 6 }).expect(400);
    await t.http.post(`/api/v1/jobs/${t.jobId}/review`).set(auth(t.customer)).send({ rating: 4, comment: 'Good work' }).expect(201);
    await t.http.post(`/api/v1/jobs/${t.jobId}/review`).set(auth(t.customer)).send({ rating: 1 }).expect(409);
  });

  it('computes provider analytics that reconcile to the ledger and reviews', async () => {
    await t.http.get('/api/v1/me/analytics').set(auth(t.customer)).expect(403);
    const a = (await t.http.get('/api/v1/me/analytics').set(auth(t.provider)).expect(200)).body;
    expect(a.jobsCompleted.value).toBe(1);
    expect(a.completionRate.value).toBe(100);
    expect(a.earningsMinor.value).toBe(180000);
    expect(a.heldMinor.value).toBe(0);
    expect(a.ratingAverage.value).toBe(4);
    expect(a.medianResponseMinutes.value).toBe(0);
    expect(a.earningsMinor.definition).toMatch(/ledger/);
  });

  it('handles a dispute: payout held, admin-only resolution, bounded refund', async () => {
    await move(t.customer, 'openDispute', { note: 'Bathroom not cleaned' });
    expect((await t.http.get('/api/v1/me/analytics').set(auth(t.provider)).expect(200)).body.heldMinor.value).toBe(180000);

    await t.http.get('/api/v1/admin/disputes').set(auth(t.customer)).expect(403);
    const disputes = (await t.http.get('/api/v1/admin/disputes').set(auth(t.admin)).expect(200)).body as { id: string }[];
    expect(disputes.map((d) => d.id)).toContain(t.jobId);

    await move(t.customer, 'resolveDispute', {}, 403);
    await move(t.admin, 'resolveDispute', { refundMinor: 999999 }, 422);
    await move(t.admin, 'resolveDispute', { refundMinor: 50000 });

    const a = (await t.http.get('/api/v1/me/analytics').set(auth(t.provider)).expect(200)).body;
    expect(a.earningsMinor.value).toBe(130000);
    expect(a.heldMinor.value).toBe(0);

    const audit = (await t.http.get('/api/v1/admin/audit').query({ entityId: t.jobId }).set(auth(t.admin)).expect(200)).body as { action: string }[];
    expect(audit.map((x) => x.action)).toEqual(
      expect.arrayContaining(['quote.accepted', 'job.start', 'job.confirmCompletion', 'job.openDispute', 'job.resolveDispute']),
    );
  });
});
