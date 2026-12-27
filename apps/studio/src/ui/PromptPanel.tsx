import { useState } from 'react';
import { useStudio } from '../store';
import type { RobotEntity } from '../types';
import { loadSettings } from '../lib/settings';
import { sceneSchema, robotSchema, SCENE_SYSTEM, ROBOT_SYSTEM, nvidiaCatalogueText, type SceneSpec, type RobotReply } from '../ai/schema';
import { sceneFromPrompt, robotFromPrompt } from '../ai/offline';
import { applyScene, robotSpecFromPatch, robotToPatch } from '../ai/apply';
import { NVIDIA_FEATURED, nvUrl } from '../assets/nvidia';
import { newId, nowIso } from '../lib/defaults';
import { Section, Toggle } from './fields';
import { getViewport } from './viewportRef';

const EXAMPLES = [
  '2BHK living room with a sofa, TV unit, dining table with 4 chairs and a delivery robot that must reach the kitchen door',
  'Warehouse aisle 14 x 10 m with 6 shelf racks, pallets, crates and NVIDIA KLT bins, a 4-wheel AMR with 32-ray lidar',
  'Hospital ward with 4 beds and cabinets, a tall medicine runner robot',
  'Small kitchen 5 x 4 m with counter, fridge, stove and a cleaning robot',
];

function providerLabel(): string {
  const s = loadSettings();
  return { anthropic: `Claude (${s.anthropicModel})`, nvidia: `NVIDIA NIM (${s.nvidiaModel})`, openai: `OpenAI-compatible (${s.openaiModel})`, ollama: `Ollama (${s.ollamaModel})`, offline: 'Offline templates' }[s.provider];
}

async function askScene(prompt: string): Promise<{ spec: SceneSpec; via: string; model?: string; generator: 'prompt-ai' | 'prompt-template' }> {
  const s = loadSettings();
  if (s.provider === 'offline') return { spec: sceneFromPrompt(prompt, Date.now() % 1000), via: 'offline', generator: 'prompt-template' };
  const { callModel } = await import('../ai/providers');
  const r = await callModel(s, { system: SCENE_SYSTEM.replace('${CATALOGUE}', nvidiaCatalogueText()), user: prompt, schema: sceneSchema });
  return { spec: r.json as SceneSpec, via: r.provider, model: r.model, generator: 'prompt-ai' };
}

