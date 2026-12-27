import { describe, it, expect } from 'vitest';
import { NavEnv, type EnvSpec } from '../src/rl/env';
import { PPOTrainer, evaluate, MLP } from '../src/rl/ppo';
import { projectToEnvSpec } from '../src/rl/spec';
import { starterProject, defaultRlConfig } from '../src/lib/defaults';
import { mulberry32 } from '../src/rl/env';

const open: EnvSpec = {
  bounds: { minX: -3, maxX: 3, minZ: -3, maxZ: 3 },
  rects: [],
  circles: [],
  agent: { x: 0, z: 2, yaw: 0, radius: 0.2, maxSpeed: 1, maxTurn: 1.8 },
  goal: { x: 0, z: -2 },
  goalRadius: 0.35,
  randomizeGoal: true,
  randomizeStart: false,
  maxSteps: 150,
  dt: 0.1,
  lidar: { rays: 8, range: 3, fovDeg: 270 },
  rewards: { progress: 1, success: 10, collision: -5, step: -0.01, turn: -0.002 },
};

describe('NavEnv', () => {
  it('drives forward along -z for yaw 0 and reaches a goal straight ahead', () => {
    const env = new NavEnv({ ...open, randomizeGoal: false }, 1);
    env.reset();
    let r;
    for (let i = 0; i < 60; i++) {
      r = env.step(0);
      if (r.done) break;
    }
    expect(r!.success).toBe(true);
    expect(env.z).toBeLessThan(-1.4);
  });

  it('detects walls with the lidar and collisions', () => {
    const env = new NavEnv({ ...open, randomizeGoal: false, rects: [{ x: 0, z: 0, hw: 2, hd: 0.1, yaw: 0 }] }, 1);
    const o = env.reset();
    const mid = Math.floor(open.lidar.rays / 2);
    // forward-ish rays see the wall at about 1.9 m (out of 3 m)
    expect(Math.min(o[mid - 1], o[mid])).toBeLessThan(0.7);
    let r;
    for (let i = 0; i < 60; i++) {
      r = env.step(0);
      if (r.done) break;
    }
    expect(r!.collision).toBe(true);
  });

  it('respects rotated rectangles', () => {
    const env = new NavEnv({ ...open, rects: [{ x: 0, z: 0, hw: 1, hd: 0.1, yaw: Math.PI / 2 }] }, 1);
    expect(env.collides(0, 0.8, 0.05)).toBe(true); // rotated: long along z
    expect(env.collides(0.8, 0, 0.05)).toBe(false);
  });
});

describe('MLP', () => {
  it('backprop matches finite differences', () => {
    const m = new MLP([3, 4, 2], mulberry32(3));
    const x = Float64Array.of(0.2, -0.5, 0.9);
    const loss = () => {
      const y = m.output(x);
      return y[0] * 0.7 - y[1] * 1.3;
    };
    const g = m.zeroGrads();
    m.backward(m.forward(x), Float64Array.of(0.7, -1.3), g);
    const W = m.layers[0].W;
    const eps = 1e-6;
    for (const k of [0, 5, 11]) {
      const w0 = W[k];
      W[k] = w0 + eps;
      const lp = loss();
      W[k] = w0 - eps;
      const lm = loss();
      W[k] = w0;
      expect(g[0].W[k]).toBeCloseTo((lp - lm) / (2 * eps), 5);
    }
  });
});

describe('PPO', () => {
  it('learns to reach random goals in an open room', () => {
    const cfg = { ...defaultRlConfig().ppo, iterations: 25, envs: 8, stepsPerEnv: 128, seed: 3 };
    const t = new PPOTrainer(open, cfg);
    const before = evaluate(open, t.policy(), 30);
    const pts = t.train();
    const after = evaluate(open, t.policy(), 30);
    expect(pts.length).toBe(25);
    expect(after.success).toBeGreaterThan(Math.max(0.6, before.success + 0.3));
  }, 120_000);
});

describe('path guidance', () => {
  it('lets the robot learn the cluttered starter room (goal behind furniture)', () => {
    const p = starterProject();
    const spec = projectToEnvSpec(p);
    const t = new PPOTrainer(spec, { ...p.rl.ppo, iterations: 60 });
    t.train();
    expect(evaluate(spec, t.policy(), 50).success).toBeGreaterThan(0.6);
  }, 300_000);

  it('measures distance around walls, not through them', () => {
    const wall: EnvSpec = { ...open, randomizeGoal: false, randomizeStart: false, goal: { x: 0, z: -2 }, rects: [{ x: 0, z: 0, hw: 2.2, hd: 0.1, yaw: 0 }] };
    const env = new NavEnv(wall, 1);
    env.reset();
    expect(env.pathDistance()).toBeGreaterThan(Math.hypot(0, 4) + 1);
  });
});

describe('project to env spec', () => {
  it('turns the starter room into walls, furniture and a goal', () => {
    const p = starterProject();
    const s = projectToEnvSpec(p);
    expect(s.rects.length).toBeGreaterThanOrEqual(5); // 4 walls + table + shelf
    expect(s.circles.length).toBe(1); // bin
    expect(s.goal).not.toBeNull();
    const env = new NavEnv(s, 1);
    env.reset();
    expect(env.collides(env.x, env.z, s.agent.radius)).toBe(false);
  });
});
