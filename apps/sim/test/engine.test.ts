import { readFileSync, readdirSync } from 'fs';
import { describe, expect, it } from 'vitest';
import { replay } from '../src/engine';
import { GridPlanner } from '../src/planner';
import { parseWorldPack } from '../src/world-pack';
import type { JobRecord } from '../src/types';

const pack = (name: string) => parseWorldPack(JSON.parse(readFileSync(new URL(`../packs/${name}.json`, import.meta.url), 'utf8')));
const ev = (action: string, toStatus: string, note?: string) => ({ action, toStatus, createdAt: '2026-12-13T10:00:00Z', note });
const completedJob: JobRecord = {
  id: 'job-1',
  status: 'COMPLETED',
  events: [ev('acceptQuote', 'SCHEDULED'), ev('start', 'IN_PROGRESS'), ev('submitCompletion', 'COMPLETION_SUBMITTED'), ev('confirmCompletion', 'COMPLETED')],
};

describe('World Pack contract', () => {
  it('accepts every bundled pack', () => {
    for (const p of ['home-cleaning-2bhk', 'home-cooking-kitchen', 'corridor-delivery', 'warehouse-picking', 'hospital-ward', 'office-delivery']) expect(pack(p).units).toBe('metre');
  });

  it('rejects wrong units, missing fields and points off the floor', () => {
    const good = JSON.parse(readFileSync(new URL('../packs/home-cleaning-2bhk.json', import.meta.url), 'utf8'));
    expect(() => parseWorldPack({ ...good, units: 'feet' })).toThrow(/units/);
    const { evaluator: _e, ...noEvaluator } = good;
    expect(() => parseWorldPack(noEvaluator)).toThrow(/evaluator/);
    expect(() => parseWorldPack({ ...good, site: { x: 50, z: 1 } })).toThrow(/outside/);
    expect(() => parseWorldPack({ ...good, taskPoints: [{ ...good.taskPoints[0], dwellS: [10, 5] }] })).toThrow(/reversed/);
  });
});

describe('planner', () => {
  it('routes around a wall instead of through it', () => {
    const p = new GridPlanner({ w: 6, d: 4 }, [{ x: 3, z: 1.5, w: 0.2, d: 3, label: 'wall' }], 0.3);
    const path = p.plan({ x: 1, z: 1 }, { x: 5, z: 1 });
    expect(path.some((pt) => pt.z > 3)).toBe(true);
  });
});

describe('replay', () => {
  it('runs every bundled pack end to end with no contacts', { timeout: 120000 }, async () => {
    const names = readdirSync(new URL('../packs/', import.meta.url)).filter((f) => f.endsWith('.json')).map((f) => f.replace(/\.json$/, ''));
    expect(names.length).toBeGreaterThanOrEqual(23);
    const failed: string[] = [];
    for (const name of names) {
      let report;
      try {
        ({ report } = await replay(pack(name), completedJob));
      } catch (e) {
        failed.push(`${name}: ${(e as Error).message}`);
        continue;
      }
      if (report.metrics.contacts) failed.push(`${name}: ${report.metrics.contacts} contacts`);
      if (!report.passed) failed.push(`${name}: ${JSON.stringify(report.checks.filter((c) => !c.passed))}`);
    }
    expect(failed).toEqual([]);
  });

  it('replays a completed job and passes the scenario checks', async () => {
    const world = pack('home-cleaning-2bhk');
    const { report, samples, markers } = await replay(world, completedJob);
    expect(report.passed).toBe(true);
    expect(report.metrics.contacts).toBe(0);
    expect(report.metrics.minClearanceM).toBeGreaterThanOrEqual(world.evaluator.minClearanceM);
    expect(report.metrics.taskTimeS).toBeGreaterThan(2160);
    expect(markers.map((m) => m.action)).toEqual(['acceptQuote', 'start', 'submitCompletion', 'confirmCompletion']);
    expect(samples.at(-1)!.phase).toBe('completed');
  });

  it('is deterministic for the same seed and changes with a different one', async () => {
    const a = await replay(pack('home-cleaning-2bhk'), completedJob, 42);
    const b = await replay(pack('home-cleaning-2bhk'), completedJob, 42);
    const c = await replay(pack('home-cleaning-2bhk'), completedJob, 43);
    expect(b.report).toEqual(a.report);
    expect(c.report.digest).not.toBe(a.report.digest);
  });

  it('fails the time check when rework pushes on-site work over the limit', async () => {
    const reworked: JobRecord = {
      ...completedJob,
      events: [...completedJob.events.slice(0, 3), ev('requestRework', 'IN_PROGRESS', 'Bathroom missed'), ...Array(6).fill(ev('requestRework', 'IN_PROGRESS')), ev('submitCompletion', 'COMPLETION_SUBMITTED')],
    };
    const { report } = await replay(pack('home-cleaning-2bhk'), reworked);
    expect(report.checks.find((c) => c.name === 'on-site-time')!.passed).toBe(false);
    expect(report.passed).toBe(false);
  });

  it('a cancelled job never travels', async () => {
    const { report } = await replay(pack('corridor-delivery'), { id: 'j', status: 'CANCELLED', events: [ev('acceptQuote', 'SCHEDULED'), ev('cancel', 'CANCELLED')] });
    expect(report.metrics.pathLengthM).toBe(0);
    expect(report.passed).toBe(true);
  });

  it('keeps the robot clear of corridor obstacles', async () => {
    const { report } = await replay(pack('corridor-delivery'), completedJob);
    expect(report.checks.find((c) => c.name === 'clearance')!.passed).toBe(true);
    expect(report.metrics.pathLengthM).toBeGreaterThan(18);
  });
});
