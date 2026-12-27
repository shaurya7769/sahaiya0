// Turns a studio project into the top-down EnvSpec used for training.
// Obstacles: entities marked rlRole "obstacle", or any visible entity with physics that is not
// the agent or the goal and sits low enough to block a ground robot.

import type { Entity, Project, RobotEntity, RobotSpec } from '../types';
import { NavEnv, type Circle, type EnvSpec, type Rect } from './env';
import { primitiveHeight } from '../lib/defaults';

const D2R = Math.PI / 180;

export function footprintRadius(spec: RobotSpec): number {
  // A round base (robot vacuum) keeps its wheels inside the shell.
  if (spec.base.shape === 'cylinder') return Math.max(spec.base.width, spec.base.length) / 2 + 0.005;
  const halfW = spec.base.width / 2 + (spec.drive === 'differential' ? spec.wheels.width + 0.005 : 0);
  return Math.hypot(halfW, spec.base.length / 2) * 0.92;
}

export function findAgent(p: Project): RobotEntity | undefined {
  const robots = p.entities.filter((e): e is RobotEntity => e.kind === 'robot');
  return robots.find((r) => r.id === p.rl.agentId) ?? robots.find((r) => r.rlRole === 'agent') ?? robots[0];
}

export function findGoal(p: Project): Entity | undefined {
  return p.entities.find((e) => e.id === p.rl.goalId) ?? p.entities.find((e) => e.rlRole === 'goal');
}

/** Vertical extent [bottom, top] of an entity in metres, or null when unknown. */
function verticalExtent(e: Entity, p: Project): [number, number] | null {
  const y = e.transform.position[1];
  const sy = e.transform.scale[1];
  if (e.kind === 'primitive') {
    const h = primitiveHeight(e.shape, e.size) * sy;
    return [y - h / 2, y + h / 2];
  }
  if (e.kind === 'asset') {
    const b = p.assets.find((a) => a.id === e.assetId)?.bounds;
    if (!b) return null;
    return [y, y + b[1] * sy];
  }
  return null;
}

export function isObstacle(e: Entity, p: Project, agentId?: string, goalId?: string): boolean {
  if (!e.visible || e.id === agentId || e.id === goalId) return false;
  if (e.rlRole === 'goal' || e.rlRole === 'agent') return false;
  if (e.kind === 'light' || e.kind === 'screen') return false;
  if (e.rlRole === 'obstacle') return true;
  if (e.physics.body === 'none') return false;
  if (e.kind === 'robot') return true;
  const v = verticalExtent(e, p);
  if (!v) return false;
  return v[1] > 0.05 && v[0] < 0.6;
}

export function footprint(e: Entity, p: Project): Rect | Circle | null {
  const [x, , z] = e.transform.position;
  const [sx, , sz] = e.transform.scale;
  const yaw = e.transform.rotation[1] * D2R;
  const label = e.name;
  if (e.kind === 'primitive') {
    const s = e.size;
    switch (e.shape) {
      case 'sphere':
        return { x, z, r: s[0] * Math.max(sx, sz), label };
      case 'cylinder':
      case 'cone':
      case 'capsule':
        return { x, z, r: s[0] * Math.max(sx, sz), label };
      default:
        return { x, z, hw: (s[0] * sx) / 2, hd: (s[2] * sz) / 2, yaw, label };
    }
  }
  if (e.kind === 'asset') {
    const b = p.assets.find((a) => a.id === e.assetId)?.bounds;
    if (!b) return { x, z, r: 0.3, label };
    return { x, z, hw: (b[0] * sx) / 2, hd: (b[2] * sz) / 2, yaw, label };
  }
  if (e.kind === 'robot') return { x, z, r: footprintRadius(e.robot), label };
  return null;
}

