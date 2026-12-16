import type {
  AssetEntity, EnvironmentSettings, LightEntity, MaterialSpec, PhysicsSpec, PrimitiveEntity, PrimitiveShape,
  Project, RlConfig, RobotEntity, RobotSpec, Transform, Vec3,
} from '../types';

let counter = 0;
export function newId(prefix = 'e'): string {
  counter = (counter + 1) % 1e6;
  const rand = typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID().slice(0, 8)
    : Math.floor(Math.random() * 1e8).toString(36);
  return `${prefix}_${rand}${counter.toString(36)}`;
}

export const nowIso = (): string => new Date().toISOString();

export function transform(position: Vec3 = [0, 0, 0], rotation: Vec3 = [0, 0, 0], scale: Vec3 = [1, 1, 1]): Transform {
  return { position: [...position], rotation: [...rotation], scale: [...scale] };
}

export function material(color = '#9aa4b2', over: Partial<MaterialSpec> = {}): MaterialSpec {
  return { color, metalness: 0.05, roughness: 0.75, opacity: 1, ...over };
}

export function physics(body: PhysicsSpec['body'] = 'fixed', over: Partial<PhysicsSpec> = {}): PhysicsSpec {
  return { body, mass: 1, friction: 0.7, restitution: 0.05, collider: 'auto', ...over };
}

export const DEFAULT_SIZES: Record<PrimitiveShape, Vec3> = {
  box: [1, 1, 1],
  sphere: [0.5, 0.5, 0.5],
  cylinder: [0.4, 1, 0.4],
  capsule: [0.3, 1, 0.3],
  cone: [0.4, 1, 0.4],
  plane: [4, 0.01, 4],
};

/** Height of a primitive's bounding box, used to rest it on the floor. */
export function primitiveHeight(shape: PrimitiveShape, size: Vec3): number {
  switch (shape) {
    case 'sphere': return size[0] * 2;
    case 'capsule': return size[1] + size[0] * 2;
    case 'plane': return 0.01;
    default: return size[1];
  }
}

export function primitive(shape: PrimitiveShape, over: Partial<PrimitiveEntity> = {}): PrimitiveEntity {
  const size = over.size ?? [...DEFAULT_SIZES[shape]] as Vec3;
  const h = primitiveHeight(shape, size);
  return {
    id: newId(shape),
    kind: 'primitive',
    name: shape[0].toUpperCase() + shape.slice(1),
    shape,
    size,
    material: material(),
    transform: transform([0, h / 2, 0]),
    physics: physics('fixed'),
    rlRole: 'none',
    visible: true,
    ...over,
  };
}

export function assetEntity(assetId: string, name: string, over: Partial<AssetEntity> = {}): AssetEntity {
  return {
    id: newId('asset'),
    kind: 'asset',
    name,
    assetId,
    transform: transform(),
    physics: physics('fixed'),
    rlRole: 'none',
    visible: true,
    ...over,
  };
}

export function light(lightType: LightEntity['lightType'], over: Partial<LightEntity> = {}): LightEntity {
  const pos: Vec3 = lightType === 'directional' ? [6, 10, 4] : [0, 3, 0];
  return {
    id: newId('light'),
    kind: 'light',
    name: `${lightType[0].toUpperCase()}${lightType.slice(1)} light`,
    lightType,
    color: '#ffffff',
    intensity: lightType === 'ambient' || lightType === 'hemisphere' ? 0.6 : lightType === 'directional' ? 2.2 : 8,
    castShadow: lightType === 'directional',
    transform: transform(pos),
    physics: physics('none'),
    rlRole: 'none',
    visible: true,
    ...over,
  };
}

export function defaultRobotSpec(over: Partial<RobotSpec> = {}): RobotSpec {
  return {
    name: 'Delivery bot',
    drive: 'differential',
    base: { shape: 'box', length: 0.6, width: 0.45, height: 0.25, mass: 18, color: '#2f6fde' },
    wheels: { count: 2, radius: 0.09, width: 0.05, color: '#1d232c' },
    caster: true,
    maxSpeed: 1.0,
    maxTurnRate: 1.8,
    sensors: {
      lidar: { enabled: true, rays: 16, range: 4, fovDeg: 270 },
      camera: { enabled: true, fovDeg: 70, width: 640, height: 480 },
      imu: true,
    },
    arm: { enabled: false, links: 3, linkLength: 0.25, linkRadius: 0.035, payloadKg: 1.5, color: '#e8a33d' },
    ...over,
  };
}

