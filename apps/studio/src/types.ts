// SAHAIYA Sim Studio data model. Units: metres, kilograms, seconds, degrees in the UI.
// The scene is Y-up (three.js convention); exporters convert to Z-up where a format needs it.

export type Vec3 = [number, number, number];

export interface Transform {
  position: Vec3;
  /** Euler XYZ in degrees. */
  rotation: Vec3;
  scale: Vec3;
}

export type PrimitiveShape = 'box' | 'sphere' | 'cylinder' | 'capsule' | 'cone' | 'plane';
export type BodyType = 'none' | 'fixed' | 'dynamic' | 'kinematic';
export type ColliderType = 'auto' | 'box' | 'sphere' | 'capsule' | 'convex' | 'mesh';
export type RlRole = 'none' | 'obstacle' | 'goal' | 'agent';

export interface MaterialSpec {
  color: string;
  metalness: number;
  roughness: number;
  opacity: number;
  /** Media id of an imported image used as the colour texture. */
  textureId?: string;
  emissive?: string;
}

export interface PhysicsSpec {
  body: BodyType;
  mass: number;
  friction: number;
  restitution: number;
  collider: ColliderType;
}

export interface EntitySource {
  prompt?: string;
  generator?: 'prompt-ai' | 'prompt-template' | 'manual' | 'import' | 'world-pack' | 'scenario';
}

interface EntityBase {
  id: string;
  name: string;
  transform: Transform;
  physics: PhysicsSpec;
  rlRole: RlRole;
  visible: boolean;
  source?: EntitySource;
}

export interface PrimitiveEntity extends EntityBase {
  kind: 'primitive';
  shape: PrimitiveShape;
  /** box: width, height, depth. sphere: radius. cylinder/cone/capsule: radius, height. plane: width, -, depth. */
  size: Vec3;
  material: MaterialSpec;
}

export interface AssetEntity extends EntityBase {
  kind: 'asset';
  assetId: string;
  tint?: string;
}

export interface LightEntity extends EntityBase {
  kind: 'light';
  lightType: 'directional' | 'point' | 'spot' | 'ambient' | 'hemisphere';
  color: string;
  intensity: number;
  castShadow: boolean;
}

export interface RobotEntity extends EntityBase {
  kind: 'robot';
  robot: RobotSpec;
  /** Current arm joint angles in degrees (manual pose). */
  jointAngles: number[];
}

export interface ScreenEntity extends EntityBase {
  kind: 'screen';
  mediaId: string;
  width: number;
  height: number;
}

export type Entity = PrimitiveEntity | AssetEntity | LightEntity | RobotEntity | ScreenEntity;
export type EntityKind = Entity['kind'];

export interface RobotSpec {
  name: string;
  drive: 'differential' | 'static';
  base: { shape: 'box' | 'cylinder'; length: number; width: number; height: number; mass: number; color: string };
  wheels: { count: 2 | 4; radius: number; width: number; color: string };
  caster: boolean;
  maxSpeed: number;
  maxTurnRate: number;
  sensors: {
    lidar: { enabled: boolean; rays: number; range: number; fovDeg: number };
    camera: { enabled: boolean; fovDeg: number; width: number; height: number };
    imu: boolean;
  };
  arm: { enabled: boolean; links: number; linkLength: number; linkRadius: number; payloadKg: number; color: string };
}

export type AssetFormat =
  | 'glb' | 'gltf' | 'obj' | 'fbx' | 'stl' | 'ply' | 'dae' | 'usdz' | 'usd' | 'usda' | 'usdc' | 'urdf';

export interface AssetRecord {
  id: string;
  name: string;
  format: AssetFormat;
  origin: 'nvidia' | 'import' | 'url';
  /** Remote URL (NVIDIA bucket or user URL). */
  url?: string;
  /** IndexedDB key of the stored file (or converted GLB). */
  blobKey?: string;
  /** For URDF and multi-file glTF/OBJ: extra files, path -> IndexedDB key. */
  files?: Record<string, string>;
  bytes?: number;
  thumbnail?: string;
  license?: string;
  /** Original OpenUSD source (NVIDIA SimReady): exports for Isaac Sim reference it directly. */
  usdUrl?: string;
  /** How the source USD lines up with the baked mesh (NVIDIA SimReady library assets). */
  usdFrame?: { up: string; mpu: number; pivot: [number, number, number] };
  /** Size of the bounding box in metres after loading. */
  bounds?: Vec3;
  /** Physics facts read from the USD (via the bridge): rigid bodies, joints, mass. */
  physicsInfo?: Record<string, unknown>;
  addedAt: string;
}

