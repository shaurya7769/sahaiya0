// OpenUSD (USDA text) exporter with UsdPhysics: rigid bodies, colliders, mass, physics materials
// and robot articulations (revolute/fixed joints with drives). Z-up, metres, so it opens directly in
// NVIDIA Isaac Sim / Omniverse, usdview and Blender.
import * as THREE from 'three';
import type { Entity, Project, RobotSpec } from '../types';
import { f, fix, ident, transformZUp } from './frames';
import { rosLinks, modelFramePoses } from './robot';

const R2D = 180 / Math.PI;

function str(s: string): string {
  return JSON.stringify(s);
}

function color3(c: string): string {
  const col = new THREE.Color(c);
  return `(${fix(col.r, 4)}, ${fix(col.g, 4)}, ${fix(col.b, 4)})`;
}

function tuple(v: readonly number[]): string {
  return `(${v.map((x) => fix(x)).join(', ')})`;
}

class Writer {
  lines: string[] = [];
  depth = 0;
  line(s: string) {
    this.lines.push('    '.repeat(this.depth) + s);
  }
  open(header: string, meta?: string[]) {
    if (meta?.length) {
      this.line(`${header} (`);
      this.depth++;
      for (const m of meta) this.line(m);
      this.depth--;
      this.line(')');
    } else this.line(header);
    this.line('{');
    this.depth++;
  }
  close() {
    this.depth--;
    this.line('}');
  }
}

function apis(list: string[]): string[] {
  return list.length ? [`prepend apiSchemas = [${list.map(str).join(', ')}]`] : [];
}

/** Bakes every mesh under `root` into one triangle list in root's local frame. */
export function bakeMeshes(root: THREE.Object3D): { points: number[]; indices: number[]; normals: number[]; color: string; name: string }[] {
  const out: { points: number[]; indices: number[]; normals: number[]; color: string; name: string }[] = [];
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  root.traverse((n) => {
    const m = n as THREE.Mesh;
    if (!m.isMesh || !m.visible || n.name === 'forward_marker') return;
    let g = m.geometry as THREE.BufferGeometry;
    if (!g?.getAttribute('position')) return;
    g = g.index ? g.toNonIndexed() : g.clone();
    const rel = new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld);
    g.applyMatrix4(rel);
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    const pos = g.getAttribute('position');
    const nor = g.getAttribute('normal');
    const points: number[] = [];
    const normals: number[] = [];
    for (let i = 0; i < pos.count; i++) {
      points.push(pos.getX(i), pos.getY(i), pos.getZ(i));
      normals.push(nor.getX(i), nor.getY(i), nor.getZ(i));
    }
    const mat = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.MeshStandardMaterial;
    out.push({
      points,
      normals,
      indices: Array.from({ length: pos.count }, (_, i) => i),
      color: mat?.color ? '#' + mat.color.getHexString() : '#a0a0a0',
      name: ident(m.name || 'mesh'),
    });
    g.dispose();
  });
  return out;
}

function writeMesh(w: Writer, name: string, m: ReturnType<typeof bakeMeshes>[number], collider: boolean) {
  w.open(`def Mesh "${name}"`, apis(collider ? ['PhysicsCollisionAPI', 'PhysicsMeshCollisionAPI'] : []));
  const pts: string[] = [];
  for (let i = 0; i < m.points.length; i += 3) pts.push(`(${fix(m.points[i], 5)}, ${fix(m.points[i + 1], 5)}, ${fix(m.points[i + 2], 5)})`);
  const nrm: string[] = [];
  for (let i = 0; i < m.normals.length; i += 3) nrm.push(`(${fix(m.normals[i], 4)}, ${fix(m.normals[i + 1], 4)}, ${fix(m.normals[i + 2], 4)})`);
  w.line(`int[] faceVertexCounts = [${new Array(m.indices.length / 3).fill(3).join(', ')}]`);
  w.line(`int[] faceVertexIndices = [${m.indices.join(', ')}]`);
  w.line(`point3f[] points = [${pts.join(', ')}]`);
  w.line(`normal3f[] normals = [${nrm.join(', ')}] (interpolation = "faceVarying")`);
  w.line(`color3f[] primvars:displayColor = [${color3(m.color)}]`);
  w.line('uniform token subdivisionScheme = "none"');
  if (collider) w.line('uniform token physics:approximation = "convexHull"');
  w.close();
}

