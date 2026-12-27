// Proximal Policy Optimisation (clipped objective, GAE) with a small hand-written MLP.
// No dependencies, deterministic for a seed, fast enough for a few hundred thousand steps
// in a Web Worker. Weights export as plain JSON (PolicyWeights) and to ONNX/PyTorch via the
// generated Python script.

import { NavEnv, ACTIONS, ACTION_NAMES, obsSize, obsSpec, mulberry32, type EnvSpec } from './env';
import type { PolicyWeights, RlConfig, TrainingPoint } from '../types';

interface Layer {
  inp: number;
  out: number;
  W: Float64Array; // out x inp, row-major
  b: Float64Array;
}

export class MLP {
  layers: Layer[];

  constructor(sizes: number[], rand: () => number, lastScale = 1) {
    this.layers = [];
    for (let i = 0; i < sizes.length - 1; i++) {
      const inp = sizes[i];
      const out = sizes[i + 1];
      const W = new Float64Array(out * inp);
      // Xavier/Glorot uniform; the last layer is scaled down (small initial policy logits).
      const lim = Math.sqrt(6 / (inp + out)) * (i === sizes.length - 2 ? lastScale : 1);
      for (let k = 0; k < W.length; k++) W[k] = (rand() * 2 - 1) * lim;
      this.layers.push({ inp, out, W, b: new Float64Array(out) });
    }
  }

  /** Forward pass. Returns activations per layer (input first) for backprop. */
  forward(x: Float64Array): Float64Array[] {
    const acts: Float64Array[] = [x];
    let a = x;
    this.layers.forEach((L, li) => {
      const y = new Float64Array(L.out);
      for (let o = 0; o < L.out; o++) {
        let s = L.b[o];
        const row = o * L.inp;
        for (let i = 0; i < L.inp; i++) s += L.W[row + i] * a[i];
        y[o] = li < this.layers.length - 1 ? Math.tanh(s) : s;
      }
      acts.push(y);
      a = y;
    });
    return acts;
  }

  output(x: Float64Array): Float64Array {
    const acts = this.forward(x);
    return acts[acts.length - 1];
  }

  /** Accumulates gradients for dLoss/dOutput into `grads` (same shapes as the layers). */
  backward(acts: Float64Array[], dOut: Float64Array, grads: { W: Float64Array; b: Float64Array }[]): void {
    let d = dOut;
    for (let li = this.layers.length - 1; li >= 0; li--) {
      const L = this.layers[li];
      const a = acts[li];
      const g = grads[li];
      const dPrev = new Float64Array(L.inp);
      for (let o = 0; o < L.out; o++) {
        const dv = d[o];
        if (dv === 0) continue;
        g.b[o] += dv;
        const row = o * L.inp;
        for (let i = 0; i < L.inp; i++) {
          g.W[row + i] += dv * a[i];
          dPrev[i] += dv * L.W[row + i];
        }
      }
      if (li > 0) {
        // through tanh of the previous layer's output
        for (let i = 0; i < L.inp; i++) dPrev[i] *= 1 - a[i] * a[i];
      }
      d = dPrev;
    }
  }

  zeroGrads(): { W: Float64Array; b: Float64Array }[] {
    return this.layers.map((L) => ({ W: new Float64Array(L.W.length), b: new Float64Array(L.b.length) }));
  }

  toJSON(): { W: number[][]; b: number[] }[] {
    return this.layers.map((L) => ({
      W: Array.from({ length: L.out }, (_, o) => Array.from(L.W.subarray(o * L.inp, (o + 1) * L.inp), round)),
      b: Array.from(L.b, round),
    }));
  }

  static fromJSON(layers: { W: number[][]; b: number[] }[]): MLP {
    const m = Object.create(MLP.prototype) as MLP;
    m.layers = layers.map((l) => {
      const out = l.W.length;
      const inp = l.W[0]?.length ?? 0;
      const W = new Float64Array(out * inp);
      l.W.forEach((row, o) => W.set(row, o * inp));
      return { inp, out, W, b: Float64Array.from(l.b) };
    });
    return m;
  }
}

