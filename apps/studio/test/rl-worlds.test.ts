// RL in every environment: each scenario becomes a navigation task whose goals are its task
// points and the spots where the robot uses each object. Every goal must be solvable.
import { describe, expect, it } from 'vitest';
import { NavEnv, obsSize, type EnvSpec } from '../src/rl/env';
import { projectToEnvSpec } from '../src/rl/spec';
import { SCENARIOS, buildScenario } from '../src/scenarios/catalog';

/** Follows the planned-path bearing in the observation: what a perfect policy can do. */
/** Two simple drivers: one steers with gentle arcs, one turns on the spot then drives. */
function oracle(o: Float64Array, spec: EnvSpec, arcs: boolean): number {
  const n = spec.lidar.rays;
  const b = Math.atan2(o[n + 5], o[n + 6]);
  if (!arcs) return Math.abs(b) < 0.12 ? 0 : b > 0 ? 3 : 4;
  if (Math.abs(b) < 0.06) return 0;
  if (Math.abs(b) < 0.35) return b > 0 ? 1 : 2;
  return b > 0 ? 3 : 4;
}

function oracleRun(spec: EnvSpec, goal: { x: number; z: number }) {
  const r = drive(spec, goal, true);
  return r?.success ? r : drive(spec, goal, false);
}

function drive(spec: EnvSpec, goal: { x: number; z: number }, arcs: boolean) {
  const s: EnvSpec = { ...spec, goal, randomizeGoal: false, randomizeStart: false, maxSteps: 4000 };
  const env = new NavEnv(s, 1);
  let o = env.reset();
  for (let i = 0; i < s.maxSteps; i++) {
    const r = env.step(oracle(o, s, arcs));
    o = r.obs;
    if (r.done) return r;
  }
  return null;
}

describe('RL tasks for every environment', { timeout: 60000 }, () => {
  for (const info of SCENARIOS) {
    it(`${info.title}: goals cover tasks and objects, and every goal is solvable`, () => {
      const p = buildScenario(info.id);
      const spec = projectToEnvSpec(p);
      const tasks = p.scenario!.taskPoints.length;
      const goals = spec.goals ?? [];
      expect(goals.length).toBeGreaterThanOrEqual(tasks);
      expect(spec.guide).not.toBe(false);
      const env = new NavEnv(spec, 1);
      expect(env.reset().length).toBe(obsSize(spec));
      const failed: string[] = [];
      for (const g of goals) {
        const r = oracleRun(spec, g);
        if (!r?.success) failed.push(`(${g.x.toFixed(2)}, ${g.z.toFixed(2)}) ${r ? (r.collision ? 'collision' : 'timeout') : 'no result'}`);
      }
      if (failed.length) console.log(info.id, goals.length, failed.join('; '));
      expect(failed).toEqual([]);
    });
  }
});
