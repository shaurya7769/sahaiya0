import { useStudio } from '../store';
import { starterProject, emptyProject } from '../lib/defaults';
import { sceneFromPrompt } from '../ai/offline';
import { applyScene } from '../ai/apply';
import { saveProject } from '../lib/storage';
import { getViewport } from './viewportRef';

const EXAMPLES = [
  { title: 'Starter room', note: 'A delivery robot, furniture and a goal. Train it in a minute.', prompt: '' },
  { title: 'Warehouse aisle', note: 'Shelf racks, pallets and a 4-wheel AMR with 32-ray lidar.', prompt: 'Warehouse aisle 14 x 10 m with 6 shelf racks, pallets, crates and a 4-wheel AMR with 32-ray lidar' },
  { title: 'Apartment', note: 'Living room with sofa, TV and dining set, a delivery robot.', prompt: '2BHK living room with a sofa, TV unit, dining table with 4 chairs and a delivery robot' },
  { title: 'Hospital ward', note: 'Beds, cabinets and a tall medicine runner robot.', prompt: 'Hospital ward with 4 beds and cabinets, a tall medicine runner robot' },
];

export function openExample(i: number): void {
  const st = useStudio.getState();
  const ex = EXAMPLES[i];
  let p = starterProject();
  if (ex.prompt) {
    p = emptyProject(ex.title);
    const applied = applyScene(sceneFromPrompt(ex.prompt, 7), p, ex.prompt, 'prompt-template');
    p.entities = applied.entities;
    p.environment = { ...p.environment, groundSize: applied.groundSize, groundColor: applied.floorColor };
  }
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
        <h3>Start from an example</h3>
        <div className="example-grid">
          {EXAMPLES.map((e, i) => (
            <button key={e.title} className="example" onClick={() => { openExample(i); onClose(); }}>
              <b>{e.title}</b>
              <span>{e.note}</span>
            </button>
          ))}
        </div>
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
          NVIDIA assets are streamed from NVIDIA's public Omniverse content and are subject to NVIDIA's license. Built with three.js, Rapier, OpenUSD and TinyUSDZ.
        </p>
        <div className="row-actions end"><button className="primary" onClick={onClose}>Close</button></div>
      </div>
    </div>
  );
}
