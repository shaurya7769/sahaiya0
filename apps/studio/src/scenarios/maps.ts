// Occupancy maps of a project for navigation stacks (ROS 2 Nav2 map_server format) and the
// scenario checks. The map covers the scenario's floor plan (or the ground) at a fixed
// resolution; every entity the robot's lidar would hit (the same rule as RL training) is drawn.

import type { Project } from '../types';
import { findAgent, findGoal, footprint, footprintRadius, isObstacle } from '../rl/spec';

export interface OccGrid {
  /** metres per cell */
  res: number;
  width: number;
  height: number;
  /** scene coordinates of the grid's north-west corner (min X, min Z) */
  minX: number;
  minZ: number;
  /** 1 = occupied, row-major, row 0 = north (min Z) */
  occ: Uint8Array;
}

export function mapBounds(p: Project): { minX: number; maxX: number; minZ: number; maxZ: number } {
  const zones = p.scenario?.zones ?? [];
  if (zones.length) {
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const z of zones) {
      minX = Math.min(minX, z.x);
      maxX = Math.max(maxX, z.x + z.w);
      minZ = Math.min(minZ, z.z);
      maxZ = Math.max(maxZ, z.z + z.d);
    }
    const pad = 0.5;
    return { minX: minX - pad, maxX: maxX + pad, minZ: minZ - pad, maxZ: maxZ + pad };
  }
  const h = p.environment.groundSize / 2;
  return { minX: -h, maxX: h, minZ: -h, maxZ: h };
}

export function occupancyGrid(p: Project, res = 0.05): OccGrid {
  const b = mapBounds(p);
  const width = Math.ceil((b.maxX - b.minX) / res);
  const height = Math.ceil((b.maxZ - b.minZ) / res);
  const occ = new Uint8Array(width * height);
  const agent = findAgent(p);
  const goal = findGoal(p);
  for (const e of p.entities) {
    if (!isObstacle(e, p, agent?.id, goal?.id)) continue;
    const f = footprint(e, p);
    if (!f) continue;
    if ('r' in f) {
      const i0 = Math.floor((f.x - f.r - b.minX) / res), i1 = Math.ceil((f.x + f.r - b.minX) / res);
      const j0 = Math.floor((f.z - f.r - b.minZ) / res), j1 = Math.ceil((f.z + f.r - b.minZ) / res);
      for (let j = Math.max(0, j0); j < Math.min(height, j1); j++)
        for (let i = Math.max(0, i0); i < Math.min(width, i1); i++) {
          const x = b.minX + (i + 0.5) * res, z = b.minZ + (j + 0.5) * res;
          if (Math.hypot(x - f.x, z - f.z) <= f.r) occ[j * width + i] = 1;
        }
    } else {
      const c = Math.cos(f.yaw), s = Math.sin(f.yaw);
      const ex = Math.abs(f.hw * c) + Math.abs(f.hd * s), ez = Math.abs(f.hw * s) + Math.abs(f.hd * c);
      const i0 = Math.floor((f.x - ex - b.minX) / res), i1 = Math.ceil((f.x + ex - b.minX) / res);
      const j0 = Math.floor((f.z - ez - b.minZ) / res), j1 = Math.ceil((f.z + ez - b.minZ) / res);
      for (let j = Math.max(0, j0); j < Math.min(height, j1); j++)
        for (let i = Math.max(0, i0); i < Math.min(width, i1); i++) {
          const dx = b.minX + (i + 0.5) * res - f.x, dz = b.minZ + (j + 0.5) * res - f.z;
          // into the box frame (three.js yaw: rotation about +Y)
          const lx = dx * c - dz * s, lz = dx * s + dz * c;
          if (Math.abs(lx) <= f.hw + res / 2 && Math.abs(lz) <= f.hd + res / 2) occ[j * width + i] = 1;
        }
    }
  }
  return { res, width, height, minX: b.minX, minZ: b.minZ, occ };
}