function round(v: number): number {
  return Math.round(v * 1e6) / 1e6;
}

class Adam {
  private m: Float64Array[];
  private v: Float64Array[];
  private t = 0;
  constructor(private params: Float64Array[], private lr: number, private b1 = 0.9, private b2 = 0.999, private eps = 1e-8) {
    this.m = params.map((p) => new Float64Array(p.length));
    this.v = params.map((p) => new Float64Array(p.length));
  }
  step(grads: Float64Array[], lr = this.lr): void {
    this.t++;
    const c1 = 1 - this.b1 ** this.t;
    const c2 = 1 - this.b2 ** this.t;
    this.params.forEach((p, k) => {
      const g = grads[k];
      const m = this.m[k];
      const v = this.v[k];
      for (let i = 0; i < p.length; i++) {
        m[i] = this.b1 * m[i] + (1 - this.b1) * g[i];
        v[i] = this.b2 * v[i] + (1 - this.b2) * g[i] * g[i];
        p[i] -= (lr * (m[i] / c1)) / (Math.sqrt(v[i] / c2) + this.eps);
      }
    });
  }
}

export function softmax(logits: Float64Array): Float64Array {
  let mx = -Infinity;
  for (const l of logits) mx = Math.max(mx, l);
  const p = new Float64Array(logits.length);
  let s = 0;
  for (let i = 0; i < logits.length; i++) {
    p[i] = Math.exp(logits[i] - mx);
    s += p[i];
  }
  for (let i = 0; i < p.length; i++) p[i] /= s;
  return p;
}

export function argmax(v: ArrayLike<number>): number {
  let best = 0;
  for (let i = 1; i < v.length; i++) if (v[i] > v[best]) best = i;
  return best;
}

function sample(p: Float64Array, r: number): number {
  let c = 0;
  for (let i = 0; i < p.length; i++) {
    c += p[i];
    if (r < c) return i;
  }
  return p.length - 1;
}

function flat(grads: { W: Float64Array; b: Float64Array }[]): Float64Array[] {
  return grads.flatMap((g) => [g.W, g.b]);
}

function paramsOf(m: MLP): Float64Array[] {
  return m.layers.flatMap((l) => [l.W, l.b]);
}

function clipGrads(grads: Float64Array[], maxNorm: number): void {
  let s = 0;
  for (const g of grads) for (const v of g) s += v * v;
  const n = Math.sqrt(s);
  if (n > maxNorm) {
    const k = maxNorm / n;
    for (const g of grads) for (let i = 0; i < g.length; i++) g[i] *= k;
  }
}

export interface TrainCallbacks {
  onProgress?: (p: TrainingPoint, policy: PolicyWeights) => void;
  shouldStop?: () => boolean;
}

/** Greedy policy for playback and evaluation. */
export class Policy {
  private actor: MLP;
  constructor(readonly weights: PolicyWeights) {
    this.actor = MLP.fromJSON(weights.actor);
  }
  act(obs: Float64Array): number {
    return argmax(this.actor.output(obs));
  }
  probs(obs: Float64Array): Float64Array {
    return softmax(this.actor.output(obs));
  }
}

export class PPOTrainer {
  readonly actor: MLP;
  readonly critic: MLP;
  private aOpt: Adam;
  private cOpt: Adam;
  private rand: () => number;
  private envs: NavEnv[];
  private obs: Float64Array[];
  private epReturn: number[];
  private epLen: number[];
  private totalSteps = 0;
  private started = Date.now();
  readonly nObs: number;
  readonly nAct = ACTIONS.length;

  constructor(readonly spec: EnvSpec, readonly cfg: RlConfig['ppo']) {
    this.rand = mulberry32(cfg.seed);
    this.nObs = obsSize(spec);
    const h = cfg.hidden;
    this.actor = new MLP([this.nObs, h, h, this.nAct], this.rand, 0.01);
    this.critic = new MLP([this.nObs, h, h, 1], this.rand, 1);
    this.aOpt = new Adam(paramsOf(this.actor), cfg.lr);
    this.cOpt = new Adam(paramsOf(this.critic), cfg.lr);
    this.envs = Array.from({ length: cfg.envs }, (_, i) => new NavEnv(spec, cfg.seed * 1000 + i + 1));
    this.obs = this.envs.map((e) => e.reset());
    this.epReturn = this.envs.map(() => 0);
    this.epLen = this.envs.map(() => 0);
  }

