import { useStudio, selectedEntity } from '../store';
import { download, slug } from '../lib/files';
import { exportMesh, MESH_FORMATS, type MeshFormat } from '../export/mesh';
import { projectToUsda } from '../export/usda';
import { projectToSdfWorld, projectToMjcf, projectToWorldPack } from '../export/world';
import { robotToUrdf, robotToSdf, robotToMjcf } from '../export/robot';
import { projectJson, projectBundle, exportEverything } from '../export/bundle';
import { getBlob } from '../lib/storage';
import { navMapZip } from '../export/navmap';
import { getViewport } from './viewportRef';
import { Section } from './fields';

async function run(label: string, fn: () => Promise<void> | void) {
  const st = useStudio.getState();
  st.setBusy(`Exporting ${label}…`);
  try {
    await fn();
  } catch (e) {
    st.toast('error', `${label}: ${(e as Error).message}`);
  } finally {
    st.setBusy(null);
  }
}

export function ExportPanel() {
  const p = useStudio((s) => s.project);
  const sel = useStudio(selectedEntity);
  const base = slug(p.name);
  const vp = () => {
    const v = getViewport();
    if (!v) throw new Error('viewport not ready');
    return v;
  };
  const mesh = (fmt: MeshFormat, onlyId?: string, name = base) =>
    run(fmt.toUpperCase(), async () => download(`${name}.${fmt}`, await exportMesh(vp().exportRoot(onlyId), fmt)));
  const robots = p.entities.filter((e) => e.kind === 'robot');

  return (
    <div className="panel-body">
      <Section title="Everything">
        <button
          className="primary wide"
          onClick={() =>
            run('everything', async () => {
              const zip = await exportEverything(p, vp(), (s) => useStudio.getState().setBusy(`Exporting ${s}…`));
              download(`${base}.export.zip`, zip);
            })
          }
        >
          Export every part in every format (.zip)
        </button>
        <p className="hint">Scene meshes, simulator worlds, each robot, the RL environment and policy, media and imported assets, with a README.</p>
      </Section>
      <Section title="Project">
        <div className="btn-grid">
          <button onClick={() => download(`${base}.sahaiya.json`, projectJson(p), 'application/json')}>Project JSON</button>
          <button onClick={() => run('bundle', async () => download(`${base}.sahaiya.zip`, await projectBundle(p)))}>Bundle with files (.zip)</button>
        </div>
      </Section>
      <Section title="Scene (3D)">
        <div className="btn-grid">
          {MESH_FORMATS.map((f) => (
            <button key={f.id} onClick={() => mesh(f.id)}>{f.label}</button>
          ))}
        </div>
      </Section>
      <Section title="Simulators">
        <div className="btn-grid">
          <button onClick={() => download(`${base}.usda`, projectToUsda(p, { objectOf: (id) => getViewport()?.objectOf(id) }), 'text/plain')}>OpenUSD + physics (Isaac Sim)</button>
          <button onClick={() => download(`${base}.sdf`, projectToSdfWorld(p), 'application/xml')}>SDF world (Gazebo)</button>
          <button onClick={() => download(`${base}.mjcf.xml`, projectToMjcf(p), 'application/xml')}>MJCF (MuJoCo)</button>
          <button onClick={() => download(`${base}.worldpack.json`, JSON.stringify(projectToWorldPack(p), null, 2), 'application/json')}>World Pack (SAHAIYA sim)</button>
          <button onClick={() => run('navigation map', async () => download(`${base}.nav2-map.zip`, await navMapZip(p)))}>Navigation map (ROS 2 Nav2)</button>
        </div>
        <p className="hint">Z-up, metres. In single-file exports imported meshes become boxes in SDF/MJCF; "Export everything" includes the meshes.</p>
      </Section>
      {robots.length > 0 && (
        <Section title="Robots">
          {robots.map((r) =>
            r.kind === 'robot' ? (
              <div key={r.id} className="export-row">
                <b>{r.name}</b>
                <div className="btn-grid">
                  <button onClick={() => download(`${slug(r.name)}.urdf`, robotToUrdf(r.robot), 'application/xml')}>URDF</button>
                  <button onClick={() => download(`${slug(r.name)}.sdf`, robotToSdf(r.robot), 'application/xml')}>SDF</button>
                  <button onClick={() => download(`${slug(r.name)}.mjcf.xml`, robotToMjcf(r.robot), 'application/xml')}>MJCF</button>
                  <button onClick={() => download(`${slug(r.name)}.usda`, projectToUsda(p, { onlyId: r.id }), 'text/plain')}>USDA</button>
                  <button onClick={() => mesh('glb', r.id, slug(r.name))}>GLB</button>
                  <button onClick={() => download(`${slug(r.name)}.spec.json`, JSON.stringify(r.robot, null, 2), 'application/json')}>Spec JSON</button>
                </div>
              </div>
            ) : null,
          )}
        </Section>
      )}
      {sel && sel.kind !== 'robot' && (
        <Section title={`Selected: ${sel.name}`}>
          <div className="btn-grid">
            {MESH_FORMATS.map((f) => (
              <button key={f.id} onClick={() => mesh(f.id, sel.id, slug(sel.name))}>{f.id.toUpperCase()}</button>
            ))}
            <button onClick={() => download(`${slug(sel.name)}.usda`, projectToUsda(p, { onlyId: sel.id, objectOf: (id) => getViewport()?.objectOf(id) }), 'text/plain')}>USDA</button>
          </div>
        </Section>
      )}
      <Section title="Capture and media">
        <div className="btn-grid">
          <button onClick={() => run('screenshot', async () => download(`${base}.png`, await vp().screenshot()))}>Screenshot (PNG)</button>
          <RecordButton name={base} />
          {p.media.filter((m) => m.blobKey).map((m) => (
            <button key={m.id} onClick={() => run(m.name, async () => { const b = await getBlob(m.blobKey!); if (b) download(m.name, b); })}>{m.name}</button>
          ))}
        </div>
      </Section>
    </div>
  );
}

function RecordButton({ name }: { name: string }) {
  const recording = useStudio((s) => s.busy === '__recording');
  return (
    <button
      className={recording ? 'danger' : ''}
      onClick={() => {
        const v = getViewport();
        if (!v) return;
        if (v.recorder) {
          v.stopRecording();
          useStudio.setState({ busy: null });
        } else {
          v.onRecorded = (b) => download(`${name}.webm`, b);
          v.startRecording();
          useStudio.setState({ busy: '__recording' });
        }
      }}
    >
      {recording ? 'Stop recording' : 'Record video (WebM)'}
    </button>
  );
}
