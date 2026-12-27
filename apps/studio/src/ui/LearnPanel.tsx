import { useEffect, useMemo, useRef, useState } from 'react';
import { useStudio } from '../store';
import { projectToEnvSpec, findAgent, findGoal } from '../rl/spec';
import type { TrainMessage } from '../rl/worker';
import { obsSize } from '../rl/env';
import { Row, Num, Toggle, Section } from './fields';
import { LearningChart } from './Chart';
import { download, slug } from '../lib/files';
import { trainingCsv, envConfigJson, policyJson, pythonPackage } from '../export/policy';
import { getViewport } from './viewportRef';
import type { RlConfig } from '../types';

let worker: Worker | null = null;

export function LearnPanel() {
  const p = useStudio((s) => s.project);
  const training = useStudio((s) => s.training);
  const mode = useStudio((s) => s.mode);
  const st = useStudio.getState;
  const [evalText, setEvalText] = useState('');
  const [playStats, setPlayStats] = useState('');
  const pointsRef = useRef(p.training);
  pointsRef.current = p.training;
  const rl = p.rl;
  const set = (fn: (r: RlConfig) => RlConfig) => st().setRl(fn);
  const agent = findAgent(p);
  const goal = findGoal(p);

  const { specError, summary } = useMemo(() => {
    try {
      const s = projectToEnvSpec(p);
      const goals = s.goals?.length ? ` Goals: ${s.goals.length} (every task point and every spot where the robot uses an object), all reachable from the dock.` : '';
      return { specError: '', summary: `${s.rects.length + s.circles.length} obstacles, ${s.lidar.rays}-ray lidar (${s.lidar.range} m), ${obsSize(s)} observations (lidar, goal, path direction), 5 actions.${goals}` };
    } catch (e) {
      return { specError: (e as Error).message, summary: '' };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.entities, p.rl, p.environment, p.scenario]);

  useEffect(() => {
    const vp = getViewport();
    if (!vp) return;
    vp.player.onEpisode = (s) => setPlayStats(`${s.successes}/${s.episodes} episodes reached the goal`);
  }, []);

  const start = () => {
    let spec;
    try {
      spec = projectToEnvSpec(st().project);
    } catch (e) {
      return st().toast('error', (e as Error).message);
    }
    worker?.terminate();
    worker = new Worker(new URL('../rl/worker.ts', import.meta.url), { type: 'module' });
    st().setTrainingPoints([]);
    st().setTrainingRunning(true);
    setEvalText('');
    const pts: typeof p.training = [];
    worker.onmessage = (ev: MessageEvent<TrainMessage>) => {
      const m = ev.data;
      if (m.type === 'progress') {
        pts.push(m.point);
        st().setTrainingPoints([...pts]);
        if (m.point.iteration % 5 === 0) st().setPolicy(m.policy);
        else useStudio.setState((s) => ({ project: { ...s.project, policy: m.policy } }));
      } else if (m.type === 'done') {
        st().setTrainingRunning(false);
        setEvalText(`Greedy policy on 20 new episodes: ${(m.evaluation.success * 100).toFixed(0)}% reached the goal, ${(m.evaluation.collision * 100).toFixed(0)}% collided, ${m.evaluation.meanLength.toFixed(0)} steps on average.`);
        st().setPolicy(st().project.policy);
        st().toast('ok', m.stopped ? 'Training stopped. The policy so far is kept.' : 'Training finished.');
        worker?.terminate();
        worker = null;
      } else {
        st().setTrainingRunning(false);
        st().toast('error', `Training failed: ${m.message}`);
      }
    };
    worker.postMessage({ type: 'start', spec, ppo: st().project.rl.ppo });
  };

  const stop = () => worker?.postMessage({ type: 'stop' });
  const last = p.training[p.training.length - 1];
  const base = slug(p.name);

  return (
    <div className="panel-body">
      <Section title="Task">
        <p className="hint">
          Trains the robot to drive to the goal without hitting anything, using its lidar (PPO, in a background worker, no GPU needed).
        </p>
        <Row label="Robot (agent)"><span>{agent ? agent.name : <i>add a robot</i>}</span></Row>
        <Row label="Goal"><span>{goal ? goal.name : <i>random points (no goal object)</i>}</span></Row>
        {specError ? <p className="error">{specError}</p> : <p className="hint">{summary}</p>}
        <Row label="Random start"><Toggle value={rl.randomizeStart} onChange={(v) => set((r) => ({ ...r, randomizeStart: v }))} /></Row>
        <Row label="Random goal" hint="Train on random goals so the robot generalises; playback starts at your goal."><Toggle value={rl.randomizeGoal} onChange={(v) => set((r) => ({ ...r, randomizeGoal: v }))} /></Row>
        <Row label="Goal radius (m)"><Num value={rl.goalRadius} step={0.05} min={0.05} onChange={(v) => set((r) => ({ ...r, goalRadius: v }))} /></Row>
        <Row label="Max steps / episode"><Num value={rl.maxSteps} step={10} min={20} onChange={(v) => set((r) => ({ ...r, maxSteps: Math.round(v) }))} /></Row>
      </Section>
      <Section title="Rewards">
        <Row label="Progress (per m)"><Num value={rl.rewards.progress} onChange={(v) => set((r) => ({ ...r, rewards: { ...r.rewards, progress: v } }))} /></Row>
        <Row label="Reach goal"><Num value={rl.rewards.success} onChange={(v) => set((r) => ({ ...r, rewards: { ...r.rewards, success: v } }))} /></Row>
        <Row label="Collision"><Num value={rl.rewards.collision} onChange={(v) => set((r) => ({ ...r, rewards: { ...r.rewards, collision: v } }))} /></Row>
        <Row label="Per step"><Num value={rl.rewards.step} step={0.005} onChange={(v) => set((r) => ({ ...r, rewards: { ...r.rewards, step: v } }))} /></Row>
      </Section>
      <Section title="PPO">
        <Row label="Iterations"><Num value={rl.ppo.iterations} step={10} min={1} max={2000} onChange={(v) => set((r) => ({ ...r, ppo: { ...r.ppo, iterations: Math.round(v) } }))} /></Row>
        <Row label="Parallel envs × steps"><span className="vec"><Num value={rl.ppo.envs} step={1} min={1} max={64} onChange={(v) => set((r) => ({ ...r, ppo: { ...r.ppo, envs: Math.round(v) } }))} /><Num value={rl.ppo.stepsPerEnv} step={32} min={16} max={4096} onChange={(v) => set((r) => ({ ...r, ppo: { ...r.ppo, stepsPerEnv: Math.round(v) } }))} /></span></Row>
        <Row label="Learning rate"><Num width={84} value={rl.ppo.lr} step={0.0001} min={0.00001} onChange={(v) => set((r) => ({ ...r, ppo: { ...r.ppo, lr: v } }))} /></Row>
        <Row label="Hidden units"><Num value={rl.ppo.hidden} step={8} min={8} max={256} onChange={(v) => set((r) => ({ ...r, ppo: { ...r.ppo, hidden: Math.round(v) } }))} /></Row>
        <Row label="Seed"><Num value={rl.ppo.seed} step={1} onChange={(v) => set((r) => ({ ...r, ppo: { ...r.ppo, seed: Math.round(v) } }))} /></Row>
        <p className="hint">{(rl.ppo.iterations * rl.ppo.envs * rl.ppo.stepsPerEnv).toLocaleString()} environment steps in total.</p>
        <div className="row-actions">
          {training ? <button className="danger" onClick={stop}>Stop</button> : <button className="primary" disabled={!!specError} onClick={start}>{p.policy ? 'Train again' : 'Train'}</button>}
          <button disabled={!p.policy || training} onClick={() => st().setMode(mode === 'policy' ? 'edit' : 'policy')}>{mode === 'policy' ? 'Stop playback' : 'Watch policy'}</button>
        </div>
        {playStats && mode === 'policy' && <p className="hint">{playStats}</p>}
      </Section>
      <Section title="Learning curve">
        <LearningChart points={p.training} />
        <div className="legend"><span className="k-return">mean return</span><span className="k-success">success rate</span><span className="k-collision">collision rate</span></div>
        {last && <p className="hint">Iteration {last.iteration}: return {last.meanReturn.toFixed(2)}, success {(last.successRate * 100).toFixed(0)}%, {last.steps.toLocaleString()} steps, {last.seconds.toFixed(0)} s.</p>}
        {evalText && <p className="status ok">{evalText}</p>}
      </Section>
      <Section title="Export">
        <div className="btn-grid">
          <button disabled={!p.policy} onClick={() => download(`${base}.policy.json`, policyJson(p.policy!), 'application/json')}>Policy JSON</button>
          <button disabled={!p.training.length} onClick={() => download(`${base}.training.csv`, trainingCsv(p.training), 'text/csv')}>Training CSV</button>
          <button disabled={!!specError} onClick={() => download(`${base}.env.json`, envConfigJson(projectToEnvSpec(p), p), 'application/json')}>Env spec JSON</button>
          <button disabled={!!specError} onClick={() => download('sahaiya_nav.py', pythonPackage(projectToEnvSpec(p), p.policy), 'text/x-python')}>Python (Gym + ONNX)</button>
        </div>
        <p className="hint">The Python file has the same environment as the browser, runs the policy with NumPy, exports ONNX with PyTorch, and continues training with Stable-Baselines3.</p>
      </Section>
    </div>
  );
}
