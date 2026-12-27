import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import type { Entity, Project } from '../types';

let ready: Promise<void> | null = null;
export const initRapier = () => (ready ??= RAPIER.init());

interface SlotLike {
  object: THREE.Object3D;
}

interface Bound {
  body: RAPIER.RigidBody;
  collider: RAPIER.Collider;
  entity: Entity;
  /** Offset from the body origin to the object origin (assets are anchored at their floor point). */
  yaw: number;
}

const STEP = 1 / 60;

/** Rapier rigid-body physics for Play mode. */
export class Physics {
  private world: RAPIER.World | null = null;
  private bound = new Map<string, Bound>();
  private acc = 0;

  async start(p: Project, slots: Map<string, SlotLike>): Promise<void> {
    await initRapier();
    this.stop();
    const world = new RAPIER.World({ x: 0, y: p.environment.gravity, z: 0 });
    const half = p.environment.groundSize / 2;
    world.createCollider(RAPIER.ColliderDesc.cuboid(half, 0.05, half).setTranslation(0, -0.05, 0).setFriction(0.9));
    for (const e of p.entities) {
      if (e.physics.body === 'none' || e.kind === 'light') continue;
      const slot = slots.get(e.id);
      if (!slot) continue;
      const desc = colliderFor(e, slot.object);
      if (!desc) continue;
      const o = slot.object;
      const bodyDesc =
        e.physics.body === 'dynamic' ? RAPIER.RigidBodyDesc.dynamic()
          : e.physics.body === 'kinematic' ? RAPIER.RigidBodyDesc.kinematicPositionBased()
            : RAPIER.RigidBodyDesc.fixed();
      bodyDesc.setTranslation(o.position.x, o.position.y, o.position.z);
      bodyDesc.setRotation({ x: o.quaternion.x, y: o.quaternion.y, z: o.quaternion.z, w: o.quaternion.w });
      if (e.physics.body === 'dynamic') bodyDesc.setCcdEnabled(true);
      const body = world.createRigidBody(bodyDesc);
      desc.setFriction(e.physics.friction).setRestitution(e.physics.restitution);
      if (e.physics.body === 'dynamic') desc.setMass(Math.max(e.physics.mass, 0.001));
      const collider = world.createCollider(desc, body);
      this.bound.set(e.id, { body, collider, entity: e, yaw: o.rotation.y });
    }
    this.world = world;
    this.acc = 0;
  }

  stop(): void {
    this.world?.free();
    this.world = null;
    this.bound.clear();
  }

  get running(): boolean {
    return !!this.world;
  }

  step(dt: number, slots: Map<string, SlotLike>): void {
    const w = this.world;
    if (!w) return;
    this.acc += dt;
    let n = 0;
    while (this.acc >= STEP && n < 5) {
      w.step();
      this.acc -= STEP;
      n++;
    }
    for (const [id, b] of this.bound) {
      if (b.entity.physics.body === 'fixed') continue;
      const o = slots.get(id)?.object;
      if (!o) continue;
      const t = b.body.translation();
      const r = b.body.rotation();
      o.position.set(t.x, t.y, t.z);
      o.quaternion.set(r.x, r.y, r.z, r.w);
    }
  }

  /** Moves a kinematic robot with unicycle dynamics; static obstacles block it, dynamic ones get pushed. */
  driveRobot(id: string, v: number, w: number, dt: number, slots: Map<string, SlotLike>): void {
    const b = this.bound.get(id);
    const world = this.world;
    const o = slots.get(id)?.object;
    if (!b || !world || !o) return;
    const yaw = b.yaw + w * dt;
    const t = b.body.translation();
    const nx = t.x - Math.sin(yaw) * v * dt;
    const nz = t.z - Math.cos(yaw) * v * dt;
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
    let blocked = false;
    world.intersectionsWithShape(
      { x: nx, y: t.y, z: nz }, { x: q.x, y: q.y, z: q.z, w: q.w }, b.collider.shape,
      (c) => {
        const parent = c.parent();
        if (parent && parent.handle === b.body.handle) return true;
        if (parent && parent.isDynamic()) return true;
        if (c.translation().y < -0.04 && !parent) return true; // the ground slab
        blocked = true;
        return false;
      },
    );
    if (blocked) {
      b.yaw = yaw; // still allowed to turn on the spot
      b.body.setNextKinematicRotation({ x: q.x, y: q.y, z: q.z, w: q.w });
      return;
    }
    b.yaw = yaw;
    b.body.setNextKinematicTranslation({ x: nx, y: t.y, z: nz });
    b.body.setNextKinematicRotation({ x: q.x, y: q.y, z: q.z, w: q.w });
  }
}

