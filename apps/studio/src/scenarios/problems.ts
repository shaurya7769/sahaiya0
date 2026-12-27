// Problems: real incidents that happen in each kind of place, added to a catalogue world as a
// task the robot has to solve. A problem is placed near the part of the world it belongs to,
// at the first spot (in a fixed, seeded order) where every design check still passes, so the
// world stays solvable and the robot can still reach every task and object.

import { checkScenario } from './checks';
import { Plan, buildPlan } from './plan';

export type ProblemKind = 'spill' | 'blocked' | 'dropped' | 'hazard';

export interface ProblemDef {
  id: string;
  kind: ProblemKind;
  /** Short name shown in the picker. */
  label: string;
  /** What happened and what the robot must do. */
  about: string;
  /** Task label the problem happens near (it is placed around that task point). */
  near: string;
  /** NVIDIA asset id for blocked / dropped / hazard problems. */
  item?: string;
  /** Spill colour. */
  color?: string;
}

const P = (id: string, kind: ProblemKind, label: string, near: string, about: string, item?: string, color?: string): ProblemDef => ({ id, kind, label, near, about, item, color });

const WATER = '#7fb7e6';
const TEA = '#b07a3e';
const OIL = '#3b3a36';

/** Problems for each world, by world id. */
export const PROBLEMS: Record<string, ProblemDef[]> = {
  'studio-flat': [
    P('spill', 'spill', 'Spilled water by the sofa', 'Sofa area', 'A glass of water was knocked over near the sofa. Clean the wet patch before it spreads.', undefined, WATER),
    P('heater', 'hazard', 'Heater left in the walkway', 'Room floor', 'A portable heater was left in the middle of the room. Route round it and flag it.', 'heater'),
    P('mug', 'dropped', 'Mug dropped on the floor', 'Kitchenette', 'A mug fell off the counter. Pick it up or route round it.', 'mug'),
  ],
  'home-cleaning-2bhk': [
    P('spill', 'spill', 'Juice spilled in the kitchen', 'Kitchen floor', 'A sticky juice spill in front of the counter. Clean it before the rest of the run.', undefined, '#e0a030'),
    P('laundry', 'blocked', 'Laundry basket in the corridor', 'Corridor', 'A laundry basket was left in the corridor, so the usual route is blocked.', 'storage-box'),
    P('chair', 'blocked', 'Chair pulled out in the living room', 'Living room floor', 'A chair left in the middle of the living room. Clean round it.', 'office-chair'),
  ],
  'corridor-delivery': [
    P('trolley', 'blocked', 'Housekeeping trolley in the corridor', 'Door 12B', 'A housekeeping trolley is parked in the corridor near the door. Find a way past.', 'cleaning-trolley'),
    P('parcel', 'dropped', 'Parcel left outside a door', 'Lobby return', 'A parcel was left on the corridor floor. Collect it on the way back.', 'parcel'),
  ],
  'home-cooking-kitchen': [
    P('spill', 'spill', 'Oil spilled by the hob', 'Hob', 'Cooking oil spilled on the floor in front of the hob: slippery for people and wheels. Clean it first.', undefined, OIL),
    P('pan', 'dropped', 'Pan dropped on the floor', 'Sink', 'A pan fell off the counter. Pick it up and put it back in the sink.', 'pan'),
  ],
  'kitchen-l': [
    P('spill', 'spill', 'Milk spilled at the fridge', 'Fridge', 'Milk spilled in front of the fridge. Clean before fetching ingredients.', undefined, '#f4f1e8'),
    P('bowl', 'dropped', 'Bowl dropped by the table', 'Table', 'A bowl fell from the breakfast table. Pick it up.', 'bowl'),
  ],
  'kitchen-island': [
    P('spill', 'spill', 'Coffee spilled at the station', 'Coffee station', 'Coffee spilled in front of the coffee station. Clean it, then make the next cup.', undefined, TEA),
    P('chair', 'blocked', 'Stool left out by the island', 'Island', 'A stool was left out beside the island, narrowing the walkway.', 'stool'),
  ],
  'washroom-indian': [
    P('spill', 'spill', 'Soap water pooled by the basin', 'Under the basin', 'Soapy water has pooled under the basin. Clean and dry the floor.', undefined, WATER),
    P('bucket', 'blocked', 'Bucket left by the WC', 'Around the WC', 'A bucket was left next to the WC. Clean round it.', 'bin-office'),
  ],
  'washroom-accessible': [
    P('spill', 'spill', 'Water on the floor at the basin', 'Basin', 'Water dripped from the basin onto the floor: a slip risk for wheelchair users. Clean it.', undefined, WATER),
    P('paper', 'dropped', 'Paper roll on the floor', 'Turning space', 'A spare paper roll is lying in the turning space, which must stay clear.', 'cup-paper'),
  ],
  'street-crossing': [
    P('works', 'blocked', 'Road works barrier on the footpath', 'Bus stop', 'A road works barrier has been set up on the footpath near the bus stop. Detour safely.', 'barricade'),
    P('fence', 'blocked', 'Temporary fence at the crossing', 'Crossing (north end)', 'A temporary fence panel stands beside the crossing approach. Find the clear path to the dropped kerb.', 'metal-fence'),
    P('bin', 'blocked', 'Wheelie bin left on the footpath', 'Door 7', 'A wheelie bin was left out on collection day, blocking part of the footpath.', 'bin-wheeled'),
  ],
  'footpath-delivery': [
    P('bin', 'blocked', 'Bins out on collection day', 'Gate 14 (collect return)', 'Wheelie bins put out for collection narrow the footpath near gate 14.', 'bin-wheeled'),
    P('barrier', 'blocked', 'Barrier at a driveway', 'Gate 16', 'A barrier closes part of the footpath beside a driveway under repair.', 'road-barrier'),
    P('parcel', 'dropped', 'Parcel dropped on the footpath', 'Gate 12', 'A parcel fell from another courier. Pick it up and report it.', 'parcel'),
  ],
  'car-park': [
    P('trolley', 'blocked', 'Abandoned trolley in an aisle', 'Pickup bay 14', 'A shopping trolley was abandoned in the aisle near bay 14. Route round it and return it.', 'luggage-cart'),
    P('spill', 'spill', 'Oil leak in the aisle', 'Pickup bay 3', 'A car leaked oil in the aisle by bay 3: slippery. Avoid it and flag it.', undefined, OIL),
  ],
  'campus-classroom': [
    P('spill', 'spill', 'Water bottle spilled in an aisle', 'Aisle 1', 'A student spilled a water bottle in aisle 1. Clean it before the next class.', undefined, WATER),
    P('bag', 'dropped', 'Notebook left on the floor', 'Back of class', 'A notebook was left behind at the back. Pick it up for lost property.', 'notebook'),
  ],
  'campus-computer-lab': [
    P('chair', 'blocked', 'Chair left in the walkway', 'Island far side', 'An office chair was left in the walkway behind the island.', 'office-chair-black'),
    P('paper', 'dropped', 'Printouts dropped on the floor', 'Printer', 'A stack of printouts fell by the printer. Collect them.', 'paper-stack'),
  ],
  'campus-library': [
    P('book', 'dropped', 'Book dropped in an aisle', 'Aisle A', 'A book was dropped in aisle A. Pick it up and shelve it.', 'book'),
    P('ladder', 'blocked', 'Rolling ladder left in an aisle', 'Aisle B', 'A rolling ladder was left in aisle B, so the robot must reach the shelves from the other end.', 'rolling-ladder'),
    P('spill', 'spill', 'Coffee spilled at the reading tables', 'Reading tables', 'Someone spilled coffee near the reading tables. Clean it before books get damaged.', undefined, TEA),
  ],
  'campus-canteen': [
    P('spill', 'spill', 'Tea spilled between the tables', 'Table lane west', 'A cup of tea was spilled in the west lane at lunch rush. Clean it first.', undefined, TEA),
    P('plate', 'dropped', 'Plate dropped by the vending area', 'Vending area', 'A plate was dropped near the vending machines. Pick it up and take it to dish return.', 'plate'),
    P('trolley', 'blocked', 'Catering trolley parked in a lane', 'Table lane east', 'The catering trolley was parked in the east lane, blocking it.', 'catering-trolley'),
  ],
  'campus-restroom': [
    P('spill', 'spill', 'Flooded floor by the basins', 'Wash area', 'A blocked basin overflowed onto the floor. Dry it and flag the basin.', undefined, WATER),
    P('sign', 'hazard', 'Wet-floor barrier left out', 'Urinal row', 'A wet-floor barrier was left by the urinals after mopping. Route round it.', 'barricade'),
  ],
  'hospital-ward': [
    P('wheelchair', 'blocked', 'Wheelchair parked in the bay', 'Bed 2', 'A wheelchair was left in the bay walkway near bed 2. Deliver round it.', 'wheelchair'),
    P('chair', 'blocked', 'Recliner chair pulled out', 'Bed 5', 'A patient recliner was pulled out beside bed 5, narrowing the route.', 'patient-chair'),
    P('spill', 'spill', 'Water spilled at a bedside', 'Bed 3', 'A water jug was knocked over by bed 3. Flag it and route round it.', undefined, WATER),
  ],
  'operating-theatre': [
    P('cart', 'blocked', 'Supply cart left out', 'Back table', 'A supply cart was left near the back table. Reach the trolley another way.', 'mobile-cart'),
    P('spill', 'spill', 'Fluid on the floor by the waste trolley', 'Waste trolley', 'Irrigation fluid spilled by the waste trolley. Avoid it and flag it for cleaning.', undefined, WATER),
  ],
  'office-delivery': [
    P('spill', 'spill', 'Coffee spilled by the print point', 'Print point', 'Coffee spilled on the floor at the print point. Route round it and report it.', undefined, TEA),
    P('box', 'blocked', 'Boxes left in a walkway', 'Desk D', 'A delivery of boxes was left in the walkway near desk D.', 'storage-box'),
    P('heater', 'hazard', 'Heater left under a desk', 'Desk A', 'A portable heater was left on near desk A. Flag it to facilities.', 'heater'),
  ],
  'convenience-store': [
    P('spill', 'spill', 'Broken bottle spill in an aisle', 'Middle aisle', 'A bottle broke in the middle aisle. Cordon it, clean it, then restock.', undefined, '#c9b458'),
    P('tote', 'blocked', 'Restock tote left in an aisle', 'Wall shelf aisle', 'A tote of stock was left in the wall-shelf aisle.', 'tote-yellow'),
    P('box', 'dropped', 'Product box fallen from a shelf', 'Chillers', 'A product box fell off a shelf near the chillers. Pick it up and re-shelve it.', 'box'),
  ],
  'warehouse-picking': [
    P('jack', 'blocked', 'Pallet jack left in an aisle', 'Pick aisle 2, bay 4', 'A pallet jack was abandoned in aisle 2. Reach bay 4 from the other end.', 'pallet-jack'),
    P('spill', 'spill', 'Hydraulic oil leak', 'Packing line', 'A forklift leaked hydraulic oil near the packing line. Avoid it and call the spill kit.', undefined, OIL),
    P('crate', 'dropped', 'Crate fallen from a rack', 'Pick aisle 3, bay 1', 'A crate fell from the rack in aisle 3. Report it and route round it.', 'crate-blue'),
  ],
  'assembly-cell': [
    P('cart', 'blocked', 'Tier cart left in the aisle', 'Supermarket', 'A tier cart was left in the aisle by the supermarket.', 'tier-cart'),
    P('spill', 'spill', 'Coolant spill by station 4', 'Station 4', 'Coolant leaked onto the floor in front of station 4. Avoid it and call maintenance.', undefined, '#5fb3a1'),
    P('tote', 'dropped', 'Tote dropped at receiving', 'Receiving', 'A tote fell off the receiving pallet. Pick it up and deliver it.', 'tote-yellow'),
  ],
  'maintenance-workshop': [
    P('spill', 'spill', 'Oil spill by the lift table', 'Lift table', 'Hydraulic oil leaked by the lift table. Fetch the spill kit and clean it.', undefined, OIL),
    P('hose', 'blocked', 'Hand truck left out', 'Workbench 1', 'A hand truck was left in front of the benches.', 'hand-truck'),
    P('box', 'dropped', 'Parts box dropped', 'Utility cart', 'A box of parts fell off the utility cart. Pick it up.', 'box'),
  ],
};

