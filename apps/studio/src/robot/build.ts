import * as THREE from 'three';
import type { RobotSpec } from '../types';

// Robot geometry shared by the viewport and every exporter. Frame: Y-up, robot faces -Z
// (three.js forward), origin on the floor under the base centre.

export interface RobotLink {
  name: string;
  /** Box (x,y,z), cylinder (radius, length) or sphere (radius). */
  shape: 'box' | 'cylinder' | 'sphere';
  size: number[];
  mass: number;
  color: string;
  /** Joint connecting this link to its parent, in the parent frame (Y-up). */
  joint: {
    type: 'fixed' | 'continuous' | 'revolute';
    parent: string;
    origin: [number, number, number];
    /** Euler XYZ radians of the joint frame relative to the parent. */
    rpy: [number, number, number];
    axis: [number, number, number];
    limit?: [number, number];
    effort?: number;
    velocity?: number;
  } | null;
  /** Visual offset inside the link frame and its rotation (cylinders are Y-aligned in three.js). */
  visualOffset: [number, number, number];
  visualRpy: [number, number, number];
}

export function robotLinks(spec: RobotSpec): RobotLink[] {
  const b = spec.base;
  const w = spec.wheels;
  const links: RobotLink[] = [];
  const baseZ = w.radius; // base link frame sits at wheel-axle height
  links.push({
    name: 'base_link',
    shape: b.shape === 'box' ? 'box' : 'cylinder',
    size: b.shape === 'box' ? [b.width, b.height, b.length] : [Math.max(b.width, b.length) / 2, b.height],
    mass: b.mass,
    color: b.color,
    joint: null,
    visualOffset: [0, b.height / 2, 0],
    visualRpy: [0, 0, 0],
  });
  const wheelX = b.width / 2 + w.width / 2 + 0.005;
  const wheelZs = w.count === 4 ? [-b.length * 0.3, b.length * 0.3] : [0];
  if (spec.drive === 'differential') {
    let i = 0;
    for (const z of wheelZs) {
      for (const side of [-1, 1]) {
        links.push({
          name: `wheel_${side < 0 ? 'left' : 'right'}${w.count === 4 ? (z < 0 ? '_front' : '_rear') : ''}`,
          shape: 'cylinder',
          size: [w.radius, w.width],
          mass: 0.6,
          color: w.color,
          joint: {
            type: 'continuous', parent: 'base_link', origin: [side * wheelX, 0, z], rpy: [0, 0, 0], axis: [1, 0, 0],
            effort: 20, velocity: spec.maxSpeed / w.radius,
          },
          visualOffset: [0, 0, 0],
          visualRpy: [0, 0, Math.PI / 2],
        });
        i++;
      }
    }
    void i;
    if (spec.caster && w.count === 2) {
      const r = w.radius * 0.45;
      links.push({
        name: 'caster',
        shape: 'sphere',
        size: [r],
        mass: 0.2,
        color: w.color,
        joint: { type: 'fixed', parent: 'base_link', origin: [0, -(baseZ - r), b.length * 0.38], rpy: [0, 0, 0], axis: [0, 0, 1] },
        visualOffset: [0, 0, 0],
        visualRpy: [0, 0, 0],
      });
    }
  }
  if (spec.sensors.lidar.enabled) {
    links.push({
      name: 'lidar_link', shape: 'cylinder', size: [0.05, 0.06], mass: 0.17, color: '#222831',
      joint: { type: 'fixed', parent: 'base_link', origin: [0, b.height + 0.03, -b.length * 0.25], rpy: [0, 0, 0], axis: [0, 0, 1] },
      visualOffset: [0, 0, 0], visualRpy: [0, 0, 0],
    });
  }
  if (spec.sensors.camera.enabled) {
    links.push({
      name: 'camera_link', shape: 'box', size: [0.09, 0.03, 0.03], mass: 0.07, color: '#111418',
      joint: { type: 'fixed', parent: 'base_link', origin: [0, b.height * 0.7, -b.length / 2 - 0.016], rpy: [0, 0, 0], axis: [0, 0, 1] },
      visualOffset: [0, 0, 0], visualRpy: [0, 0, 0],
    });
  }
  if (spec.sensors.imu) {
    links.push({
      name: 'imu_link', shape: 'box', size: [0.02, 0.01, 0.02], mass: 0.01, color: '#3a7d44',
      joint: { type: 'fixed', parent: 'base_link', origin: [0, b.height / 2, 0], rpy: [0, 0, 0], axis: [0, 0, 1] },
      visualOffset: [0, 0, 0], visualRpy: [0, 0, 0],
    });
  }
  if (spec.arm.enabled && spec.arm.links > 0) {
    const a = spec.arm;
    links.push({
      name: 'arm_base', shape: 'cylinder', size: [a.linkRadius * 1.6, 0.06], mass: 0.8, color: a.color,
      joint: { type: 'revolute', parent: 'base_link', origin: [0, b.height + 0.03, b.length * 0.15], rpy: [0, 0, 0], axis: [0, 1, 0], limit: [-Math.PI, Math.PI], effort: 30, velocity: 2 },
      visualOffset: [0, 0, 0], visualRpy: [0, 0, 0],
    });
    let parent = 'arm_base';
    for (let i = 0; i < a.links; i++) {
      const name = `arm_link_${i + 1}`;
      const torque = (a.payloadKg + 0.6 * (a.links - i)) * 9.81 * a.linkLength * (a.links - i);
      links.push({
        name, shape: 'cylinder', size: [a.linkRadius, a.linkLength], mass: 0.6, color: a.color,
        joint: {
          type: 'revolute', parent, origin: [0, i === 0 ? 0.03 : a.linkLength, 0], rpy: [0, 0, 0], axis: [1, 0, 0],
          limit: [-2.6, 2.6], effort: Math.ceil(torque * 1.5), velocity: 2,
        },
        visualOffset: [0, a.linkLength / 2, 0], visualRpy: [0, 0, 0],
      });
      parent = name;
    }
    links.push({
      name: 'gripper', shape: 'box', size: [0.08, 0.04, 0.05], mass: 0.3, color: '#3b4048',
      joint: { type: 'fixed', parent, origin: [0, a.linkLength + 0.02, 0], rpy: [0, 0, 0], axis: [0, 0, 1] },
      visualOffset: [0, 0, 0], visualRpy: [0, 0, 0],
    });
  }
  return links;
}

