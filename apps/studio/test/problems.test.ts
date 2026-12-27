import { describe, expect, it } from 'vitest';
import { SCENARIOS, buildScenario, problemPlacement } from '../src/scenarios/catalog';
import { PROBLEMS } from '../src/scenarios/problems';
import { checkScenario } from '../src/scenarios/checks';
import { projectToEnvSpec } from '../src/rl/spec';
import { NavEnv, type EnvSpec } from '../src/rl/env';

function drive(spec: EnvSpec, goal: { x: number; z: number }, arcs: boolean) {
  const s: EnvSpec = { ...spec, goal, randomizeGoal: false, randomizeStart: false, maxSteps: 4000 };
  const env = new NavEnv(s, 1);
  let o = env.reset();
  const n = s.lidar.rays;
  for (let i = 0; i < s.maxSteps; i++) {
    const b = Math.atan2(o[n + 5], o[n + 6]);
    const a = !arcs ? (Math.abs(b) < 0.12 ? 0 : b > 0 ? 3 : 4) : Math.abs(b) < 0.06 ? 0 : Math.abs(b) < 0.35 ? (b > 0 ? 1 : 2) : b > 0 ? 3 : 4;
    const r = env.step(a);
    o = r.obs;
    if (r.done) return r.success;
  }
  return false;
}

describe('real-life problems', { timeout: 300000 }, () => {
  it('every world has at least two problems', () => {
    for (const s of SCENARIOS) expect(PROBLEMS[s.id]?.length ?? 0, s.id).toBeGreaterThanOrEqual(2);
  });
  for (const s of SCENARIOS) {
    it(`${s.title}: every problem is placed, passes every check and is solvable`, () => {
      const failed: string[] = [];
      for (const def of PROBLEMS[s.id] ?? []) {
        if (!problemPlacement(s.id, def.id)) { failed.push(`${def.id}: no valid spot`); continue; }
        const p = buildScenario(s.id, 'standard', 1, def.id);
        const bad = checkScenario(p).filter((c) => !c.ok);
        if (bad.length) failed.push(`${def.id}: ${bad.map((b) => b.name).join(', ')}`);
        const spec = projectToEnvSpec(p);
        const t = p.scenario!.taskPoints.find((k) => k.label.startsWith('Problem:'))!;
        const g = spec.goals!.reduce((a, b) => (Math.hypot(b.x - t.x, b.z - t.z) < Math.hypot(a.x - t.x, a.z - t.z) ? b : a));
        if (!drive(spec, g, true) && !drive(spec, g, false)) failed.push(`${def.id}: RL goal not reached`);
      }
      expect(failed).toEqual([]);
    });
  }

  it('problems combine with instances and still pass every check', () => {
    const bad: string[] = [];
    for (const s of SCENARIOS) {
      const def = PROBLEMS[s.id][0];
      const p = buildScenario(s.id, 'busy', 3, def.id);
      for (const c of checkScenario(p)) if (!c.ok) bad.push(`${s.id}/${def.id}: ${c.name}`);
    }
    expect(bad).toEqual([]);
  });
});

describe('real-world grounding', () => {
  it('every world names the real deployment it mirrors, with a source', async () => {
    const { PRECEDENTS } = await import('../src/scenarios/problems');
    const { SCENARIOS } = await import('../src/scenarios/catalog');
    for (const s of SCENARIOS) {
      const c = PRECEDENTS[s.id];
      expect(c, s.id).toBeTruthy();
      expect(c.source.startsWith('https://'), s.id).toBe(true);
    }
  });
});
