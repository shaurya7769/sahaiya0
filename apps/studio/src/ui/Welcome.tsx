import { useStudio } from '../store';
import { starterProject, emptyProject } from '../lib/defaults';
import { sceneFromPrompt } from '../ai/offline';
import { applyScene } from '../ai/apply';
import { saveProject } from '../lib/storage';
import { SCENARIOS, buildScenario } from '../scenarios/catalog';
import { getViewport } from './viewportRef';

/** Open a catalogue scenario (or the starter room) as the current project. */
export function openScenario(id: string): void {
  const st = useStudio.getState();
  const p = id === 'starter' ? starterProject() : buildScenario(id);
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

export function Welcome({ onClose, onPrompt, onNvidia }: { onClose: () => void; onPrompt: () => void; onNvidia: () => void }) {
  return (
    <div className="modal-back" onClick={onClose}>
      <div className="modal welcome" role="dialog" aria-label="Welcome" onClick={(e) => e.stopPropagation()}>
        <h2>SAHAIYA Sim Studio</h2>
        <p className="lead">Build robot simulation worlds in your browser: describe a place, pull in NVIDIA robots and props, design a robot, teach it to drive with reinforcement learning, and export everything to Isaac Sim, ROS, Gazebo or MuJoCo.</p>
        <h3>Start from a scenario</h3>
        <div className="example-grid">
          {SCENARIOS.map((e) => (
            <button key={e.id} className="example" onClick={() => { openScenario(e.id); onClose(); }}>
              <b>{e.title}</b>
              <span>{e.summary}</span>
              <span className="robot-tag">{e.robot}</span>
            </button>
          ))}
          <button className="example" onClick={() => { openScenario('starter'); onClose(); }}>
            <b>Starter room</b>
            <span>One room, a few boxes and a goal. Trains in a minute.</span>
            <span className="robot-tag">Delivery robot</span>
          </button>
        </div>
        <p className="hint">Scenarios are laid out to real dimensions and furnished with NVIDIA SimReady assets (CC-BY 4.0). Each comes with task points, a navigation map and design checks in the World tab.</p>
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
