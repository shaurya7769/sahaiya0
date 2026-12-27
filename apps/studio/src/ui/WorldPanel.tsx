import { useStudio } from '../store';
import { Row, Num, Color, Select, Toggle, Slider, Section } from './fields';
import { useEffect, useMemo, useRef } from 'react';
import type { EnvironmentSettings, Project } from '../types';
import { checkScenario } from '../scenarios/checks';
import { drawMap } from '../export/navmap';
import { LIBRARY_LICENSE } from '../scenarios/plan';
import { PROBLEMS, PRECEDENTS, type RealCase } from '../scenarios/problems';
import { openScenario } from './Welcome';
import type { InstanceKind } from '../scenarios/instances';

function CaseNote({ c, label }: { c: RealCase; label: string }) {
  return (
    <p className="real-case">
      <b>{label}: {c.where}, {c.year}.</b> {c.what}{' '}
      <a href={c.source} target="_blank" rel="noreferrer noopener">Source</a>
    </p>
  );
}

function ScenarioSection({ p }: { p: Project }) {
  const sc = p.scenario!;
  const canvas = useRef<HTMLCanvasElement>(null);
  // Recompute when anything that moves or resizes changes.
  const key = JSON.stringify(p.entities.map((e) => [e.transform.position, e.transform.rotation, e.transform.scale, e.kind === 'primitive' ? e.size : 0]));
  const checks = useMemo(() => checkScenario(p), [key]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (canvas.current) drawMap(canvas.current, p); }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const bad = checks.filter((c) => !c.ok).length;
  return (
    <Section title={`Scenario: ${sc.title}`}>
      <p className="hint">{sc.purpose}</p>
      {PRECEDENTS[sc.id] && <CaseNote c={PRECEDENTS[sc.id]} label="Real deployment this world mirrors" />}
      {sc.problem && <p className="problem-now"><b>⚠ Problem: {sc.problem.label}.</b> {sc.problem.about}</p>}
      {sc.problem && (() => { const r = PROBLEMS[sc.id]?.find((d) => d.id === sc.problem!.id)?.real; return r ? <CaseNote c={r} label="Recreates a real incident" /> : null; })()}
      {(PROBLEMS[sc.id]?.length ?? 0) > 0 && (
        <div className="problem-list">
          <div className="sub-name">Real-life problems in this world (★ recreates a documented incident)</div>
          {PROBLEMS[sc.id].map((d) => (
            <button key={d.id} className={sc.problem?.id === d.id ? 'chip on' : 'chip'} title={d.about}
              onClick={() => openScenario(sc.id, (sc.instance?.kind ?? 'standard') as InstanceKind, sc.instance?.seed ?? 1, d.id)}>
              {d.real ? `★ ${d.label}` : d.label}
            </button>
          ))}
          {sc.problem && <button className="chip" onClick={() => openScenario(sc.id, (sc.instance?.kind ?? 'standard') as InstanceKind, sc.instance?.seed ?? 1)}>No problem</button>}
        </div>
      )}
      <canvas ref={canvas} className="map-preview" title="Occupancy map as the robot's lidar sees it (green: first task, orange: tasks, blue: dock)" />
      <h4 className={bad ? 'checks-bad' : 'checks-ok'}>{bad ? `${bad} design check${bad > 1 ? 's' : ''} failing` : 'All design checks pass'}</h4>
      <ul className="checks">
        {checks.map((c) => <li key={c.name} className={c.ok ? 'ok' : 'bad'}><b>{c.ok ? '✓' : '✗'} {c.name}</b> {c.detail}</li>)}
      </ul>
      <details>
        <summary>Design notes and standards</summary>
        <ul className="notes">{sc.notes.map((n) => <li key={n}>{n}</li>)}</ul>
      </details>
      <p className="hint">Furniture: NVIDIA SimReady assets, {LIBRARY_LICENSE}. Move anything and the checks rerun.</p>
    </Section>
  );
}

export function WorldPanel() {
  const env = useStudio((s) => s.project.environment);
  const media = useStudio((s) => s.project.media);
  const set = (p: Partial<EnvironmentSettings>) => useStudio.getState().setEnvironment(p);
  const hdris = media.filter((m) => m.type === 'hdri');
  const backs = media.filter((m) => m.type === 'image' || m.type === 'video' || m.type === 'hdri');
  const project = useStudio((s) => s.project);
  return (
    <div className="panel-body">
      {project.scenario && <ScenarioSection p={project} />}
      <Section title="Environment">
        <Row label="Lighting (HDRI)">
          <Select value={env.environmentId ?? ''} options={[{ value: '', label: 'None (lights only)' }, ...hdris.map((m) => ({ value: m.id, label: m.name }))]} onChange={(v) => set({ environmentId: v || undefined })} />
        </Row>
        <Row label="HDRI strength"><Slider min={0} max={3} step={0.05} value={env.environmentIntensity} onChange={(v) => set({ environmentIntensity: v })} /></Row>
        <Row label="Background">
          <Select<EnvironmentSettings['background']> value={env.background} options={[{ value: 'color', label: 'Colour' }, { value: 'environment', label: 'HDRI' }, { value: 'media', label: 'Image or video' }]} onChange={(v) => set({ background: v })} />
        </Row>
        {env.background === 'color' && <Row label="Colour"><Color value={env.backgroundColor} onChange={(v) => set({ backgroundColor: v })} /></Row>}
        {env.background === 'media' && (
          <Row label="Media"><Select value={env.backgroundMediaId ?? ''} options={[{ value: '', label: 'Choose…' }, ...backs.map((m) => ({ value: m.id, label: m.name }))]} onChange={(v) => set({ backgroundMediaId: v || undefined })} /></Row>
        )}
        <Row label="Fog"><Slider min={0} max={0.15} step={0.005} value={env.fogDensity} onChange={(v) => set({ fogDensity: v })} /></Row>
        <p className="hint">Get HDRIs from the NVIDIA tab (Skies) or import your own .hdr / .exr, photos and videos in the Library tab.</p>
      </Section>
      <Section title="Ground and physics">
        <Row label="Ground size (m)"><Num value={env.groundSize} min={2} max={400} step={1} onChange={(v) => set({ groundSize: v })} /></Row>
        <Row label="Ground colour"><Color value={env.groundColor} onChange={(v) => set({ groundColor: v })} /></Row>
        <Row label="Grid"><Toggle value={env.showGrid} onChange={(v) => set({ showGrid: v })} /></Row>
        <Row label="Cutaway walls"><Toggle value={(env.cutawayWalls ?? 0) > 0} onChange={(v) => set({ cutawayWalls: v ? 1.2 : 0 })} /></Row>
        <Row label="Gravity (m/s²)"><Num value={env.gravity} step={0.1} onChange={(v) => set({ gravity: v })} /></Row>
      </Section>
    </div>
  );
}
