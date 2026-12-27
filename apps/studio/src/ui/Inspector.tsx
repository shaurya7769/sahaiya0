import { useStudio, selectedEntity } from '../store';
import type { Entity, RobotEntity, RlRole, BodyType, ColliderType, Vec3 } from '../types';
import { Row, Num, Vec, Text, Color, Select, Toggle, Slider, Section } from './fields';
import { armJointNames, robotTotalMass } from '../robot/build';
import { RobotPrompt } from './PromptPanel';

export function Inspector() {
  const e = useStudio(selectedEntity);
  const media = useStudio((s) => s.project.media);
  const assets = useStudio((s) => s.project.assets);
  const functions = useStudio((s) => s.project.scenario?.functions);
  const st = useStudio.getState;
  if (!e) return <div className="panel-body"><p className="empty">Select an object in the viewport or the Scene list.</p></div>;
  const up = (fn: (x: Entity) => Entity) => st().updateEntity(e.id, fn);
  const asset = e.kind === 'asset' ? assets.find((a) => a.id === e.assetId) : undefined;
  const fn = functions?.find((f) => f.name === e.name && Math.hypot(f.x - e.transform.position[0], f.z - e.transform.position[2]) < 0.6);
  const USE: Record<string, string> = { front: 'from the front', side: 'from any free side', reach: 'by reaching with the arm' };
  return (
    <div className="panel-body">
      <Section
        title={e.kind === 'robot' ? 'Robot' : e.kind[0].toUpperCase() + e.kind.slice(1)}
        actions={
          <span className="actions">
            <button className="mini" onClick={() => st().duplicateEntity(e.id)} title="Duplicate">⧉</button>
            <button className="mini danger" onClick={() => st().removeEntity(e.id)} title="Delete">✕</button>
          </span>
        }
      >
        <Row label="Name"><Text value={e.name} onChange={(v) => up((x) => ({ ...x, name: v }))} /></Row>
        <Row label="Position (m)"><Vec value={e.transform.position} onChange={(v) => up((x) => ({ ...x, transform: { ...x.transform, position: v } }))} /></Row>
        <Row label="Rotation (°)"><Vec step={5} value={e.transform.rotation} onChange={(v) => up((x) => ({ ...x, transform: { ...x.transform, rotation: v } }))} /></Row>
        {e.kind !== 'robot' && <Row label="Scale"><Vec value={e.transform.scale} onChange={(v) => up((x) => ({ ...x, transform: { ...x.transform, scale: v } }))} /></Row>}
        {asset && (
          <p className="hint">
            {asset.format.toUpperCase()} from {asset.origin === 'nvidia' ? 'NVIDIA' : asset.origin}
            {asset.bounds ? `, ${asset.bounds.map((b) => b.toFixed(2)).join(' × ')} m` : ''}
            {asset.physicsInfo ? `, USD physics: ${JSON.stringify(asset.physicsInfo).slice(0, 120)}` : ''}
          </p>
        )}
        {fn && (
          <p className="hint fn-info">
            <b>Function:</b> {fn.role}, {fn.does}. The robot uses it {USE[fn.use] ?? fn.use}; {fn.stands.length} stand point{fn.stands.length === 1 ? '' : 's'}, each one an RL goal.
          </p>
        )}
      </Section>

      {e.kind === 'primitive' && (
        <Section title="Shape and material">
          <Row label="Size" hint="box: w h d · sphere: r · cylinder/cone/capsule: r h"><Vec value={e.size} step={0.05} onChange={(v) => up((x) => (x.kind === 'primitive' ? { ...x, size: v.map((n) => Math.max(n, 0.001)) as Vec3 } : x))} /></Row>
          <Row label="Colour"><Color value={e.material.color} onChange={(v) => up((x) => (x.kind === 'primitive' ? { ...x, material: { ...x.material, color: v } } : x))} /></Row>
          <Row label="Roughness"><Slider min={0} max={1} step={0.05} value={e.material.roughness} onChange={(v) => up((x) => (x.kind === 'primitive' ? { ...x, material: { ...x.material, roughness: v } } : x))} /></Row>
          <Row label="Metalness"><Slider min={0} max={1} step={0.05} value={e.material.metalness} onChange={(v) => up((x) => (x.kind === 'primitive' ? { ...x, material: { ...x.material, metalness: v } } : x))} /></Row>
          <Row label="Opacity"><Slider min={0.05} max={1} step={0.05} value={e.material.opacity} onChange={(v) => up((x) => (x.kind === 'primitive' ? { ...x, material: { ...x.material, opacity: v } } : x))} /></Row>
          <Row label="Texture">
            <Select
              value={e.material.textureId ?? ''}
              options={[{ value: '', label: 'None' }, ...media.filter((m) => m.type === 'image' || m.type === 'video').map((m) => ({ value: m.id, label: m.name }))]}
              onChange={(v) => up((x) => (x.kind === 'primitive' ? { ...x, material: { ...x.material, textureId: v || undefined } } : x))}
            />
          </Row>
        </Section>
      )}

      {e.kind === 'asset' && (
        <Section title="Look">
          <Row label="Tint"><span className="vec"><Toggle value={!!e.tint} onChange={(on) => up((x) => (x.kind === 'asset' ? { ...x, tint: on ? '#9aa4b2' : undefined } : x))} />{e.tint && <Color value={e.tint} onChange={(v) => up((x) => (x.kind === 'asset' ? { ...x, tint: v } : x))} />}</span></Row>
        </Section>
      )}

      {e.kind === 'light' && (
        <Section title="Light">
          <Row label="Colour"><Color value={e.color} onChange={(v) => up((x) => (x.kind === 'light' ? { ...x, color: v } : x))} /></Row>
          <Row label="Intensity"><Num value={e.intensity} step={0.1} min={0} onChange={(v) => up((x) => (x.kind === 'light' ? { ...x, intensity: v } : x))} /></Row>
          <Row label="Shadows"><Toggle value={e.castShadow} onChange={(v) => up((x) => (x.kind === 'light' ? { ...x, castShadow: v } : x))} /></Row>
        </Section>
      )}

      {e.kind === 'screen' && (
        <Section title="Media screen">
          <Row label="Media"><Select value={e.mediaId} options={media.filter((m) => m.type !== 'audio').map((m) => ({ value: m.id, label: m.name }))} onChange={(v) => up((x) => (x.kind === 'screen' ? { ...x, mediaId: v } : x))} /></Row>
          <Row label="Width (m)"><Num value={e.width} min={0.05} onChange={(v) => up((x) => (x.kind === 'screen' ? { ...x, width: v } : x))} /></Row>
          <Row label="Height (m)"><Num value={e.height} min={0.05} onChange={(v) => up((x) => (x.kind === 'screen' ? { ...x, height: v } : x))} /></Row>
        </Section>
      )}

      {e.kind === 'robot' && <RobotBuilder e={e} />}

      {e.kind !== 'light' && (
        <Section title="Physics and learning">
          <Row label="Body" hint="fixed: never moves · dynamic: falls and gets pushed · kinematic: moved by code (robots)">
            <Select<BodyType> value={e.physics.body} options={(['none', 'fixed', 'dynamic', 'kinematic'] as BodyType[]).map((v) => ({ value: v, label: v }))} onChange={(v) => up((x) => ({ ...x, physics: { ...x.physics, body: v } }))} />
          </Row>
          {e.kind !== 'robot' && (
            <Row label="Collider">
              <Select<ColliderType> value={e.physics.collider} options={(['auto', 'box', 'sphere', 'capsule', 'convex', 'mesh'] as ColliderType[]).map((v) => ({ value: v, label: v }))} onChange={(v) => up((x) => ({ ...x, physics: { ...x.physics, collider: v } }))} />
            </Row>
          )}
          <Row label="Mass (kg)"><Num value={e.physics.mass} min={0.001} onChange={(v) => up((x) => ({ ...x, physics: { ...x.physics, mass: v } }))} /></Row>
          <Row label="Friction"><Slider min={0} max={2} step={0.05} value={e.physics.friction} onChange={(v) => up((x) => ({ ...x, physics: { ...x.physics, friction: v } }))} /></Row>
          <Row label="Bounciness"><Slider min={0} max={1} step={0.05} value={e.physics.restitution} onChange={(v) => up((x) => ({ ...x, physics: { ...x.physics, restitution: v } }))} /></Row>
          <Row label="RL role" hint="obstacle: blocks the robot in training · goal: target to reach · agent: the robot that learns">
            <Select<RlRole> value={e.rlRole} options={(['none', 'obstacle', 'goal', 'agent'] as RlRole[]).map((v) => ({ value: v, label: v }))} onChange={(v) => up((x) => ({ ...x, rlRole: v }))} />
          </Row>
        </Section>
      )}
    </div>
  );
}