export function robotEntity(spec: RobotSpec = defaultRobotSpec(), over: Partial<RobotEntity> = {}): RobotEntity {
  return {
    id: newId('robot'),
    kind: 'robot',
    name: spec.name,
    robot: spec,
    jointAngles: Array.from({ length: spec.arm.links }, (_, i) => (i === 0 ? 0 : 30)),
    transform: transform([0, 0, 0]),
    physics: physics('kinematic', { mass: spec.base.mass }),
    rlRole: 'agent',
    visible: true,
    ...over,
  };
}

export function defaultEnvironment(): EnvironmentSettings {
  return {
    background: 'color',
    backgroundColor: '#dfe5ec',
    environmentIntensity: 1,
    groundSize: 20,
    groundColor: '#c9ced6',
    showGrid: true,
    gravity: -9.81,
    fogDensity: 0,
  };
}

export function defaultRlConfig(): RlConfig {
  return {
    randomizeGoal: true,
    randomizeStart: true,
    goalRadius: 0.35,
    maxSteps: 250,
    dt: 0.1,
    rewards: { progress: 1.0, success: 10, collision: -5, step: -0.01, turn: -0.002 },
    ppo: {
      iterations: 120,
      envs: 8,
      stepsPerEnv: 256,
      epochs: 4,
      minibatch: 256,
      gamma: 0.99,
      lambda: 0.95,
      clip: 0.2,
      lr: 0.0006,
      entropy: 0.01,
      hidden: 64,
      seed: 7,
    },
  };
}

export function emptyProject(name = 'Untitled scene'): Project {
  const t = nowIso();
  return {
    format: 'sahaiya-studio-project',
    version: 1,
    id: newId('proj'),
    name,
    createdAt: t,
    updatedAt: t,
    entities: [light('hemisphere'), light('directional')],
    assets: [],
    media: [],
    environment: defaultEnvironment(),
    rl: defaultRlConfig(),
    training: [],
    prompts: [],
  };
}

/** A small starter scene: a room with obstacles, a goal and a delivery robot. */
export function starterProject(): Project {
  const p = emptyProject('Starter room');
  const wall = (name: string, x: number, z: number, w: number, d: number) =>
    primitive('box', { name, size: [w, 1, d], transform: transform([x, 0.5, z]), material: material('#b8bec8'), rlRole: 'obstacle' });
  p.entities.push(
    wall('Wall north', 0, -4, 8, 0.2), wall('Wall south', 0, 4, 8, 0.2),
    wall('Wall west', -4, 0, 0.2, 8), wall('Wall east', 4, 0, 0.2, 8),
    primitive('box', { name: 'Table', size: [1.4, 0.75, 0.8], transform: transform([-1.2, 0.375, -1]), material: material('#a0744a'), rlRole: 'obstacle' }),
    primitive('box', { name: 'Shelf', size: [0.5, 1.8, 1.6], transform: transform([2.6, 0.9, 1.2]), material: material('#7d8a99'), rlRole: 'obstacle' }),
    primitive('cylinder', { name: 'Bin', size: [0.3, 0.7, 0.3], transform: transform([1, 0.35, -2.2]), material: material('#3d8f5f'), rlRole: 'obstacle' }),
    primitive('box', { name: 'Parcel', size: [0.4, 0.3, 0.3], transform: transform([0.4, 1.5, 0.8], [0, 20, 0]), material: material('#d9a15c'), physics: physics('dynamic', { mass: 2 }) }),
    primitive('cylinder', { name: 'Goal marker', size: [0.3, 0.02, 0.3], transform: transform([2.6, 0.01, -2.6]), material: material('#24a148', { opacity: 0.7 }), physics: physics('none'), rlRole: 'goal' }),
    robotEntity(defaultRobotSpec(), { transform: transform([-2.6, 0, 2.6]) }),
  );
  return p;
}
