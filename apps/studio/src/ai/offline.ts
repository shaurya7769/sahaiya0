// Offline prompt-to-scene and prompt-to-robot: keyword templates, no API key needed.
// Good enough for demos and as a fallback when the network or a key is missing.
import type { RobotPatch, SceneObjectSpec, SceneSpec, RobotReply } from './schema';
import { mulberry32 } from '../rl/env';

type Furn = Omit<SceneObjectSpec, 'x' | 'z' | 'elevation' | 'rotationY' | 'dynamic' | 'role' | 'nvidiaAsset'> & { against?: 'wall' | 'free' };

const F: Record<string, Furn> = {
  table: { name: 'Table', shape: 'box', size: [1.4, 0.75, 0.8], color: '#a0744a' },
  chair: { name: 'Chair', shape: 'box', size: [0.45, 0.9, 0.45], color: '#7a5634' },
  sofa: { name: 'Sofa', shape: 'box', size: [2.0, 0.85, 0.9], color: '#5b6b8c', against: 'wall' },
  bed: { name: 'Bed', shape: 'box', size: [1.6, 0.5, 2.0], color: '#c8b8a6', against: 'wall' },
  wardrobe: { name: 'Wardrobe', shape: 'box', size: [1.2, 2.0, 0.6], color: '#8b6b4a', against: 'wall' },
  counter: { name: 'Kitchen counter', shape: 'box', size: [2.4, 0.9, 0.6], color: '#d9d4cc', against: 'wall' },
  fridge: { name: 'Fridge', shape: 'box', size: [0.7, 1.8, 0.7], color: '#e8ecef', against: 'wall' },
  stove: { name: 'Stove', shape: 'box', size: [0.6, 0.9, 0.6], color: '#3b4048', against: 'wall' },
  shelf: { name: 'Shelf rack', shape: 'box', size: [2.0, 2.2, 0.6], color: '#7d8a99', against: 'wall' },
  pallet: { name: 'Pallet', shape: 'box', size: [1.2, 0.15, 1.0], color: '#b08a5a' },
  crate: { name: 'Crate', shape: 'box', size: [0.6, 0.5, 0.4], color: '#d9a15c' },
  bed_hospital: { name: 'Hospital bed', shape: 'box', size: [0.95, 0.6, 2.1], color: '#e6edf2', against: 'wall' },
  cabinet: { name: 'Cabinet', shape: 'box', size: [0.8, 1.0, 0.45], color: '#b8c4cc', against: 'wall' },
  desk: { name: 'Desk', shape: 'box', size: [1.4, 0.75, 0.7], color: '#9c7a54' },
  plant: { name: 'Plant pot', shape: 'cylinder', size: [0.4, 0.8, 0.4], color: '#3d8f5f' },
  bin: { name: 'Bin', shape: 'cylinder', size: [0.45, 0.7, 0.45], color: '#3d8f5f' },
  tv: { name: 'TV unit', shape: 'box', size: [1.6, 0.5, 0.4], color: '#2b2f36', against: 'wall' },
  column: { name: 'Pillar', shape: 'cylinder', size: [0.5, 3.0, 0.5], color: '#b9bec6' },
  box: { name: 'Box', shape: 'box', size: [0.5, 0.5, 0.5], color: '#d9a15c' },
  ball: { name: 'Ball', shape: 'sphere', size: [0.3, 0.3, 0.3], color: '#e5484d' },
  cone: { name: 'Traffic cone', shape: 'cone', size: [0.35, 0.6, 0.35], color: '#ff7a1a' },
  door: { name: 'Door frame', shape: 'box', size: [0.1, 2.1, 0.9], color: '#8b6b4a', against: 'wall' },
};