export interface PlacedProblem {
  def: ProblemDef;
  x: number;
  y: number;
  rot: number;
  /** Where the robot deals with it (next to an item, on a spill). */
  tx: number;
  ty: number;
}

const CONE = '#f26b1d';

/** Draw a placed problem onto a plan and add its task. */
export function drawProblem(p: Plan, pp: PlacedProblem): void {
  const { def, x, y, rot } = pp;
  if (def.kind === 'spill') {
    p.box(def.label, x, y, 1.0, 0.7, 0.012, def.color ?? WATER, { obstacle: false, rot });
    const dx = Math.cos((rot * Math.PI) / 180) * 0.72;
    const dy = -Math.sin((rot * Math.PI) / 180) * 0.72;
    p.box('Wet floor cone', x + dx, y + dy, 0.26, 0.26, 0.6, CONE, { shape: 'cylinder' });
    p.box('Wet floor cone', x - dx, y - dy, 0.26, 0.26, 0.6, CONE, { shape: 'cylinder' });
    p.task(`Problem: ${def.label}`, pp.tx, pp.ty, [60, 180]);
  } else {
    p.put(def.item!, x, y, rot, { name: def.label });
    p.task(`Problem: ${def.label}`, pp.tx, pp.ty, def.kind === 'dropped' ? [20, 60] : [10, 30]);
  }
}

