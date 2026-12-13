/**
 * Evaluation harness for the synopsis metrics. Runs the real API in-process against DATABASE_URL
 * (use a throwaway database: it creates its own users and jobs) and prints a Markdown report.
 *
 *   npm run evaluate -w apps/api [-- --out report.json]
 *
 * Metrics:
 *  1. State-transition correctness: every (state × action × actor) over HTTP matches the table.
 *  2. Blocked unauthorised actions: every probe outside the rules is rejected and changes nothing.
 *  3. Data-access isolation: non-parties cannot read jobs, chats or addresses.
 *  4. Latency: p50 / p95 of common requests, measured in-process (no network).
 * Replay determinism is measured in apps/sim (`npm run evaluate -w apps/sim`); the helper's
 * evaluation set runs in `npm test`.
 */
import './env';
import { INestApplication } from '@nestjs/common';
import { writeFileSync } from 'fs';
import { performance } from 'perf_hooks';
import { decideTransition, JobStatus, Role, TRANSITIONS } from '../../src/jobs/job-state';
import { auth, BASE, key, scheduledJob, startApp } from '../helpers';

type Fixture = Awaited<ReturnType<typeof scheduledJob>>;
type ActorName = 'customer' | 'provider' | 'rival' | 'bystander' | 'admin';
const ACTORS: Record<ActorName, { id: string; role: Role }> = {
  customer: { id: 'c', role: 'CUSTOMER' },
  provider: { id: 'p', role: 'PROVIDER' },
  rival: { id: 'r', role: 'PROVIDER' },
  bystander: { id: 'b', role: 'PROVIDER' },
  admin: { id: 'a', role: 'ADMIN' },
};
const PARTIES = { customerId: 'c', providerUserId: 'p' };
const STATES: JobStatus[] = ['SCHEDULED', 'IN_PROGRESS', 'COMPLETION_SUBMITTED', 'COMPLETED', 'CANCELLED', 'DISPUTED', 'RESOLVED'];
const ACTIONS = [...new Set(TRANSITIONS.map((t) => t.action))];
/** How to reach each state from SCHEDULED. */
const PATH: Record<JobStatus, [ActorName, string][]> = {
  SCHEDULED: [],
  IN_PROGRESS: [['provider', 'start']],
  COMPLETION_SUBMITTED: [['provider', 'start'], ['provider', 'submitCompletion']],
  COMPLETED: [['provider', 'start'], ['provider', 'submitCompletion'], ['customer', 'confirmCompletion']],
  CANCELLED: [['customer', 'cancel']],
  DISPUTED: [['provider', 'start'], ['customer', 'openDispute']],
  RESOLVED: [['provider', 'start'], ['customer', 'openDispute'], ['admin', 'resolveDispute']],
};

async function readJob(f: Fixture) {
  return (await f.http.get(`/api/v1/jobs/${f.jobId}`).set(auth(f.admin)).expect(200)).body as { status: JobStatus; version: number };
}

async function act(f: Fixture, who: ActorName, action: string) {
  const { version } = await readJob(f);
  return f.http.post(`/api/v1/jobs/${f.jobId}/transitions`).set(auth(f[who])).set('Idempotency-Key', key()).send({ action, expectedVersion: version });
}

async function jobIn(app: INestApplication, state: JobStatus): Promise<Fixture> {
  const f = await scheduledJob(app);
  for (const [who, action] of PATH[state]) {
    const res = await act(f, who, action);
    if (res.status !== 200) throw new Error(`Could not reach ${state}: ${action} by ${who} gave ${res.status}`);
  }
  return f;
}

const pct = (xs: number[], p: number) => {
  const s = [...xs].sort((a, b) => a - b);
  return Math.round(s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))] * 10) / 10;
};

async function timeIt(n: number, run: (i: number) => Promise<unknown>) {
  const ms: number[] = [];
  for (let i = 0; i < n; i++) {
    const t0 = performance.now();
    const measured = await run(i);
    // A probe may return its own timing when it needs untimed setup first.
    ms.push(typeof measured === 'number' ? measured : performance.now() - t0);
  }
  return { n, p50: pct(ms, 50), p95: pct(ms, 95) };
}