  policy(): PolicyWeights {
    return {
      format: 'sahaiya-mlp-v1',
      obsSize: this.nObs,
      actionSize: this.nAct,
      hidden: this.cfg.hidden,
      actions: ACTION_NAMES,
      actor: this.actor.toJSON(),
      critic: this.critic.toJSON(),
      obsSpec: obsSpec(this.spec),
      trainedSteps: this.totalSteps,
      createdAt: new Date().toISOString(),
    };
  }

  /** One PPO iteration: collect envs x stepsPerEnv transitions, then update. */
  iterate(iteration: number, totalIterations: number): TrainingPoint {
    const { envs: E, stepsPerEnv: T, gamma, lambda, clip, epochs, minibatch, entropy: entCoef } = this.cfg;
    const N = E * T;
    const obsBuf: Float64Array[] = new Array(N);
    const actBuf = new Int32Array(N);
    const logpBuf = new Float64Array(N);
    const valBuf = new Float64Array(N);
    const rewBuf = new Float64Array(N);
    const doneBuf = new Uint8Array(N);
    const finished: { ret: number; len: number; success: boolean; collision: boolean }[] = [];

    for (let t = 0; t < T; t++) {
      for (let e = 0; e < E; e++) {
        const k = t * E + e;
        const o = this.obs[e];
        const p = softmax(this.actor.output(o));
        const a = sample(p, this.rand());
        const v = this.critic.output(o)[0];
        const r = this.envs[e].step(a);
        obsBuf[k] = o;
        actBuf[k] = a;
        logpBuf[k] = Math.log(p[a] + 1e-12);
        valBuf[k] = v;
        rewBuf[k] = r.reward;
        doneBuf[k] = r.done ? 1 : 0;
        this.epReturn[e] += r.reward;
        this.epLen[e]++;
        if (r.done) {
          finished.push({ ret: this.epReturn[e], len: this.epLen[e], success: r.success, collision: r.collision });
          this.epReturn[e] = 0;
          this.epLen[e] = 0;
          this.obs[e] = this.envs[e].reset();
        } else {
          this.obs[e] = r.obs;
        }
      }
    }
    this.totalSteps += N;

    // GAE
    const adv = new Float64Array(N);
    const ret = new Float64Array(N);
    const lastVal = this.obs.map((o) => this.critic.output(o)[0]);
    const gae = new Float64Array(E);
    for (let t = T - 1; t >= 0; t--) {
      for (let e = 0; e < E; e++) {
        const k = t * E + e;
        const nonTerminal = doneBuf[k] ? 0 : 1;
        const nextV = t === T - 1 ? lastVal[e] : valBuf[(t + 1) * E + e];
        const delta = rewBuf[k] + gamma * nextV * nonTerminal - valBuf[k];
        gae[e] = delta + gamma * lambda * nonTerminal * gae[e];
        adv[k] = gae[e];
        ret[k] = adv[k] + valBuf[k];
      }
    }
    let mean = 0;
    for (const a of adv) mean += a;
    mean /= N;
    let sd = 0;
    for (const a of adv) sd += (a - mean) ** 2;
    sd = Math.sqrt(sd / N) + 1e-8;
    for (let k = 0; k < N; k++) adv[k] = (adv[k] - mean) / sd;

    // Linear learning-rate decay.
    const lr = this.cfg.lr * Math.max(0.1, 1 - iteration / Math.max(totalIterations, 1));
    const idx = Array.from({ length: N }, (_, i) => i);
    let pLossSum = 0;
    let vLossSum = 0;
    let entSum = 0;
    let count = 0;
    for (let ep = 0; ep < epochs; ep++) {
      for (let i = N - 1; i > 0; i--) {
        const j = Math.floor(this.rand() * (i + 1));
        [idx[i], idx[j]] = [idx[j], idx[i]];
      }
      for (let s = 0; s < N; s += minibatch) {
        const batch = idx.slice(s, s + minibatch);
        const aG = this.actor.zeroGrads();
        const cG = this.critic.zeroGrads();
        const m = batch.length;
        for (const k of batch) {
          // actor
          const acts = this.actor.forward(obsBuf[k]);
          const logits = acts[acts.length - 1];
          const p = softmax(logits);
          const a = actBuf[k];
          const logp = Math.log(p[a] + 1e-12);
          const ratio = Math.exp(logp - logpBuf[k]);
          const A = adv[k];
          const unclipped = ratio * A;
          const clipped = Math.max(1 - clip, Math.min(1 + clip, ratio)) * A;
          const useUnclipped = unclipped <= clipped;
          pLossSum += -Math.min(unclipped, clipped);
          let H = 0;
          for (const pi of p) H -= pi * Math.log(pi + 1e-12);
          entSum += H;
          // d(-min(...))/dlogits
          const dLogits = new Float64Array(this.nAct);
          if (useUnclipped) {
            // d(-ratio*A)/dlogit_j = -ratio*A*(1[j=a] - p_j)
            for (let j = 0; j < this.nAct; j++) dLogits[j] = -ratio * A * ((j === a ? 1 : 0) - p[j]);
          }
          // entropy bonus: loss -= c*H; dH/dlogit_j = -p_j (log p_j + H)
          for (let j = 0; j < this.nAct; j++) dLogits[j] += entCoef * p[j] * (Math.log(p[j] + 1e-12) + H);
          for (let j = 0; j < this.nAct; j++) dLogits[j] /= m;
          this.actor.backward(acts, dLogits, aG);
          // critic: 0.5 * (v - ret)^2
          const cActs = this.critic.forward(obsBuf[k]);
          const v = cActs[cActs.length - 1][0];
          const dv = v - ret[k];
          vLossSum += 0.5 * dv * dv;
          this.critic.backward(cActs, Float64Array.of(dv / m), cG);
          count++;
        }
        const af = flat(aG);
        const cf = flat(cG);
        clipGrads(af, 0.5);
        clipGrads(cf, 0.5);
        this.aOpt.step(af, lr);
        this.cOpt.step(cf, lr);
      }
    }

    const n = finished.length || 1;
    return {
      iteration,
      steps: this.totalSteps,
      meanReturn: finished.length ? finished.reduce((s, f) => s + f.ret, 0) / n : 0,
      successRate: finished.filter((f) => f.success).length / n,
      collisionRate: finished.filter((f) => f.collision).length / n,
      meanLength: finished.length ? finished.reduce((s, f) => s + f.len, 0) / n : T,
      policyLoss: pLossSum / Math.max(count, 1),
      valueLoss: vLossSum / Math.max(count, 1),
      entropy: entSum / Math.max(count, 1),
      seconds: (Date.now() - this.started) / 1000,
    };
  }

  train(cb: TrainCallbacks = {}): TrainingPoint[] {
    const out: TrainingPoint[] = [];
    for (let i = 1; i <= this.cfg.iterations; i++) {
      if (cb.shouldStop?.()) break;
      const p = this.iterate(i, this.cfg.iterations);
      out.push(p);
      cb.onProgress?.(p, this.policy());
    }
    return out;
  }
}

/** Runs a greedy policy for a number of episodes and reports success / collision rates. */
export function evaluate(spec: EnvSpec, weights: PolicyWeights, episodes = 20, seed = 99): { success: number; collision: number; meanLength: number } {
  const env = new NavEnv(spec, seed);
  const pol = new Policy(weights);
  let s = 0;
  let c = 0;
  let len = 0;
  for (let ep = 0; ep < episodes; ep++) {
    let o = env.reset();
    for (;;) {
      const r = env.step(pol.act(o));
      o = r.obs;
      if (r.done) {
        if (r.success) s++;
        if (r.collision) c++;
        len += env.steps;
        break;
      }
    }
  }
  return { success: s / episodes, collision: c / episodes, meanLength: len / episodes };
}
