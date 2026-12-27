// Plays a trained policy in the 3D viewport: the robot drives itself to the goal using the
// same NavEnv the policy was trained on, with the lidar rays drawn in red.
import * as THREE from 'three';
import type { Project } from '../types';
import { NavEnv, obsSize } from './env';
import { Policy } from './ppo';
import { projectToEnvSpec, findAgent, findGoal } from './spec';

interface SlotLike { object: THREE.Object3D }

export class PolicyPlayer {
  private env: NavEnv | null = null;
  private policy: Policy | null = null;
  private agentId = '';
  private goalId = '';
  private acc = 0;
  private prev = { x: 0, z: 0, yaw: 0 };
  private pauseLeft = 0;
  episodes = 0;
  successes = 0;
  onEpisode?: (stats: { episodes: number; successes: number; success: boolean }) => void;

  start(project: Project): void {
    if (!project.policy) throw new Error('Train a policy first (Learn panel), or import a policy JSON.');
    const spec = projectToEnvSpec(project);
    // Policies trained before path guidance existed take only the lidar + 5 values.
    if (project.policy.obsSize === spec.lidar.rays + 5) spec.guide = false;
    const n = obsSize(spec);
    if (project.policy.obsSize !== n) {
      throw new Error(`This policy expects ${project.policy.obsSize} inputs but the robot's lidar now gives ${n}. Retrain it.`);
    }
    // The first episode starts exactly where the scene places the robot and the goal.
    this.env = new NavEnv({ ...spec, randomizeStart: false, randomizeGoal: spec.randomizeGoal && !spec.goal }, 4242);
    this.env.reset();
    this.policy = new Policy(project.policy);
    this.agentId = findAgent(project)?.id ?? '';
    this.goalId = findGoal(project)?.id ?? '';
    this.acc = 0;
    this.pauseLeft = 0;
    this.episodes = 0;
    this.successes = 0;
    this.prev = { x: this.env.x, z: this.env.z, yaw: this.env.yaw };
    this.randomSpec = { ...spec };
  }

  private randomSpec: ReturnType<typeof projectToEnvSpec> | null = null;

  stop(): void {
    this.env = null;
    this.policy = null;
  }

  tick(dt: number, slots: Map<string, SlotLike>, lidar: THREE.LineSegments): void {
    const env = this.env;
    const pol = this.policy;
    if (!env || !pol) return;
    if (this.pauseLeft > 0) {
      this.pauseLeft -= dt;
      if (this.pauseLeft <= 0) {
        // Next episodes use the training randomisation so you can see it generalise.
        if (this.randomSpec) this.env = new NavEnv({ ...this.randomSpec, randomizeStart: true }, 4242 + this.episodes);
        this.env!.reset();
        this.prev = { x: this.env!.x, z: this.env!.z, yaw: this.env!.yaw };
      }
    } else {
      this.acc += dt;
      const h = env.spec.dt;
      while (this.acc >= h && this.pauseLeft <= 0) {
        this.acc -= h;
        this.prev = { x: env.x, z: env.z, yaw: env.yaw };
        const r = env.step(pol.act(env.observe()));
        if (r.done) {
          this.episodes++;
          if (r.success) this.successes++;
          this.onEpisode?.({ episodes: this.episodes, successes: this.successes, success: r.success });
          this.pauseLeft = 0.8;
        }
      }
    }
    const e = this.env!;
    const a = this.pauseLeft > 0 ? 1 : Math.min(this.acc / e.spec.dt, 1);
    const x = this.prev.x + (e.x - this.prev.x) * a;
    const z = this.prev.z + (e.z - this.prev.z) * a;
    let dy = e.yaw - this.prev.yaw;
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    const yaw = this.prev.yaw + dy * a;
    const robot = slots.get(this.agentId)?.object;
    if (robot) {
      robot.position.x = x;
      robot.position.z = z;
      robot.rotation.set(0, yaw, 0);
    }
    const goal = slots.get(this.goalId)?.object;
    if (goal) {
      goal.position.x = e.gx;
      goal.position.z = e.gz;
    }
    // lidar rays
    const n = e.spec.lidar.rays;
    const fov = (e.spec.lidar.fovDeg * Math.PI) / 180;
    const y = ((robot?.userData.lidarHeight as number) ?? 0.25) + (robot ? robot.position.y : 0);
    const pts = new Float32Array(n * 6);
    for (let i = 0; i < n; i++) {
      const ang = yaw + (n === 1 ? 0 : -fov / 2 + (fov * i) / (n - 1));
      const d = e.ranges[i] ?? 0;
      pts.set([x, y, z, x - Math.sin(ang) * d, y, z - Math.cos(ang) * d], i * 6);
    }
    lidar.geometry.setAttribute('position', new THREE.BufferAttribute(pts, 3));
    lidar.geometry.computeBoundingSphere();
    lidar.visible = true;
  }
}