export function projectToEnvSpec(p: Project): EnvSpec {
  const agent = findAgent(p);
  if (!agent) throw new Error('Add a robot to the scene first: reinforcement learning trains a robot to reach a goal.');
  const goal = findGoal(p);
  const rects: Rect[] = [];
  const circles: Circle[] = [];
  for (const e of p.entities) {
    if (!isObstacle(e, p, agent.id, goal?.id)) continue;
    const f = footprint(e, p);
    if (!f) continue;
    if ('r' in f) circles.push(f);
    else rects.push(f);
  }
  const half = p.environment.groundSize / 2;
  const lidar = agent.robot.sensors.lidar;
  const spec: EnvSpec = {
    bounds: p.scenario?.bounds ? { ...p.scenario.bounds } : { minX: -half, maxX: half, minZ: -half, maxZ: half },
    rects,
    circles,
    agent: {
      x: agent.transform.position[0],
      z: agent.transform.position[2],
      yaw: agent.transform.rotation[1] * D2R,
      radius: footprintRadius(agent.robot),
      maxSpeed: agent.robot.maxSpeed,
      maxTurn: agent.robot.maxTurnRate,
    },
    goal: goal ? { x: goal.transform.position[0], z: goal.transform.position[2] } : null,
    goalRadius: p.rl.goalRadius,
    randomizeGoal: p.rl.randomizeGoal || !goal,
    randomizeStart: p.rl.randomizeStart,
    maxSteps: p.rl.maxSteps,
    dt: p.rl.dt,
    lidar: {
      rays: lidar.enabled ? Math.max(3, Math.min(lidar.rays, 64)) : 9,
      range: lidar.enabled ? lidar.range : 3,
      fovDeg: lidar.enabled ? lidar.fovDeg : 180,
    },
    rewards: { ...p.rl.rewards },
  };
  if (p.scenario) {
    const probe = new NavEnv({ ...spec, guide: true }, 1);
    spec.goals = scenarioGoals(p, rects, circles, footprintRadius(agent.robot), probe.reachableFromStart());
  }
  return spec;
}

function hits(x: number, z: number, r: number, rects: Rect[], circles: Circle[]): boolean {
  for (const c of circles) if (Math.hypot(x - c.x, z - c.z) < r + c.r) return true;
  for (const q of rects) {
    const dx = x - q.x, dz = z - q.z, cs = Math.cos(q.yaw), sn = Math.sin(q.yaw);
    const lx = cs * dx - sn * dz, lz = sn * dx + cs * dz;
    const px = Math.max(-q.hw, Math.min(q.hw, lx)), pz = Math.max(-q.hd, Math.min(q.hd, lz));
    if (Math.hypot(lx - px, lz - pz) < r) return true;
  }
  return false;
}

/**
 * RL goals for a scenario: every task point and every spot where the robot uses an object,
 * moved to the nearest free spot the robot fits in (an object's own spot is inside furniture).
 */
export function scenarioGoals(p: Project, rects: Rect[], circles: Circle[], radius: number, reachable?: (x: number, z: number) => boolean): { x: number; z: number }[] {
  const s = p.scenario!;
  const r = radius + 0.05;
  const b = s.bounds;
  const snap = (x0: number, z0: number, max: number) => {
    // prefer a spot the robot can actually drive to; fall back to any free spot
    return snapTo(x0, z0, max, true) ?? snapTo(x0, z0, max, false);
  };
  const snapTo = (x0: number, z0: number, max: number, mustReach: boolean) => {
    for (let d = 0; d <= max + 1e-9; d += 0.05) {
      const n = d === 0 ? 1 : Math.max(8, Math.round((2 * Math.PI * d) / 0.05));
      for (let k = 0; k < n; k++) {
        const a = (k / n) * 2 * Math.PI;
        const x = x0 + d * Math.cos(a), z = z0 + d * Math.sin(a);
        const out = b && (x - r < b.minX || x + r > b.maxX || z - r < b.minZ || z + r > b.maxZ);
        if (!out && !hits(x, z, r, rects, circles) && (!mustReach || !reachable || reachable(x, z))) return { x: +x.toFixed(3), z: +z.toFixed(3) };
      }
    }
    return null;
  };
  // Each goal is a list of candidates in order of preference; the first one the robot can reach wins.
  const groups: { x: number; z: number }[][] = s.taskPoints.map((t) => [snap(t.x, t.z, 0.6)].filter((q): q is { x: number; z: number } => !!q));
  for (const f of s.functions ?? []) {
    // the sides of a table or bed; the front of an appliance; next to a small item
    const max = f.use === 'reach' ? radius + s.minClearance + 0.75 : 0.3;
    groups.push(f.stands.map((q) => snap(q.x, q.z, max)).filter((q): q is { x: number; z: number } => !!q));
  }
  const out: { x: number; z: number }[] = [];
  for (const cands of groups) {
    const best = cands.find((q) => !reachable || reachable(q.x, q.z)) ?? cands[0];
    if (best && !out.some((o) => Math.hypot(o.x - best.x, o.z - best.z) < 0.2)) out.push(best);
  }
  return out;
}
