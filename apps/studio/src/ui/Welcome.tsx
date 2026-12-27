import { useStudio } from '../store';
import { starterProject, emptyProject } from '../lib/defaults';
import { sceneFromPrompt } from '../ai/offline';
import { applyScene } from '../ai/apply';
import { saveProject } from '../lib/storage';
import { useState } from 'react';
import { CLASSES, SCENARIOS, buildScenario, matchRequirement, type EnvClass } from '../scenarios/catalog';
import { INSTANCES, type InstanceKind } from '../scenarios/instances';
import { PROBLEMS, PRECEDENTS } from '../scenarios/problems';
import { getViewport } from './viewportRef';

/** Open a catalogue scenario (or the starter room) as the current project. */
export function openScenario(id: string, instance: InstanceKind = 'standard', seed = 1, problem?: string): void {
  const st = useStudio.getState();
  const p = id === 'starter' ? starterProject() : buildScenario(id, instance, seed, problem);
  st.setProject(p);
  void saveProject(p);
  setTimeout(() => getViewport()?.frame(), 400);
}

/** Kept for the old prompt-built examples (Learn panel links). */
export function openExample(prompt: string, title: string): void {
  const st = useStudio.getState();
  const p = emptyProject(title);
  const applied = applyScene(sceneFromPrompt(prompt, 7), p, prompt, 'prompt-template');
  p.entities = applied.entities;
  p.environment = { ...p.environment, groundSize: applied.groundSize, groundColor: applied.floorColor };
  st.setProject(p);
  void saveProject(p);
  setTimeout(() => getViewport()?.frame(), 400);
}

