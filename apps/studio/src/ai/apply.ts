// Validates a SceneSpec / RobotPatch (from a model or the offline generator) and turns it into
// studio entities. Every number is clamped, unknown values fall back to defaults.
import type { Entity, Project, RobotSpec, Vec3, AssetRecord } from '../types';
import type { RobotPatch, SceneSpec, SceneObjectSpec } from './schema';
import { primitive, robotEntity, defaultRobotSpec, transform, material, physics, light, newId, nowIso, assetEntity } from '../lib/defaults';
import { NVIDIA_FEATURED, nvUrl, nvThumb } from '../assets/nvidia';
import { formatOf } from '../assets/loaders';

const clamp = (v: unknown, lo: number, hi: number, d: number) => {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : d;
  return Math.min(hi, Math.max(lo, n));
};
const colour = (c: unknown, d: string) => (typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c) ? c : d);
const text = (s: unknown, d: string) => (typeof s === 'string' && s.trim() ? s.trim().slice(0, 60) : d);

export function robotSpecFromPatch(patch: Partial<RobotPatch> | undefined, base: RobotSpec = defaultRobotSpec()): RobotSpec {
  const p = patch ?? {};
  const s: RobotSpec = structuredClone(base);
  s.name = text(p.name, s.name);
  if (p.drive === 'differential' || p.drive === 'static') s.drive = p.drive;
  if (p.baseShape === 'box' || p.baseShape === 'cylinder') s.base.shape = p.baseShape;
  s.base.length = clamp(p.baseLength, 0.1, 2, s.base.length);
  s.base.width = clamp(p.baseWidth, 0.1, 2, s.base.width);
  s.base.height = clamp(p.baseHeight, 0.03, 2, s.base.height);
  s.base.mass = clamp(p.baseMass, 0.2, 500, s.base.mass);
  s.base.color = colour(p.color, s.base.color);
  s.wheels.count = p.wheels === 4 ? 4 : p.wheels === 2 ? 2 : s.wheels.count;
  s.wheels.radius = clamp(p.wheelRadius, 0.02, 0.4, s.wheels.radius);
  s.maxSpeed = clamp(p.maxSpeed, 0.05, 3, s.maxSpeed);
  if (typeof p.lidar === 'boolean') s.sensors.lidar.enabled = p.lidar;
  s.sensors.lidar.rays = Math.round(clamp(p.lidarRays, 3, 64, s.sensors.lidar.rays));
  s.sensors.lidar.range = clamp(p.lidarRange, 0.5, 30, s.sensors.lidar.range);
  if (typeof p.camera === 'boolean') s.sensors.camera.enabled = p.camera;
  if (typeof p.imu === 'boolean') s.sensors.imu = p.imu;
  if (typeof p.arm === 'boolean') s.arm.enabled = p.arm;
  s.arm.links = Math.round(clamp(p.armLinks, 1, 6, s.arm.links));
  s.arm.linkLength = clamp(p.armLinkLength, 0.05, 1, s.arm.linkLength);
  s.arm.payloadKg = clamp(p.payloadKg, 0, 50, s.arm.payloadKg);
  if (s.wheels.count === 4) s.caster = false;
  return s;
}

export function robotToPatch(s: RobotSpec): RobotPatch {
  return {
    name: s.name, drive: s.drive, baseShape: s.base.shape, baseLength: s.base.length, baseWidth: s.base.width, baseHeight: s.base.height,
    baseMass: s.base.mass, color: s.base.color, wheels: s.wheels.count, wheelRadius: s.wheels.radius, maxSpeed: s.maxSpeed,
    lidar: s.sensors.lidar.enabled, lidarRays: s.sensors.lidar.rays, lidarRange: s.sensors.lidar.range, camera: s.sensors.camera.enabled,
    imu: s.sensors.imu, arm: s.arm.enabled, armLinks: s.arm.links, armLinkLength: s.arm.linkLength, payloadKg: s.arm.payloadKg,
  };
}

export interface AppliedScene {
  entities: Entity[];
  assets: AssetRecord[];
  hdri?: string;
  groundSize: number;
  floorColor: string;
  backgroundColor: string;
}

