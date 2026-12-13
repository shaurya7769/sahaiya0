/**
 * Headless replay for CI and reports.
 *
 *   npm run replay -w apps/sim -- --pack home-cleaning-2bhk --job jobs/completed.json [--seed 7] [--out report.json]
 *   npm run replay -w apps/sim -- --pack home-cleaning-2bhk --api http://127.0.0.1:3000 --job-id <id>
 *     (reads SAHAIYA_TOKEN for the bearer token)
 *
 * Exits 1 when any scenario check fails, so it can gate a pipeline.
 */
import { readFileSync, writeFileSync } from 'fs';
import { resolve } from 'path';
import { replay } from '../src/engine';
import { parseWorldPack } from '../src/world-pack';
import type { JobRecord } from '../src/types';

const args = new Map<string, string>();
for (let i = 2; i < process.argv.length; i += 2) args.set(process.argv[i].replace(/^--/, ''), process.argv[i + 1]);
const root = resolve(import.meta.dirname, '..');

async function loadJob(): Promise<JobRecord> {
  if (args.has('job-id')) {
    const base = args.get('api') ?? 'http://127.0.0.1:3000';
    const res = await fetch(`${base}/api/v1/jobs/${args.get('job-id')}`, {
      headers: { authorization: `Bearer ${process.env.SAHAIYA_TOKEN ?? ''}` },
    });
    if (!res.ok) throw new Error(`API answered ${res.status} for job ${args.get('job-id')}`);
    return (await res.json()) as JobRecord;
  }
  return JSON.parse(readFileSync(resolve(root, args.get('job') ?? 'jobs/completed.json'), 'utf8'));
}

const pack = parseWorldPack(JSON.parse(readFileSync(resolve(root, 'packs', `${args.get('pack') ?? 'home-cleaning-2bhk'}.json`), 'utf8')));
const job = await loadJob();
const { report } = await replay(pack, job, args.has('seed') ? Number(args.get('seed')) : undefined);
const json = JSON.stringify(report, null, 2);
if (args.has('out')) writeFileSync(args.get('out')!, json + '\n');
console.log(json);
process.exit(report.passed ? 0 : 1);
