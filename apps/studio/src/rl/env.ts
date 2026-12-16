// Top-down navigation environment used for reinforcement learning in the browser.
// The 3D scene is projected onto the floor (x, z): obstacles become oriented rectangles and
// circles, the robot is a unicycle (differential drive) with a planar lidar. Pure TypeScript,
// deterministic for a given seed, so it runs the same in a Web Worker, in tests and in Python
// (see the exported Gymnasium environment).

export interface Rect { x: number; z: number; hw: number; hd: number; yaw: number; label?: string }
export interface Circle { x: number; z: number; r: number; label?: string }

export interface EnvSpec {
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  rects: Rect[];
  circles: Circle[];
  agent: { x: number; z: number; yaw: number; radius: number; maxSpeed: number; maxTurn: number };
  goal: { x: number; z: number } | null;
  goalRadius: number;
  randomizeGoal: boolean;
  randomizeStart: boolean;
  maxSteps: number;
  dt: number;
  lidar: { rays: number; range: number; fovDeg: number };
  rewards: { progress: number; success: number; collision: number; step: number; turn: number };
}

/** Discrete actions as (forward speed fraction, turn rate fraction). Positive turn = left. */
export const ACTIONS: [number, number][] = [
  [1, 0],
  [0.6, 0.8],
  [0.6, -0.8],
  [0, 1],
  [0, -1],
];
export const ACTION_NAMES = ['forward', 'forward-left', 'forward-right', 'turn-left', 'turn-right'];

export function obsSize(spec: EnvSpec): number {
  return spec.lidar.rays + 5;
}

