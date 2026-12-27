// The structured specs a model (or the offline generator) returns. The studio validates and
// clamps them before touching the scene, so a bad answer can't break the project.
import { NVIDIA_FEATURED } from '../assets/nvidia';

export type Shape = 'box' | 'sphere' | 'cylinder' | 'capsule' | 'cone' | 'nvidia';

export interface SceneObjectSpec {
  name: string;
  shape: Shape;
  /** Name from the NVIDIA catalogue when shape = nvidia, else "". */
  nvidiaAsset: string;
  /** Width (x), height (y), depth (z) in metres. Spheres use width as diameter. */
  size: [number, number, number];
  color: string;
  x: number;
  z: number;
  /** Height of the object's base above the floor (stacking on tables etc.). */
  elevation: number;
  rotationY: number;
  dynamic: boolean;
  role: 'obstacle' | 'goal' | 'none';
}

export interface RobotPatch {
  name: string;
  drive: 'differential' | 'static';
  baseShape: 'box' | 'cylinder';
  baseLength: number;
  baseWidth: number;
  baseHeight: number;
  baseMass: number;
  color: string;
  wheels: 2 | 4;
  wheelRadius: number;
  maxSpeed: number;
  lidar: boolean;
  lidarRays: number;
  lidarRange: number;
  camera: boolean;
  imu: boolean;
  arm: boolean;
  armLinks: number;
  armLinkLength: number;
  payloadKg: number;
}

export interface SceneSpec {
  summary: string;
  room: {
    width: number;
    depth: number;
    walls: boolean;
    wallHeight: number;
    floorColor: string;
    backgroundColor: string;
    lighting: 'neutral' | 'warehouse' | 'hospital' | 'none';
  };
  objects: SceneObjectSpec[];
  robot: { include: boolean; x: number; z: number; rotationY: number; spec: RobotPatch };
}

export interface RobotReply {
  summary: string;
  spec: RobotPatch;
}

const num = { type: 'number' } as const;
const str = { type: 'string' } as const;
const bool = { type: 'boolean' } as const;

function obj(properties: Record<string, unknown>) {
  return { type: 'object', additionalProperties: false, required: Object.keys(properties), properties };
}

export const robotPatchSchema = obj({
  name: str,
  drive: { type: 'string', enum: ['differential', 'static'] },
  baseShape: { type: 'string', enum: ['box', 'cylinder'] },
  baseLength: num,
  baseWidth: num,
  baseHeight: num,
  baseMass: num,
  color: { type: 'string', description: 'CSS hex colour like #2f6fde' },
  wheels: { type: 'integer', enum: [2, 4] },
  wheelRadius: num,
  maxSpeed: { type: 'number', description: 'm/s' },
  lidar: bool,
  lidarRays: { type: 'integer' },
  lidarRange: { type: 'number', description: 'metres' },
  camera: bool,
  imu: bool,
  arm: bool,
  armLinks: { type: 'integer' },
  armLinkLength: num,
  payloadKg: num,
});

export const sceneSchema = obj({
  summary: { type: 'string', description: 'One sentence describing the scene you built' },
  room: obj({
    width: { type: 'number', description: 'metres along x' },
    depth: { type: 'number', description: 'metres along z' },
    walls: bool,
    wallHeight: num,
    floorColor: str,
    backgroundColor: str,
    lighting: { type: 'string', enum: ['neutral', 'warehouse', 'hospital', 'none'] },
  }),
  objects: {
    type: 'array',
    items: obj({
      name: str,
      shape: { type: 'string', enum: ['box', 'sphere', 'cylinder', 'capsule', 'cone', 'nvidia'] },
      nvidiaAsset: { type: 'string', description: 'Exact NVIDIA catalogue name when shape is nvidia, otherwise empty' },
      size: { type: 'array', items: num, description: '[width x, height y, depth z] in metres' },
      color: str,
      x: { type: 'number', description: 'centre x in metres, room centre is 0' },
      z: { type: 'number', description: 'centre z in metres, room centre is 0, -z is north' },
      elevation: { type: 'number', description: 'metres from floor to the bottom of the object' },
      rotationY: { type: 'number', description: 'degrees' },
      dynamic: { type: 'boolean', description: 'true if it should fall/move under physics' },
      role: { type: 'string', enum: ['obstacle', 'goal', 'none'] },
    }),
  },
  robot: obj({ include: bool, x: num, z: num, rotationY: num, spec: robotPatchSchema }),
});

export const robotSchema = obj({ summary: str, spec: robotPatchSchema });

export function nvidiaCatalogueText(): string {
  return NVIDIA_FEATURED.filter((a) => a.category !== 'Lighting')
    .map((a) => `- ${a.name} (${a.category}: ${a.note})`)
    .join('\n');
}

export const SCENE_SYSTEM = `You design 3D simulation environments for SAHAIYA Sim Studio, a robotics simulator for real-world service work (home services, delivery, warehouses, hospitals).
Units are metres and degrees. The floor is the x/z plane, y is up, the room is centred on 0,0.
Return ONLY the JSON object for the schema.
Rules:
- Use realistic sizes (door 0.9 m wide, table height 0.75 m, shelf 1.8 m tall, sofa 2 x 0.85 x 0.9 m, bed 2 x 0.5 x 1.6 m).
- Keep every object inside the room and leave at least 0.8 m wide paths so a robot can move.
- Put the robot (if any) on free floor, not inside furniture.
- Mark furniture and walls-like objects as role "obstacle". Mark exactly one target spot (a flat cylinder 0.6 x 0.02 x 0.6) as role "goal" when the user mentions a destination or a task.
- Use shape "nvidia" with an exact nvidiaAsset name only when the user asks for NVIDIA assets or for one of these real objects:
${'${CATALOGUE}'}
- Use 6 to 30 objects. Use plausible colours (hex).`;

export const ROBOT_SYSTEM = `You design simple physical mobile robots for SAHAIYA Sim Studio. Units are metres, kilograms, m/s.
Return ONLY the JSON object for the schema. Use realistic, buildable dimensions (base 0.2 to 1.2 m), a wheel radius of 0.03 to 0.2 m,
lidar rays 8 to 64, lidar range 1 to 12 m, arm links 1 to 6 with 0.1 to 0.6 m links. Keep fields the user didn't ask to change as in the current robot.`;
