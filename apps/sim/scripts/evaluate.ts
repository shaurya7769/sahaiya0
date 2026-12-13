/**
 * Replay determinism: every bundled pack × sample job × seed is replayed twice and must give the
 * same digest; different seeds must give different traces.
 *
 *   npm run evaluate -w apps/sim [-- --out report.json]
 */
import { readdirSync, readFileSync, writeFileSync } from 'fs';
import { resolve } from 'path';
import { replay } from '../src/engine';
import { parseWorldPack } from '../src/world-pack';
import type { JobRecord } from '../src/types';

const root = resolve(import.meta.dirname, '..');
const packs = readdirSync(resolve(root, 'packs')).map((f) => parseWorldPack(JSON.parse(readFileSync(resolve(root, 'packs', f), 'utf8'))));
const jobs = readdirSync(resolve(root, 'jobs')).map((f) => JSON.parse(readFileSync(resolve(root, 'jobs', f), 'utf8')) as JobRecord);
const seeds = [1, 2, 3, 42, 2026];

let runs = 0;
let identical = 0;
let seedPairs = 0;
let seedDistinct = 0;
let passedChecks = 0;
const failures: string[] = [];
const ms: number[] = [];
for (const pack of packs) {
  for (const job of jobs) {
    const digests = new Map<number, string>();
    for (const seed of seeds) {
      const t0 = performance.now();
      const a = await replay(pack, job, seed);
      ms.push(performance.now() - t0);
      const b = await replay(pack, job, seed);
      runs++;
      if (a.report.digest === b.report.digest && JSON.stringify(a.report) === JSON.stringify(b.report)) identical++;
      else failures.push(`${pack.id} / ${job.id} / seed ${seed}: two runs differ`);
      if (a.report.passed) passedChecks++;
      digests.set(seed, a.report.digest);
    }
    const ds = [...digests.values()];
    for (let i = 0; i < ds.length; i++)
      for (let j = i + 1; j < ds.length; j++) {
        seedPairs++;
        if (ds[i] !== ds[j]) seedDistinct++;
        else failures.push(`${pack.id} / ${job.id}: seeds ${seeds[i]} and ${seeds[j]} gave the same trace`);
      }
  }
}
ms.sort((a, b) => a - b);
const report = {
  packs: packs.map((p) => `${p.id}@${p.version}`),
  jobs: jobs.map((j) => j.id),
  seeds,
  repeatedRuns: { total: runs, identical },
  seedSensitivity: { pairs: seedPairs, distinct: seedDistinct },
  scenarioChecksPassed: { runs, passed: passedChecks },
  replayMs: { p50: Math.round(ms[Math.floor(ms.length / 2)]), p95: Math.round(ms[Math.floor(ms.length * 0.95)]) },
  failures,
};
console.log('| Metric | Result |\n| --- | --- |');
console.log(`| Replay determinism | ${identical}/${runs} repeated runs give an identical report and digest |`);
console.log(`| Seed sensitivity | ${seedDistinct}/${seedPairs} seed pairs give different traces |`);
console.log(`| Scenario checks | ${passedChecks}/${runs} runs pass clearance, contact and time checks |`);
console.log(`| Replay time | p50 ${report.replayMs.p50} ms, p95 ${report.replayMs.p95} ms per run |`);
if (failures.length) console.log('\nFailures:\n' + failures.map((f) => `- ${f}`).join('\n'));
const outIdx = process.argv.indexOf('--out');
if (outIdx > 0) writeFileSync(process.argv[outIdx + 1], JSON.stringify(report, null, 2) + '\n');
process.exit(failures.length ? 1 : 0);
