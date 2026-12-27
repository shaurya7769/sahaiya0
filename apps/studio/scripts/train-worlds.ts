// Short PPO training runs on catalogue worlds, to measure what the in-browser trainer reaches.
// Usage: npx vite-node scripts/train-worlds.ts [iterations] [id ...]
import { PPOTrainer, evaluate } from '../src/rl/ppo';
import { projectToEnvSpec } from '../src/rl/spec';
import { SCENARIOS, buildScenario } from '../src/scenarios/catalog';

const args = process.argv.slice(2);
const iterations = Number(args[0]) || 80;
const ids = args.length > 1 ? args.slice(1) : SCENARIOS.map((s) => s.id);
for (const id of ids) {
  const p = buildScenario(id);
  const spec = projectToEnvSpec(p);
  const t0 = Date.now();
  const trainer = new PPOTrainer(spec, { ...p.rl.ppo, iterations });
  const before = evaluate(spec, trainer.policy(), 40);
  trainer.train();
  const after = evaluate(spec, trainer.policy(), 40);
  console.log(JSON.stringify({ id, goals: spec.goals?.length ?? 0, iterations, steps: iterations * p.rl.ppo.envs * p.rl.ppo.stepsPerEnv, seconds: Math.round((Date.now() - t0) / 1000), before: before.success, success: after.success, collision: after.collision, meanLength: Math.round(after.meanLength) }));
}
