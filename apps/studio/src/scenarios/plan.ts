// A small floor-plan language for authoring scenarios to real dimensions.
// Plan coordinates: metres, x to the east (right), y to the south (towards the viewer), origin at
// the north-west corner. build() centres the plan on the scene origin (scene X = x, Z = y).

import type { AssetRecord, Entity, Project, RobotSpec, ScenarioFunction, ScenarioMeta, TaskPoint, Vec3 } from '../types';
import { assetEntity, defaultRobotSpec, emptyProject, light, material, nowIso, physics, primitive, robotEntity, transform } from '../lib/defaults';
import library from './simready-library.json';
import { functionOf } from './functions';
import { footprintRadius } from '../rl/spec';

export interface LibItem {
  id: string;
  label: string;
  category: string;
  usd: string;
  /** Bounding box in metres: x, y (height), z, as baked. */
  size: Vec3;
  triangles: number;
  /** Source USD up axis, metres per unit and the baked origin in Y-up metres. */
  frame?: { up: string; mpu: number; pivot: [number, number, number] };
  license: string;
  author: string;
}

export const LIBRARY: Record<string, LibItem> = Object.fromEntries((library.items as LibItem[]).map((i) => [i.id, i]));
export const LIBRARY_LICENSE: string = library.license;

/**
 * Yaw (degrees) that turns each baked asset so its front faces south (+Z) when placed with
 * rot = 0. Measured from renders of every asset (tools/simready).
 */
export const FRONT: Record<string, number> = {
  'armchair-grey': -90, 'armchair-b': -90, 'sofa-c': -90, 'coffee-table': -90, 'bedside-table': -90, desk: -90, tv: -90,
  heater: 90, toilet: -90, washbasin: -90, 'kitchen-counter': -90, 'kitchen-island': -90, kitchenette: -90,
  'coffee-station': -90, fridge: -90, 'fridge-b': -90, dishwasher: -90, extractor: -90, toaster: -90,
  'file-cabinet': -90, 'file-cabinet-tall': -90, 'hospital-bed': -90, 'bed-head-unit': -90, 'drug-cabinet': -90,
  'visitor-chair': -90, 'privacy-screen': -90, 'medical-cart': -90, wheelchair: -90, 'shelf-basic': -90,
  'robot-charger': -90, barricade: -90, lockers: -90, 'first-aid-trolley': -90, conveyor: -90, 'luggage-cart': -90,
  'pallet-jack': -90,
  anesthesia: -90, 'bin-cart': -90, 'hand-dryer': -90, 'paper-holder': -90, 'patient-chair': -90, 'scrub-sink': -90,
  'soap-dispenser': -90, 'surgeon-chair': -90, 'tier-cart': -90, 'tool-cabinet': -90, urinal: -90, 'vending-coffee': -90,
  'vending-snacks': -90, 'wall-mirror': -90, 'wall-sink': -90, 'wall-toilet': -90, 'workbench-b': -90, workbench: -90,
};