function physicsMaterial(w: Writer, e: Entity): string {
  const name = `PhysMat_${ident(e.name)}_${e.id.slice(-4)}`;
  w.open(`def Material "${name}"`, apis(['PhysicsMaterialAPI']));
  w.line(`float physics:dynamicFriction = ${fix(e.physics.friction)}`);
  w.line(`float physics:staticFriction = ${fix(e.physics.friction)}`);
  w.line(`float physics:restitution = ${fix(e.physics.restitution)}`);
  w.close();
  return name;
}

function bodyApis(e: Entity): string[] {
  const list: string[] = [];
  if (e.physics.body === 'dynamic' || e.physics.body === 'kinematic') list.push('PhysicsRigidBodyAPI', 'PhysicsMassAPI');
  if (e.physics.body !== 'none') list.push('MaterialBindingAPI');
  return list;
}

function writeRobot(w: Writer, spec: RobotSpec, name: string, jointAnglesDeg: number[]) {
  const links = rosLinks(spec);
  const poses = modelFramePoses(links);
  void jointAnglesDeg;
  for (const r of links) {
    const l = r.link;
    w.open(`def Xform "${l.name}"`, apis(['PhysicsRigidBodyAPI', 'PhysicsMassAPI']));
    w.line(`double3 xformOp:translate = ${tuple(poses.get(l.name)!)}`);
    w.line('uniform token[] xformOpOrder = ["xformOp:translate"]');
    w.line(`float physics:mass = ${fix(l.mass)}`);
    const g = r.geom;
    const type = g.type === 'box' ? 'Cube' : g.type === 'sphere' ? 'Sphere' : 'Cylinder';
    w.open(`def ${type} "geom"`, apis(['PhysicsCollisionAPI']));
    if (g.type === 'box') w.line('double size = 1');
    if (g.type === 'sphere') w.line(`double radius = ${fix(g.radius)}`);
    if (g.type === 'cylinder') {
      w.line(`double radius = ${fix(g.radius)}`);
      w.line(`double height = ${fix(g.length)}`);
      w.line('uniform token axis = "Z"');
    }
    w.line(`color3f[] primvars:displayColor = [${color3(l.color)}]`);
    w.line(`double3 xformOp:translate = ${tuple(r.visualXyz)}`);
    w.line(`float3 xformOp:rotateXYZ = ${tuple(r.visualRpy.map((v) => v * R2D))}`);
    const ops = ['"xformOp:translate"', '"xformOp:rotateXYZ"'];
    if (g.type === 'box') {
      w.line(`float3 xformOp:scale = ${tuple(g.size)}`);
      ops.push('"xformOp:scale"');
    }
    w.line(`uniform token[] xformOpOrder = [${ops.join(', ')}]`);
    w.close();
    w.close();
  }
  for (const r of links) {
    const j = r.link.joint;
    if (!j) continue;
    const parentPose = poses.get(j.parent)!;
    const childPose = poses.get(r.link.name)!;
    const local0 = [childPose[0] - parentPose[0], childPose[1] - parentPose[1], childPose[2] - parentPose[2]];
    const ax = r.axis.map(Math.abs);
    const axisToken = ax[0] > 0.5 ? 'X' : ax[1] > 0.5 ? 'Y' : 'Z';
    const kind = j.type === 'fixed' ? 'PhysicsFixedJoint' : 'PhysicsRevoluteJoint';
    const drive = j.type === 'continuous' ? ['PhysicsDriveAPI:angular'] : j.type === 'revolute' ? ['PhysicsDriveAPI:angular'] : [];
    w.open(`def ${kind} "${r.link.name}_joint"`, apis(drive));
    w.line(`rel physics:body0 = </World/${name}/${j.parent}>`);
    w.line(`rel physics:body1 = </World/${name}/${r.link.name}>`);
    w.line(`point3f physics:localPos0 = ${tuple(local0)}`);
    w.line('point3f physics:localPos1 = (0, 0, 0)');
    w.line('quatf physics:localRot0 = (1, 0, 0, 0)');
    w.line('quatf physics:localRot1 = (1, 0, 0, 0)');
    if (j.type !== 'fixed') w.line(`uniform token physics:axis = "${axisToken}"`);
    if (j.type === 'revolute') {
      w.line(`float physics:lowerLimit = ${fix(j.limit![0] * R2D, 3)}`);
      w.line(`float physics:upperLimit = ${fix(j.limit![1] * R2D, 3)}`);
      w.line('float drive:angular:physics:stiffness = 1000');
      w.line('float drive:angular:physics:damping = 50');
      w.line(`float drive:angular:physics:maxForce = ${fix(j.effort ?? 100)}`);
    }
    if (j.type === 'continuous') {
      w.line('float drive:angular:physics:stiffness = 0');
      w.line('float drive:angular:physics:damping = 1000');
      w.line('float drive:angular:physics:targetVelocity = 0');
    }
    w.close();
  }
}

