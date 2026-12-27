// Web Worker that runs PPO training off the main thread.
import { PPOTrainer, evaluate } from './ppo';
import type { EnvSpec } from './env';
import type { RlConfig } from '../types';

export type TrainRequest = { type: 'start'; spec: EnvSpec; ppo: RlConfig['ppo'] } | { type: 'stop' };
export type TrainMessage =
  | { type: 'progress'; point: import('../types').TrainingPoint; policy: import('../types').PolicyWeights }
  | { type: 'done'; stopped: boolean; evaluation: { success: number; collision: number; meanLength: number } }
  | { type: 'error'; message: string };

let stop = false;
const post = (m: TrainMessage) => (self as unknown as Worker).postMessage(m);

self.onmessage = (ev: MessageEvent<TrainRequest>) => {
  const msg = ev.data;
  if (msg.type === 'stop') {
    stop = true;
    return;
  }
  stop = false;
  let trainer: PPOTrainer;
  try {
    trainer = new PPOTrainer(msg.spec, msg.ppo);
  } catch (e) {
    post({ type: 'error', message: (e as Error).message });
    return;
  }
  let i = 0;
  const total = msg.ppo.iterations;
  const tick = () => {
    if (stop || i >= total) {
      const policy = trainer.policy();
      post({ type: 'done', stopped: stop, evaluation: evaluate(msg.spec, policy, 20) });
      return;
    }
    try {
      i++;
      const point = trainer.iterate(i, total);
      post({ type: 'progress', point, policy: trainer.policy() });
    } catch (e) {
      post({ type: 'error', message: (e as Error).message });
      return;
    }
    setTimeout(tick, 0); // let "stop" messages in between iterations
  };
  tick();
};
