import RAPIER from '@dimforge/rapier3d-compat';
import { GridPlanner } from './planner';
import { fnv1a, seeded } from './random';
import type { Check, JobRecord, Marker, Point, RunResult, Sample, WorldPack } from './types';

let rapierReady: Promise<void> | null = null;
export const initPhysics = () => (rapierReady ??= RAPIER.init());

const round = (v: number, dp = 3) => Math.round(v * 10 ** dp) / 10 ** dp;

/**
 * Replays a recorded job inside a World Pack. Each job event drives a phase of the simulated
 * visit: `start` sends the provider through every task point, `requestRework` sends them back to
 * one, `submitCompletion` returns them to the entrance. Rapier holds the static geometry and is
 * queried every step for the true clearance between the actor and the nearest obstacle.
 *
 * Fixed step + seeded randomness means the same (pack, job, seed) always yields the same report.
 */
export async function replay(pack: WorldPack, job: JobRecord, seedOverride?: number): Promise<RunResult> {
  await initPhysics();
  const seed = seedOverride ?? pack.clock.seed;
  const rand = seeded(seed);
  const dt = 1 / pack.clock.stepHz;
  const actor = pack.actors[0];

  const world = new RAPIER.World({ x: 0, y: 0, z: 0 });
  for (const o of pack.obstacles) {
    const h = o.h ?? 1;
    world.createCollider(RAPIER.ColliderDesc.cuboid(o.w / 2, h / 2, o.d / 2).setTranslation(o.x, h / 2, o.z));
  }
  // Floor boundary walls, so leaving the plan counts as a contact.
  const { w, d } = pack.size;
  for (const [x, z, hw, hd] of [[w / 2, -0.05, w / 2, 0.05], [w / 2, d + 0.05, w / 2, 0.05], [-0.05, d / 2, 0.05, d / 2], [w + 0.05, d / 2, 0.05, d / 2]]) {
    world.createCollider(RAPIER.ColliderDesc.cuboid(hw, 1.5, hd).setTranslation(x, 1.5, z));
  }

  // Build the broad phase once so scene queries see the static colliders.
  world.step();

  // 5 cm grid; half a cell of margin keeps the measured clearance above the limit after discretisation.
  const planner = new GridPlanner(pack.size, pack.obstacles, actor.radiusM + pack.evaluator.minClearanceM + 0.025, 0.05);
  const clearanceAt = (p: Point): number => {
    const hit = world.projectPoint({ x: p.x, y: 0.25, z: p.z }, true, undefined);
    if (!hit) return Infinity;
    if (hit.isInside) return -actor.radiusM;
    return Math.hypot(hit.point.x - p.x, hit.point.z - p.z) - actor.radiusM;
  };

  let t = 0;
  let pos: Point = { ...pack.start };
  let pathLength = 0;
  let travelTime = 0;
  let taskTime = 0;
  let minClearance = clearanceAt(pos);
  let contacts = 0;
  let nextSample = 0;
  let phase = 'waiting';
  const samples: Sample[] = [];
  const markers: Marker[] = [];

  const sample = (force = false) => {
    if (force || t >= nextSample) {
      samples.push({ t: round(t, 2), x: round(pos.x), z: round(pos.z), phase });
      nextSample = Math.floor(t) + 1;
    }
  };

  const walkTo = (target: Point) => {
    const path = planner.plan(pos, target);
    // Seeded walking pace: ±10% of the nominal speed for this leg.
    const speed = actor.speedMps * (0.9 + rand() * 0.2);
    for (const wp of path) {
      while (Math.hypot(wp.x - pos.x, wp.z - pos.z) > 1e-6) {
        const dist = Math.hypot(wp.x - pos.x, wp.z - pos.z);
        const step = Math.min(dist, speed * dt);
        pos = { x: pos.x + ((wp.x - pos.x) / dist) * step, z: pos.z + ((wp.z - pos.z) / dist) * step };
        pathLength += step;
        t += dt;
        travelTime += dt;
        const c = clearanceAt(pos);
        if (c < minClearance) minClearance = c;
        if (c < 0) contacts++;
        sample();
      }
    }
  };

  const dwell = (range: [number, number], factor = 1) => {
    const secs = (range[0] + rand() * (range[1] - range[0])) * factor;
    t += secs;
    taskTime += secs;
    sample(true);
  };

  for (const e of job.events) {
    markers.push({ t: round(t, 2), action: e.action, label: e.note ? `${e.action}: ${e.note}` : e.action });
    switch (e.action) {
      case 'start':
        phase = 'travel';
        walkTo(pack.site);
        for (const tp of pack.taskPoints) {
          phase = `travel → ${tp.label}`;
          walkTo(tp);
          phase = tp.label;
          dwell(tp.dwellS);
        }
        break;
      case 'requestRework': {
        const tp = pack.taskPoints[Math.floor(rand() * pack.taskPoints.length)];
        phase = `rework → ${tp.label}`;
        walkTo(tp);
        dwell(tp.dwellS, 0.5);
        break;
      }
      case 'submitCompletion':
        phase = 'returning';
        walkTo(pack.site);
        phase = 'awaiting confirmation';
        break;
      default:
        phase = e.toStatus.toLowerCase();
    }
    sample(true);
  }
  world.free();

  const metrics = {
    pathLengthM: round(pathLength, 2),
    travelTimeS: round(travelTime, 1),
    taskTimeS: round(taskTime, 1),
    totalTimeS: round(t, 1),
    minClearanceM: round(Number.isFinite(minClearance) ? minClearance : 99, 3),
    contacts,
  };
  const started = job.events.some((e) => e.action === 'start');
  const checks: Check[] = [
    { name: 'job-replayed', passed: job.events.length > 0, detail: `${job.events.length} recorded events replayed` },
    { name: 'no-contact', passed: contacts === 0, detail: `${contacts} steps in contact with an obstacle or wall` },
    {
      name: 'clearance',
      passed: metrics.minClearanceM >= pack.evaluator.minClearanceM,
      detail: `minimum clearance ${metrics.minClearanceM} m (needs ≥ ${pack.evaluator.minClearanceM} m)`,
    },
    {
      name: 'on-site-time',
      passed: !started || metrics.taskTimeS <= pack.evaluator.maxTaskTimeS,
      detail: `${metrics.taskTimeS} s of work (limit ${pack.evaluator.maxTaskTimeS} s)`,
    },
  ];
  const digest = fnv1a(JSON.stringify([pack.id, pack.version, seed, samples, markers]));
  return {
    report: {
      scenario: { id: pack.id, version: pack.version, title: pack.title },
      seed,
      jobId: job.id,
      eventsReplayed: job.events.length,
      metrics,
      checks,
      passed: checks.every((c) => c.passed),
      digest,
    },
    samples,
    markers,
  };
}