/** Distance in metres from each cell to the nearest occupied cell (two-pass chamfer). */
export function distanceField(g: OccGrid): Float32Array {
  const { width: W, height: H } = g;
  const d = new Float32Array(W * H);
  const BIG = 1e9;
  for (let k = 0; k < d.length; k++) d[k] = g.occ[k] ? 0 : BIG;
  const a = 1, b = Math.SQRT2;
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      const k = j * W + i;
      if (i > 0) d[k] = Math.min(d[k], d[k - 1] + a);
      if (j > 0) {
        d[k] = Math.min(d[k], d[k - W] + a);
        if (i > 0) d[k] = Math.min(d[k], d[k - W - 1] + b);
        if (i < W - 1) d[k] = Math.min(d[k], d[k - W + 1] + b);
      }
    }
  for (let j = H - 1; j >= 0; j--)
    for (let i = W - 1; i >= 0; i--) {
      const k = j * W + i;
      if (i < W - 1) d[k] = Math.min(d[k], d[k + 1] + a);
      if (j < H - 1) {
        d[k] = Math.min(d[k], d[k + W] + a);
        if (i < W - 1) d[k] = Math.min(d[k], d[k + W + 1] + b);
        if (i > 0) d[k] = Math.min(d[k], d[k + W - 1] + b);
      }
    }
  for (let k = 0; k < d.length; k++) d[k] = d[k] >= BIG ? 1e3 : d[k] * g.res;
  return d;
}

export const cellOf = (g: OccGrid, x: number, z: number): number => {
  const i = Math.min(g.width - 1, Math.max(0, Math.floor((x - g.minX) / g.res)));
  const j = Math.min(g.height - 1, Math.max(0, Math.floor((z - g.minZ) / g.res)));
  return j * g.width + i;
};

/** ROS map_server image: binary PGM, white free, black occupied, row 0 = north. */
export function toPgm(g: OccGrid): Uint8Array {
  const header = new TextEncoder().encode(`P5\n# SAHAIYA Sim Studio occupancy map, ${g.res} m/cell\n${g.width} ${g.height}\n255\n`);
  const out = new Uint8Array(header.length + g.occ.length);
  out.set(header);
  for (let k = 0; k < g.occ.length; k++) out[header.length + k] = g.occ[k] ? 0 : 254;
  return out;
}

/** Map frame: x = scene X (east), y = -scene Z (north), so the image origin is the south-west corner. */
export function mapYaml(g: OccGrid, image = 'map.pgm'): string {
  const ox = +g.minX.toFixed(3);
  const oy = +(-(g.minZ + g.height * g.res)).toFixed(3);
  return [
    `image: ${image}`,
    'mode: trinary',
    `resolution: ${g.res}`,
    `origin: [${ox}, ${oy}, 0.0]`,
    'negate: 0',
    'occupied_thresh: 0.65',
    'free_thresh: 0.25',
    '',
  ].join('\n');
}

/** Task points as map-frame poses for a waypoint follower (Nav2 FollowWaypoints / BasicNavigator). */
export function waypointsYaml(p: Project): string {
  const s = p.scenario;
  const lines = ['# Map frame: x east, y north, metres. Generated by SAHAIYA Sim Studio.', 'frame_id: map'];
  if (s) lines.push(`start: {x: ${s.start.x}, y: ${+(-s.start.z).toFixed(3)}, yaw: 0.0}`);
  lines.push('waypoints:');
  for (const t of s?.taskPoints ?? []) {
    lines.push(`  - name: ${JSON.stringify(t.label)}`, `    x: ${t.x}`, `    y: ${+(-t.z).toFixed(3)}`, '    yaw: 0.0');
    if (t.dwellS) lines.push(`    dwell_s: [${t.dwellS[0]}, ${t.dwellS[1]}]`);
  }
  return lines.join('\n') + '\n';
}

export function robotRadius(p: Project): number {
  const a = findAgent(p);
  return a ? footprintRadius(a.robot) : 0.3;
}