/**
 * Find where a problem goes in a world: rings round its task point (or, for a blockage, along
 * the way from the dock to it), the first spot where every check still passes.
 */
export function placeProblem(make: () => Plan, def: ProblemDef): PlacedProblem | null {
  const base = make();
  const t = base.tasks.find((k) => k.label === def.near) ?? base.tasks[0];
  if (!t) return null;
  const s = base.o.start;
  const cands: { x: number; y: number; rot: number }[] = [];
  if (def.kind === 'blocked') {
    // On the way in: points from 85% to 45% of the way from the dock, then rings round the task.
    for (const f of [0.85, 0.75, 0.65, 0.55, 0.45]) {
      const x = s.x + (t.x - s.x) * f;
      const y = s.y + (t.y - s.y) * f;
      for (const off of [0, 0.4, -0.4, 0.8, -0.8]) {
        const len = Math.hypot(t.x - s.x, t.y - s.y) || 1;
        cands.push({ x: x - ((t.y - s.y) / len) * off, y: y + ((t.x - s.x) / len) * off, rot: (Math.atan2(t.x - s.x, t.y - s.y) * 180) / Math.PI });
      }
    }
  }
  for (const r of [0.0, 0.6, 0.9, 1.2, 1.6, 2.0, 2.5]) {
    const n = r === 0 ? 1 : 12;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * 2 * Math.PI;
      cands.push({ x: t.x + r * Math.cos(a), y: t.y + r * Math.sin(a), rot: def.kind === 'spill' ? (k % 2) * 90 : 0 });
    }
  }
  if (def.kind === 'spill' || def.kind === 'dropped' || def.kind === 'hazard') cands.splice(0, 1); // never exactly on the task point
  for (const c of cands) {
    if (c.x < 0.4 || c.y < 0.4 || c.x > base.o.w - 0.4 || c.y > base.o.d - 0.4) continue;
    if (Math.hypot(c.x - s.x, c.y - s.y) < 1.0) continue;
    // The robot works on a spill from its middle; an item is dealt with from beside it, on the dock side.
    let tx = c.x;
    let ty = c.y;
    if (def.kind !== 'spill') {
      const d = base.dims(def.item!, c.rot);
      const reach = Math.hypot(d.w, d.d) / 2 + 0.55;
      const len = Math.hypot(s.x - c.x, s.y - c.y) || 1;
      tx = c.x + ((s.x - c.x) / len) * reach;
      ty = c.y + ((s.y - c.y) / len) * reach;
    }
    const pp = { def, ...c, tx, ty };
    const plan = make();
    drawProblem(plan, pp);
    if (checkScenario(buildPlan(plan)).every((k) => k.ok)) return pp;
  }
  return null;
}