export function libUrl(id: string): string {
  const base = (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';
  return `${base}simready/${id}.glb`;
}

export type Side = 'N' | 'S' | 'E' | 'W';
const SIDE_ROT: Record<Side, number> = { N: 0, S: 180, W: 90, E: -90 };

interface PlacedLib {
  kind: 'lib';
  id: string;
  name: string;
  x: number;
  y: number;
  rot: number;
  elev: number;
  obstacle: boolean;
  tag?: string;
  /** false: the robot does not use this one (decorative copy, out of reach by design). */
  use?: boolean;
}
interface PlacedBox {
  kind: 'box';
  name: string;
  x: number;
  y: number;
  rot: number;
  w: number;
  d: number;
  h: number;
  elev: number;
  color: string;
  shape: 'box' | 'cylinder';
  obstacle: boolean;
  tag?: string;
}
type Placed = PlacedLib | PlacedBox;

export interface PlaceOpts {
  name?: string;
  /** Height of the object's base above the floor (things on a counter or table). */
  elev?: number;
  /** false for things that sit on furniture or are overhead: not in the robot's map. */
  obstacle?: boolean;
  /** Gap from the wall, metres. */
  gap?: number;
  tag?: string;
  /** false: the robot is not meant to use this object here. */
  use?: boolean;
}

export interface WallOpts {
  t?: number;
  h?: number;
  /** Door openings as [from, to] along the wall, plan metres. */
  doors?: [number, number][];
  color?: string;
}

export interface PlanOptions {
  id: string;
  title: string;
  purpose: string;
  /** Plan extent, metres. */
  w: number;
  d: number;
  floor: string;
  wallHeight?: number;
  minClearance: number;
  robot: Partial<RobotSpec>;
  start: { x: number; y: number; rot?: number };
  notes: string[];
  className?: string;
  subclass?: string;
}

export class Plan {
  readonly items: Placed[] = [];
  readonly walls: { x: number; y: number; w: number; d: number; h: number; color: string }[] = [];
  readonly zones: { name: string; x: number; y: number; w: number; d: number; color: string; meta: boolean }[] = [];
  readonly tasks: (TaskPoint & { y: number })[] = [];
  /** Name -> plan point, for checks such as the kitchen work triangle. */
  readonly tagged = new Map<string, { x: number; y: number }>();

  constructor(readonly o: PlanOptions) {}

  /** A small item resting on a surface (counter, table, shelf) whose top is at height `on`. */
  onTop(id: string, x: number, y: number, on: number, rot = 0, o: PlaceOpts = {}): this {
    return this.put(id, x, y, rot, { ...o, elev: on, obstacle: false });
  }

  /** Footprint (width along x, depth along y) of a library item after its front correction and rot. */
  dims(id: string, rot = 0): { w: number; d: number; h: number } {
    const item = LIBRARY[id];
    if (!item) throw new Error(`Unknown SimReady item ${id}`);
    const yaw = (((FRONT[id] ?? 0) + rot) % 180 + 180) % 180;
    const [sx, sy, sz] = item.size;
    return yaw === 90 ? { w: sz, d: sx, h: sy } : { w: sx, d: sz, h: sy };
  }

  /** Place a library item with its centre at (x, y). rot 0 = front faces south. */
  put(id: string, x: number, y: number, rot = 0, o: PlaceOpts = {}): this {
    this.dims(id);
    const fn = functionOf(id);
    this.items.push({ kind: 'lib', id, name: o.name ?? LIBRARY[id].label, x, y, rot, elev: o.elev ?? 0, obstacle: o.obstacle ?? !(fn.role === 'pickable' && (o.elev ?? 0) > 0), tag: o.tag, use: o.use });
    if (o.tag) this.tagged.set(o.tag, { x, y });
    return this;
  }

  /** Back of the item against a wall face, front facing into the room. along = position along the wall. */
  against(id: string, side: Side, face: number, along: number, o: PlaceOpts = {}): this {
    const rot = SIDE_ROT[side];
    const { d } = this.dims(id, 0);
    const gap = o.gap ?? 0.02;
    const off = d / 2 + gap;
    const [x, y] = side === 'N' ? [along, face + off] : side === 'S' ? [along, face - off] : side === 'W' ? [face + off, along] : [face - off, along];
    return this.put(id, x, y, rot, o);
  }

  /** Parametric furniture for things NVIDIA's shareable library does not have (beds, wardrobes). */
  box(name: string, x: number, y: number, w: number, d: number, h: number, color: string, o: PlaceOpts & { rot?: number; shape?: 'box' | 'cylinder' } = {}): this {
    this.items.push({ kind: 'box', name, x, y, rot: o.rot ?? 0, w, d, h, elev: o.elev ?? 0, color, shape: o.shape ?? 'box', obstacle: o.obstacle ?? true, tag: o.tag });
    if (o.tag) this.tagged.set(o.tag, { x, y });
    return this;
  }

  /** Axis-aligned wall from (x1, y1) to (x2, y2) on its centre line, with door openings. */
  wall(x1: number, y1: number, x2: number, y2: number, o: WallOpts = {}): this {
    const t = o.t ?? 0.12;
    const h = o.h ?? this.o.wallHeight ?? 2.7;
    const color = o.color ?? '#e6e2da';
    const horizontal = Math.abs(y2 - y1) < 1e-6;
    const a = horizontal ? Math.min(x1, x2) : Math.min(y1, y2);
    const b = horizontal ? Math.max(x1, x2) : Math.max(y1, y2);
    const cuts = [...(o.doors ?? [])].sort((p, q) => p[0] - q[0]);
    let s = a;
    for (const [from, to] of [...cuts, [b, b] as [number, number]]) {
      if (from - s > 0.01) {
        const len = from - s;
        const mid = s + len / 2;
        this.walls.push(horizontal ? { x: mid, y: y1, w: len + (s === a ? t / 2 : 0) + (from === b ? t / 2 : 0), d: t, h, color } : { x: x1, y: mid, w: t, d: len, h, color });
      }
      s = Math.max(s, to);
    }
    return this;
  }

  /** Outer walls around the whole plan. */
  shell(t = 0.2, doors: Partial<Record<Side, [number, number][]>> = {}): this {
    const { w, d } = this.o;
    this.wall(0, 0, w, 0, { t, doors: doors.N });
    this.wall(0, d, w, d, { t, doors: doors.S });
    this.wall(0, 0, 0, d, { t, doors: doors.W });
    this.wall(w, 0, w, d, { t, doors: doors.E });
    return this;
  }

  /** A room or area: floor finish, and an outline in the scenario's map. */
  zone(name: string, x: number, y: number, w: number, d: number, color: string, meta = true): this {
    this.zones.push({ name, x, y, w, d, color, meta });
    return this;
  }

  /** Floor marking line (aisle edges, walkways). */
  line(x1: number, y1: number, x2: number, y2: number, color = '#f2c230', width = 0.1): this {
    const horizontal = Math.abs(y2 - y1) < Math.abs(x2 - x1);
    this.zones.push(horizontal
      ? { name: 'Floor marking', x: Math.min(x1, x2), y: y1 - width / 2, w: Math.abs(x2 - x1), d: width, color, meta: false }
      : { name: 'Floor marking', x: x1 - width / 2, y: Math.min(y1, y2), w: width, d: Math.abs(y2 - y1), color, meta: false });
    return this;
  }

  task(label: string, x: number, y: number, dwellS?: [number, number]): this {
    this.tasks.push({ label, x, z: y, y, dwellS });
    return this;
  }
}

const r3 = (v: number) => Math.round(v * 1000) / 1000;

/** Turns a plan into a studio project. */
export function buildPlan(plan: Plan): Project {
  const { o } = plan;
  const cx = o.w / 2;
  const cy = o.d / 2;
  const X = (x: number) => r3(x - cx);
  const Z = (y: number) => r3(y - cy);
  const p = emptyProject(o.title);
  const ents: Entity[] = [];
  const assets = new Map<string, AssetRecord>();
  const functions: ScenarioFunction[] = [];
  const robotSpec = defaultRobotSpec(o.robot);
  // Where the robot stands to use an object: its own radius plus the required clearance.
  const standoff = footprintRadius(robotSpec) + o.minClearance + 0.05;

  for (const z of plan.zones) {
    ents.push(primitive('box', {
      name: z.meta ? `Floor · ${z.name}` : z.name,
      size: [r3(z.w), 0.004, r3(z.d)],
      transform: transform([X(z.x + z.w / 2), z.meta ? 0.002 : 0.005, Z(z.y + z.d / 2)]),
      material: material(z.color, { roughness: 0.85 }),
      physics: physics('none'),
    }));
  }
  plan.walls.forEach((w, i) => {
    ents.push(primitive('box', {
      name: `Wall ${i + 1}`,
      size: [r3(w.w), w.h, r3(w.d)],
      transform: transform([X(w.x), w.h / 2, Z(w.y)]),
      material: material(w.color, { roughness: 0.9 }),
      rlRole: 'obstacle',
      source: { generator: 'scenario' },
    }));
  });
  for (const it of plan.items) {
    if (it.kind === 'box') {
      const size: Vec3 = it.shape === 'cylinder' ? [r3(it.w / 2), it.h, r3(it.w / 2)] : [r3(it.w), it.h, r3(it.d)];
      ents.push(primitive(it.shape, {
        name: it.name,
        size,
        transform: transform([X(it.x), r3(it.elev + it.h / 2), Z(it.y)], [0, it.rot, 0]),
        material: material(it.color, { roughness: 0.7 }),
        physics: it.obstacle ? physics('fixed') : physics('none'),
        rlRole: it.obstacle ? 'obstacle' : 'none',
      }));
      continue;
    }
    const lib = LIBRARY[it.id];
    const assetId = `simready-${it.id}`;
    if (!assets.has(assetId)) {
      assets.set(assetId, {
        id: assetId,
        name: lib.label,
        format: 'glb',
        origin: 'nvidia',
        url: libUrl(it.id),
        usdUrl: lib.usd,
        usdFrame: lib.frame,
        license: `${lib.license} · ${lib.author} (NVIDIA SimReady)`,
        bounds: lib.size,
        addedAt: nowIso(),
      });
    }
    const fn = functionOf(it.id);
    // Physical behaviour from the asset's function: fixed furniture, pushable chairs and carts,
    // pickable items. Wall-mounted or overhead things that are not obstacles stay out of physics.
    const body = fn.role === 'pickable' ? fn.body : it.obstacle ? fn.body : 'none';
    ents.push(assetEntity(assetId, it.name, {
      transform: transform([X(it.x), r3(it.elev), Z(it.y)], [0, (FRONT[it.id] ?? 0) + it.rot, 0]),
      physics: physics(body, fn.mass ? { mass: fn.mass } : {}),
      rlRole: it.obstacle ? 'obstacle' : 'none',
    }));
    if (fn.use !== 'none' && it.use !== false) {
      const { w, d } = plan.dims(it.id, it.rot);
      const a = (it.rot * Math.PI) / 180;
      const sides: [number, number][] = fn.use === 'side' ? [[Math.sin(a), Math.cos(a)], [-Math.cos(a), Math.sin(a)], [Math.cos(a), -Math.sin(a)], [-Math.sin(a), -Math.cos(a)]] : [[Math.sin(a), Math.cos(a)]];
      const stands = fn.use === 'reach'
        ? [{ x: X(it.x), z: Z(it.y) }]
        : sides.map(([fx, fy]) => {
          const off = Math.abs(fx) * w / 2 + Math.abs(fy) * d / 2 + standoff;
          return { x: r3(X(it.x + fx * off)), z: r3(Z(it.y + fy * off)) };
        });
      functions.push({ name: it.name, asset: it.id, role: fn.role, does: fn.does, use: fn.use as 'front' | 'side' | 'reach', x: X(it.x), z: Z(it.y), stands });
    }
  }

  // Task points: the first is the RL goal; the rest are markers the map and world pack keep.
  plan.tasks.forEach((t, i) => {
    ents.push(primitive('cylinder', {
      name: i === 0 ? `Goal · ${t.label}` : `Task · ${t.label}`,
      size: [0.2, 0.012, 0.2],
      transform: transform([X(t.x), 0.008, Z(t.y)]),
      material: material(i === 0 ? '#24a148' : '#f08c2e', { opacity: 0.75 }),
      physics: physics('none'),
      rlRole: i === 0 ? 'goal' : 'none',
    }));
  });

  const spec = robotSpec;
  ents.push(robotEntity(spec, { transform: transform([X(o.start.x), 0, Z(o.start.y)], [0, o.start.rot ?? 0, 0]) }));
  ents.push(light('hemisphere', { intensity: 0.9 }), light('directional', { transform: transform([o.w * 0.3, 14, o.d * 0.4]), intensity: 2.0 }));

  p.entities = ents;
  p.assets = [...assets.values()];
  const extent = Math.max(o.w, o.d);
  p.environment = { ...p.environment, groundSize: Math.ceil(extent + 2), groundColor: '#c9ced6', showGrid: false, cutawayWalls: 1.2 };
  p.rl = {
    ...p.rl,
    goalRadius: 0.35,
    randomizeGoal: true,
    // enough steps to cross the plan along a winding path
    maxSteps: Math.min(1500, Math.max(300, Math.round(((o.w + o.d) * 1.6) / (spec.maxSpeed * p.rl.dt)))),
  };
  const meta: ScenarioMeta = {
    id: o.id,
    title: o.title,
    purpose: o.purpose,
    taskPoints: plan.tasks.map((t) => ({ label: t.label, x: X(t.x), z: Z(t.y), dwellS: t.dwellS })),
    start: { x: X(o.start.x), z: Z(o.start.y) },
    minClearance: o.minClearance,
    notes: o.notes,
    zones: plan.zones.filter((z) => z.meta).map((z) => ({ name: z.name, x: X(z.x), z: Z(z.y), w: r3(z.w), d: r3(z.d) })),
    className: o.className,
    subclass: o.subclass,
    functions,
    bounds: { minX: r3(-o.w / 2), maxX: r3(o.w / 2), minZ: r3(-o.d / 2), maxZ: r3(o.d / 2) },
  };
  p.scenario = meta;
  return p;
}