function objectEntity(o: SceneObjectSpec, w: number, d: number, assets: AssetRecord[], prompt: string): Entity | null {
  const size: Vec3 = [clamp(o.size?.[0], 0.02, 20, 0.5), clamp(o.size?.[1], 0.005, 10, 0.5), clamp(o.size?.[2], 0.02, 20, 0.5)];
  const x = clamp(o.x, -w / 2, w / 2, 0);
  const z = clamp(o.z, -d / 2, d / 2, 0);
  const elev = clamp(o.elevation, 0, 10, 0);
  const rot = clamp(o.rotationY, -360, 360, 0);
  const role = o.role === 'goal' || o.role === 'obstacle' ? o.role : 'none';
  const body = role === 'goal' ? 'none' : o.dynamic ? 'dynamic' : 'fixed';
  const source = { prompt, generator: 'prompt-ai' as const };
  if (o.shape === 'nvidia') {
    const cat = NVIDIA_FEATURED.find((a) => a.name.toLowerCase() === String(o.nvidiaAsset).toLowerCase());
    if (cat) {
      let rec = assets.find((a) => a.url === nvUrl(cat.key));
      if (!rec) {
        rec = { id: newId('nv'), name: cat.name, format: formatOf(cat.key) ?? 'usd', origin: 'nvidia', url: nvUrl(cat.key), thumbnail: nvThumb(cat.key), license: 'NVIDIA Omniverse content license', addedAt: nowIso() };
        assets.push(rec);
      }
      return assetEntity(rec.id, text(o.name, cat.name), { transform: transform([x, elev, z], [0, rot, 0]), physics: physics(body, { mass: 2 }), rlRole: role, source });
    }
  }
  const shape = (['box', 'sphere', 'cylinder', 'capsule', 'cone'] as const).find((s) => s === o.shape) ?? 'box';
  const dims: Vec3 =
    shape === 'sphere' ? [size[0] / 2, size[0] / 2, size[0] / 2] : shape === 'box' ? size : [Math.max(size[0], size[2]) / 2, shape === 'capsule' ? Math.max(size[1] - size[0], 0.01) : size[1], Math.max(size[0], size[2]) / 2];
  const h = shape === 'sphere' ? size[0] : shape === 'capsule' ? dims[1] + dims[0] * 2 : dims[1];
  return primitive(shape, {
    name: text(o.name, shape),
    size: dims,
    transform: transform([x, elev + h / 2, z], [0, rot, 0]),
    material: material(colour(o.color, '#9aa4b2'), role === 'goal' ? { opacity: 0.7 } : {}),
    physics: physics(body, { mass: clamp(size[0] * size[1] * size[2] * 200, 0.2, 200, 2) }),
    rlRole: role,
    source,
  });
}

export function applyScene(spec: SceneSpec, existing: Project, prompt: string, generator: 'prompt-ai' | 'prompt-template'): AppliedScene {
  const w = clamp(spec.room?.width, 1, 60, 8);
  const d = clamp(spec.room?.depth, 1, 60, 8);
  const wallH = clamp(spec.room?.wallHeight, 0.3, 6, 2.6);
  const entities: Entity[] = [light('hemisphere'), light('directional')];
  const assets: AssetRecord[] = [...existing.assets];
  const src = { prompt, generator };
  if (spec.room?.walls) {
    const wall = (name: string, x: number, z: number, ww: number, dd: number) =>
      primitive('box', { name, size: [ww, wallH, dd], transform: transform([x, wallH / 2, z]), material: material('#d4d8de'), rlRole: 'obstacle', source: src });
    entities.push(wall('Wall north', 0, -d / 2 - 0.1, w + 0.4, 0.2), wall('Wall south', 0, d / 2 + 0.1, w + 0.4, 0.2), wall('Wall west', -w / 2 - 0.1, 0, 0.2, d), wall('Wall east', w / 2 + 0.1, 0, 0.2, d));
  }
  let goals = 0;
  for (const o of (spec.objects ?? []).slice(0, 80)) {
    if (o.role === 'goal' && goals++ > 0) o.role = 'none';
    const e = objectEntity(o, w, d, assets, prompt);
    if (e) {
      e.source = { ...e.source, generator };
      entities.push(e);
    }
  }
  if (spec.robot?.include) {
    const rs = robotSpecFromPatch(spec.robot.spec);
    entities.push(robotEntity(rs, { transform: transform([clamp(spec.robot.x, -w / 2, w / 2, 0), 0, clamp(spec.robot.z, -d / 2, d / 2, 0)], [0, clamp(spec.robot.rotationY, -360, 360, 0), 0]), source: src }));
  }
  const hdri = spec.room?.lighting === 'warehouse' ? 'Warehouse interior sky' : spec.room?.lighting === 'hospital' ? 'Hospital room sky' : undefined;
  return {
    entities,
    assets,
    hdri,
    groundSize: Math.ceil(Math.max(w, d) + 6),
    floorColor: colour(spec.room?.floorColor, '#c9ced6'),
    backgroundColor: colour(spec.room?.backgroundColor, '#dfe5ec'),
  };
}
