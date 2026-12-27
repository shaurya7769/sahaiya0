// Shared pieces for the environment catalogue: finishes, robot presets and parametric furniture
// for things NVIDIA's shareable SimReady library does not include.

import type { RobotSpec } from '../../types';
import type { Plan } from '../plan';

export const WOOD = '#c9a77c';
export const WOOD_DARK = '#8a6a4f';
export const TILE = '#dfe4e8';
export const WET_TILE = '#cfd8dc';
export const LINEN = '#eef0f3';
export const CONCRETE = '#b9bcbf';
export const ASPHALT = '#4a4e54';
export const PAVING = '#a9a39a';
export const VINYL = '#cdd5d9';
export const WHITE = '#f4f5f6';

type RobotPreset = Partial<RobotSpec>;

/** Round floor-cleaning robot, 0.34 m (Roomba-class). */
export const CLEANER: RobotPreset = {
  name: 'Cleaning robot', base: { shape: 'cylinder', length: 0.34, width: 0.34, height: 0.09, mass: 3.5, color: '#e8ecef' },
  wheels: { count: 2, radius: 0.035, width: 0.025, color: '#1d232c' }, maxSpeed: 0.4, maxTurnRate: 2.0,
  sensors: { lidar: { enabled: true, rays: 24, range: 6, fovDeg: 360 }, camera: { enabled: false, fovDeg: 70, width: 640, height: 480 }, imu: true },
};

/** Commercial floor scrubber-dryer robot, 0.6 m. */
export const SCRUBBER: RobotPreset = {
  name: 'Scrubber robot', base: { shape: 'box', length: 0.65, width: 0.5, height: 0.6, mass: 60, color: '#2b8a6e' },
  wheels: { count: 2, radius: 0.08, width: 0.05, color: '#1d232c' }, maxSpeed: 0.6, maxTurnRate: 1.2,
  sensors: { lidar: { enabled: true, rays: 24, range: 8, fovDeg: 270 }, camera: { enabled: true, fovDeg: 90, width: 1280, height: 720 }, imu: true },
};

/** Mobile manipulator: a small base with a 4-link arm (fetch, place, load). */
export const MANIPULATOR: RobotPreset = {
  name: 'Mobile manipulator', base: { shape: 'box', length: 0.55, width: 0.45, height: 0.35, mass: 30, color: '#f2f4f7' },
  wheels: { count: 4, radius: 0.06, width: 0.04, color: '#1d232c' }, caster: false, maxSpeed: 0.5, maxTurnRate: 1.5,
  sensors: { lidar: { enabled: true, rays: 24, range: 5, fovDeg: 270 }, camera: { enabled: true, fovDeg: 80, width: 1280, height: 720 }, imu: true },
  arm: { enabled: true, links: 4, linkLength: 0.28, linkRadius: 0.035, payloadKg: 3, color: '#e8a33d' },
};

/** Indoor delivery robot with a lidar and a lockable bin. */
export const DELIVERY: RobotPreset = {
  name: 'Delivery robot', base: { shape: 'box', length: 0.6, width: 0.45, height: 0.55, mass: 25, color: '#2f6fde' },
  maxSpeed: 1.0,
  sensors: { lidar: { enabled: true, rays: 24, range: 8, fovDeg: 270 }, camera: { enabled: true, fovDeg: 90, width: 1280, height: 720 }, imu: true },
};

/** Six-wheel sidewalk delivery robot (Starship-class), 0.7 x 0.57 m. */
export const SIDEWALK: RobotPreset = {
  name: 'Sidewalk delivery robot', base: { shape: 'box', length: 0.7, width: 0.57, height: 0.55, mass: 45, color: '#f0f2f4' },
  wheels: { count: 4, radius: 0.1, width: 0.06, color: '#1d232c' }, caster: false, maxSpeed: 1.6, maxTurnRate: 1.2,
  sensors: { lidar: { enabled: true, rays: 32, range: 12, fovDeg: 360 }, camera: { enabled: true, fovDeg: 100, width: 1280, height: 720 }, imu: true },
};

/** Warehouse autonomous mobile robot (tote or shelf carrier). */
export const AMR: RobotPreset = {
  name: 'Warehouse AMR', base: { shape: 'box', length: 0.9, width: 0.6, height: 0.35, mass: 120, color: '#f2a516' },
  maxSpeed: 1.2,
  sensors: { lidar: { enabled: true, rays: 32, range: 12, fovDeg: 360 }, camera: { enabled: true, fovDeg: 90, width: 1280, height: 720 }, imu: true },
};

/** Parametric bed: frame, mattress and pillows. Head at the given side. */
export function bed(p: Plan, name: string, x: number, y: number, w: number, len: number, head: 'W' | 'N' | 'E' | 'S') {
  const alongX = head === 'W' || head === 'E';
  const [bw, bd] = alongX ? [len, w] : [w, len];
  p.box(`${name} frame`, x, y, bw, bd, 0.42, WOOD_DARK);
  p.box(`${name} mattress`, x, y, bw - 0.05, bd - 0.05, 0.2, LINEN, { elev: 0.42, obstacle: false });
  const n = w > 1.2 ? 2 : 1;
  for (let k = 0; k < n; k++) {
    const off = n === 2 ? (k === 0 ? -w / 4 : w / 4) : 0;
    const hx = head === 'W' ? x - len / 2 + 0.25 : head === 'E' ? x + len / 2 - 0.25 : x + off;
    const hy = head === 'N' ? y - len / 2 + 0.25 : head === 'S' ? y + len / 2 - 0.25 : y + off;
    p.box(`${name} pillow`, hx, hy, alongX ? 0.35 : w / n - 0.1, alongX ? w / n - 0.1 : 0.35, 0.12, '#ffffff', { elev: 0.62, obstacle: false });
  }
}

/** A parked car (parametric body), length along x unless `alongY`. */
export function car(p: Plan, name: string, x: number, y: number, color: string, alongY = false) {
  const [w, d] = alongY ? [1.8, 4.4] : [4.4, 1.8];
  p.box(name, x, y, w, d, 1.45, color);
}

/** A table with legs drawn as one block (top height h). */
export function table(p: Plan, name: string, x: number, y: number, w: number, d: number, h = 0.75, color = WOOD) {
  p.box(name, x, y, w, d, h, color);
}

/** A run of floor stripes (zebra crossing, hatching): stripes along y, repeated along x. */
export function stripes(p: Plan, x0: number, x1: number, y0: number, y1: number, width = 0.5, gap = 0.5, color = '#f2f2f2') {
  for (let x = x0; x + width <= x1 + 1e-6; x += width + gap) p.zone('Marking', x, y0, width, y1 - y0, color, false);
}
