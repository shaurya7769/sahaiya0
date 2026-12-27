import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import type { Entity, EnvironmentSettings, MediaRecord, Project, Vec3 } from '../types';
import { useStudio } from '../store';
import { instantiateAsset, boundsOf } from '../assets/loaders';
import { loadMediaTexture } from '../assets/media';
import { buildRobotObject } from '../robot/build';
import { loadSettings } from '../lib/settings';
import type { Physics } from './physics';
import { PolicyPlayer } from '../rl/playback';

const D2R = Math.PI / 180;

interface Slot {
  object: THREE.Object3D;
  signature: string;
}

/** Everything that changes an entity's look (not its transform). */
function signature(e: Entity, p: Project): string {
  switch (e.kind) {
    case 'primitive': return JSON.stringify([e.kind, e.shape, e.size, e.material, e.visible, e.material.textureId && p.media.find((m) => m.id === e.material.textureId)?.id]);
    case 'asset': return JSON.stringify([e.kind, e.assetId, e.tint, e.visible, !!p.assets.find((a) => a.id === e.assetId)]);
    case 'light': return JSON.stringify([e.kind, e.lightType, e.color, e.intensity, e.castShadow, e.visible]);
    case 'robot': return JSON.stringify([e.kind, e.robot, e.jointAngles, e.visible]);
    case 'screen': return JSON.stringify([e.kind, e.mediaId, e.width, e.height, e.visible]);
  }
}

export function primitiveGeometry(shape: string, s: Vec3): THREE.BufferGeometry {
  switch (shape) {
    case 'sphere': return new THREE.SphereGeometry(s[0], 32, 20);
    case 'cylinder': return new THREE.CylinderGeometry(s[0], s[0], s[1], 32);
    case 'capsule': return new THREE.CapsuleGeometry(s[0], s[1], 8, 20);
    case 'cone': return new THREE.ConeGeometry(s[0], s[1], 32);
    case 'plane': return new THREE.BoxGeometry(s[0], Math.max(s[1], 0.005), s[2]);
    default: return new THREE.BoxGeometry(s[0], s[1], s[2]);
  }
}

export class Viewport {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly orbit: OrbitControls;
  readonly gizmo: TransformControls;
  readonly content = new THREE.Group();
  /** Rapier is loaded on first Simulate, so the studio opens faster. */
  physics: Physics | null = null;
  readonly player = new PolicyPlayer();
  private slots = new Map<string, Slot>();
  private cutaway = 0;
  private pending = new Map<string, Promise<void>>();
  private ground: THREE.Mesh;
  private grid: THREE.GridHelper;
  private selectionBox = new THREE.BoxHelper(new THREE.Object3D(), 0x2f6fde);
  private lidarLines: THREE.LineSegments;
  private clock = new THREE.Clock();
  private unsub: () => void;
  private envKey = '';
  private keys = new Set<string>();
  private resizeObs: ResizeObserver;
  private downAt: { x: number; y: number } | null = null;
  private raf = 0;
  recorder: MediaRecorder | null = null;

