import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { useStudio } from '../store';
import { Viewport } from '../engine/viewport';
import { loadCurrentProject, saveProject } from '../lib/storage';
import { loadSettings } from '../lib/settings';
import { bridgeHealth } from '../assets/bridge';
import { importFiles } from '../lib/importers';
import { setViewport, getViewport } from './viewportRef';
import { Toolbar } from './Toolbar';
import { ScenePanel } from './ScenePanel';
import { NvidiaPanel } from './NvidiaPanel';
import { LibraryPanel } from './LibraryPanel';
import { PromptPanel } from './PromptPanel';
import { Inspector } from './Inspector';
import { WorldPanel } from './WorldPanel';
import { LearnPanel } from './LearnPanel';
import { SettingsDialog } from './SettingsDialog';
import { applyImportResult } from './actions';
import { Welcome, Help } from './Welcome';
import { ErrorBoundary } from './ErrorBoundary';
import { Tabs } from './fields';

const ExportPanel = lazy(() => import('./ExportPanel').then((m) => ({ default: m.ExportPanel })));

type Left = 'prompt' | 'scene' | 'nvidia' | 'library';
type Right = 'inspect' | 'world' | 'learn' | 'export';

export function App() {
  const host = useRef<HTMLDivElement>(null);
  const [left, setLeft] = useState<Left>('prompt');
  const [right, setRight] = useState<Right>('inspect');
  const [settings, setSettings] = useState(false);
  const [drag, setDrag] = useState(false);
  const [welcome, setWelcome] = useState(() => !localStorage.getItem('sahaiya-studio-welcomed'));
  const [help, setHelp] = useState(false);
  const [panels, setPanels] = useState<'none' | 'left' | 'right'>('none');
  const closeWelcome = () => {
    localStorage.setItem('sahaiya-studio-welcomed', '1');
    setWelcome(false);
  };
  const toasts = useStudio((s) => s.toasts);
  const busy = useStudio((s) => s.busy);
  const mode = useStudio((s) => s.mode);
  const selectedId = useStudio((s) => s.selectedId);

  // viewport
  useEffect(() => {
    if (!host.current) return;
    const vp = new Viewport(host.current);
    setViewport(vp);
    (window as unknown as { __studio: unknown }).__studio = { vp, store: useStudio };
    return () => {
      setViewport(null);
      vp.dispose();
    };
  }, []);

  // restore the last project, then autosave
  useEffect(() => {
    let ready = false;
    loadCurrentProject()
      .then((p) => p && useStudio.getState().setProject(p))
      .finally(() => (ready = true));
    let t = 0;
    const unsub = useStudio.subscribe((s, prev) => {
      if (!ready || s.project === prev.project) return;
      clearTimeout(t);
      t = window.setTimeout(() => void saveProject(useStudio.getState().project), 700);
    });
    return () => unsub();
  }, []);

  // USD bridge health
  useEffect(() => {
    const check = async () => useStudio.getState().setBridgeOnline(await bridgeHealth(loadSettings().usdBridgeUrl));
    void check();
    const id = window.setInterval(check, 15000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (selectedId) setRight('inspect');
  }, [selectedId]);

  // Unexpected errors become a toast instead of a silent failure.
  useEffect(() => {
    const onErr = (e: ErrorEvent | PromiseRejectionEvent) => {
      const msg = 'reason' in e ? (e.reason as Error)?.message ?? String(e.reason) : e.message;
      if (msg && !/ResizeObserver/.test(msg)) useStudio.getState().toast('error', msg);
    };
    window.addEventListener('error', onErr);
    window.addEventListener('unhandledrejection', onErr);
    return () => {
      window.removeEventListener('error', onErr);
      window.removeEventListener('unhandledrejection', onErr);
    };
  }, []);

  // shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const st = useStudio.getState();
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? st.redo() : st.undo(); return; }
      if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); st.redo(); return; }
      if (mod && e.key.toLowerCase() === 'd' && st.selectedId) { e.preventDefault(); st.duplicateEntity(st.selectedId); return; }
      if (st.mode !== 'edit') return;
      if ((e.key === 'Delete' || e.key === 'Backspace') && st.selectedId) st.removeEntity(st.selectedId);
      if (e.key === 'w') st.setGizmo('translate');
      if (e.key === 'e') st.setGizmo('rotate');
      if (e.key === 'r') st.setGizmo('scale');
      if (e.key === 'f') getViewport()?.frame(st.selectedId ?? undefined);
      if (e.key === 'Escape') st.select(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const onDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setDrag(false);
    const files = Array.from(e.dataTransfer.files);
    if (!files.length) return;
    const st = useStudio.getState();
    st.setBusy('Importing…');
    try {
      applyImportResult(await importFiles(files, { place: true }));
    } catch (err) {
      st.toast('error', (err as Error).message);
    } finally {
      st.setBusy(null);
    }
  };

  return (
    <div className={`app panels-${panels}`}>
      <Toolbar onSettings={() => setSettings(true)} onHelp={() => setHelp(true)} onScenarios={() => setWelcome(true)} onPanels={(w) => setPanels((p) => (p === w ? 'none' : w))} />
      <aside className="side left">
        <Tabs<Left> value={left} onChange={setLeft} tabs={[{ id: 'prompt', label: 'Prompt' }, { id: 'scene', label: 'Scene' }, { id: 'nvidia', label: 'NVIDIA' }, { id: 'library', label: 'Library' }]} />
        <ErrorBoundary label={left} key={left}>
          {left === 'prompt' && <PromptPanel onOpenSettings={() => setSettings(true)} />}
          {left === 'scene' && <ScenePanel />}
          {left === 'nvidia' && <NvidiaPanel />}
          {left === 'library' && <LibraryPanel />}
        </ErrorBoundary>
      </aside>
      <main
        className={drag ? 'stage drag' : 'stage'}
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={onDrop}
      >
        <div ref={host} className="viewport" />
        {mode !== 'edit' && <div className="mode-banner">{mode === 'play' ? 'Simulating physics · drive the robot with W A S D · Edit resets the scene' : 'Trained policy driving · red lines are lidar rays'}</div>}
        {drag && <div className="drop-hint">Drop 3D files, media, projects or World Packs</div>}
        {busy && busy !== '__recording' && <div className="busy">{busy}</div>}
      </main>
      <aside className="side right">
        <Tabs<Right> value={right} onChange={setRight} tabs={[{ id: 'inspect', label: 'Inspect' }, { id: 'world', label: 'World' }, { id: 'learn', label: 'Learn' }, { id: 'export', label: 'Export' }]} />
        <ErrorBoundary label={right} key={right}>
          {right === 'inspect' && <Inspector />}
          {right === 'world' && <WorldPanel />}
          {right === 'learn' && <LearnPanel />}
          {right === 'export' && <Suspense fallback={<p className="empty">Loading exporters…</p>}><ExportPanel /></Suspense>}
        </ErrorBoundary>
      </aside>
      <div className="toasts" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.kind}`} onClick={() => useStudio.getState().dismiss(t.id)}>{t.text}</div>
        ))}
      </div>
      {settings && <SettingsDialog onClose={() => setSettings(false)} />}
      {help && <Help onClose={() => setHelp(false)} />}
      {welcome && <Welcome onClose={closeWelcome} onPrompt={() => { setLeft('prompt'); setPanels('left'); }} onNvidia={() => { setLeft('nvidia'); setPanels('left'); }} onTrain={() => { setRight('learn'); setPanels('right'); }} />}
    </div>
  );
}