function RobotBuilder({ e }: { e: RobotEntity }) {
  const st = useStudio.getState;
  const r = e.robot;
  const set = (fn: (s: RobotEntity['robot']) => RobotEntity['robot']) =>
    st().updateEntity(e.id, (x) => {
      if (x.kind !== 'robot') return x;
      const robot = fn(structuredClone(x.robot));
      const n = robot.arm.links;
      const angles = Array.from({ length: n + 1 }, (_, i) => x.jointAngles[i] ?? (i === 0 ? 0 : 30));
      return { ...x, robot, jointAngles: angles, physics: { ...x.physics, mass: robot.base.mass } };
    });
  const joints = armJointNames(r);
  return (
    <>
      <Section title="Robot builder">
        <RobotPrompt robot={e} />
        <Row label="Drive"><Select value={r.drive} options={[{ value: 'differential', label: 'Differential (wheels)' }, { value: 'static', label: 'Static base' }]} onChange={(v) => set((s) => ({ ...s, drive: v }))} /></Row>
        <Row label="Base shape"><Select value={r.base.shape} options={[{ value: 'box', label: 'Box' }, { value: 'cylinder', label: 'Round' }]} onChange={(v) => set((s) => ({ ...s, base: { ...s.base, shape: v } }))} /></Row>
        <Row label="Length × width × height"><Vec step={0.05} value={[r.base.length, r.base.width, r.base.height]} onChange={(v) => set((s) => ({ ...s, base: { ...s.base, length: Math.max(v[0], 0.05), width: Math.max(v[1], 0.05), height: Math.max(v[2], 0.02) } }))} /></Row>
        <Row label="Base mass (kg)"><Num value={r.base.mass} min={0.1} onChange={(v) => set((s) => ({ ...s, base: { ...s.base, mass: v } }))} /></Row>
        <Row label="Colour"><Color value={r.base.color} onChange={(v) => set((s) => ({ ...s, base: { ...s.base, color: v } }))} /></Row>
        {r.drive === 'differential' && (
          <>
            <Row label="Wheels"><Select<2 | 4> value={r.wheels.count} options={[{ value: 2, label: '2 + caster' }, { value: 4, label: '4 (skid steer)' }]} onChange={(v) => set((s) => ({ ...s, wheels: { ...s.wheels, count: v }, caster: v === 2 }))} /></Row>
            <Row label="Wheel radius, width"><span className="vec"><Num value={r.wheels.radius} step={0.01} min={0.01} onChange={(v) => set((s) => ({ ...s, wheels: { ...s.wheels, radius: v } }))} /><Num value={r.wheels.width} step={0.01} min={0.01} onChange={(v) => set((s) => ({ ...s, wheels: { ...s.wheels, width: v } }))} /></span></Row>
            <Row label="Max speed (m/s)"><Num value={r.maxSpeed} step={0.1} min={0.05} onChange={(v) => set((s) => ({ ...s, maxSpeed: v }))} /></Row>
            <Row label="Max turn (rad/s)"><Num value={r.maxTurnRate} step={0.1} min={0.1} onChange={(v) => set((s) => ({ ...s, maxTurnRate: v }))} /></Row>
          </>
        )}
        <p className="hint">Total mass {robotTotalMass(r)} kg. Drive it in Play mode with W A S D.</p>
      </Section>
      <Section title="Sensors">
        <Row label="Lidar"><Toggle value={r.sensors.lidar.enabled} onChange={(v) => set((s) => ({ ...s, sensors: { ...s.sensors, lidar: { ...s.sensors.lidar, enabled: v } } }))} /></Row>
        {r.sensors.lidar.enabled && (
          <Row label="Rays, range, FOV°"><span className="vec"><Num value={r.sensors.lidar.rays} step={1} min={3} max={64} onChange={(v) => set((s) => ({ ...s, sensors: { ...s.sensors, lidar: { ...s.sensors.lidar, rays: Math.round(v) } } }))} /><Num value={r.sensors.lidar.range} min={0.5} onChange={(v) => set((s) => ({ ...s, sensors: { ...s.sensors, lidar: { ...s.sensors.lidar, range: v } } }))} /><Num value={r.sensors.lidar.fovDeg} step={10} min={10} max={360} onChange={(v) => set((s) => ({ ...s, sensors: { ...s.sensors, lidar: { ...s.sensors.lidar, fovDeg: v } } }))} /></span></Row>
        )}
        <Row label="Camera"><Toggle value={r.sensors.camera.enabled} onChange={(v) => set((s) => ({ ...s, sensors: { ...s.sensors, camera: { ...s.sensors.camera, enabled: v } } }))} /></Row>
        <Row label="IMU"><Toggle value={r.sensors.imu} onChange={(v) => set((s) => ({ ...s, sensors: { ...s.sensors, imu: v } }))} /></Row>
      </Section>
      <Section title="Arm">
        <Row label="Enabled"><Toggle value={r.arm.enabled} onChange={(v) => set((s) => ({ ...s, arm: { ...s.arm, enabled: v } }))} /></Row>
        {r.arm.enabled && (
          <>
            <Row label="Links"><Num value={r.arm.links} step={1} min={1} max={6} onChange={(v) => set((s) => ({ ...s, arm: { ...s.arm, links: Math.round(v) } }))} /></Row>
            <Row label="Link length, radius"><span className="vec"><Num value={r.arm.linkLength} step={0.05} min={0.05} onChange={(v) => set((s) => ({ ...s, arm: { ...s.arm, linkLength: v } }))} /><Num value={r.arm.linkRadius} step={0.005} min={0.005} onChange={(v) => set((s) => ({ ...s, arm: { ...s.arm, linkRadius: v } }))} /></span></Row>
            <Row label="Payload (kg)"><Num value={r.arm.payloadKg} min={0} onChange={(v) => set((s) => ({ ...s, arm: { ...s.arm, payloadKg: v } }))} /></Row>
            <Row label="Colour"><Color value={r.arm.color} onChange={(v) => set((s) => ({ ...s, arm: { ...s.arm, color: v } }))} /></Row>
            {joints.map((j, i) => (
              <Row key={j} label={`${j} (°)`}>
                <Slider min={i === 0 ? -180 : -150} max={i === 0 ? 180 : 150} value={e.jointAngles[i] ?? 0} onChange={(v) => st().updateEntity(e.id, (x) => (x.kind === 'robot' ? { ...x, jointAngles: x.jointAngles.map((a, k) => (k === i ? v : a)) } : x), false)} />
              </Row>
            ))}
          </>
        )}
      </Section>
    </>
  );
}