export interface UsdExportOptions {
  /** three objects for asset / screen entities, so their meshes can be written. */
  objectOf?: (id: string) => THREE.Object3D | undefined;
  onlyId?: string;
}

export function projectToUsda(p: Project, opts: UsdExportOptions = {}): string {
  const w = new Writer();
  w.lines.push(
    '#usda 1.0',
    '(',
    `    doc = ${str(`${p.name}: generated by SAHAIYA Sim Studio`)}`,
    '    defaultPrim = "World"',
    '    metersPerUnit = 1',
    '    upAxis = "Z"',
    '    kilogramsPerUnit = 1',
    ')',
    '',
  );
  w.open('def Xform "World"');
  if (!opts.onlyId) {
    w.open('def PhysicsScene "physicsScene"');
    w.line('vector3f physics:gravityDirection = (0, 0, -1)');
    w.line(`float physics:gravityMagnitude = ${fix(Math.abs(p.environment.gravity))}`);
    w.close();
    w.open('def Cube "GroundPlane"', apis(['PhysicsCollisionAPI']));
    w.line('double size = 1');
    w.line(`color3f[] primvars:displayColor = [${color3(p.environment.groundColor)}]`);
    w.line('double3 xformOp:translate = (0, 0, -0.05)');
    w.line(`float3 xformOp:scale = (${p.environment.groundSize}, ${p.environment.groundSize}, 0.1)`);
    w.line('uniform token[] xformOpOrder = ["xformOp:translate", "xformOp:scale"]');
    w.close();
  }
  w.open('def Scope "PhysicsMaterials"');
  const matNames = new Map<string, string>();
  for (const e of p.entities) if (e.physics.body !== 'none' && (!opts.onlyId || e.id === opts.onlyId)) matNames.set(e.id, physicsMaterial(w, e));
  w.close();
  const used = new Set<string>();
  for (const e of p.entities) {
    if (!e.visible || (opts.onlyId && e.id !== opts.onlyId)) continue;
    let name = ident(e.name);
    for (let k = 2; used.has(name); k++) name = `${ident(e.name)}_${k}`;
    used.add(name);
    const t = transformZUp(e.transform);
    const pos = opts.onlyId ? [0, 0, 0] : t.pos;
    const ops = (rot: readonly number[], scale?: readonly number[]) => {
      w.line(`double3 xformOp:translate = ${tuple(pos)}`);
      w.line(`float3 xformOp:rotateXYZ = ${tuple(rot.map((v) => v * R2D))}`);
      if (scale) w.line(`float3 xformOp:scale = ${tuple(scale)}`);
      w.line(`uniform token[] xformOpOrder = ["xformOp:translate", "xformOp:rotateXYZ"${scale ? ', "xformOp:scale"' : ''}]`);
    };
    const bindMat = () => {
      const m = matNames.get(e.id);
      if (m) w.line(`rel material:binding:physics = </World/PhysicsMaterials/${m}> (bindMaterialAs = "strongerThanDescendants")`);
    };
    const body = () => {
      if (e.physics.body === 'dynamic' || e.physics.body === 'kinematic') {
        w.line(`float physics:mass = ${fix(e.physics.mass)}`);
        if (e.physics.body === 'kinematic') w.line('bool physics:kinematicEnabled = 1');
      }
    };
    if (e.kind === 'light') {
      const type = e.lightType === 'directional' ? 'DistantLight' : e.lightType === 'ambient' || e.lightType === 'hemisphere' ? 'DomeLight' : e.lightType === 'spot' ? 'SphereLight' : 'SphereLight';
      w.open(`def ${type} "${name}"`);
      w.line(`color3f inputs:color = ${color3(e.color)}`);
      w.line(`float inputs:intensity = ${fix(type === 'DistantLight' ? e.intensity * 1500 : type === 'DomeLight' ? e.intensity * 800 : e.intensity * 3000)}`);
      if (type === 'DistantLight') {
        // aim the light from its position toward the origin
        const d = new THREE.Vector3(...t.pos).normalize();
        const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), d);
        const eul = new THREE.Euler().setFromQuaternion(q, 'XYZ');
        ops([eul.x, eul.y, eul.z]);
      } else if (type === 'SphereLight') {
        w.line('float inputs:radius = 0.1');
        ops([0, 0, 0]);
      }
      w.close();
      continue;
    }
    if (e.kind === 'primitive') {
      const [sx, sy, sz] = e.transform.scale;
      const s = e.size;
      const type = { box: 'Cube', plane: 'Cube', sphere: 'Sphere', cylinder: 'Cylinder', capsule: 'Capsule', cone: 'Cone' }[e.shape];
      w.open(`def ${type} "${name}"`, apis([...(e.physics.body !== 'none' ? ['PhysicsCollisionAPI'] : []), ...bodyApis(e)]));
      if (type === 'Cube') w.line('double size = 1');
      if (type === 'Sphere') w.line(`double radius = ${fix(s[0])}`);
      if (type === 'Cylinder' || type === 'Cone' || type === 'Capsule') {
        w.line(`double radius = ${fix(s[0])}`);
        w.line(`double height = ${fix(s[1])}`);
        w.line('uniform token axis = "Z"');
      }
      w.line(`color3f[] primvars:displayColor = [${color3(e.material.color)}]`);
      if (e.material.opacity < 1) w.line(`float[] primvars:displayOpacity = [${fix(e.material.opacity)}]`);
      body();
      bindMat();
      ops(t.rpy, type === 'Cube' ? [s[0] * sx, s[2] * sz, Math.max(s[1], 0.005) * sy] : [sx, sz, sy]);
      w.close();
      continue;
    }
    if (e.kind === 'robot') {
      w.open(`def Xform "${name}"`, apis(['PhysicsArticulationRootAPI']));
      w.line(`double3 xformOp:translate = ${tuple(pos)}`);
      w.line(`float xformOp:rotateZ = ${fix(90 + e.transform.rotation[1])}`);
      w.line('uniform token[] xformOpOrder = ["xformOp:translate", "xformOp:rotateZ"]');
      writeRobot(w, e.robot, name, e.jointAngles);
      w.close();
      continue;
    }
    // NVIDIA SimReady assets: reference the original USD (with its materials and physics)
    // instead of baking the browser copy, lined up exactly like the baked mesh.
    const rec = e.kind === 'asset' ? p.assets.find((a) => a.id === e.assetId) : undefined;
    if (rec?.usdUrl && rec.usdFrame) {
      const fr = rec.usdFrame;
      w.open(`def Xform "${name}"`, apis(bodyApis(e)));
      body();
      bindMat();
      ops(t.rpy, t.scale);
      w.open('def Xform "yup_to_zup"');
      w.line('float xformOp:rotateX = 90');
      w.line('uniform token[] xformOpOrder = ["xformOp:rotateX"]');
      w.open('def Xform "pivot"');
      w.line(`double3 xformOp:translate = ${tuple(fr.pivot.map((v) => -v))}`);
      w.line('uniform token[] xformOpOrder = ["xformOp:translate"]');
      w.open('def Xform "source_units"');
      const zUp = fr.up.toUpperCase() === 'Z';
      if (zUp) w.line('float xformOp:rotateX = -90');
      w.line(`float3 xformOp:scale = ${tuple([fr.mpu, fr.mpu, fr.mpu])}`);
      w.line(`uniform token[] xformOpOrder = [${zUp ? '"xformOp:rotateX", ' : ''}"xformOp:scale"]`);
      w.open('def Xform "simready"', [`prepend references = @${rec.usdUrl}@`]);
      w.line(`custom string sahaiya:license = "${rec.license ?? 'CC-BY-4.0'}"`);
      w.close();
      w.close();
      w.close();
      w.close();
      w.close();
      continue;
    }
    // assets and screens: baked meshes from the viewport objects
    const obj = opts.objectOf?.(e.id);
    w.open(`def Xform "${name}"`, apis(bodyApis(e)));
    body();
    bindMat();
    ops(t.rpy, t.scale);
    // Mesh points are in the studio's Y-up frame: rotate them into Z-up.
    w.open('def Xform "yup_to_zup"');
    w.line('float xformOp:rotateX = 90');
    w.line('uniform token[] xformOpOrder = ["xformOp:rotateX"]');
    if (obj) {
      const meshes = bakeMeshes(obj);
      const seen = new Set<string>();
      meshes.forEach((m, i) => {
        let n = m.name;
        if (seen.has(n)) n = `${n}_${i}`;
        seen.add(n);
        writeMesh(w, n, m, e.physics.body !== 'none');
      });
    }
    w.close();
    w.close();
  }
  w.close();
  return w.lines.join('\n') + '\n';
}

export { f };
