// The scenario catalogue: worlds laid out to real dimensions for the jobs SAHAIYA simulates,
// furnished with NVIDIA SimReady assets. Parametric boxes stand in only where NVIDIA's shareable
// library has nothing suitable (beds, wardrobes, dining sets, washing machine).
// Plan coordinates: x east, y south, metres, origin at the north-west outer corner.

import type { Project } from '../types';
import { Plan, buildPlan } from './plan';

export interface ScenarioInfo {
  id: string;
  title: string;
  summary: string;
  robot: string;
  build: () => Plan;
}

const WOOD = '#c9a77c';
const WOOD_DARK = '#8a6a4f';
const TILE = '#dfe4e8';
const LINEN = '#eef0f3';

/** Parametric bed: frame, mattress and pillows. Head at the given side. */
function bed(p: Plan, name: string, x: number, y: number, w: number, len: number, head: 'W' | 'N' | 'E' | 'S') {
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

// ---------------------------------------------------------------------------------------------
// 1. Home cleaning: a 2BHK apartment (about 80 m2), the SAHAIYA house-cleaning job.

function homeCleaning(): Plan {
  const p = new Plan({
    id: 'home-cleaning-2bhk',
    title: '2BHK apartment deep clean',
    purpose: 'A cleaning robot leaves its dock in the utility room and cleans every room of a furnished two-bedroom flat.',
    w: 10, d: 8, floor: WOOD, minClearance: 0.05,
    robot: {
      name: 'Cleaning robot', base: { shape: 'cylinder', length: 0.34, width: 0.34, height: 0.09, mass: 3.5, color: '#e8ecef' },
      wheels: { count: 2, radius: 0.035, width: 0.025, color: '#1d232c' }, maxSpeed: 0.4, maxTurnRate: 2.0,
      sensors: { lidar: { enabled: true, rays: 24, range: 6, fovDeg: 360 }, camera: { enabled: false, fovDeg: 70, width: 640, height: 480 }, imu: true },
    },
    start: { x: 8.3, y: 6.6, rot: 0 },
    notes: [
      'Layout: 10 x 8 m two-bedroom flat (about 80 m2), typical of Indian 2BHK carpet areas: living and dining 4.1 x 4.2 m, master bedroom 3.4 x 4.1 m, second bedroom 3.4 x 2.7 m, two bathrooms 1.7 x 2.7 m, open kitchen 2.2 x 4.1 m, utility room with the robot dock.',
      'Doors are 0.9 m clear (bedrooms, utility, entrance) and 0.75 m (bathrooms); the inner corridor is 0.9 m clear.',
      'Furniture keeps at least 0.45 m between pieces wherever the cleaner must pass: robot diameter 0.34 m plus 0.05 m clearance each side.',
      'Sofa set, coffee table, TV, bedside tables, lamps, desk, office chair, kitchen units, fridge, dishwasher, toilets and basins are NVIDIA SimReady assets. Beds, wardrobe, TV unit, dining set and washing machine are parametric because the shareable SimReady library has none.',
    ],
  });
  p.zone('Master bedroom', 0, 0, 3.4, 4.2, WOOD).zone('Living and dining', 3.4, 0, 4.2, 4.2, '#d9c5a3')
    .zone('Kitchen', 7.6, 0, 2.4, 4.2, TILE).zone('Corridor', 0, 4.2, 10, 1, '#d9c5a3')
    .zone('Second bedroom', 0, 5.2, 3.6, 2.8, WOOD).zone('Bathroom 2', 3.6, 5.2, 1.8, 2.8, '#cfd8dc')
    .zone('Bathroom 1', 5.4, 5.2, 1.8, 2.8, '#cfd8dc').zone('Utility', 7.2, 5.2, 2.8, 2.8, '#d5d9dd');
  p.shell(0.2, { E: [[4.3, 5.1]] });
  p.wall(3.4, 0, 3.4, 4.2, { doors: [[3.05, 3.95]] });
  p.wall(7.6, 0, 7.6, 4.2, { doors: [[2.6, 3.8]] });
  p.wall(0, 4.2, 3.4, 4.2);
  p.wall(7.6, 4.2, 10, 4.2);
  p.wall(0, 5.2, 10, 5.2, { doors: [[2.4, 3.3], [4.1, 4.85], [5.9, 6.65], [8.0, 8.9]] });
  p.wall(3.6, 5.2, 3.6, 8);
  p.wall(5.4, 5.2, 5.4, 8);
  p.wall(7.2, 5.2, 7.2, 8);

  // Master bedroom (inner x 0.1-3.34, y 0.1-4.14)
  bed(p, 'Double bed', 1.1, 1.9, 1.6, 2.0, 'W');
  p.against('bedside-table', 'W', 0.1, 0.78).put('bedside-lamp', 0.33, 0.78, 90, { elev: 0.894, obstacle: false });
  p.against('bedside-table', 'W', 0.1, 3.02).put('bedside-lamp', 0.33, 3.02, 90, { elev: 0.894, obstacle: false });
  p.box('Wardrobe', 3.03, 1.2, 0.6, 1.8, 2.1, '#b08d67');
  p.against('humidifier', 'N', 0.1, 2.0);

  // Living and dining (inner x 3.46-7.54)
  p.box('TV unit', 3.68, 1.4, 0.42, 1.5, 0.5, WOOD_DARK);
  p.put('tv', 3.75, 1.4, 90, { elev: 0.5, obstacle: false });
  p.put('coffee-table', 4.75, 1.4, 90);
  p.put('armchair-b', 5.85, 1.4, -90, { name: 'Two-seat sofa' });
  p.put('vase', 4.75, 1.4, 0, { elev: 0.443, obstacle: false });
  p.box('Dining table', 6.2, 3.3, 1.2, 0.8, 0.75, WOOD_DARK);
  for (const [cx, cy] of [[5.9, 2.65], [6.5, 2.65], [5.9, 3.95], [6.5, 3.95]] as const) p.box('Dining chair', cx, cy, 0.42, 0.42, 0.9, '#a07a55');

  // Kitchen (inner x 7.66-9.9, y 0.1-4.14)
  p.against('kitchenette', 'E', 9.9, 1.12, { tag: 'sink' });
  p.against('fridge', 'E', 9.9, 2.62, { tag: 'fridge' });
  p.against('kitchen-island', 'W', 7.66, 0.82, { name: 'Kitchen counter' });
  p.against('dishwasher', 'W', 7.66, 1.78);
  p.put('kettle', 7.95, 0.45, -90, { elev: 0.9, obstacle: false }).put('toaster', 7.95, 1.05, 90, { elev: 0.9, obstacle: false });

  // Second bedroom (inner x 0.1-3.54, y 5.26-7.9)
  p.against('desk', 'N', 5.26, 1.05, { name: 'Study desk' });
  p.put('office-chair', 1.05, 6.45, 180, { name: 'Desk chair' });
  bed(p, 'Single bed', 1.1, 7.35, 1.0, 2.0, 'W');
  p.against('bedside-table', 'S', 7.9, 2.45);

  // Bathrooms
  p.against('toilet', 'S', 7.9, 4.0).against('washbasin', 'E', 5.34, 6.3, { elev: 0.42, obstacle: false });
  p.box('Shower tray', 4.89, 7.45, 0.9, 0.9, 0.04, '#b0bec5', { obstacle: false });
  p.against('toilet', 'S', 7.9, 6.8).against('washbasin', 'W', 5.46, 6.3, { elev: 0.42, obstacle: false });
  p.box('Shower tray', 5.91, 7.45, 0.9, 0.9, 0.04, '#b0bec5', { obstacle: false });

  // Utility: washing machine, cleaning supplies, robot dock
  p.box('Washing machine', 9.55, 7.55, 0.6, 0.6, 0.85, '#f1f3f5');
  p.box('Robot dock', 8.3, 7.82, 0.4, 0.14, 0.12, '#3b4652');

  p.task('Living room floor', 4.7, 3.2, [600, 900]).task('Kitchen floor', 8.85, 2.4, [600, 900])
    .task('Master bedroom floor', 2.4, 3.4, [450, 700]).task('Second bedroom floor', 2.8, 6.4, [300, 500])
    .task('Bathroom 2', 4.5, 6.3, [400, 600]).task('Bathroom 1', 6.4, 6.3, [400, 600]).task('Corridor', 2.0, 4.7, [120, 240]);
  return p;
}

// ---------------------------------------------------------------------------------------------
// 2. Kitchen: a compact galley for the home-cooking job, served by a mobile manipulator.

function kitchenCooking(): Plan {
  const p = new Plan({
    id: 'home-cooking-kitchen',
    title: 'Galley kitchen for a cooking robot',
    purpose: 'A mobile manipulator fetches from the fridge, preps at the counter, cooks at the hob, washes up at the sink and plates on the opposite run.',
    w: 4.2, d: 3.2, floor: TILE, minClearance: 0.05,
    robot: {
      name: 'Kitchen manipulator', base: { shape: 'box', length: 0.55, width: 0.45, height: 0.35, mass: 30, color: '#f2f4f7' },
      wheels: { count: 4, radius: 0.06, width: 0.04, color: '#1d232c' }, caster: false, maxSpeed: 0.5, maxTurnRate: 1.5,
      sensors: { lidar: { enabled: true, rays: 24, range: 5, fovDeg: 270 }, camera: { enabled: true, fovDeg: 80, width: 1280, height: 720 }, imu: true },
      arm: { enabled: true, links: 4, linkLength: 0.28, linkRadius: 0.035, payloadKg: 3, color: '#e8a33d' },
    },
    start: { x: 0.55, y: 1.55, rot: 90 },
    notes: [
      'Galley layout, 4.0 x 3.0 m inside: fridge and a 3 m prep counter on the north run; sink-and-hob module, dishwasher and serving counter on the south run.',
      'Work aisle between the runs is about 1.5 m, above the 1.07 m (42 in) NKBA minimum for one cook, so the 0.45 m-wide robot can turn in place.',
      'Work triangle (fridge, sink, hob) is measured from the placed units and shown in the checks; NKBA recommends each leg 1.2-2.7 m and a total of at most 7.9 m.',
      'All units and appliances are NVIDIA SimReady assets.',
    ],
  });
  p.zone('Kitchen', 0, 0, 4.2, 3.2, TILE);
  p.shell(0.2, { W: [[1.1, 2.0]] });
  // North run: fridge and a 3 m prep counter
  p.against('fridge', 'N', 0.1, 0.57, { tag: 'fridge' });
  p.against('kitchen-counter', 'N', 0.1, 2.55, { name: 'Prep counter', tag: 'prep' });
  p.put('kettle', 3.6, 0.4, 0, { elev: 0.93, obstacle: false }).put('toaster', 3.1, 0.4, 0, { elev: 0.93, obstacle: false });
  // South run: sink-and-hob module (sink at its west end), dishwasher, serving counter
  p.against('kitchenette', 'S', 3.1, 1.11, { name: 'Sink and hob module' });
  p.tagged.set('sink', { x: 0.5, y: 2.78 });
  p.tagged.set('hob', { x: 1.75, y: 2.78 });
  p.put('extractor', 1.75, 2.75, 180, { elev: 1.5, obstacle: false, name: 'Cooker hood' });
  p.against('dishwasher', 'S', 3.1, 2.37);
  p.against('kitchen-island', 'S', 3.1, 3.33, { name: 'Serving counter' });
  p.task('Fridge', 0.57, 1.3, [60, 120]).task('Prep counter', 2.55, 1.3, [600, 900])
    .task('Hob', 1.75, 1.95, [900, 1500]).task('Sink', 0.75, 1.95, [300, 600]).task('Serving counter', 3.33, 1.95, [120, 300]);
  return p;
}

// ---------------------------------------------------------------------------------------------
// 3. Corridor: a residential corridor for parcel hand-off at a flat door.

function corridorDelivery(): Plan {
  const p = new Plan({
    id: 'corridor-delivery',
    title: 'Apartment corridor parcel hand-off',
    purpose: 'A delivery robot leaves the lift lobby, passes everyday corridor clutter and hands a parcel over at door 12B.',
    w: 20, d: 4.4, floor: '#d6d2ca', minClearance: 0.15,
    robot: {
      name: 'Delivery robot', base: { shape: 'box', length: 0.6, width: 0.45, height: 0.55, mass: 25, color: '#2f6fde' },
      maxSpeed: 1.0,
      sensors: { lidar: { enabled: true, rays: 24, range: 8, fovDeg: 270 }, camera: { enabled: true, fovDeg: 90, width: 1280, height: 720 }, imu: true },
    },
    start: { x: 1.2, y: 2.2, rot: -90 },
    notes: [
      'Lift lobby 2.9 x 4.2 m at the west end, then an 18 m corridor 1.9 m clear with four flat doors on each side and door 12B at the far end.',
      'Clutter a real corridor has: a low shoe cabinet, a parked hand truck, a fire extinguisher stand and a potted plant. The narrowest gap left is about 1.4 m.',
      'The robot must keep 0.15 m from every obstacle, the World Pack evaluator setting for this job.',
      'Cabinet, hand truck and extinguisher stand are NVIDIA SimReady assets; doors and the plant are parametric.',
    ],
  });
  p.zone('Lift lobby', 0, 0, 3, 4.4, '#cfcac0').zone('Corridor', 3, 1.2, 17, 2, '#d6d2ca');
  p.shell(0.2);
  p.wall(3, 0, 3, 1.2).wall(3, 3.2, 3, 4.4);
  p.wall(3, 1.2, 20, 1.2).wall(3, 3.2, 20, 3.2);
  for (const [y, side] of [[1.27, 'N'], [3.13, 'S']] as const)
    for (const x of [5, 9, 13, 17]) p.box(`Flat door ${side === 'N' ? 'north' : 'south'} ${x}`, x, y, 0.95, 0.04, 2.1, WOOD_DARK, { obstacle: false });
  p.box('Lift door', 0.12, 1.4, 0.04, 1.1, 2.1, '#9aa4b2', { obstacle: false }).box('Lift door', 0.12, 3.0, 0.04, 1.1, 2.1, '#9aa4b2', { obstacle: false });
  p.box('Door 12B', 19.88, 2.2, 0.04, 0.95, 2.1, '#7a4e2d', { obstacle: false });
  p.against('file-cabinet-tall', 'N', 1.26, 6.2, { name: 'Shoe cabinet' });
  p.against('hand-truck', 'S', 3.14, 10.2, { name: 'Parked hand truck' });
  p.against('extinguisher-stand', 'N', 1.26, 11.6);
  p.box('Potted plant', 14.3, 2.88, 0.45, 0.45, 0.9, '#3f7d4e', { shape: 'cylinder' });
  p.task('Door 12B', 19.2, 2.2, [30, 90]).task('Lobby return', 1.4, 2.2, [10, 20]);
  return p;
}

// ---------------------------------------------------------------------------------------------
// 4. Warehouse: pick-and-pack hall with racking, staging, packing and an AMR charging bay.

function warehouse(): Plan {
  const p = new Plan({
    id: 'warehouse-picking',
    title: 'Warehouse pick and pack',
    purpose: 'An AMR picks from three racking aisles, brings totes to the packing line and returns to its charging bay, sharing the floor with a pallet stacker.',
    w: 26, d: 18, floor: '#b9bec4', wallHeight: 6, minClearance: 0.2,
    robot: {
      name: 'Warehouse AMR', base: { shape: 'box', length: 0.9, width: 0.6, height: 0.35, mass: 120, color: '#f2a516' },
      wheels: { count: 4, radius: 0.1, width: 0.06, color: '#1d232c' }, caster: false, maxSpeed: 1.5, maxTurnRate: 1.5,
      sensors: { lidar: { enabled: true, rays: 32, range: 12, fovDeg: 270 }, camera: { enabled: true, fovDeg: 90, width: 1280, height: 720 }, imu: true },
    },
    start: { x: 23.0, y: 12.6, rot: 90 },
    notes: [
      'Hall 26 x 18 m, 6 m walls. Racking: one single-sided row on the north wall and two back-to-back rows, five 2.45 m bays each, 3.7 m high, 1.3 m deep.',
      'Picking aisles are 3.0 m, a common width for reach trucks and wide enough for two AMRs to pass; the 3.5 m cross aisle east of the racking lets a counterbalance truck turn.',
      'Rack ends carry guard rails against vehicle strikes, and every row end has a fire extinguisher stand, keeping travel to an extinguisher well under the 23 m (75 ft) NFPA 10 limit for ordinary hazards.',
      'Charging bay is fenced, with a spill kit and first aid point beside it. Staging lanes sit in front of the dock doors, marked in yellow.',
      'Every object here is an NVIDIA SimReady asset except the dock doors.',
    ],
  });
  p.zone('Racking', 0, 0, 14, 13, '#b9bec4').zone('Staging and dock', 0, 13, 17, 5, '#c4c8cc')
    .zone('Packing', 17, 0, 9, 9.5, '#c7cbd0').zone('AMR charging', 17, 9.5, 9, 8.5, '#bfc6cc');
  p.shell(0.25);
  for (const x of [4, 9, 14]) p.box('Dock door', x, 17.86, 3.0, 0.06, 3.2, '#5b6672', { obstacle: false });
  const bays = [1.4, 3.85, 6.3, 8.75, 11.2].map((x) => x + 1.227);
  const rowFace = (y: number, facing: 'N' | 'S', tag: string) => bays.forEach((x, i) => p.put(i % 2 ? 'rack-loaded-b' : 'rack-loaded', x, y, facing === 'S' ? 0 : 180, { name: `Rack ${tag}${i + 1}` }));
  rowFace(0.125 + 0.66, 'S', 'A');
  rowFace(4.46 + 0.655, 'N', 'B');
  rowFace(5.77 + 0.655, 'S', 'C');
  rowFace(10.08 + 0.655, 'N', 'D');
  rowFace(11.39 + 0.655, 'S', 'E');
  const end = 1.4 + 5 * 2.45;
  for (const y of [5.77, 11.39]) p.put('rail-guard', end + 0.2, y, 90, { name: 'Rack end guard' });
  for (const y of [0.79, 5.77, 11.39]) p.put('extinguisher-stand', end + 0.75, y, 0);
  // aisle edge markings
  for (const y of [1.55, 4.36, 7.18, 9.98, 12.8]) p.line(1.4, y, end, y);
  p.line(end + 1.0, 0.4, end + 1.0, 12.8, '#2e9e5b', 0.12);
  // Staging lanes in front of the dock doors
  for (const x of [2.6, 4.0, 5.4, 7.6, 9.0, 10.4]) {
    p.put(x < 7 ? 'pallet-loaded' : 'pallet-loaded-b', x, 15.2, 0, { name: 'Staged pallet' });
  }
  p.put('pallet', 12.6, 15.2, 0).put('pallet', 12.6, 16.3, 0);
  for (const x of [1.8, 6.8, 11.8]) p.line(x, 14.0, x, 17.6);
  p.put('forklift', 15.6, 15.8, 180, { name: 'Pallet stacker' });
  p.put('pallet-jack', 1.2, 15.5, 90);
  // Packing line
  p.put('conveyor', 19.0, 3.0, 0).put('conveyor', 21.0, 3.0, 0).put('conveyor', 23.0, 3.0, 0);
  p.put('packing-table', 19.2, 5.6, 0).put('packing-table', 22.6, 5.6, 0);
  p.put('box', 19.0, 5.6, 0, { elev: 0.994, obstacle: false }).put('box', 22.4, 5.5, 0, { elev: 0.994, obstacle: false });
  p.put('luggage-cart', 25.0, 6.5, 0, { name: 'Tote trolley' });
  p.against('lockers', 'N', 0.125, 24.85).against('lockers', 'N', 0.125, 23.8);
  p.put('crate-blue', 17.9, 7.6, 0).put('crate-blue', 18.6, 7.6, 0);
  // AMR charging bay
  p.against('robot-charger', 'E', 25.875, 13.4);
  for (const y of [10.4, 11.63, 12.86, 14.09, 15.32]) p.put('fence', 21.9, y, 90, { name: 'Safety fence' });
  p.put('spill-kit', 21.2, 10.2, 0).put('first-aid-trolley', 20.4, 10.2, 0);
  p.task('Pick aisle 1, bay 2', bays[1], 3.0, [20, 40]).task('Pick aisle 2, bay 4', bays[3], 7.8, [20, 40])
    .task('Pick aisle 3, bay 1', bays[0], 13.5, [20, 40]).task('Packing line', 20.9, 7.4, [30, 60]).task('Charging bay', 23.0, 12.6, [10, 20]);
  return p;
}

// ---------------------------------------------------------------------------------------------
// 5. Hospital ward: a six-bed bay, nurse station and corridor for a medicine-delivery robot.

function hospitalWard(): Plan {
  const p = new Plan({
    id: 'hospital-ward',
    title: 'Hospital six-bed bay',
    purpose: 'A medicine runner collects from the nurse station drug cabinet and delivers to each of six beds, past screens, IV poles and visitors.',
    w: 17, d: 10.6, floor: '#dde3e7', minClearance: 0.15,
    robot: {
      name: 'Medicine runner', base: { shape: 'box', length: 0.6, width: 0.5, height: 1.1, mass: 45, color: '#f5f7fa' },
      maxSpeed: 0.8, maxTurnRate: 1.2,
      sensors: { lidar: { enabled: true, rays: 24, range: 8, fovDeg: 270 }, camera: { enabled: true, fovDeg: 90, width: 1280, height: 720 }, imu: true },
    },
    start: { x: 14.2, y: 9.1, rot: 0 },
    notes: [
      'Six-bed bay 11 x 7.6 m with beds on 3.6 m centres, the bed-space width in the UK Health Building Note HBN 04-01, heads to the walls and about 2.3 m between the bed ends.',
      'Each bed space has a bed head services unit, bedside locker, IV pole and visitor chair, with privacy screens between beds.',
      'The bay door is 1.4 m so a bed can be wheeled out, the nurse station door 1.6 m; the corridor is 2.8 m clear.',
      'Nurse station with desks, drug cabinets, medical and computer carts, cleaning and waste trolleys; the pharmacy point is the first drug cabinet.',
      'Beds, units, screens, chairs, carts and cabinets are NVIDIA SimReady assets.',
    ],
  });
  p.zone('Six-bed bay', 0, 0, 11, 7.6, '#dde3e7').zone('Nurse station', 11, 0, 6, 7.6, '#d2dade').zone('Corridor', 0, 7.6, 17, 3, '#cfd6db');
  p.shell(0.2);
  p.wall(0, 7.6, 17, 7.6, { doors: [[6.6, 8.0], [13.2, 14.8]] });
  p.wall(11, 0, 11, 7.6);
  const xs = [1.85, 5.45, 9.05];
  xs.forEach((x, i) => {
    // north row: head to the north wall
    p.against('hospital-bed', 'N', 0.1, x, { name: `Bed ${i + 1}`, gap: 0.3 });
    p.put('bed-head-unit', x, 0.42, 0, { obstacle: false, elev: 0.3, name: `Bed ${i + 1} head unit` });
    p.against('bedside-table', 'N', 0.1, x - 0.85, { name: `Bed ${i + 1} locker` });
    p.put('iv-pole', x + 0.95, 0.75, 0, { name: `Bed ${i + 1} IV pole` });
    p.put('visitor-chair', x + 0.95, 1.95, -90, { name: `Bed ${i + 1} visitor chair` });
    // south row: head to the bay's south wall
    p.against('hospital-bed', 'S', 7.54, x, { name: `Bed ${i + 4}`, gap: 0.3 });
    p.put('bed-head-unit', x, 7.12, 180, { obstacle: false, elev: 0.3, name: `Bed ${i + 4} head unit` });
    p.against('bedside-table', 'S', 7.54, x + 0.85, { name: `Bed ${i + 4} locker` });
    p.put('iv-pole', x + 0.95, 6.75, 0, { name: `Bed ${i + 4} IV pole` });
    p.put('visitor-chair', x + 0.95, 5.6, -90, { name: `Bed ${i + 4} visitor chair` });
  });
  for (const x of [3.65, 7.25]) p.put('privacy-screen', x, 1.6, 90, { name: 'Privacy screen' });
  p.put('privacy-screen', 3.65, 6.0, 90, { name: 'Privacy screen' });
  // Nurse station (inner x 11.06-16.9, y 0.1-7.54)
  p.against('drug-cabinet', 'N', 0.1, 12.0, { name: 'Drug cabinet (pharmacy point)' }).against('drug-cabinet', 'N', 0.1, 12.95).against('drug-cabinet', 'N', 0.1, 13.9);
  p.against('desk', 'E', 16.9, 2.6, { name: 'Nurse desk' }).against('desk', 'E', 16.9, 4.45, { name: 'Nurse desk' });
  p.put('office-chair', 15.6, 2.6, 90, { name: 'Nurse chair' }).put('office-chair', 15.6, 4.45, 90, { name: 'Nurse chair' });
  p.put('monitor', 16.6, 2.6, -90, { elev: 0.76, obstacle: false }).put('monitor', 16.6, 4.45, -90, { elev: 0.76, obstacle: false });
  p.put('medical-cart', 11.8, 4.3, 90).put('computer-cart', 11.7, 5.6, 90);
  p.against('washbasin', 'W', 11.06, 2.6, { elev: 0.42, obstacle: false });
  p.put('cleaning-trolley', 16.3, 6.8, 0).put('trash-trolley', 15.2, 6.9, 0);
  // Corridor (inner y 7.66-10.5)
  p.against('wheelchair', 'S', 10.5, 3.2, { name: 'Parked wheelchair' });
  p.against('catering-trolley', 'S', 10.5, 9.6, { name: 'Meal trolley' });
  p.against('first-aid-trolley', 'S', 10.5, 16.2, { name: 'Crash cart' });
  p.task('Drug cabinet', 12.0, 1.4, [60, 120]);
  xs.forEach((x, i) => p.task(`Bed ${i + 1}`, x, 3.25, [30, 60]));
  xs.forEach((x, i) => p.task(`Bed ${i + 4}`, x, 4.35, [30, 60]));
  return p;
}

// ---------------------------------------------------------------------------------------------
// 6. Office: open-plan floor with reception, desk pods, print point, meeting room and lounge.

function officeFloor(): Plan {
  const p = new Plan({
    id: 'office-delivery',
    title: 'Open-plan office mail run',
    purpose: 'A delivery robot takes mail from reception to desks, the print point and the meeting room on an open-plan office floor.',
    w: 16, d: 12, floor: '#c6c9cc', minClearance: 0.1,
    robot: { name: 'Office delivery robot', maxSpeed: 1.0, sensors: { lidar: { enabled: true, rays: 24, range: 8, fovDeg: 270 }, camera: { enabled: true, fovDeg: 90, width: 1280, height: 720 }, imu: true } },
    start: { x: 1.4, y: 10.9, rot: 180 },
    notes: [
      'Floor 16 x 12 m: reception at the entrance, four pods of four 1.8 x 0.8 m desks, a print point, a glazed meeting room for six and a lounge.',
      'Main circulation routes are at least 1.5 m wide and the gaps between pods at least 1.2 m, enough for a wheelchair user or the robot to pass a seated person. The meeting room door is 1.2 m.',
      'Desks, chairs, monitors, printer, cabinets, water cooler and lounge furniture are NVIDIA SimReady assets; the reception counter, meeting table and glazing are parametric.',
    ],
  });
  p.zone('Open office', 0, 0, 11, 12, '#c6c9cc').zone('Meeting room', 11, 0, 5, 4.6, '#b8c4cc').zone('Lounge and print', 11, 4.6, 5, 7.4, '#cfc8bd');
  p.shell(0.2, { S: [[0.8, 2.0]] });
  p.wall(11, 0, 11, 4.6, { doors: [[3.2, 4.4]], color: '#cfe3ef', t: 0.06 });
  p.wall(11, 4.6, 16, 4.6, { color: '#cfe3ef', t: 0.06 });
  // Reception
  p.box('Reception counter', 3.2, 10.0, 2.2, 0.7, 1.05, '#7d8a99');
  p.put('office-chair', 3.2, 10.8, 180, { name: 'Reception chair' });
  // Desk pods: two desks back to back, two pairs side by side
  const pods = [[2.6, 2.4], [8.0, 2.4], [2.6, 6.8], [8.0, 6.8]];
  pods.forEach(([cx, cy], k) => {
    for (const dx of [-0.92, 0.92])
      for (const side of [-1, 1]) {
        const y = cy + side * 0.41;
        p.put('desk', cx + dx, y, 0, { name: `Desk ${String.fromCharCode(65 + k)}` });
        p.put('monitor', cx + dx, cy + side * 0.2, side < 0 ? 180 : 0, { elev: 0.76, obstacle: false });
        p.put('office-chair-black', cx + dx, cy + side * 1.15, side < 0 ? 0 : 180, { name: 'Desk chair' });
      }
  });
  // Meeting room (inner x 11.03-15.9, y 0.1-4.57)
  p.box('Meeting table', 13.5, 2.2, 2.4, 1.1, 0.74, WOOD_DARK);
  for (const [cx, cy, r] of [[12.8, 1.25, 0], [13.5, 1.25, 0], [14.2, 1.25, 0], [12.8, 3.15, 180], [13.5, 3.15, 180], [14.2, 3.15, 180]] as const) p.put('office-chair-black', cx, cy, r, { name: 'Meeting chair' });
  p.put('tv', 15.85, 2.2, -90, { elev: 0.9, obstacle: false });
  // Print point and storage
  p.against('file-cabinet-tall', 'E', 15.9, 5.4, { name: 'Print cabinet' }).put('printer', 15.69, 5.4, -90, { elev: 0.877, obstacle: false });
  p.against('file-cabinet', 'E', 15.9, 6.3).against('file-cabinet', 'E', 15.9, 7.2);
  p.against('water-cooler', 'N', 4.63, 12.2);
  // Lounge
  p.against('sofa-c', 'S', 11.9, 13.5, { name: 'Lounge sofa' });
  p.put('coffee-table', 13.5, 10.3, 0).put('armchair-grey', 11.9, 10.3, 90).put('armchair-grey', 15.1, 10.3, -90);
  p.against('file-cabinet', 'N', 0.1, 1.0).against('file-cabinet', 'N', 0.1, 9.9);
  p.task('Reception', 3.2, 9.2, [20, 40]).task('Desk A', 2.6, 4.6, [15, 30]).task('Desk D', 8.0, 8.9, [15, 30])
    .task('Print point', 14.9, 5.4, [20, 40]).task('Meeting room', 13.5, 4.0, [20, 40]);
  return p;
}

export const SCENARIOS: ScenarioInfo[] = [
  { id: 'home-cleaning-2bhk', title: 'Home cleaning, 2BHK flat', summary: 'Seven rooms, real furniture, a dock-to-dock cleaning run.', robot: 'Round cleaning robot', build: homeCleaning },
  { id: 'home-cooking-kitchen', title: 'Galley kitchen', summary: 'Fridge, prep, hob and sink for a cooking manipulator.', robot: 'Mobile manipulator', build: kitchenCooking },
  { id: 'corridor-delivery', title: 'Corridor delivery', summary: 'Lift lobby to door 12B past corridor clutter.', robot: 'Delivery robot', build: corridorDelivery },
  { id: 'warehouse-picking', title: 'Warehouse pick and pack', summary: 'Racking aisles, staging, packing line, AMR charging bay.', robot: 'Warehouse AMR', build: warehouse },
  { id: 'hospital-ward', title: 'Hospital six-bed bay', summary: 'Beds on 3.6 m centres, nurse station, medicine runs.', robot: 'Medicine runner', build: hospitalWard },
  { id: 'office-delivery', title: 'Open-plan office', summary: 'Reception, desk pods, print point and meeting room.', robot: 'Delivery robot', build: officeFloor },
];

export function buildScenario(id: string): Project {
  const s = SCENARIOS.find((x) => x.id === id);
  if (!s) throw new Error(`Unknown scenario ${id}`);
  return buildPlan(s.build());
}