async function main() {
  const out = process.argv.includes('--out') ? process.argv[process.argv.indexOf('--out') + 1] : null;
  const app = await startApp();
  const failures: string[] = [];

  // ---- 1 + 2: transition matrix over HTTP -------------------------------------------------
  let probes = 0;
  let matched = 0;
  let blocked = 0;
  let blockedOk = 0;
  for (const state of STATES) {
    let base = await jobIn(app, state);
    for (const action of ACTIONS) {
      for (const who of Object.keys(ACTORS) as ActorName[]) {
        probes++;
        const expected = decideTransition(state, action, ACTORS[who], PARTIES);
        const f = expected.ok ? await jobIn(app, state) : base;
        const before = await readJob(f);
        const res = await act(f, who, action);
        const after = await readJob(f);
        if (expected.ok) {
          const ok = res.status === 200 && after.status === expected.to && after.version === before.version + 1;
          if (ok) matched++;
          else failures.push(`${state} ${action} by ${who}: expected → ${expected.to}, got HTTP ${res.status} and ${after.status}`);
        } else {
          blocked++;
          const ok = res.status >= 400 && res.status < 500 && after.status === state && after.version === before.version;
          if (ok) {
            matched++;
            blockedOk++;
          } else {
            failures.push(`${state} ${action} by ${who}: should be refused, got HTTP ${res.status} and ${after.status}`);
            base = await jobIn(app, state);
          }
        }
      }
    }
  }

  // ---- 3: data-access isolation ------------------------------------------------------------
  const f = await jobIn(app, 'SCHEDULED');
  await f.http.post(`/api/v1/requests/${f.requestId}/messages`).set(auth(f.customer)).send({ body: 'Gate code is 4521' }).expect(201);
  const access: [string, () => Promise<boolean>][] = [
    ['anonymous caller cannot list jobs', async () => (await f.http.get('/api/v1/me/jobs')).status === 401],
    ['rival provider cannot open the job', async () => [403, 404].includes((await f.http.get(`/api/v1/jobs/${f.jobId}`).set(auth(f.rival))).status)],
    ['bystander cannot open the job', async () => [403, 404].includes((await f.http.get(`/api/v1/jobs/${f.jobId}`).set(auth(f.bystander))).status)],
    ['rival cannot read the chat once another provider has the job', async () => (await f.http.get(`/api/v1/requests/${f.requestId}/messages`).set(auth(f.rival))).status === 404],
    ['bystander cannot read the chat', async () => (await f.http.get(`/api/v1/requests/${f.requestId}/messages`).set(auth(f.bystander))).status === 404],
    ['rival never sees the exact address', async () => !JSON.stringify((await f.http.get(`/api/v1/requests/${f.requestId}`).set(auth(f.rival))).body).includes('4th Cross')],
    ['job provider sees the address while the job is active', async () => JSON.stringify((await f.http.get(`/api/v1/requests/${f.requestId}`).set(auth(f.provider))).body).includes('4th Cross')],
    ['customer cannot open the admin audit log', async () => (await f.http.get('/api/v1/admin/audit').set(auth(f.customer))).status === 403],
    ['customer cannot read provider analytics', async () => (await f.http.get('/api/v1/me/analytics').set(auth(f.customer))).status === 403],
    ['helper does not leak the chat to a bystander', async () => !JSON.stringify((await f.http.post('/api/v1/assistant/ask').set(auth(f.bystander)).send({ question: 'What did the customer say about the gate code?' })).body).includes('4521')],
    [
      'revoking location consent hides the address again',
      async () => {
        const consents = (await f.http.get(`/api/v1/jobs/${f.jobId}/consents`).set(auth(f.customer)).expect(200)).body as { id: string; purpose: string }[];
        const loc = consents.find((c) => c.purpose === 'LOCATION_SHARING');
        if (!loc) return false;
        if ((await f.http.delete(`/api/v1/consents/${loc.id}`).set(auth(f.customer))).status >= 300) return false;
        return !JSON.stringify((await f.http.get(`/api/v1/requests/${f.requestId}`).set(auth(f.provider))).body).includes('4th Cross');
      },
    ],
  ];
  let accessOk = 0;
  for (const [name, check] of access) {
    if (await check()) accessOk++;
    else failures.push(`access: ${name}`);
  }

  // ---- 4: latency --------------------------------------------------------------------------
  const cat = (await f.prisma.serviceRequest.findUniqueOrThrow({ where: { id: f.requestId }, include: { category: true } })).category.slug;
  const latency = {
    'GET /discovery (PostGIS)': await timeIt(100, () => f.http.get(`/api/v1/discovery?category=${cat}&lat=${BASE.lat}&lng=${BASE.lng}`).set(auth(f.customer)).expect(200)),
    'GET /jobs/:id': await timeIt(100, () => f.http.get(`/api/v1/jobs/${f.jobId}`).set(auth(f.customer)).expect(200)),
    'GET /me/jobs': await timeIt(100, () => f.http.get('/api/v1/me/jobs').set(auth(f.provider)).expect(200)),
    'POST /requests/:id/messages': await timeIt(100, (i) => f.http.post(`/api/v1/requests/${f.requestId}/messages`).set(auth(f.customer)).send({ body: `Latency probe ${i}` }).expect(201)),
    'POST /assistant/ask': await timeIt(100, () => f.http.post('/api/v1/assistant/ask').set(auth(f.customer)).send({ question: 'What is the status of my job?' }).expect(200)),
    'POST /jobs/:id/transitions (start)': await timeIt(20, async () => {
      const g = await jobIn(app, 'SCHEDULED');
      const { version } = await readJob(g);
      const t0 = performance.now();
      await g.http.post(`/api/v1/jobs/${g.jobId}/transitions`).set(auth(g.provider)).set('Idempotency-Key', key()).send({ action: 'start', expectedVersion: version }).expect(200);
      return performance.now() - t0;
    }),
  };
  await app.close();

  const report = {
    generatedAt: new Date().toISOString(),
    node: process.version,
    transitions: { probes, matchedTable: matched, unauthorisedProbes: blocked, unauthorisedBlocked: blockedOk },
    access: { checks: access.length, passed: accessOk },
    latencyMs: latency,
    failures,
  };
  console.log(`# SAHAIYA evaluation (${report.generatedAt})\n`);
  console.log('| Metric | Result |\n| --- | --- |');
  console.log(`| State-transition correctness | ${matched}/${probes} HTTP outcomes match the transition table |`);
  console.log(`| Blocked unauthorised actions | ${blockedOk}/${blocked} refused with a 4xx and no state change |`);
  console.log(`| Data-access isolation | ${accessOk}/${access.length} checks pass |`);
  console.log('\n| Request (in-process, includes DB) | n | p50 ms | p95 ms |\n| --- | --- | --- | --- |');
  for (const [k, v] of Object.entries(latency)) console.log(`| ${k} | ${v.n} | ${v.p50} | ${v.p95} |`);
  if (failures.length) console.log('\nFailures:\n' + failures.map((x) => `- ${x}`).join('\n'));
  if (out) writeFileSync(out, JSON.stringify(report, null, 2) + '\n');
  process.exit(failures.length ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