export function obsSpec(spec: EnvSpec): string[] {
  return [
    ...Array.from({ length: spec.lidar.rays }, (_, i) => `lidar_${i} (distance / range, 0..1)`),
    'goal_distance / (2 * lidar range), clipped to 1',
    'sin(bearing to goal)',
    'cos(bearing to goal)',
    'last forward speed fraction',
    'last turn rate fraction',
  ];
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface StepResult {
  obs: Float64Array;
  reward: number;
  done: boolean;
  success: boolean;
  collision: boolean;
}

export class NavEnv {
  x = 0;
  z = 0;
  yaw = 0;
  gx = 0;
  gz = 0;
  steps = 0;
  lastV = 0;
  lastW = 0;
  prevDist = 0;
  ranges: Float64Array;
  private rand: () => number;

  constructor(readonly spec: EnvSpec, seed = 1) {
    this.rand = mulberry32(seed);
    this.ranges = new Float64Array(spec.lidar.rays);
  }

  reset(): Float64Array {
    const s = this.spec;
    const a = s.agent;
    let placed = false;
    if (s.randomizeStart) {
      for (let i = 0; i < 200 && !placed; i++) {
        const p = this.samplePoint(a.radius + 0.1);
        if (p) {
          this.x = p[0];
          this.z = p[1];
          placed = true;
        }
      }
      this.yaw = (this.rand() * 2 - 1) * Math.PI;
    }
    if (!placed) {
      this.x = a.x;
      this.z = a.z;
      this.yaw = a.yaw;
    }
    let goalSet = false;
    if (s.randomizeGoal || !s.goal) {
      for (let i = 0; i < 300 && !goalSet; i++) {
        const p = this.samplePoint(s.goalRadius + 0.05);
        if (p && Math.hypot(p[0] - this.x, p[1] - this.z) > Math.max(1.0, a.radius * 4)) {
          this.gx = p[0];
          this.gz = p[1];
          goalSet = true;
        }
      }
    }
    if (!goalSet) {
      this.gx = s.goal ? s.goal.x : this.x;
      this.gz = s.goal ? s.goal.z : this.z - 2;
    }
    this.steps = 0;
    this.lastV = 0;
    this.lastW = 0;
    this.prevDist = Math.hypot(this.gx - this.x, this.gz - this.z);
    return this.observe();
  }

  /** Area to sample starts and goals: the obstacles' extent (a walled room) or the floor. */
  private sampleArea() {
    const b = this.spec.bounds;
    const xs: number[] = [];
    const zs: number[] = [];
    for (const r of this.spec.rects) {
      const ext = Math.hypot(r.hw, r.hd);
      xs.push(r.x - ext, r.x + ext);
      zs.push(r.z - ext, r.z + ext);
    }
    for (const c of this.spec.circles) {
      xs.push(c.x - c.r, c.x + c.r);
      zs.push(c.z - c.r, c.z + c.r);
    }
    xs.push(this.spec.agent.x);
    zs.push(this.spec.agent.z);
    if (this.spec.goal) {
      xs.push(this.spec.goal.x);
      zs.push(this.spec.goal.z);
    }
    if (xs.length <= 2) return b;
    return {
      minX: Math.max(b.minX, Math.min(...xs)),
      maxX: Math.min(b.maxX, Math.max(...xs)),
      minZ: Math.max(b.minZ, Math.min(...zs)),
      maxZ: Math.min(b.maxZ, Math.max(...zs)),
    };
  }

  private samplePoint(clear: number): [number, number] | null {
    const a = this.sampleArea();
    const x = a.minX + clear + this.rand() * Math.max(a.maxX - a.minX - 2 * clear, 0.01);
    const z = a.minZ + clear + this.rand() * Math.max(a.maxZ - a.minZ - 2 * clear, 0.01);
    return this.collides(x, z, clear) ? null : [x, z];
  }

  collides(x: number, z: number, r: number): boolean {
    const b = this.spec.bounds;
    if (x - r < b.minX || x + r > b.maxX || z - r < b.minZ || z + r > b.maxZ) return true;
    for (const c of this.spec.circles) if (Math.hypot(x - c.x, z - c.z) < r + c.r) return true;
    for (const q of this.spec.rects) {
      const dx = x - q.x;
      const dz = z - q.z;
      const cs = Math.cos(q.yaw);
      const sn = Math.sin(q.yaw);
      // rotate into the rectangle frame (three.js yaw rotates x toward -z)
      const lx = cs * dx - sn * dz;
      const lz = sn * dx + cs * dz;
      const px = Math.max(-q.hw, Math.min(q.hw, lx));
      const pz = Math.max(-q.hd, Math.min(q.hd, lz));
      if (Math.hypot(lx - px, lz - pz) < r) return true;
    }
    return false;
  }

  /** Distance along a ray from (x, z) with world heading angle `ang` (three.js yaw convention). */
  castRay(x: number, z: number, ang: number, maxD: number): number {
    const dx = -Math.sin(ang);
    const dz = -Math.cos(ang);
    let best = maxD;
    const b = this.spec.bounds;
    if (dx > 1e-9) best = Math.min(best, (b.maxX - x) / dx);
    if (dx < -1e-9) best = Math.min(best, (b.minX - x) / dx);
    if (dz > 1e-9) best = Math.min(best, (b.maxZ - z) / dz);
    if (dz < -1e-9) best = Math.min(best, (b.minZ - z) / dz);
    for (const c of this.spec.circles) {
      const ox = x - c.x;
      const oz = z - c.z;
      const bq = ox * dx + oz * dz;
      const cq = ox * ox + oz * oz - c.r * c.r;
      const disc = bq * bq - cq;
      if (disc < 0) continue;
      const t = -bq - Math.sqrt(disc);
      if (t >= 0 && t < best) best = t;
      else if (cq < 0) best = 0;
    }
    for (const q of this.spec.rects) {
      const cs = Math.cos(q.yaw);
      const sn = Math.sin(q.yaw);
      const ox = x - q.x;
      const oz = z - q.z;
      const lx = cs * ox - sn * oz;
      const lz = sn * ox + cs * oz;
      const ldx = cs * dx - sn * dz;
      const ldz = sn * dx + cs * dz;
      let t0 = -Infinity;
      let t1 = Infinity;
      for (const [o, d, h] of [[lx, ldx, q.hw], [lz, ldz, q.hd]] as [number, number, number][]) {
        if (Math.abs(d) < 1e-12) {
          if (o < -h || o > h) { t0 = Infinity; break; }
        } else {
          let a1 = (-h - o) / d;
          let a2 = (h - o) / d;
          if (a1 > a2) [a1, a2] = [a2, a1];
          t0 = Math.max(t0, a1);
          t1 = Math.min(t1, a2);
        }
      }
      if (t0 <= t1 && t1 >= 0) {
        const t = Math.max(t0, 0);
        if (t < best) best = t;
      }
    }
    return Math.max(0, best);
  }

  observe(): Float64Array {
    const s = this.spec;
    const n = s.lidar.rays;
    const o = new Float64Array(n + 5);
    const fov = (s.lidar.fovDeg * Math.PI) / 180;
    for (let i = 0; i < n; i++) {
      const a = n === 1 ? 0 : -fov / 2 + (fov * i) / (n - 1);
      const d = this.castRay(this.x, this.z, this.yaw + a, s.lidar.range);
      this.ranges[i] = d;
      o[i] = d / s.lidar.range;
    }
    const gdx = this.gx - this.x;
    const gdz = this.gz - this.z;
    const dist = Math.hypot(gdx, gdz);
    const hx = -Math.sin(this.yaw);
    const hz = -Math.cos(this.yaw);
    // bearing: positive when the goal is to the left (counter-clockwise seen from above)
    const cross = hz * gdx - hx * gdz;
    const dot = hx * gdx + hz * gdz;
    const bearing = Math.atan2(cross, dot);
    o[n] = Math.min(dist / (2 * s.lidar.range), 1);
    o[n + 1] = Math.sin(bearing);
    o[n + 2] = Math.cos(bearing);
    o[n + 3] = this.lastV;
    o[n + 4] = this.lastW;
    return o;
  }

  step(action: number): StepResult {
    const s = this.spec;
    const [vf, wf] = ACTIONS[action] ?? ACTIONS[0];
    const v = vf * s.agent.maxSpeed;
    const w = wf * s.agent.maxTurn;
    // integrate in 2 sub-steps so fast robots don't tunnel through thin walls
    let collision = false;
    for (let k = 0; k < 2 && !collision; k++) {
      const h = s.dt / 2;
      this.yaw += w * h;
      const nx = this.x - Math.sin(this.yaw) * v * h;
      const nz = this.z - Math.cos(this.yaw) * v * h;
      if (this.collides(nx, nz, s.agent.radius)) collision = true;
      else {
        this.x = nx;
        this.z = nz;
      }
    }
    this.yaw = Math.atan2(Math.sin(this.yaw), Math.cos(this.yaw));
    this.lastV = vf;
    this.lastW = wf;
    this.steps++;
    const dist = Math.hypot(this.gx - this.x, this.gz - this.z);
    let reward = s.rewards.progress * (this.prevDist - dist) + s.rewards.step + s.rewards.turn * Math.abs(wf);
    this.prevDist = dist;
    const success = dist < s.goalRadius + s.agent.radius * 0.5;
    if (collision) reward += s.rewards.collision;
    if (success) reward += s.rewards.success;
    const done = collision || success || this.steps >= s.maxSteps;
    return { obs: this.observe(), reward, done, success, collision };
  }
}
