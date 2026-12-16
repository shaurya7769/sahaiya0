// Frame conversion between the studio (three.js: Y-up, robot forward = -Z, right = +X)
// and robotics formats (ROS/URDF/SDF/MJCF/Isaac: Z-up, forward = +X, left = +Y).
import * as THREE from 'three';
import type { Transform, Vec3 } from '../types';

const D2R = Math.PI / 180;

/** three (x, y, z) -> ROS (x, y, z) = (-z, -x, y). */
export function toRos(v: readonly number[]): Vec3 {
  return [fix(-v[2]), fix(-v[0]), fix(v[1])];
}

/** World-space conversion for scenes: three (x, y, z) -> Z-up (x, -z, y). Keeps x east. */
export function toZUp(v: readonly number[]): Vec3 {
  return [fix(v[0]), fix(-v[2]), fix(v[1])];
}

const C_ROS = new THREE.Matrix4().set(0, 0, -1, 0, -1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1);
const C_ZUP = new THREE.Matrix4().set(1, 0, 0, 0, 0, 0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 1);

function convertRot(rpyThreeXYZ: readonly number[], C: THREE.Matrix4): Vec3 {
  const R = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rpyThreeXYZ[0], rpyThreeXYZ[1], rpyThreeXYZ[2], 'XYZ'));
  const M = C.clone().multiply(R).multiply(C.clone().transpose());
  // URDF/SDF rpy: R = Rz(yaw) Ry(pitch) Rx(roll) == three.js Euler order 'ZYX'.
  const e = new THREE.Euler().setFromRotationMatrix(M, 'ZYX');
  return [fix(e.x), fix(e.y), fix(e.z)];
}

/** Rotation (three Euler XYZ radians, robot-local) -> URDF rpy in the ROS frame. */
export function rpyToRos(rpy: readonly number[]): Vec3 {
  return convertRot(rpy, C_ROS);
}

/** World rotation (three Euler XYZ radians) -> rpy in a Z-up world. */
export function rpyToZUp(rpy: readonly number[]): Vec3 {
  return convertRot(rpy, C_ZUP);
}

export function quatToZUp(rotDeg: Vec3): [number, number, number, number] {
  const r = rpyToZUp(rotDeg.map((d) => d * D2R));
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(r[0], r[1], r[2], 'ZYX'));
  return [fix(q.w), fix(q.x), fix(q.y), fix(q.z)];
}

export function transformZUp(t: Transform): { pos: Vec3; rpy: Vec3; scale: Vec3 } {
  return {
    pos: toZUp(t.position),
    rpy: rpyToZUp(t.rotation.map((d) => d * D2R)),
    scale: [t.scale[0], t.scale[2], t.scale[1]],
  };
}

export function fix(v: number, digits = 6): number {
  const r = +v.toFixed(digits);
  return Object.is(r, -0) ? 0 : r;
}

export function f(v: readonly number[]): string {
  return v.map((x) => fix(x)).join(' ');
}

export function xmlEscape(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function ident(s: string): string {
  const t = s.replace(/[^A-Za-z0-9_]/g, '_').replace(/^([^A-Za-z_])/, '_$1');
  return t || 'item';
}

/** Solid inertia tensors (about the centre of mass). */
export function inertia(shape: 'box' | 'cylinder' | 'sphere', size: number[], m: number, cylAxis: 'x' | 'y' | 'z' = 'z'): { ixx: number; iyy: number; izz: number } {
  if (shape === 'box') {
    const [x, y, z] = size;
    return { ixx: (m * (y * y + z * z)) / 12, iyy: (m * (x * x + z * z)) / 12, izz: (m * (x * x + y * y)) / 12 };
  }
  if (shape === 'sphere') {
    const i = (2 / 5) * m * size[0] * size[0];
    return { ixx: i, iyy: i, izz: i };
  }
  const [r, h] = size;
  const ia = 0.5 * m * r * r;
  const ip = (m * (3 * r * r + h * h)) / 12;
  return { ixx: cylAxis === 'x' ? ia : ip, iyy: cylAxis === 'y' ? ia : ip, izz: cylAxis === 'z' ? ia : ip };
}
