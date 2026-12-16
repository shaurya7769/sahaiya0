import { useStudio } from '../store';
import { primitive, light, robotEntity, defaultRobotSpec, transform, primitiveHeight, DEFAULT_SIZES, newId, physics, material } from '../lib/defaults';
import type { Entity, PrimitiveShape, ScreenEntity } from '../types';
import { getViewport } from './viewportRef';
import { Section } from './fields';

const ICON: Record<Entity['kind'], string> = { primitive: '▣', asset: '◆', light: '☀', robot: '🤖', screen: '▭' };

export function ScenePanel() {
  const entities = useStudio((s) => s.project.entities);
  const media = useStudio((s) => s.project.media);
  const selectedId = useStudio((s) => s.selectedId);
  const st = useStudio.getState;

  const at = () => getViewport()?.dropPoint() ?? [0, 0, 0];
  const addPrim = (shape: PrimitiveShape) => {
    const p = at();
    const h = primitiveHeight(shape, DEFAULT_SIZES[shape]);
    st().addEntities([primitive(shape, { transform: transform([p[0], shape === 'plane' ? 0.005 : h / 2, p[2]]) })]);
  };
  const addScreen = () => {
    const m = media.find((x) => x.type === 'image' || x.type === 'video');
    if (!m) return st().toast('info', 'Import an image or video first (Library tab), then add a screen to show it in the scene.');
    const p = at();
    const e: ScreenEntity = {
      id: newId('screen'), kind: 'screen', name: `Screen: ${m.name}`, mediaId: m.id, width: 1.6, height: 0.9,
      transform: transform([p[0], 0.8, p[2]]), physics: physics('none'), rlRole: 'none', visible: true,
    };
    st().addEntities([e]);
  };

  return (
    <div className="panel-body">
      <Section title="Add">
        <div className="btn-grid">
          {(['box', 'sphere', 'cylinder', 'capsule', 'cone', 'plane'] as PrimitiveShape[]).map((s) => (
            <button key={s} onClick={() => addPrim(s)}>{s}</button>
          ))}
          <button onClick={() => { const p = at(); st().addEntities([robotEntity(defaultRobotSpec(), { transform: transform([p[0], 0, p[2]]) })]); }}>robot</button>
          <button onClick={() => { const p = at(); st().addEntities([primitive('cylinder', { name: 'Goal', size: [0.3, 0.02, 0.3], transform: transform([p[0], 0.01, p[2]]), material: material('#24a148', { opacity: 0.7 }), physics: physics('none'), rlRole: 'goal' })]); }}>goal</button>
          <button onClick={() => st().addEntities([light('point', { transform: transform([at()[0], 2.5, at()[2]]) })])}>point light</button>
          <button onClick={() => st().addEntities([light('spot', { transform: transform([at()[0], 3, at()[2]]) })])}>spot light</button>
          <button onClick={addScreen}>media screen</button>
        </div>
      </Section>
      <Section title={`Scene (${entities.length})`}>
        <ul className="outline">
          {entities.map((e) => (
            <li key={e.id} className={e.id === selectedId ? 'sel' : ''} onClick={() => st().select(e.id)} onDoubleClick={() => getViewport()?.frame(e.id)}>
              <span className="ico">{ICON[e.kind]}</span>
              <span className={e.visible ? 'name' : 'name hidden'}>{e.name}</span>
              {e.rlRole !== 'none' && <span className={`badge role-${e.rlRole}`}>{e.rlRole}</span>}
              <button
                className="mini"
                title={e.visible ? 'Hide' : 'Show'}
                onClick={(ev) => {
                  ev.stopPropagation();
                  st().updateEntity(e.id, (x) => ({ ...x, visible: !x.visible }));
                }}
              >
                {e.visible ? '👁' : '–'}
              </button>
            </li>
          ))}
        </ul>
        <p className="hint">Click to select, double-click to frame. W/E/R switch move/rotate/scale, Delete removes, Ctrl+D duplicates, Ctrl+Z undoes.</p>
      </Section>
    </div>
  );
}