/** Arm joint names in order (arm_base first), matching RobotEntity.jointAngles. */
export function armJointNames(spec: RobotSpec): string[] {
  if (!spec.arm.enabled) return [];
  return ['arm_base', ...Array.from({ length: spec.arm.links }, (_, i) => `arm_link_${i + 1}`)];
}

function geometryFor(l: RobotLink): THREE.BufferGeometry {
  if (l.shape === 'box') return new THREE.BoxGeometry(l.size[0], l.size[1], l.size[2]);
  if (l.shape === 'sphere') return new THREE.SphereGeometry(l.size[0], 20, 14);
  return new THREE.CylinderGeometry(l.size[0], l.size[0], l.size[1], 24);
}

/** Builds the three.js robot. Joint angles (degrees) pose arm_base then each arm link. */
export function buildRobotObject(spec: RobotSpec, jointAnglesDeg: number[] = []): THREE.Group {
  const links = robotLinks(spec);
  const root = new THREE.Group();
  root.name = spec.name;
  const frames = new Map<string, THREE.Object3D>();
  const armNames = armJointNames(spec);
  for (const l of links) {
    const frame = new THREE.Group();
    frame.name = l.name;
    if (l.joint) {
      frame.position.set(...l.joint.origin);
      frame.rotation.set(...l.joint.rpy);
      const ai = armNames.indexOf(l.name);
      if (ai >= 0 && jointAnglesDeg[ai] !== undefined) {
        const ang = THREE.MathUtils.degToRad(jointAnglesDeg[ai]);
        const axis = new THREE.Vector3(...l.joint.axis);
        frame.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(axis, ang));
      }
      (frames.get(l.joint.parent) ?? root).add(frame);
    } else {
      frame.position.set(0, spec.wheels.radius, 0);
      root.add(frame);
    }
    const mesh = new THREE.Mesh(
      geometryFor(l),
      new THREE.MeshStandardMaterial({ color: l.color, roughness: 0.55, metalness: l.name.startsWith('arm') ? 0.3 : 0.1 }),
    );
    mesh.position.set(...l.visualOffset);
    mesh.rotation.set(...l.visualRpy);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.name = `${l.name}_visual`;
    frame.add(mesh);
    frames.set(l.name, frame);
  }
  // A small arrow shows which way is forward.
  const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.1, 12), new THREE.MeshBasicMaterial({ color: '#ffffff' }));
  arrow.rotation.x = -Math.PI / 2;
  arrow.position.set(0, spec.wheels.radius + spec.base.height + 0.01, -spec.base.length / 2 + 0.07);
  arrow.name = 'forward_marker';
  root.add(arrow);
  root.userData.lidarHeight = spec.wheels.radius + spec.base.height + 0.03;
  return root;
}

/** Radius of the robot's footprint circle, used for planning and RL collisions. */
export function robotRadius(spec: RobotSpec): number {
  const halfW = spec.base.width / 2 + (spec.drive === 'differential' ? spec.wheels.width + 0.005 : 0);
  return Math.hypot(halfW, spec.base.length / 2) * 0.92;
}

export function robotTotalMass(spec: RobotSpec): number {
  return +robotLinks(spec).reduce((s, l) => s + l.mass, 0).toFixed(2);
}