export type MediaType = 'image' | 'hdri' | 'video' | 'audio';

export interface MediaRecord {
  id: string;
  name: string;
  type: MediaType;
  mime: string;
  url?: string;
  blobKey?: string;
  bytes?: number;
  addedAt: string;
}

export interface EnvironmentSettings {
  background: 'color' | 'environment' | 'media';
  backgroundColor: string;
  /** Media id: an HDRI/EXR used for lighting (and background when background = environment). */
  environmentId?: string;
  /** Media id: an image or video used as the background. */
  backgroundMediaId?: string;
  environmentIntensity: number;
  groundSize: number;
  groundColor: string;
  showGrid: boolean;
  /** View only: draw scenario walls cut down to this height (m) so rooms can be seen from above. 0 or unset = full height. */
  cutawayWalls?: number;
  gravity: number;
  fogDensity: number;
}

export interface RlConfig {
  agentId?: string;
  goalId?: string;
  randomizeGoal: boolean;
  randomizeStart: boolean;
  goalRadius: number;
  maxSteps: number;
  dt: number;
  rewards: { progress: number; success: number; collision: number; step: number; turn: number };
  ppo: {
    iterations: number;
    envs: number;
    stepsPerEnv: number;
    epochs: number;
    minibatch: number;
    gamma: number;
    lambda: number;
    clip: number;
    lr: number;
    entropy: number;
    hidden: number;
    seed: number;
  };
}

export interface TrainingPoint {
  iteration: number;
  steps: number;
  meanReturn: number;
  successRate: number;
  collisionRate: number;
  meanLength: number;
  policyLoss: number;
  valueLoss: number;
  entropy: number;
  seconds: number;
}

export interface PolicyWeights {
  format: 'sahaiya-mlp-v1';
  obsSize: number;
  actionSize: number;
  hidden: number;
  actions: string[];
  /** Row-major dense layers: W (out x in) and b, tanh hidden activation. */
  actor: { W: number[][]; b: number[] }[];
  critic: { W: number[][]; b: number[] }[];
  obsSpec: string[];
  trainedSteps: number;
  createdAt: string;
}

export interface PromptRecord {
  at: string;
  kind: 'scene' | 'robot';
  prompt: string;
  provider: string;
  model?: string;
  ok: boolean;
  summary: string;
}

export interface Project {
  format: 'sahaiya-studio-project';
  version: 1;
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  entities: Entity[];
  assets: AssetRecord[];
  media: MediaRecord[];
  environment: EnvironmentSettings;
  rl: RlConfig;
  training: TrainingPoint[];
  policy?: PolicyWeights;
  prompts: PromptRecord[];
  /** Set when the project was built from a scenario in the catalogue. */
  scenario?: ScenarioMeta;
}

export interface TaskPoint {
  label: string;
  x: number;
  z: number;
  /** Seconds a provider or robot works here (world pack dwell range). */
  dwellS?: [number, number];
}

export interface ScenarioMeta {
  id: string;
  title: string;
  purpose: string;
  /** Points the robot must visit, in scene coordinates (metres, Y-up, X right, Z towards the viewer). */
  taskPoints: TaskPoint[];
  /** Where the robot starts / docks. */
  start: { x: number; z: number };
  /** Required clearance between the robot and any obstacle, metres. */
  minClearance: number;
  /** Design rules followed, with sources. */
  notes: string[];
  /** Room or zone outlines for maps and floor plans. */
  zones: { name: string; x: number; z: number; w: number; d: number }[];
  /** Class and subclass in the environment catalogue, e.g. Residential / Kitchen. */
  className?: string;
  subclass?: string;
  /** Objects the robot uses, and where it stands to use them (scene coordinates). */
  functions?: ScenarioFunction[];
  /** A real-life problem added to the world (see scenarios/problems.ts). */
  problem?: { id: string; kind: string; label: string; about: string };
  /** Which instance of the world this is (see scenarios/instances.ts). */
  instance?: { kind: string; seed: number; people: number; clutter: number };
  /** Outer extent of the site in scene coordinates; RL episodes stay inside it. */
  bounds?: { minX: number; maxX: number; minZ: number; maxZ: number };
}

export interface ScenarioFunction {
  /** Entity name in the scene. */
  name: string;
  asset: string;
  role: string;
  does: string;
  /** front: stand in front of it facing it. side: from any free side. reach: pick it up within arm's reach. */
  use: 'front' | 'side' | 'reach';
  /** Object centre. */
  x: number;
  z: number;
  /** Where the robot stands (front: one spot, side: one per side) or the object itself (reach). */
  stands: { x: number; z: number }[];
}