/** Builds a collider in the object's local frame (scaled), following the entity's collider choice. */
export function colliderFor(e: Entity, obj: THREE.Object3D): RAPIER.ColliderDesc | null {
  const s = obj.scale;
  if (e.kind === 'robot') {
    const r = e.robot;
    const h = r.base.height + r.wheels.radius;
    const halfW = r.base.width / 2 + (r.drive === 'differential' ? r.wheels.width : 0);
    return RAPIER.ColliderDesc.cuboid(halfW, h / 2, r.base.length / 2).setTranslation(0, h / 2 + 0.005, 0);
  }
  if (e.kind === 'primitive' && (e.physics.collider === 'auto' || e.physics.collider === shapeCollider(e.shape))) {
    const z = e.size;
    switch (e.shape) {
      case 'sphere': return RAPIER.ColliderDesc.ball(z[0] * Math.max(s.x, s.y, s.z));
      case 'cylinder': return RAPIER.ColliderDesc.cylinder((z[1] * s.y) / 2, z[0] * Math.max(s.x, s.z));
      case 'capsule': return RAPIER.ColliderDesc.capsule((z[1] * s.y) / 2, z[0] * Math.max(s.x, s.z));
      case 'cone': return RAPIER.ColliderDesc.cone((z[1] * s.y) / 2, z[0] * Math.max(s.x, s.z));
      case 'plane': return RAPIER.ColliderDesc.cuboid((z[0] * s.x) / 2, Math.max(z[1] * s.y, 0.01) / 2, (z[2] * s.z) / 2);
      default: return RAPIER.ColliderDesc.cuboid((z[0] * s.x) / 2, (z[1] * s.y) / 2, (z[2] * s.z) / 2);
    }
  }
  // Generic: measure the object in its own frame.
  const local = localPoints(obj);
  if (!local.length) return null;
  const box = new THREE.Box3().setFromPoints(local);
  const size = box.getSize(new THREE.Vector3());
  const c = box.getCenter(new THREE.Vector3());
  const kind = e.physics.collider;
  if (kind === 'sphere') return RAPIER.ColliderDesc.ball(Math.max(size.x, size.y, size.z) / 2).setTranslation(c.x, c.y, c.z);
  if (kind === 'capsule') {
    const r = Math.max(size.x, size.z) / 2;
    return RAPIER.ColliderDesc.capsule(Math.max(size.y / 2 - r, 0.01), r).setTranslation(c.x, c.y, c.z);
  }
  if (kind === 'convex') {
    const pts = new Float32Array(sample(local, 4000).flatMap((p) => [p.x, p.y, p.z]));
    const d = RAPIER.ColliderDesc.convexHull(pts);
    if (d) return d;
  }
  if (kind === 'mesh' && e.physics.body !== 'dynamic') {
    const tm = localTrimesh(obj);
    if (tm) return RAPIER.ColliderDesc.trimesh(tm.vertices, tm.indices);
  }
  return RAPIER.ColliderDesc.cuboid(Math.max(size.x / 2, 0.005), Math.max(size.y / 2, 0.005), Math.max(size.z / 2, 0.005)).setTranslation(c.x, c.y, c.z);
}

function shapeCollider(shape: string): string {
  return shape === 'box' || shape === 'plane' ? 'box' : shape;
}

/** All mesh vertices expressed in the object's frame, including its scale. */
function localPoints(obj: THREE.Object3D): THREE.Vector3[] {
  obj.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().compose(obj.position, obj.quaternion, new THREE.Vector3(1, 1, 1)).invert();
  const pts: THREE.Vector3[] = [];
  obj.traverse((n) => {
    const m = n as THREE.Mesh;
    if (!m.isMesh || !m.geometry?.attributes.position || m.name === '__helper') return;
    const pos = m.geometry.attributes.position;
    const step = Math.max(1, Math.floor(pos.count / 20000));
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i += step) {
      v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld).applyMatrix4(inv);
      pts.push(v.clone());
    }
  });
  return pts;
}

function sample<T>(arr: T[], n: number): T[] {
  if (arr.length <= n) return arr;
  const step = arr.length / n;
  return Array.from({ length: n }, (_, i) => arr[Math.floor(i * step)]);
}

function localTrimesh(obj: THREE.Object3D): { vertices: Float32Array; indices: Uint32Array } | null {
  obj.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().compose(obj.position, obj.quaternion, new THREE.Vector3(1, 1, 1)).invert();
  const verts: number[] = [];
  const idx: number[] = [];
  obj.traverse((n) => {
    const m = n as THREE.Mesh;
    if (!m.isMesh || !m.geometry?.attributes.position) return;
    const g = m.geometry;
    const pos = g.attributes.position;
    const base = verts.length / 3;
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld).applyMatrix4(inv);
      verts.push(v.x, v.y, v.z);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) idx.push(base + g.index.getX(i));
    else for (let i = 0; i < pos.count; i++) idx.push(base + i);
  });
  if (!verts.length) return null;
  return { vertices: new Float32Array(verts), indices: new Uint32Array(idx) };
}