export function Welcome({ onClose, onPrompt, onNvidia, onTrain }: { onClose: () => void; onPrompt: () => void; onNvidia: () => void; onTrain?: () => void }) {
  const [cls, setCls] = useState<EnvClass | 'all'>('all');
  const [instance, setInstance] = useState<InstanceKind>('standard');
  const [seed, setSeed] = useState(1);
  const [need, setNeed] = useState('');
  const [withProblem, setWithProblem] = useState(false);
  const matches = need.trim().length > 2 ? matchRequirement(need).slice(0, 3) : [];
  const open = (id: string, train = false) => {
    const probs = PROBLEMS[id] ?? [];
    openScenario(id, instance, seed, withProblem && probs.length ? probs[(seed - 1) % probs.length].id : undefined);
    onClose();
    if (train) onTrain?.();
  };
  const shown = CLASSES.filter((c) => cls === 'all' || c.name === cls);
  return (
    <div className="modal-back" onClick={onClose}>
      <div className="modal welcome" role="dialog" aria-label="Welcome" onClick={(e) => e.stopPropagation()}>
        <h2>SAHAIYA Sim Studio</h2>
        <p className="lead">Real-life robot worlds in your browser: {SCENARIOS.length} environments in {CLASSES.length} classes, laid out to real building standards with NVIDIA SimReady assets. Pick one or describe a requirement, choose an instance, add a real-life problem (spills, blockages, dropped items, hazards), and train a robot for it with reinforcement learning. Export to Isaac Sim, ROS 2, Gazebo or MuJoCo.</p>
        <h3>Start from a requirement</h3>
        <div className="req-row">
          <input aria-label="Requirement" placeholder="e.g. a robot that clears tables in our college canteen" value={need} onChange={(e) => setNeed(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && matches[0]) open(matches[0].info.id, true); }} />
        </div>
        {matches.length > 0 && (
          <div className="req-matches">
            {matches.map((m, i) => (
              <div key={m.info.id} className="req-match">
                <span><b>{m.info.title}</b> · {m.info.cls} / {m.info.sub} · {m.info.robot}</span>
                <button className={i === 0 ? 'primary' : ''} onClick={() => open(m.info.id, true)}>Open and train</button>
              </div>
            ))}
          </div>
        )}
        {need.trim().length > 2 && !matches.length && <p className="hint">No catalogue world fits yet. Try "Describe a scene" below to generate one.</p>}
        <h3>Or pick an environment</h3>
        <div className="class-chips" role="tablist">
          <button className={cls === 'all' ? 'chip on' : 'chip'} onClick={() => setCls('all')}>All {SCENARIOS.length}</button>
          {CLASSES.map((c) => (
            <button key={c.name} title={c.about} className={cls === c.name ? 'chip on' : 'chip'} onClick={() => setCls(c.name)}>
              {c.name} {SCENARIOS.filter((s) => s.cls === c.name).length}
            </button>
          ))}
        </div>
        <div className="instance-row">
          <span>Instance</span>
          {INSTANCES.map((i) => (
            <button key={i.id} title={i.about} className={instance === i.id ? 'chip on' : 'chip'} onClick={() => setInstance(i.id)}>{i.label}</button>
          ))}
          <button className={withProblem ? 'chip on warn' : 'chip'} title="Add one of the world's real-life problems: a spill, a blockage, a dropped item or a hazard" onClick={() => setWithProblem((v) => !v)}>⚠ With a problem</button>
          {(instance !== 'standard' || withProblem) && <button className="chip" title="A different arrangement, or the next problem" onClick={() => setSeed((n) => n + 1)}>Shuffle #{seed}</button>}
        </div>
        <div className="class-list">
          {shown.map((c) => {
            const subs = [...new Set(SCENARIOS.filter((s) => s.cls === c.name).map((s) => s.sub))];
            return (
              <section key={c.name} className="class-block">
                <h4>{c.name} <small>{c.about}</small></h4>
                {subs.map((sub) => (
                  <div key={sub} className="sub-block">
                    <div className="sub-name">{sub}</div>
                    <div className="example-grid">
                      {SCENARIOS.filter((s) => s.cls === c.name && s.sub === sub).map((e) => (
                        <button key={e.id} className="example" onClick={() => open(e.id)}>
                          <b>{e.title}</b>
                          <span>{e.summary}</span>
                          <span className="robot-tag">{e.robot}</span>
                          {PRECEDENTS[e.id] && <span className="real-tag">Based on: {PRECEDENTS[e.id].where}, {PRECEDENTS[e.id].year}</span>}
                          {(PROBLEMS[e.id]?.length ?? 0) > 0 && <span className="prob-tag">⚠ {PROBLEMS[e.id].map((d) => (d.real ? `★ ${d.label}` : d.label)).join(' · ')}</span>}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </section>
            );
          })}
          {cls === 'all' && (
            <div className="example-grid">
              <button className="example" onClick={() => { openScenario('starter'); onClose(); }}>
                <b>Starter room</b>
                <span>One room, a few boxes and a goal. Trains in a minute.</span>
                <span className="robot-tag">Delivery robot</span>
              </button>
            </div>
          )}
        </div>
        <p className="hint">Every world comes with task points, object functions (what each object is for and where the robot stands to use it), a ROS 2 navigation map, design checks and RL goals in the World and Learn tabs. Furniture: NVIDIA SimReady assets (CC-BY 4.0).</p>
        <h3>Or</h3>
        <div className="btn-grid">
          <button className="primary" onClick={() => { onPrompt(); onClose(); }}>Describe a scene</button>
          <button onClick={() => { onNvidia(); onClose(); }}>Browse NVIDIA assets</button>
          <button onClick={onClose}>Keep my current scene</button>
        </div>
        <p className="hint">Everything stays in this browser: projects autosave here, and API keys are never uploaded anywhere except the model provider you choose.</p>
      </div>
    </div>
  );
}

export function Help({ onClose }: { onClose: () => void }) {
  return (
    <div className="modal-back" onClick={onClose}>
      <div className="modal" role="dialog" aria-label="Help" onClick={(e) => e.stopPropagation()}>
        <h2>How to use Sim Studio</h2>
        <h3>The basics</h3>
        <ol className="steps">
          <li><b>Build</b> a scene from a prompt (Prompt tab), add shapes and robots (Scene tab), NVIDIA assets (NVIDIA tab) or your own files (Library tab, or drop files on the view).</li>
          <li><b>Edit</b> anything: click it, then change it in Inspect, or drag the arrows. A robot's builder is in Inspect when the robot is selected.</li>
          <li><b>Simulate</b> physics and drive the robot with W A S D.</li>
          <li><b>Learn</b>: train the robot to reach the goal, then press ▶ Policy to watch it.</li>
          <li><b>Export</b> any part, or everything at once, from the Export tab.</li>
        </ol>
        <h3>Shortcuts</h3>
        <table className="keys">
          <tbody>
            <tr><td>W / E / R</td><td>Move, rotate, scale (in Edit)</td></tr>
            <tr><td>F</td><td>Frame the selection, or the whole scene</td></tr>
            <tr><td>Delete</td><td>Remove the selection</td></tr>
            <tr><td>Ctrl+D</td><td>Duplicate</td></tr>
            <tr><td>Ctrl+Z / Ctrl+Y</td><td>Undo / redo</td></tr>
            <tr><td>Esc</td><td>Deselect</td></tr>
            <tr><td>W A S D / arrows</td><td>Drive the robot while simulating</td></tr>
            <tr><td>Mouse</td><td>Left drag orbit, right drag pan, wheel zoom</td></tr>
          </tbody>
        </table>
        <h3>Optional local helper</h3>
        <p className="hint">Most NVIDIA Isaac Sim robots and props, and NVIDIA NIM prompts, need a small helper on your PC. Download the repository, then double-click <code>tools/usd-bridge/start-bridge.bat</code> on Windows (or run <code>start-bridge.sh</code>). The toolbar shows "Helper on" once it runs.</p>
        <h3>About</h3>
        <p className="hint">
          Part of the SAHAIYA project (DSCE). Source: <a href="https://github.com/shaurya7769/sahaiya0" target="_blank" rel="noreferrer">github.com/shaurya7769/sahaiya0</a>.
          NVIDIA assets in the NVIDIA tab are streamed from NVIDIA's public Omniverse content and are subject to NVIDIA's license. Scenario furniture: NVIDIA SimReady assets © NVIDIA Corporation, CC-BY 4.0, converted for the web. Built with three.js, Rapier, OpenUSD and TinyUSDZ.
        </p>
        <div className="row-actions end"><button className="primary" onClick={onClose}>Close</button></div>
      </div>
    </div>
  );
}
