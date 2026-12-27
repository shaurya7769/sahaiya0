import { describe, it, expect } from 'vitest';
import { writeFileSync, mkdirSync } from 'node:fs';
import { starterProject, defaultRobotSpec, robotEntity, transform } from '../src/lib/defaults';
import { robotToUrdf, robotToSdf, robotToMjcf } from '../src/export/robot';
import { projectToSdfWorld, projectToMjcf, projectToWorldPack, worldPackToProject, isWorldPack } from '../src/export/world';
import { projectToUsda } from '../src/export/usda';
import { pythonPackage, trainingCsv } from '../src/export/policy';
import { projectToEnvSpec } from '../src/rl/spec';
import { NavEnv, mulberry32 } from '../src/rl/env';
import { PPOTrainer } from '../src/rl/ppo';
import { toRos, rpyToRos } from '../src/export/frames';

const OUT = process.env.SAHAIYA_EXPORT_DIR;

function project() {
  const p = starterProject();
  const armSpec = defaultRobotSpec({ name: 'Arm bot', arm: { ...defaultRobotSpec().arm, enabled: true }, wheels: { ...defaultRobotSpec().wheels, count: 4 }, caster: false });
  p.entities.push(robotEntity(armSpec, { transform: transform([2, 0, 2], [0, 45, 0]), rlRole: 'none' }));
  return p;
}

describe('frames', () => {
  it('maps three forward (-Z) to ROS +X and three right (+X) to ROS -Y', () => {
    expect(toRos([0, 0, -1])).toEqual([1, 0, 0]);
    expect(toRos([1, 0, 0])).toEqual([0, -1, 0]);
    expect(toRos([0, 1, 0])).toEqual([0, 0, 1]);
    // wheel visual: Y-aligned cylinder rotated about Z by 90° lies along three X = ROS Y axis
    const r = rpyToRos([0, 0, Math.PI / 2]);
    expect(Math.abs(Math.abs(r[0]) - Math.PI / 2)).toBeLessThan(1e-6);
  });
});

describe('text exporters', () => {
  const p = project();
  const robots = p.entities.filter((e) => e.kind === 'robot');
  const files: Record<string, string> = {
    'robot.urdf': robotToUrdf((robots[1] as never as { robot: never }).robot),
    'robot.sdf': robotToSdf((robots[1] as never as { robot: never }).robot),
    'robot.mjcf.xml': robotToMjcf((robots[1] as never as { robot: never }).robot),
    'diff.urdf': robotToUrdf((robots[0] as never as { robot: never }).robot),
    'scene.sdf': projectToSdfWorld(p),
    'scene.mjcf.xml': projectToMjcf(p),
    'scene.usda': projectToUsda(p),
    'worldpack.json': JSON.stringify(projectToWorldPack(p), null, 2),
  };

  it('produce well-formed documents', () => {
    expect(files['robot.urdf']).toContain('<joint name="arm_link_3_joint" type="revolute">');
    expect(files['robot.mjcf.xml']).toContain('<rangefinder');
    expect(files['scene.usda'].startsWith('#usda 1.0')).toBe(true);
    expect(files['scene.usda']).toContain('PhysicsArticulationRootAPI');
    const pack = JSON.parse(files['worldpack.json']);
    expect(isWorldPack(pack)).toBe(true);
    for (const o of pack.obstacles) {
      expect(o.x).toBeGreaterThanOrEqual(0);
      expect(o.x).toBeLessThanOrEqual(pack.size.w);
    }
    if (OUT) {
      mkdirSync(OUT, { recursive: true });
      for (const [k, v] of Object.entries(files)) writeFileSync(`${OUT}/${k}`, v);
    }
  });

  it('round-trips a World Pack into a trainable project', () => {
    const pack = projectToWorldPack(p);
    const q = worldPackToProject(pack);
    const spec = projectToEnvSpec(q);
    expect(spec.rects.length).toBeGreaterThanOrEqual(4 + pack.obstacles.length);
    const env = new NavEnv(spec, 1);
    env.reset();
    expect(env.collides(env.x, env.z, spec.agent.radius)).toBe(false);
  });

  it('writes a Python env that replays the same trajectory (checked by scripts/check-exports.py)', () => {
    const spec = projectToEnvSpec(p);
    const t = new PPOTrainer(spec, { ...p.rl.ppo, iterations: 1, envs: 2, stepsPerEnv: 32 });
    const pts = t.train();
    const policy = t.policy();
    const py = pythonPackage(spec, policy);
    expect(py).toContain('class NavCore');
    expect(trainingCsv(pts).split('\n')[0]).toContain('meanReturn');
    // reference trajectory for the Python check
    const env = new NavEnv(spec, 5);
    const traj: number[][] = [Array.from(env.reset().slice(0, 4))];
    const rng = mulberry32(11);
    const actions: number[] = [];
    for (let i = 0; i < 40; i++) {
      const a = Math.floor(rng() * 5);
      actions.push(a);
      const r = env.step(a);
      traj.push([env.x, env.z, env.yaw, r.reward]);
      if (r.done) break;
    }
    const randSeq = Array.from({ length: 5 }, mulberry32(123));
    if (OUT) {
      writeFileSync(`${OUT}/sahaiya_nav.py`, py);
      writeFileSync(`${OUT}/reference.json`, JSON.stringify({ actions, traj, randSeq }));
    }
  });
});
