// Reinforcement-learning exports: policy weights, training curve, environment spec and a Python
// package (Gymnasium env identical to the in-browser NavEnv, NumPy policy runner, PyTorch/ONNX export).
import type { PolicyWeights, Project, TrainingPoint } from '../types';
import type { EnvSpec } from '../rl/env';
import { ACTIONS, ACTION_NAMES } from '../rl/env';

export function trainingCsv(points: TrainingPoint[]): string {
  const cols: (keyof TrainingPoint)[] = ['iteration', 'steps', 'meanReturn', 'successRate', 'collisionRate', 'meanLength', 'policyLoss', 'valueLoss', 'entropy', 'seconds'];
  return [cols.join(','), ...points.map((p) => cols.map((c) => +(+p[c]).toFixed(6)).join(','))].join('\n') + '\n';
}

export function envConfigJson(spec: EnvSpec, p: Project): string {
  return JSON.stringify(
    { format: 'sahaiya-nav-env-v1', project: p.name, actions: ACTIONS.map((a, i) => ({ name: ACTION_NAMES[i], forward: a[0], turn: a[1] })), spec, ppo: p.rl.ppo },
    null,
    2,
  );
}

export function policyJson(w: PolicyWeights): string {
  return JSON.stringify(w);
}

/** Single-file Python module. Needs numpy; gymnasium, torch and onnx are optional. */
export function pythonPackage(spec: EnvSpec, policy?: PolicyWeights): string {
  return `"""SAHAIYA Sim Studio navigation environment and policy (generated).

Same physics, lidar and rewards as the browser trainer, so a policy trained in the studio
behaves the same here, and you can keep training it with Stable-Baselines3 / CleanRL.

    pip install numpy gymnasium           # env + NumPy policy
    pip install torch onnx                # optional: PyTorch model and ONNX export

    python sahaiya_nav.py --episodes 5            # run the exported policy
    python sahaiya_nav.py --onnx policy.onnx      # export the policy to ONNX
    python sahaiya_nav.py --sb3 100000            # keep training with Stable-Baselines3 PPO

Frame: top-down floor plane (x, z) of the studio scene, yaw 0 faces -z (three.js convention).
"""
import json, math, argparse
import numpy as np

SPEC = json.loads(r'''${JSON.stringify(spec)}''')
POLICY = json.loads(r'''${policy ? JSON.stringify(policy) : 'null'}''')
ACTIONS = ${JSON.stringify(ACTIONS)}
ACTION_NAMES = ${JSON.stringify(ACTION_NAMES)}


def mulberry32(seed):
    a = seed & 0xFFFFFFFF
    def rand():
        nonlocal a
        a = (a + 0x6D2B79F5) & 0xFFFFFFFF
        t = a
        t = ((t ^ (t >> 15)) * (t | 1)) & 0xFFFFFFFF
        t ^= (t + (((t ^ (t >> 7)) * (t | 61)) & 0xFFFFFFFF)) & 0xFFFFFFFF
        return ((t ^ (t >> 14)) & 0xFFFFFFFF) / 4294967296
    return rand


class NavCore:
    """Exact port of apps/studio/src/rl/env.ts."""

    def __init__(self, spec=SPEC, seed=1):
        self.s = spec
        self.rand = mulberry32(seed)
        self.ranges = np.zeros(spec["lidar"]["rays"])
        self.x = self.z = self.yaw = self.gx = self.gz = 0.0
        self.steps = 0; self.last_v = 0.0; self.last_w = 0.0; self.prev_dist = 0.0

    def _area(self):
        b = self.s["bounds"]; xs = []; zs = []
        for r in self.s["rects"]:
            e = math.hypot(r["hw"], r["hd"]); xs += [r["x"] - e, r["x"] + e]; zs += [r["z"] - e, r["z"] + e]
        for c in self.s["circles"]:
            xs += [c["x"] - c["r"], c["x"] + c["r"]]; zs += [c["z"] - c["r"], c["z"] + c["r"]]
        a = self.s["agent"]; xs.append(a["x"]); zs.append(a["z"])
        if self.s["goal"]:
            xs.append(self.s["goal"]["x"]); zs.append(self.s["goal"]["z"])
        if len(xs) <= 2:
            return b
        return {"minX": max(b["minX"], min(xs)), "maxX": min(b["maxX"], max(xs)), "minZ": max(b["minZ"], min(zs)), "maxZ": min(b["maxZ"], max(zs))}

    def _sample(self, clear):
        a = self._area()
        x = a["minX"] + clear + self.rand() * max(a["maxX"] - a["minX"] - 2 * clear, 0.01)
        z = a["minZ"] + clear + self.rand() * max(a["maxZ"] - a["minZ"] - 2 * clear, 0.01)
        return None if self.collides(x, z, clear) else (x, z)

    def reset(self):
        s = self.s; a = s["agent"]; placed = False
        if s["randomizeStart"]:
            for _ in range(200):
                p = self._sample(a["radius"] + 0.1)
                if p:
                    self.x, self.z = p; placed = True; break
            self.yaw = (self.rand() * 2 - 1) * math.pi
        if not placed:
            self.x, self.z, self.yaw = a["x"], a["z"], a["yaw"]
        goal_set = False
        if s["randomizeGoal"] or not s["goal"]:
            for _ in range(300):
                p = self._sample(s["goalRadius"] + 0.05)
                if p and math.hypot(p[0] - self.x, p[1] - self.z) > max(1.0, a["radius"] * 4):
                    self.gx, self.gz = p; goal_set = True; break
        if not goal_set:
            self.gx = s["goal"]["x"] if s["goal"] else self.x
            self.gz = s["goal"]["z"] if s["goal"] else self.z - 2
        self.steps = 0; self.last_v = 0.0; self.last_w = 0.0
        self.prev_dist = math.hypot(self.gx - self.x, self.gz - self.z)
        return self.observe()

    def collides(self, x, z, r):
        b = self.s["bounds"]
        if x - r < b["minX"] or x + r > b["maxX"] or z - r < b["minZ"] or z + r > b["maxZ"]:
            return True
        for c in self.s["circles"]:
            if math.hypot(x - c["x"], z - c["z"]) < r + c["r"]:
                return True
        for q in self.s["rects"]:
            dx, dz = x - q["x"], z - q["z"]; cs, sn = math.cos(q["yaw"]), math.sin(q["yaw"])
            lx, lz = cs * dx - sn * dz, sn * dx + cs * dz
            px, pz = max(-q["hw"], min(q["hw"], lx)), max(-q["hd"], min(q["hd"], lz))
            if math.hypot(lx - px, lz - pz) < r:
                return True
        return False

    def cast_ray(self, x, z, ang, max_d):
        dx, dz = -math.sin(ang), -math.cos(ang); best = max_d; b = self.s["bounds"]
        if dx > 1e-9: best = min(best, (b["maxX"] - x) / dx)
        if dx < -1e-9: best = min(best, (b["minX"] - x) / dx)
        if dz > 1e-9: best = min(best, (b["maxZ"] - z) / dz)
        if dz < -1e-9: best = min(best, (b["minZ"] - z) / dz)
        for c in self.s["circles"]:
            ox, oz = x - c["x"], z - c["z"]; bq = ox * dx + oz * dz; cq = ox * ox + oz * oz - c["r"] ** 2
            disc = bq * bq - cq
            if disc < 0: continue
            t = -bq - math.sqrt(disc)
            if 0 <= t < best: best = t
            elif cq < 0: best = 0
        for q in self.s["rects"]:
            cs, sn = math.cos(q["yaw"]), math.sin(q["yaw"]); ox, oz = x - q["x"], z - q["z"]
            lx, lz = cs * ox - sn * oz, sn * ox + cs * oz; ldx, ldz = cs * dx - sn * dz, sn * dx + cs * dz
            t0, t1 = -math.inf, math.inf
            for o, d, h in ((lx, ldx, q["hw"]), (lz, ldz, q["hd"])):
                if abs(d) < 1e-12:
                    if o < -h or o > h: t0 = math.inf; break
                else:
                    a1, a2 = (-h - o) / d, (h - o) / d
                    if a1 > a2: a1, a2 = a2, a1
                    t0, t1 = max(t0, a1), min(t1, a2)
            if t0 <= t1 and t1 >= 0:
                t = max(t0, 0)
                if t < best: best = t
        return max(0.0, best)

    def observe(self):
        s = self.s; n = s["lidar"]["rays"]; o = np.zeros(n + 5); fov = math.radians(s["lidar"]["fovDeg"])
        for i in range(n):
            a = 0 if n == 1 else -fov / 2 + fov * i / (n - 1)
            d = self.cast_ray(self.x, self.z, self.yaw + a, s["lidar"]["range"])
            self.ranges[i] = d; o[i] = d / s["lidar"]["range"]
        gdx, gdz = self.gx - self.x, self.gz - self.z; dist = math.hypot(gdx, gdz)
        hx, hz = -math.sin(self.yaw), -math.cos(self.yaw)
        bearing = math.atan2(hz * gdx - hx * gdz, hx * gdx + hz * gdz)
        o[n] = min(dist / (2 * s["lidar"]["range"]), 1); o[n + 1] = math.sin(bearing); o[n + 2] = math.cos(bearing)
        o[n + 3] = self.last_v; o[n + 4] = self.last_w
        return o

    def step(self, action):
        s = self.s; vf, wf = ACTIONS[action]; v = vf * s["agent"]["maxSpeed"]; w = wf * s["agent"]["maxTurn"]
        collision = False
        for _ in range(2):
            if collision: break
            h = s["dt"] / 2; self.yaw += w * h
            nx = self.x - math.sin(self.yaw) * v * h; nz = self.z - math.cos(self.yaw) * v * h
            if self.collides(nx, nz, s["agent"]["radius"]): collision = True
            else: self.x, self.z = nx, nz
        self.yaw = math.atan2(math.sin(self.yaw), math.cos(self.yaw))
        self.last_v, self.last_w = vf, wf; self.steps += 1
        dist = math.hypot(self.gx - self.x, self.gz - self.z); r = s["rewards"]
        reward = r["progress"] * (self.prev_dist - dist) + r["step"] + r["turn"] * abs(wf)
        self.prev_dist = dist
        success = dist < s["goalRadius"] + s["agent"]["radius"] * 0.5
        if collision: reward += r["collision"]
        if success: reward += r["success"]
        done = collision or success or self.steps >= s["maxSteps"]
        return self.observe(), reward, done, success, collision


try:
    import gymnasium as gym
    from gymnasium import spaces

    class SahaiyaNavEnv(gym.Env):
        metadata = {"render_modes": []}

        def __init__(self, spec=SPEC, seed=1):
            self.core = NavCore(spec, seed)
            n = spec["lidar"]["rays"] + 5
            self.observation_space = spaces.Box(-1.0, 1.0, shape=(n,), dtype=np.float32)
            self.action_space = spaces.Discrete(len(ACTIONS))

        def reset(self, *, seed=None, options=None):
            super().reset(seed=seed)
            if seed is not None:
                self.core.rand = mulberry32(seed)
            return self.core.reset().astype(np.float32), {}

        def step(self, action):
            obs, reward, done, success, collision = self.core.step(int(action))
            truncated = done and not (success or collision)
            return obs.astype(np.float32), float(reward), bool(done and not truncated), bool(truncated), {"success": success, "collision": collision}
except ImportError:  # gymnasium is optional
    SahaiyaNavEnv = None


class NumpyPolicy:
    """Greedy MLP policy from the studio's policy.json (tanh hidden layers)."""

    def __init__(self, weights=POLICY):
        if not weights:
            raise SystemExit("No policy in this file: train one in the studio first, or pass --policy policy.json")
        self.layers = [(np.array(l["W"]), np.array(l["b"])) for l in weights["actor"]]

    def logits(self, obs):
        a = np.asarray(obs, dtype=np.float64)
        for i, (W, b) in enumerate(self.layers):
            a = W @ a + b
            if i < len(self.layers) - 1:
                a = np.tanh(a)
        return a

    def act(self, obs):
        return int(np.argmax(self.logits(obs)))


def to_torch(weights=POLICY):
    import torch
    layers = []
    for i, l in enumerate(weights["actor"]):
        W = torch.tensor(l["W"], dtype=torch.float32); lin = torch.nn.Linear(W.shape[1], W.shape[0])
        with torch.no_grad():
            lin.weight.copy_(W); lin.bias.copy_(torch.tensor(l["b"], dtype=torch.float32))
        layers.append(lin)
        if i < len(weights["actor"]) - 1:
            layers.append(torch.nn.Tanh())
    return torch.nn.Sequential(*layers)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--episodes", type=int, default=5)
    ap.add_argument("--policy", help="policy.json exported from the studio")
    ap.add_argument("--onnx", help="write the policy as ONNX to this path")
    ap.add_argument("--sb3", type=int, help="train with Stable-Baselines3 PPO for N steps")
    args = ap.parse_args()
    weights = json.load(open(args.policy)) if args.policy else POLICY
    if args.onnx:
        import torch
        model = to_torch(weights).eval()
        torch.onnx.export(model, torch.zeros(1, weights["obsSize"]), args.onnx, input_names=["obs"], output_names=["logits"])
        print("wrote", args.onnx); return
    if args.sb3:
        from stable_baselines3 import PPO
        model = PPO("MlpPolicy", SahaiyaNavEnv(), verbose=1)
        model.learn(args.sb3); model.save("sahaiya_nav_sb3"); print("saved sahaiya_nav_sb3.zip"); return
    pol = NumpyPolicy(weights); core = NavCore(SPEC, seed=99); wins = 0
    for ep in range(args.episodes):
        obs = core.reset(); total = 0.0
        while True:
            obs, r, done, success, collision = core.step(pol.act(obs)); total += r
            if done: break
        wins += success
        print(f"episode {ep + 1}: return {total:.2f}, steps {core.steps}, {'reached goal' if success else 'collision' if collision else 'timeout'}")
    print(f"success rate {wins}/{args.episodes}")


if __name__ == "__main__":
    main()
`;
}