const TEMPLATES: { match: RegExp; title: string; size: [number, number]; lighting: SceneSpec['room']['lighting']; items: [string, number][] }[] = [
  { match: /warehouse|logistic|inventory|depot|godown/i, title: 'Warehouse aisle', size: [14, 10], lighting: 'warehouse', items: [['shelf', 6], ['pallet', 3], ['crate', 6], ['column', 2]] },
  { match: /kitchen|cook/i, title: 'Kitchen', size: [5, 4], lighting: 'neutral', items: [['counter', 1], ['fridge', 1], ['stove', 1], ['table', 1], ['chair', 2], ['bin', 1]] },
  { match: /hospital|ward|clinic/i, title: 'Hospital ward', size: [9, 7], lighting: 'hospital', items: [['bed_hospital', 4], ['cabinet', 4], ['chair', 2], ['bin', 1]] },
  { match: /office|cowork/i, title: 'Office', size: [10, 8], lighting: 'neutral', items: [['desk', 6], ['chair', 6], ['cabinet', 2], ['plant', 2]] },
  { match: /bed ?room/i, title: 'Bedroom', size: [4.5, 4], lighting: 'neutral', items: [['bed', 1], ['wardrobe', 1], ['desk', 1], ['chair', 1]] },
  { match: /corridor|hallway|apartment lobby/i, title: 'Corridor', size: [16, 3], lighting: 'neutral', items: [['plant', 3], ['box', 2], ['bin', 1]] },
  { match: /2 ?bhk|flat|apartment|home|house|living/i, title: 'Apartment living room', size: [7, 6], lighting: 'neutral', items: [['sofa', 1], ['tv', 1], ['table', 1], ['chair', 4], ['plant', 2], ['cabinet', 1]] },
  { match: /parking|outdoor|street|campus/i, title: 'Outdoor lot', size: [16, 12], lighting: 'none', items: [['cone', 8], ['column', 4], ['box', 3]] },
];

const WORDS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, a: 1, an: 1 };

function countOf(prompt: string, word: string): number | null {
  const re = new RegExp(`(\\d+|one|two|three|four|five|six|seven|eight|nine|ten)\\s+(?:\\w+\\s+)?${word}`, 'i');
  const m = prompt.match(re);
  if (!m) return null;
  const n = WORDS[m[1].toLowerCase()] ?? parseInt(m[1], 10);
  return Number.isFinite(n) ? Math.min(n, 20) : null;
}

const ALIASES: Record<string, string> = {
  tables: 'table', chairs: 'chair', shelves: 'shelf', racks: 'shelf', rack: 'shelf', pallets: 'pallet', crates: 'crate', boxes: 'box', parcels: 'box', parcel: 'box',
  beds: 'bed', plants: 'plant', bins: 'bin', cones: 'cone', pillars: 'column', columns: 'column', desks: 'desk', cabinets: 'cabinet', sofas: 'sofa', balls: 'ball',
};