  constructor(private host: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    host.appendChild(this.renderer.domElement);

    this.camera = new THREE.PerspectiveCamera(50, 1, 0.05, 500);
    this.camera.position.set(7, 7, 9);
    this.orbit = new OrbitControls(this.camera, this.renderer.domElement);
    this.orbit.target.set(0, 0.5, 0);
    this.orbit.enableDamping = true;

    this.gizmo = new TransformControls(this.camera, this.renderer.domElement);
    this.gizmo.addEventListener('dragging-changed', (ev) => {
      this.orbit.enabled = !(ev as unknown as { value: boolean }).value;
      if ((ev as unknown as { value: boolean }).value) useStudio.getState().commit();
    });
    this.gizmo.addEventListener('objectChange', () => this.writeBackGizmo());
    this.scene.add(this.gizmo.getHelper());

    this.ground = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshStandardMaterial({ color: '#c9ced6', roughness: 0.95 }));
    this.ground.rotation.x = -Math.PI / 2;
    this.ground.receiveShadow = true;
    this.ground.name = '__ground';
    this.grid = new THREE.GridHelper(20, 20, 0x8a94a3, 0xb3bac4);
    (this.grid.material as THREE.Material).transparent = true;
    (this.grid.material as THREE.Material).opacity = 0.6;
    this.grid.position.y = 0.002;
    this.lidarLines = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xe5484d }));
    this.lidarLines.visible = false;
    this.scene.add(this.ground, this.grid, this.content, this.selectionBox, this.lidarLines);
    this.selectionBox.visible = false;

    this.resizeObs = new ResizeObserver(() => this.resize());
    this.resizeObs.observe(host);
    this.resize();

    const el = this.renderer.domElement;
    el.addEventListener('pointerdown', (e) => (this.downAt = { x: e.clientX, y: e.clientY }));
    el.addEventListener('pointerup', (e) => this.onClick(e));
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);

    this.unsub = useStudio.subscribe((s, prev) => {
      if (s.project !== prev.project || s.revision !== prev.revision) this.sync(s.project);
      if (s.selectedId !== prev.selectedId || s.mode !== prev.mode) this.updateSelection();
      if (s.gizmo !== prev.gizmo) this.gizmo.setMode(s.gizmo);
      if (s.mode !== prev.mode) this.onModeChange(s.mode, prev.mode);
    });
    this.sync(useStudio.getState().project);
    this.loop();
  }

  dispose(): void {
    cancelAnimationFrame(this.raf);
    this.unsub();
    this.resizeObs.disconnect();
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    this.gizmo.dispose();
    this.orbit.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  objectOf(id: string): THREE.Object3D | undefined {
    return this.slots.get(id)?.object;
  }

  private resize(): void {
    const w = this.host.clientWidth || 1;
    const h = this.host.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  private loop = (): void => {
    this.raf = requestAnimationFrame(this.loop);
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const st = useStudio.getState();
    if (st.mode === 'play') {
      this.driveRobots(dt, st.project.entities);
      this.physics?.step(dt, this.slots);
    } else if (st.mode === 'policy') {
      this.player.tick(dt, this.slots, this.lidarLines);
    }
    if (this.selectionBox.visible) this.selectionBox.update();
    this.orbit.update();
    this.renderer.render(this.scene, this.camera);
  };

  // ---------- scene reconciliation ----------

  private sync(p: Project): void {
    this.applyEnvironment(p.environment, p.media);
    const ids = new Set(p.entities.map((e) => e.id));
    for (const [id, slot] of this.slots) {
      if (!ids.has(id)) {
        this.content.remove(slot.object);
        this.slots.delete(id);
      }
    }
    const playing = useStudio.getState().mode !== 'edit';
    for (const e of p.entities) {
      const sig = signature(e, p);
      const slot = this.slots.get(e.id);
      if (!slot || slot.signature !== sig) {
        if (!this.pending.has(e.id + sig)) this.rebuild(e, sig, p);
      } else if (!playing) {
        this.applyTransform(slot.object, e);
      }
    }
    this.updateSelection();
  }

  private rebuild(e: Entity, sig: string, p: Project): void {
    const key = e.id + sig;
    const job = this.createObject(e, p)
      .then((obj) => {
        const current = useStudio.getState().project.entities.find((x) => x.id === e.id);
        if (!current || signature(current, useStudio.getState().project) !== sig) return;
        const old = this.slots.get(e.id);
        if (old) this.content.remove(old.object);
        obj.userData.entityId = e.id;
        obj.traverse((c) => (c.userData.entityId = e.id));
        obj.visible = e.visible;
        this.applyTransform(obj, current);
        this.content.add(obj);
        this.slots.set(e.id, { object: obj, signature: sig });
        this.updateSelection();
      })
      .catch((err: Error) => {
        useStudio.getState().toast('error', `${e.name}: ${err.message}`);
        const ph = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), new THREE.MeshBasicMaterial({ color: 0xe5484d, wireframe: true }));
        ph.position.y = 0.25;
        const g = new THREE.Group();
        g.add(ph);
        g.userData.entityId = e.id;
        ph.userData.entityId = e.id;
        this.applyTransform(g, e);
        const old = this.slots.get(e.id);
        if (old) this.content.remove(old.object);
        this.content.add(g);
        this.slots.set(e.id, { object: g, signature: sig });
      })
      .finally(() => this.pending.delete(key));
    this.pending.set(key, job);
  }

  private async createObject(e: Entity, p: Project): Promise<THREE.Object3D> {
    switch (e.kind) {
      case 'primitive': {
        const m = e.material;
        const mat = new THREE.MeshStandardMaterial({
          color: m.color, metalness: m.metalness, roughness: m.roughness,
          transparent: m.opacity < 1, opacity: m.opacity, emissive: m.emissive ?? '#000000',
        });
        if (m.textureId) {
          const media = p.media.find((x) => x.id === m.textureId);
          if (media) mat.map = await loadMediaTexture(media);
        }
        const mesh = new THREE.Mesh(primitiveGeometry(e.shape, e.size), mat);
        mesh.castShadow = e.shape !== 'plane';
        mesh.receiveShadow = true;
        const g = new THREE.Group();
        g.add(mesh);
        return g;
      }
      case 'asset': {
        const rec = p.assets.find((a) => a.id === e.assetId);
        if (!rec) throw new Error('asset missing from the library');
        const st = useStudio.getState();
        const obj = await instantiateAsset(rec, { bridgeUrl: loadSettings().usdBridgeUrl, bridgeOnline: st.bridgeOnline });
        if (!rec.bounds) st.updateAsset(rec.id, { bounds: boundsOf(obj) });
        if (e.tint) {
          obj.traverse((c) => {
            const mm = (c as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
            if (mm && 'color' in mm) mm.color = new THREE.Color(e.tint);
          });
        }
        return obj;
      }
      case 'light': return this.createLight(e);
      case 'robot': return buildRobotObject(e.robot, e.jointAngles);
      case 'screen': {
        const media = p.media.find((x) => x.id === e.mediaId);
        const mat = new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.DoubleSide });
        if (media) mat.map = await loadMediaTexture(media);
        const mesh = new THREE.Mesh(new THREE.PlaneGeometry(e.width, e.height), mat);
        mesh.position.y = e.height / 2;
        const g = new THREE.Group();
        g.add(mesh);
        return g;
      }
    }
  }

  private createLight(e: Extract<Entity, { kind: 'light' }>): THREE.Object3D {
    const g = new THREE.Group();
    let l: THREE.Light;
    switch (e.lightType) {
      case 'ambient': l = new THREE.AmbientLight(e.color, e.intensity); break;
      case 'hemisphere': l = new THREE.HemisphereLight(e.color, '#8d8a80', e.intensity); break;
      case 'point': l = new THREE.PointLight(e.color, e.intensity, 0, 2); break;
      case 'spot': l = new THREE.SpotLight(e.color, e.intensity, 0, Math.PI / 5, 0.3, 2); break;
      default: {
        const d = new THREE.DirectionalLight(e.color, e.intensity);
        d.shadow.mapSize.set(2048, 2048);
        const c = d.shadow.camera as THREE.OrthographicCamera;
        c.left = c.bottom = -15;
        c.right = c.top = 15;
        c.far = 60;
        d.shadow.bias = -0.0005;
        l = d;
      }
    }
    l.castShadow = e.castShadow && !(l instanceof THREE.AmbientLight) && !(l instanceof THREE.HemisphereLight);
    g.add(l);
    if (e.lightType !== 'ambient' && e.lightType !== 'hemisphere') {
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 8), new THREE.MeshBasicMaterial({ color: e.color }));
      bulb.name = '__helper';
      g.add(bulb);
    }
    return g;
  }

  applyTransform(o: THREE.Object3D, e: Entity): void {
    const t = e.transform;
    o.position.set(...t.position);
    o.rotation.set(t.rotation[0] * D2R, t.rotation[1] * D2R, t.rotation[2] * D2R);
    o.scale.set(...t.scale);
    o.visible = e.visible;
    // Cutaway view of scenario walls: drawn lower, while physics, sensors and exports keep full height.
    if (this.cutaway > 0 && e.kind === 'primitive' && e.source?.generator === 'scenario' && e.name.startsWith('Wall')) {
      const h = e.size[1] * t.scale[1];
      if (h > this.cutaway) {
        o.scale.y = (t.scale[1] * this.cutaway) / h;
        o.position.y = t.position[1] - (h - this.cutaway) / 2;
      }
    }
  }

  private async applyEnvironment(env: EnvironmentSettings, media: MediaRecord[]): Promise<void> {
    this.ground.scale.set(env.groundSize, env.groundSize, 1);
    (this.ground.material as THREE.MeshStandardMaterial).color.set(env.groundColor);
    this.grid.visible = env.showGrid;
    if ((env.cutawayWalls ?? 0) !== this.cutaway) {
      this.cutaway = env.cutawayWalls ?? 0;
      for (const e of useStudio.getState().project.entities) {
        const slot = this.slots.get(e.id);
        if (slot) this.applyTransform(slot.object, e);
      }
    }
    this.grid.scale.setScalar(env.groundSize / 20);
    this.scene.fog = env.fogDensity > 0 ? new THREE.FogExp2(env.backgroundColor, env.fogDensity) : null;
    const key = JSON.stringify([env.background, env.backgroundColor, env.environmentId, env.backgroundMediaId, env.environmentIntensity]);
    if (key === this.envKey) return;
    this.envKey = key;
    this.scene.background = new THREE.Color(env.backgroundColor);
    this.scene.environment = null;
    this.scene.environmentIntensity = env.environmentIntensity;
    try {
      const envMedia = media.find((m) => m.id === env.environmentId);
      if (envMedia) {
        const tex = await loadMediaTexture(envMedia);
        this.scene.environment = tex;
        if (env.background === 'environment') this.scene.background = tex;
      }
      const bg = media.find((m) => m.id === env.backgroundMediaId);
      if (env.background === 'media' && bg) {
        const tex = await loadMediaTexture(bg);
        if (bg.type === 'hdri') tex.mapping = THREE.EquirectangularReflectionMapping;
        this.scene.background = tex;
      }
    } catch (e) {
      useStudio.getState().toast('error', `Environment: ${(e as Error).message}`);
    }
  }

  // ---------- selection and gizmo ----------

  private updateSelection(): void {
    const st = useStudio.getState();
    const slot = st.selectedId ? this.slots.get(st.selectedId) : undefined;
    if (slot && st.mode === 'edit') {
      this.gizmo.attach(slot.object);
      this.selectionBox.setFromObject(slot.object);
      this.selectionBox.visible = true;
    } else {
      this.gizmo.detach();
      this.selectionBox.visible = !!slot;
      if (slot) this.selectionBox.setFromObject(slot.object);
    }
  }

  private writeBackGizmo(): void {
    const st = useStudio.getState();
    const id = st.selectedId;
    const slot = id ? this.slots.get(id) : undefined;
    if (!id || !slot) return;
    const o = slot.object;
    const r = (v: number) => +v.toFixed(4);
    st.updateEntity(id, (e) => ({
      ...e,
      transform: {
        position: [r(o.position.x), r(o.position.y), r(o.position.z)],
        rotation: [r(o.rotation.x / D2R), r(o.rotation.y / D2R), r(o.rotation.z / D2R)],
        scale: [r(o.scale.x), r(o.scale.y), r(o.scale.z)],
      },
    }), false);
  }

  private onClick(ev: PointerEvent): void {
    if (!this.downAt || Math.hypot(ev.clientX - this.downAt.x, ev.clientY - this.downAt.y) > 4) return;
    if ((this.gizmo as unknown as { dragging: boolean }).dragging) return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((ev.clientX - rect.left) / rect.width) * 2 - 1, -((ev.clientY - rect.top) / rect.height) * 2 + 1);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, this.camera);
    const hits = ray.intersectObjects(this.content.children, true);
    const hit = hits.find((h) => h.object.visible && h.object.userData.entityId);
    useStudio.getState().select(hit ? (hit.object.userData.entityId as string) : null);
  }

  /** Floor point under the viewport centre, for placing new objects. */
  dropPoint(): Vec3 {
    const t = this.orbit.target;
    return [+t.x.toFixed(2), 0, +t.z.toFixed(2)];
  }

  frame(id?: string): void {
    const box = new THREE.Box3();
    if (id) {
      const obj = this.slots.get(id)?.object;
      if (!obj) return;
      box.setFromObject(obj);
    } else {
      // Frame the scene's objects, not the lights hanging above it.
      const lights = new Set(useStudio.getState().project.entities.filter((e) => e.kind === 'light').map((e) => e.id));
      for (const [eid, slot] of this.slots) if (!lights.has(eid) && slot.object.visible) box.expandByObject(slot.object);
    }
    if (box.isEmpty()) return;
    const c = box.getCenter(new THREE.Vector3());
    const r = Math.max(box.getSize(new THREE.Vector3()).length(), 1);
    this.orbit.target.copy(c);
    this.camera.position.copy(c).add(new THREE.Vector3(0.5, 0.95, 0.65).multiplyScalar(r * 0.95));
  }

  // ---------- play modes ----------

  private onModeChange(mode: string, prev: string): void {
    const st = useStudio.getState();
    if (prev === 'play') this.physics?.stop();
    if (prev === 'policy') this.player.stop();
    if (mode === 'play') {
      import('./physics')
        .then(async (m) => {
          this.physics ??= new m.Physics();
          if (useStudio.getState().mode === 'play') await this.physics.start(useStudio.getState().project, this.slots);
        })
        .catch((e: Error) => st.toast('error', `Physics: ${e.message}`));
    } else if (mode === 'policy') {
      try {
        this.player.start(st.project);
      } catch (e) {
        st.toast('error', (e as Error).message);
        st.setMode('edit');
      }
    }
    if (mode === 'edit') {
      // Snap every object back to its authored transform.
      for (const e of st.project.entities) {
        const slot = this.slots.get(e.id);
        if (slot) this.applyTransform(slot.object, e);
      }
      this.lidarLines.visible = false;
    }
    this.updateSelection();
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    const tag = (e.target as HTMLElement)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    this.keys.add(e.key.toLowerCase());
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.key.toLowerCase());
  };

  /** Keyboard teleop for robots in Play mode: W/S drive, A/D turn (or arrow keys). */
  private driveRobots(dt: number, entities: Entity[]): void {
    const k = this.keys;
    const fwd = (k.has('w') || k.has('arrowup') ? 1 : 0) - (k.has('s') || k.has('arrowdown') ? 1 : 0);
    const turn = (k.has('a') || k.has('arrowleft') ? 1 : 0) - (k.has('d') || k.has('arrowright') ? 1 : 0);
    if (!fwd && !turn) return;
    const sel = useStudio.getState().selectedId;
    const robots = entities.filter((e) => e.kind === 'robot');
    const target = robots.find((r) => r.id === sel) ?? robots[0];
    if (!target || target.kind !== 'robot') return;
    this.physics?.driveRobot(target.id, fwd * target.robot.maxSpeed, turn * target.robot.maxTurnRate, dt, this.slots);
  }

  // ---------- capture ----------

  screenshot(): Promise<Blob> {
    this.renderer.render(this.scene, this.camera);
    return new Promise((resolve, reject) =>
      this.renderer.domElement.toBlob((b) => (b ? resolve(b) : reject(new Error('screenshot failed'))), 'image/png'),
    );
  }

  startRecording(): void {
    const stream = this.renderer.domElement.captureStream(30);
    const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9') ? 'video/webm;codecs=vp9' : 'video/webm';
    const chunks: Blob[] = [];
    const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 6_000_000 });
    rec.ondataavailable = (ev) => ev.data.size && chunks.push(ev.data);
    rec.onstop = () => {
      this.onRecorded?.(new Blob(chunks, { type: 'video/webm' }));
    };
    rec.start(500);
    this.recorder = rec;
  }

  onRecorded?: (b: Blob) => void;

  stopRecording(): void {
    this.recorder?.stop();
    this.recorder = null;
  }

  /** A clean copy of the scene content for exporters (no gizmo, grid or helpers). */
  exportRoot(onlyId?: string): THREE.Group {
    const root = new THREE.Group();
    root.name = useStudio.getState().project.name;
    const entities = useStudio.getState().project.entities;
    for (const e of entities) {
      if (onlyId && e.id !== onlyId) continue;
      if (e.kind === 'light' && !onlyId) continue;
      const slot = this.slots.get(e.id);
      if (!slot || !e.visible) continue;
      const c = slot.object.clone(true);
      c.name = e.name;
      c.traverse((n) => {
        if (n.name === '__helper' || n.name === 'forward_marker') n.visible = false;
      });
      if (onlyId) c.position.set(0, 0, 0);
      root.add(c);
    }
    if (!onlyId) {
      const g = this.ground.clone();
      g.name = 'Ground';
      root.add(g);
    }
    return root;
  }
}