export function PromptPanel({ onOpenSettings }: { onOpenSettings: () => void }) {
  const [prompt, setPrompt] = useState('');
  const [replace, setReplace] = useState(true);
  const [busy, setBusy] = useState(false);
  const prompts = useStudio((s) => s.project.prompts);
  const st = useStudio.getState;

  const run = async () => {
    if (!prompt.trim()) return;
    setBusy(true);
    st().setBusy('Building the scene…');
    try {
      const r = await askScene(prompt).catch((e: Error) => {
        st().toast('error', `${e.message} Using the offline templates instead.`);
        return { spec: sceneFromPrompt(prompt), via: 'offline (fallback)', model: undefined, generator: 'prompt-template' as const };
      });
      const p = st().project;
      const applied = applyScene(r.spec, p, prompt, r.generator);
      for (const a of applied.assets) if (!p.assets.some((x) => x.id === a.id)) st().addAsset(a);
      if (replace) {
        st().commit();
        st().replaceEntities(applied.entities);
      } else {
        st().addEntities(applied.entities.filter((e) => e.kind !== 'light'), false);
      }
      const env: Parameters<ReturnType<typeof st>['setEnvironment']>[0] = { groundSize: Math.max(applied.groundSize, replace ? 0 : p.environment.groundSize), groundColor: applied.floorColor, backgroundColor: applied.backgroundColor };
      if (applied.hdri) {
        const cat = NVIDIA_FEATURED.find((a) => a.name === applied.hdri)!;
        let m = st().project.media.find((x) => x.url === nvUrl(cat.key));
        if (!m) {
          m = { id: newId('media'), name: cat.name, type: 'hdri', mime: 'image/vnd.radiance', url: nvUrl(cat.key), addedAt: nowIso() };
          st().addMedia(m);
        }
        Object.assign(env, { environmentId: m.id, environmentIntensity: 0.8 });
      }
      st().setEnvironment(env);
      st().addPrompt({ at: nowIso(), kind: 'scene', prompt, provider: r.via, model: r.model, ok: true, summary: r.spec.summary ?? '' });
      st().toast('ok', r.spec.summary || 'Scene built.');
      setTimeout(() => getViewport()?.frame(), 300);
    } catch (e) {
      st().toast('error', (e as Error).message);
    } finally {
      setBusy(false);
      st().setBusy(null);
    }
  };

  return (
    <div className="panel-body">
      <Section title="Describe an environment" actions={<button className="link" onClick={onOpenSettings}>{providerLabel()}</button>}>
        <textarea className="prompt" rows={5} value={prompt} placeholder="e.g. a 2BHK apartment with a sofa, dining table and a delivery robot…" onChange={(e) => setPrompt(e.target.value)} onKeyDown={(e) => (e.ctrlKey || e.metaKey) && e.key === 'Enter' && run()} />
        <div className="row-actions">
          <Toggle value={replace} onChange={setReplace} label="Replace current scene" />
          <button className="primary" disabled={busy || !prompt.trim()} onClick={run}>{busy ? 'Building…' : 'Build scene'}</button>
        </div>
        <div className="examples">
          {EXAMPLES.map((x) => (
            <button key={x} className="chip" onClick={() => setPrompt(x)}>{x}</button>
          ))}
        </div>
        <p className="hint">The model returns a checked layout (sizes, positions, physics, RL roles). NVIDIA catalogue items and HDRI lighting are pulled in by name. Without a key the offline templates still work.</p>
      </Section>
      {prompts.length > 0 && (
        <Section title="History">
          <ul className="history">
            {[...prompts].reverse().slice(0, 12).map((p) => (
              <li key={p.at} onClick={() => setPrompt(p.prompt)} title="Reuse this prompt">
                <b>{p.kind}</b> · {p.provider}: {p.prompt.slice(0, 90)}
                {p.summary && <div className="hint">{p.summary}</div>}
              </li>
            ))}
          </ul>
        </Section>
      )}
    </div>
  );
}

/** Prompt box inside the robot builder: edits the selected robot. */
export function RobotPrompt({ robot }: { robot: RobotEntity }) {
  const [prompt, setPrompt] = useState('');
  const [busy, setBusy] = useState(false);
  const st = useStudio.getState;
  const run = async () => {
    if (!prompt.trim()) return;
    setBusy(true);
    try {
      const s = loadSettings();
      let reply: RobotReply;
      let via = 'offline';
      let model: string | undefined;
      if (s.provider === 'offline') reply = robotFromPrompt(prompt, robotToPatch(robot.robot));
      else {
        try {
          const { callModel } = await import('../ai/providers');
          const r = await callModel(s, { system: ROBOT_SYSTEM, user: `Current robot: ${JSON.stringify(robotToPatch(robot.robot))}\n\nChange request: ${prompt}`, schema: robotSchema });
          reply = r.json as RobotReply;
          via = r.provider;
          model = r.model;
        } catch (e) {
          st().toast('error', `${(e as Error).message} Using the offline templates instead.`);
          reply = robotFromPrompt(prompt, robotToPatch(robot.robot));
        }
      }
      const spec = robotSpecFromPatch(reply.spec, robot.robot);
      st().updateEntity(robot.id, (x) => (x.kind === 'robot' ? { ...x, name: spec.name, robot: spec, physics: { ...x.physics, mass: spec.base.mass }, jointAngles: Array.from({ length: spec.arm.links + 1 }, (_, i) => x.jointAngles[i] ?? (i === 0 ? 0 : 30)) } : x));
      st().addPrompt({ at: nowIso(), kind: 'robot', prompt, provider: via, model, ok: true, summary: reply.summary ?? '' });
      st().toast('ok', reply.summary || 'Robot updated.');
      setPrompt('');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="robot-prompt">
      <input className="text" value={prompt} placeholder="Describe changes: 'warehouse AMR with a 4-link arm, 2 kg payload'" onChange={(e) => setPrompt(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && run()} />
      <button disabled={busy || !prompt.trim()} onClick={run}>{busy ? '…' : 'Apply'}</button>
    </div>
  );
}