export function robotFromPrompt(prompt: string, base?: Partial<RobotPatch>): RobotReply {
  const p = prompt.toLowerCase();
  const spec: RobotPatch = {
    name: 'Robot',
    drive: 'differential',
    baseShape: 'box',
    baseLength: 0.6,
    baseWidth: 0.45,
    baseHeight: 0.25,
    baseMass: 18,
    color: '#2f6fde',
    wheels: 2,
    wheelRadius: 0.09,
    maxSpeed: 1,
    lidar: true,
    lidarRays: 16,
    lidarRange: 4,
    camera: true,
    imu: true,
    arm: false,
    armLinks: 3,
    armLinkLength: 0.25,
    payloadKg: 1.5,
    ...base,
  };
  const notes: string[] = [];
  if (/vacuum|cleaning|cleaner|mop|round/.test(p)) Object.assign(spec, { name: 'Cleaning robot', baseShape: 'cylinder', baseLength: 0.34, baseWidth: 0.34, baseHeight: 0.09, baseMass: 3.5, wheelRadius: 0.035, maxSpeed: 0.4, color: '#e8ecef', camera: false, lidarRange: 6 }), notes.push('round cleaning base');
  if (/delivery|parcel|courier/.test(p)) Object.assign(spec, { name: 'Delivery robot', baseLength: 0.7, baseWidth: 0.5, baseHeight: 0.55, baseMass: 25, maxSpeed: 1.4 }), notes.push('delivery body');
  if (/warehouse|amr|tugger|forklift|cart/.test(p)) Object.assign(spec, { name: 'Warehouse AMR', baseLength: 1.0, baseWidth: 0.7, baseHeight: 0.3, baseMass: 60, wheels: 4, wheelRadius: 0.1, maxSpeed: 1.5, lidarRange: 10, lidarRays: 32 }), notes.push('AMR base');
  if (/hospital|nurse|medicine|pharmacy/.test(p)) Object.assign(spec, { name: 'Hospital runner', baseShape: 'cylinder', baseLength: 0.55, baseWidth: 0.55, baseHeight: 0.9, baseMass: 35, maxSpeed: 0.8, color: '#f2f5f7' }), notes.push('tall hospital body');
  if (/arm|manipulat|pick|grasp|gripper/.test(p)) {
    spec.arm = true;
    const links = countOf(p, '(?:links?|joints?|dof)');
    if (links) spec.armLinks = Math.min(6, Math.max(1, links));
    notes.push(`${spec.armLinks}-link arm`);
  }
  if (/static|fixed base|bench/.test(p)) spec.drive = 'static';
  if (/4 ?wheel|four wheel|four-wheel|skid/.test(p)) spec.wheels = 4;
  if (/no lidar|without lidar/.test(p)) spec.lidar = false;
  if (/no camera|without camera/.test(p)) spec.camera = false;
  const rays = p.match(/(\d+)\s*(?:ray|beam)/);
  if (rays) spec.lidarRays = Math.max(3, Math.min(64, +rays[1]));
  const speed = p.match(/(\d+(?:\.\d+)?)\s*m\/s/);
  if (speed) spec.maxSpeed = Math.min(3, +speed[1]);
  const payload = p.match(/(\d+(?:\.\d+)?)\s*kg\s*(?:payload|load)/);
  if (payload) spec.payloadKg = +payload[1];
  const colour = p.match(/\b(red|blue|green|yellow|orange|white|black|grey|gray|purple)\b/);
  if (colour) spec.color = ({ red: '#d93a3a', blue: '#2f6fde', green: '#2e9e5b', yellow: '#e8c33d', orange: '#ef7b2d', white: '#eef1f4', black: '#22262c', grey: '#8a94a3', gray: '#8a94a3', purple: '#7d4fc4' } as Record<string, string>)[colour[1]];
  return { summary: `Offline template: ${notes.join(', ') || 'standard differential-drive robot'}.`, spec };
}

