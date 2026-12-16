// Turns a studio project into the top-down EnvSpec used for training.
// Obstacles: entities marked rlRole "obstacle", or any visible entity with physics that is not
// the agent or the goal and sits low enough to block a ground robot.

import type { Entity, Project, RobotEntity, RobotSpec } from '../types';
import type { Circle, EnvSpec, Rect } from './env';
import { primitiveHeight } from '../lib/defaults';

const D2R = Math.PI / 180;

export function footprintRadius(spec: RobotSpec): number {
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
  return {
    bounds: { minX: -half, maxX: half, minZ: -half, maxZ: half },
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
}
