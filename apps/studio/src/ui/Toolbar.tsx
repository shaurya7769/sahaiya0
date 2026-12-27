import { useStudio } from '../store';
import { emptyProject, starterProject } from '../lib/defaults';
import { pickFiles } from '../lib/files';
import { importFiles } from '../lib/importers';
import { saveProject, listProjects } from '../lib/storage';
import { useEffect, useState } from 'react';
import type { Project } from '../types';
import { applyImportResult } from './actions';
import { Text } from './fields';

export function Toolbar({ onSettings, onHelp, onScenarios, onPanels }: { onSettings: () => void; onHelp: () => void; onScenarios: () => void; onPanels: (w: 'left' | 'right') => void }) {
  const name = useStudio((s) => s.project.name);
  const mode = useStudio((s) => s.mode);
  const gizmo = useStudio((s) => s.gizmo);
  const canUndo = useStudio((s) => s.past.length > 0);
  const canRedo = useStudio((s) => s.future.length > 0);
  const bridge = useStudio((s) => s.bridgeOnline);
  const hasPolicy = useStudio((s) => !!s.project.policy);
  const st = useStudio.getState;

  const open = async () => {
    const files = await pickFiles('.json,.zip', false);
    if (!files.length) return;
    try {
      applyImportResult(await importFiles(files));
    } catch (e) {
      st().toast('error', (e as Error).message);
    }
  };
  const fresh = (starter: boolean) => {
    const p = starter ? starterProject() : emptyProject();
    st().setProject(p);
    void saveProject(p);
  };

  return (
    <header className="toolbar">
      <button className="only-narrow" onClick={() => onPanels('left')} title="Build panels">☰</button>
      <div className="brand">
        <span className="logo">S</span>
        <span>SAHAIYA Sim Studio</span>
      </div>
      <div className="proj-name"><Text value={name} onChange={(v) => st().renameProject(v)} /></div>
      <div className="group">
        <button onClick={() => fresh(false)} title="New empty scene">New</button>
        <button onClick={onScenarios} title="Real-size worlds furnished with NVIDIA SimReady assets">Scenarios</button>
        <button onClick={open} title="Open a project (.json, .sahaiya.zip) or a World Pack">Open</button>
        <Recent />
      </div>
      <div className="group">
        <button disabled={!canUndo} onClick={() => st().undo()} title="Undo (Ctrl+Z)">↶</button>
        <button disabled={!canRedo} onClick={() => st().redo()} title="Redo (Ctrl+Y)">↷</button>
      </div>
      <div className="group seg" role="group" aria-label="Transform">
        {(['translate', 'rotate', 'scale'] as const).map((g, i) => (
          <button key={g} className={gizmo === g ? 'on' : ''} onClick={() => st().setGizmo(g)} title={`${g} (${'WER'[i]})`}>{g === 'translate' ? 'Move' : g === 'rotate' ? 'Rotate' : 'Scale'}</button>
        ))}
      </div>
      <div className="group seg" role="group" aria-label="Mode">
        <button className={mode === 'edit' ? 'on' : ''} onClick={() => st().setMode('edit')}>Edit</button>
        <button className={mode === 'play' ? 'on play' : ''} onClick={() => st().setMode('play')} title="Run physics. Drive the robot with W A S D">▶ Simulate</button>
        <button className={mode === 'policy' ? 'on play' : ''} disabled={!hasPolicy} onClick={() => st().setMode('policy')} title="Watch the trained policy drive">▶ Policy</button>
      </div>
      <div className="spacer" />
      <span className={bridge ? 'pill ok' : 'pill'} title="Local helper (tools/usd-bridge): full NVIDIA USD assets and NVIDIA NIM prompts. Optional.">Helper {bridge ? 'on' : 'off'}</span>
      <InstallButton />
      <button onClick={onHelp} title="How to use, shortcuts, about">?</button>
      <button onClick={onSettings} title="API keys, models, local helper">Settings</button>
      <button className="only-narrow" onClick={() => onPanels('right')} title="Inspect, learn, export">⚙</button>
    </header>
  );
}

/** Projects autosaved in this browser. Switching never loses work: each project keeps its own save. */
function Recent() {
  const [list, setList] = useState<Project[]>([]);
  const current = useStudio((s) => s.project.id);
  return (
    <select
      className="select recent"
      value=""
      onFocus={() => void listProjects().then(setList)}
      onMouseDown={() => void listProjects().then(setList)}
      onChange={(e) => {
        const p = list.find((x) => x.id === e.target.value);
        if (p) useStudio.getState().setProject(p);
      }}
      title="Projects saved in this browser"
    >
      <option value="">Recent…</option>
      {list.filter((p) => p.id !== current).map((p) => (
        <option key={p.id} value={p.id}>{p.name} · {p.updatedAt.slice(0, 16).replace('T', ' ')}</option>
      ))}
    </select>
  );
}

interface InstallEvent extends Event {
  prompt(): Promise<void>;
}

/** Shown when the browser offers to install the studio as an app (Chrome / Edge on Windows). */
function InstallButton() {
  const [ev, setEv] = useState<InstallEvent | null>(null);
  useEffect(() => {
    const on = (e: Event) => {
      e.preventDefault();
      setEv(e as InstallEvent);
    };
    window.addEventListener('beforeinstallprompt', on);
    window.addEventListener('appinstalled', () => setEv(null));
    return () => window.removeEventListener('beforeinstallprompt', on);
  }, []);
  if (!ev) return null;
  return (
    <button title="Install Sim Studio as an app on this PC (works offline)" onClick={() => void ev.prompt().then(() => setEv(null))}>
      Install app
    </button>
  );
}