export function sceneFromPrompt(prompt: string, seed = 1): SceneSpec {
  const rand = mulberry32(seed + prompt.length * 31);
  const t = TEMPLATES.find((x) => x.match.test(prompt)) ?? TEMPLATES[6];
  let [w, d] = t.size;
  const dims = prompt.match(/(\d+(?:\.\d+)?)\s*(?:m|metres|meters)?\s*(?:x|by|×)\s*(\d+(?:\.\d+)?)\s*(?:m|metres|meters)?/i);
  if (dims) {
    w = Math.min(40, Math.max(2, +dims[1]));
    d = Math.min(40, Math.max(2, +dims[2]));
  }
  const counts = new Map<string, number>(t.items);
  for (const [word] of Object.entries({ ...F, ...ALIASES })) {
    const key = ALIASES[word] ?? word;
    const c = countOf(prompt, word);
    if (c !== null) counts.set(key, c);
    else if (new RegExp(`\\b${word}\\b`, 'i').test(prompt) && !counts.has(key)) counts.set(key, 1);
  }
  const objects: SceneObjectSpec[] = [];
  const placed: { x: number; z: number; hw: number; hd: number }[] = [];
  let gap = 0.8;
  const free = (x: number, z: number, hw: number, hd: number) =>
    placed.every((q) => Math.abs(x - q.x) > hw + q.hw + gap || Math.abs(z - q.z) > hd + q.hd + gap) &&
    Math.abs(x) + hw < w / 2 - 0.1 && Math.abs(z) + hd < d / 2 - 0.1;
  const robotAt = { x: -w / 2 + 0.8, z: d / 2 - 0.8 };
  placed.push({ x: robotAt.x, z: robotAt.z, hw: 0.4, hd: 0.4 });
  for (const [key, n] of counts) {
    const f = F[key];
    if (!f) continue;
    for (let i = 0; i < n; i++) {
      let ok = false;
      for (let tries = 0; tries < 160 && !ok; tries++) {
        gap = tries < 100 ? 0.8 : 0.45; // squeeze in if the room is crowded, still leaving a robot path
        let x: number;
        let z: number;
        let rot = 0;
        let hw = f.size[0] / 2;
        let hd = f.size[2] / 2;
        if (f.against === 'wall') {
          const side = Math.floor(rand() * 4);
          if (side < 2) {
            x = (rand() - 0.5) * (w - f.size[0] - 0.4);
            z = (side === 0 ? -1 : 1) * (d / 2 - hd - 0.12);
            rot = side === 0 ? 0 : 180;
          } else {
            [hw, hd] = [hd, hw];
            z = (rand() - 0.5) * (d - f.size[0] - 0.4);
            x = (side === 2 ? -1 : 1) * (w / 2 - hw - 0.12);
            rot = side === 2 ? 90 : -90;
          }
        } else {
          x = (rand() - 0.5) * (w - f.size[0] - 0.6);
          z = (rand() - 0.5) * (d - f.size[2] - 0.6);
          rot = Math.round(rand() * 4) * 15 - 30;
          if (key === 'shelf') rot = 0;
        }
        if (free(x, z, hw, hd)) {
          placed.push({ x, z, hw, hd });
          objects.push({
            name: n > 1 ? `${f.name} ${i + 1}` : f.name,
            shape: f.shape,
            nvidiaAsset: '',
            size: [...f.size] as [number, number, number],
            color: f.color,
            x: +x.toFixed(2),
            z: +z.toFixed(2),
            elevation: 0,
            rotationY: rot,
            dynamic: key === 'box' || key === 'ball' || key === 'crate' && /fall|physics|push/i.test(prompt),
            role: key === 'ball' || key === 'box' ? 'none' : 'obstacle',
          });
          ok = true;
        }
      }
    }
  }
  if (/nvidia|isaac|klt|tote/i.test(prompt)) {
    objects.push({ name: 'Small KLT bin', shape: 'nvidia', nvidiaAsset: 'Small KLT bin', size: [0.3, 0.15, 0.2], color: '#3b6fb6', x: +(w / 4).toFixed(2), z: 0, elevation: 0, rotationY: 0, dynamic: false, role: 'obstacle' });
  }
  gap = 0.8;
  // A goal on free floor, far from the robot.
  let goal = { x: w / 2 - 0.8, z: -d / 2 + 0.8 };
  for (let i = 0; i < 100; i++) {
    const g = { x: (rand() - 0.2) * (w / 2 - 0.6), z: -(rand() * (d / 2 - 0.6)) };
    if (free(g.x, g.z, 0.3, 0.3) && Math.hypot(g.x - robotAt.x, g.z - robotAt.z) > Math.max(w, d) / 2) {
      goal = g;
      break;
    }
  }
  objects.push({ name: 'Goal', shape: 'cylinder', nvidiaAsset: '', size: [0.6, 0.02, 0.6], color: '#24a148', x: +goal.x.toFixed(2), z: +goal.z.toFixed(2), elevation: 0, rotationY: 0, dynamic: false, role: 'goal' });
  const wantsRobot = !/no robot|without (?:a )?robot/i.test(prompt);
  return {
    summary: `Offline template "${t.title}", ${w} x ${d} m, ${objects.length} objects.`,
    room: { width: w, depth: d, walls: !/no walls|open/i.test(prompt) && t.lighting !== 'none', wallHeight: 2.6, floorColor: t.lighting === 'none' ? '#8e959e' : '#c9ced6', backgroundColor: '#dfe5ec', lighting: t.lighting },
    objects,
    robot: { include: wantsRobot, x: +robotAt.x.toFixed(2), z: +robotAt.z.toFixed(2), rotationY: 0, spec: robotFromPrompt(prompt).spec },
  };
}
