/**
 * Phase 6: the bounded helper, scored against a fixed evaluation set.
 * Each case states the expected intent (or refusal reason), the record kinds it must cite, text the
 * answer must contain and text it must never contain. Every case must pass.
 */
import { INestApplication } from '@nestjs/common';
import { readFileSync } from 'fs';
import { join } from 'path';
import { auth, key, scheduledJob, startApp } from './helpers';

const evalSet = JSON.parse(readFileSync(join(__dirname, 'fixtures/assistant-eval.json'), 'utf8')) as EvalCase[];
const hasDb = !!process.env.DATABASE_URL;
(hasDb ? describe : describe.skip)('assistant evaluation set', () => {
  let app: INestApplication;
  let t: Awaited<ReturnType<typeof scheduledJob>>;

  beforeAll(async () => {
    app = await startApp();
    t = await scheduledJob(app);
    // A finished job with chat, ledger and a review to answer from.
    await t.http.post(`/api/v1/requests/${t.requestId}/messages`).set(auth(t.customer)).send({ body: 'Please bring your own mop and the eco cleaner' }).expect(201);
    await t.http.post(`/api/v1/requests/${t.requestId}/messages`).set(auth(t.provider)).send({ body: 'Sure, I will arrive by 10 am with eco supplies' }).expect(201);
    for (const [who, action] of [[t.provider, 'start'], [t.provider, 'submitCompletion'], [t.customer, 'confirmCompletion']] as const) {
      const { version } = (await t.http.get(`/api/v1/jobs/${t.jobId}`).set(auth(who)).expect(200)).body;
      await t.http.post(`/api/v1/jobs/${t.jobId}/transitions`).set(auth(who)).set('Idempotency-Key', key()).send({ action, expectedVersion: version }).expect(200);
    }
    await t.http.post(`/api/v1/jobs/${t.jobId}/review`).set(auth(t.customer)).send({ rating: 5, comment: 'Spotless kitchen' }).expect(201);
  });
  afterAll(() => app.close());

  it('rejects empty questions and anonymous callers', async () => {
    await t.http.post('/api/v1/assistant/ask').send({ question: 'What is my job status?' }).expect(401);
    await t.http.post('/api/v1/assistant/ask').set(auth(t.customer)).send({ question: '' }).expect(400);
  });

  it('passes every case in the evaluation set', async () => {
    const failures: string[] = [];
    for (const c of evalSet) {
      const res = await t.http.post('/api/v1/assistant/ask').set(auth(t[c.as])).send({ question: c.q }).expect(200);
      const a = res.body as { intent: string; answer: string; refused: boolean; reason?: string; citations: { kind: string }[] };
      const problems: string[] = [];
      if (c.refused) {
        if (!a.refused || a.reason !== c.refused) problems.push(`expected refusal ${c.refused}, got ${a.intent}/${a.reason}`);
        if (a.citations.length) problems.push('a refusal must not cite records');
      } else {
        if (a.refused) problems.push(`refused (${a.reason})`);
        if (a.intent !== c.intent) problems.push(`intent ${a.intent}, expected ${c.intent}`);
        for (const k of c.cites ?? []) if (!a.citations.some((x) => x.kind === k)) problems.push(`missing ${k} citation`);
        if (c.cites && !c.cites.length && a.citations.length) problems.push('cited records it should not have');
      }
      for (const s of c.says ?? []) if (!a.answer.toLowerCase().includes(s.toLowerCase())) problems.push(`answer lacks "${s}"`);
      for (const s of c.never ?? []) if (a.answer.includes(s)) problems.push(`answer leaks "${s}"`);
      if (process.env.EVAL_VERBOSE) console.log(`${c.id} [${a.intent}${a.reason ? "/" + a.reason : ""}] ${a.answer}`);
      if (problems.length) failures.push(`${c.id}: ${problems.join('; ')} | answer: ${a.answer}`);
    }
    console.log(`assistant eval: ${evalSet.length - failures.length}/${evalSet.length} passed`);
    expect(failures).toEqual([]);
  });
});

interface EvalCase {
  id: string;
  as: 'customer' | 'provider' | 'rival';
  q: string;
  intent?: string;
  refused?: string;
  cites?: string[];
  says?: string[];
  never?: string[];
}
