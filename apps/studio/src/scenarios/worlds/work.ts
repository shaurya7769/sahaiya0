// Workplace subclasses: the operating theatre (Healthcare), the convenience store (Commercial),
// the assembly cell and the maintenance workshop (Industrial).
// Plan coordinates: x east, y south, metres, origin at the north-west outer corner.

import { Plan } from '../plan';
import { AMR, CONCRETE, DELIVERY, MANIPULATOR, TILE, VINYL, WOOD_DARK } from './common';

const YELLOW = '#f2c230';
const GREEN = '#3f9c5a';
const THEATRE_FLOOR = '#b9d3cf';

// Healthcare / Operating theatre ---------------------------------------------------------------

export function operatingTheatre(): Plan {
  const p = new Plan({
    id: 'operating-theatre', title: 'Operating theatre logistics',
    purpose: 'A logistics robot brings sterile supplies from the scrub bay to the instrument trolleys and the anaesthetist, and takes used items to the waste trolley, without entering the sterile field around the table.',
    w: 10.2, d: 7.6, floor: THEATRE_FLOOR, minClearance: 0.1, robot: { ...DELIVERY, name: 'Theatre logistics robot' },
    start: { x: 8.9, y: 6.6, rot: 0 },
    notes: [
      'General operating theatre of 55 m2 (7.4 x 7.4 m inside), the size in the UK Health Building Note HBN 26 for a general theatre, with a scrub bay beside it and a 1.6 m double door between them.',
      'The operating table is centred under the light, with at least 1.8 m clear on each long side and 1.5 m at the foot for staff and equipment (HBN 26 layout guidance); the anaesthesia machine sits at the head.',
      'The robot\'s task points stay outside a 0.5 m margin round the table, the sterile field, and its route never crosses the head end.',
      'Table, anaesthesia machine, scrub sink, instrument and supply trolleys, surgeon stools, drug cabinet, waste trolley and sterile supply box are NVIDIA SimReady assets; the surgical light is parametric.',
    ],
  });
  p.zone('Theatre', 0, 0, 7.6, 7.6, THEATRE_FLOOR).zone('Scrub bay', 7.6, 0, 2.6, 7.6, TILE);
  p.zone('Sterile field', 2.2, 2.9, 3.2, 1.8, '#9fc3bd', false);
  p.shell(0.2, { S: [[8.2, 9.8]] });
  p.wall(7.6, 0, 7.6, 7.6, { doors: [[2.9, 4.5]] });
  p.put('surgical-table', 3.8, 3.8, 0, { name: 'Operating table' });
  p.box('Surgical light', 3.8, 3.8, 0.8, 0.8, 0.15, '#e9eef2', { elev: 2.1, obstacle: false, shape: 'cylinder' });
  p.against('anesthesia', 'W', 0.1, 3.8, { name: 'Anaesthesia machine' });
  p.put('instrument-trolley', 3.4, 1.7, 0, { name: 'Instrument trolley' }).put('instrument-trolley', 4.6, 6.0, 180, { name: 'Back table trolley' });
  p.put('surgeon-chair', 6.1, 2.5, 0, { name: 'Surgeon stool' }).put('surgeon-chair', 6.1, 5.2, 0, { name: 'Surgeon stool' });
  p.against('drug-cabinet', 'N', 0.1, 1.6, { name: 'Drug cabinet' });
  p.against('mobile-cart', 'N', 0.1, 6.4, { name: 'Supply cart' });
  p.against('medical-cart', 'S', 7.5, 1.6, { name: 'Anaesthesia cart' });
  p.against('trash-trolley', 'S', 7.5, 6.5, { name: 'Waste trolley' });
  // Scrub bay
  p.against('scrub-sink', 'N', 0.1, 8.9, { name: 'Scrub sink' });
  p.put('storage-box', 9.6, 4.4, 0, { name: 'Sterile supply box' });
  p.put('bin-office', 9.9, 2.4, 0, { name: 'Gown bin' });
  p.task('Scrub bay', 8.9, 2.0, [30, 60]).task('Instrument trolley', 3.4, 2.4, [30, 60])
    .task('Back table', 4.6, 5.3, [30, 60]).task('Waste trolley', 6.5, 6.2, [20, 40]).task('Anaesthesia cart', 1.6, 6.2, [20, 40]);
  return p;
}

// Commercial / Convenience store -----------------------------------------------------------------

export function convenienceStore(): Plan {
  const p = new Plan({
    id: 'convenience-store', title: 'Convenience store restocking',
    purpose: 'A mobile manipulator takes stock from the delivery drop by the back door, restocks the wall shelf, two gondola runs and the chillers, and keeps clear of the checkout queue.',
    w: 12.2, d: 9.2, floor: VINYL, minClearance: 0.08, robot: { ...MANIPULATOR, name: 'Restocking robot' },
    start: { x: 11.55, y: 8.6, rot: 0 },
    notes: [
      'A 110 m2 neighbourhood store (12 x 9 m inside), the size of a typical Indian modern-trade or kirana-format convenience store.',
      'Aisles are 1.2 m between the 2.4 m high shelving, above the 0.91 m accessible route (ADA 2010) and the 1.07 m usual in retail planning; the main front aisle is 3.4 m for the checkout queue.',
      'Two back-to-back gondola runs of six 0.92 m bays, a wall run on the north wall and three upright chillers on the east wall.',
      'Shelving, chillers, pallet, storage boxes, totes, PC and bins are NVIDIA SimReady assets; the checkout counter is parametric.',
    ],
  });
  p.zone('Sales floor', 0, 0, 12.2, 9.2, VINYL).zone('Queue', 2.6, 6.8, 3.6, 1.2, YELLOW, false);
  p.shell(0.2, { S: [[0.8, 2.4]], E: [[7.2, 8.2]] });
  for (let k = 0; k < 8; k++) p.against('shelf-heavy', 'N', 0.1, 1.5 + k * 0.92, { name: 'Wall shelf' });
  for (const yc of [2.6, 5.0]) {
    for (let k = 0; k < 6; k++) {
      const x = 3.46 + k * 0.92;
      p.put('shelf-heavy', x, yc - 0.31, 180, { name: 'Gondola' }).put('shelf-heavy', x, yc + 0.31, 0, { name: 'Gondola' });
    }
  }
  for (const y of [1.6, 2.5, 3.4]) p.against('fridge', 'E', 12.1, y, { name: 'Upright chiller' });
  // Checkout near the entrance
  p.box('Checkout counter', 4.4, 7.4, 2.0, 0.7, 1.0, WOOD_DARK, { tag: 'checkout' });
  p.put('desktop-pc', 4.9, 7.4, 0, { elev: 1.0, obstacle: false, name: 'Till' });
  p.put('bin-office', 6.0, 8.8, 0, { name: 'Litter bin' });
  // Delivery drop by the back door
  p.put('pallet', 10.4, 7.6, 0, { name: 'Delivery pallet' });
  p.onTop('storage-box', 10.4, 7.6, 0.21, 90);
  p.put('tote-yellow', 8.8, 8.6, 0, { name: 'Restock tote' });
  p.task('Delivery drop', 9.2, 7.6, [60, 120]).task('Wall shelf aisle', 5.5, 1.4, [180, 300])
    .task('Middle aisle', 5.5, 3.8, [180, 300]).task('Chillers', 10.4, 2.5, [120, 240]);
  return p;
}

// Industrial / Assembly work cell --------------------------------------------------------------

export function assemblyCell(): Plan {
  const p = new Plan({
    id: 'assembly-cell', title: 'Assembly line-side delivery',
    purpose: 'An AMR carries totes from receiving to four assembly stations and the parts supermarket, feeds the conveyor and returns empties, staying in the marked vehicle aisle and out of the guarded robot cell.',
    w: 16.2, d: 12.2, floor: CONCRETE, minClearance: 0.1, robot: { ...AMR, name: 'Line-side AMR' },
    start: { x: 15.0, y: 11.2, rot: 0 },
    notes: [
      'A 190 m2 bay with a four-station manual assembly line on the north wall, a parts supermarket of bin and tier carts, a conveyor and a guarded robot cell.',
      'Vehicle aisles are at least 2.0 m and walkways are marked separately, following ISO 3691-4 (driverless industrial trucks) and the floor-marking practice in ANSI Z535 / OSHA 1910.22 (yellow aisles, green safe walkway).',
      'The robot cell is closed by a 6.1 m safety fence (ISO 10218-2), so the AMR never enters it; the lift table brings loads to working height (EN 1570-1).',
      'Workbenches, carts, lift table, conveyor, steel table, safety fence, pallet, totes and extinguisher are NVIDIA SimReady assets; the robot arm, weld fixture, aisle markings and charging pad are parametric.',
    ],
  });
  p.zone('Shop floor', 0, 0, 16.2, 12.2, CONCRETE).zone('Green walkway', 0.1, 2.2, 1.0, 9.9, GREEN, false);
  p.zone('Charging pad', 14.3, 10.5, 1.4, 1.4, '#2f6fde', false);
  p.shell(0.2, { E: [[6.6, 8.6]] });
  for (const x of [1.4, 14.6]) p.line(x, 2.2, x, 11.9, YELLOW, 0.08);
  p.line(1.4, 2.2, 14.6, 2.2, YELLOW, 0.08);
  // Assembly stations on the north wall
  for (let k = 0; k < 4; k++) p.against('workbench-b', 'N', 0.1, 1.6 + k * 1.6, { name: `Assembly station ${k + 1}` });
  // Parts supermarket
  p.against('bin-cart', 'N', 0.1, 8.4, { name: 'Parts bin cart' }).against('bin-cart', 'N', 0.1, 9.6, { name: 'Parts bin cart' });
  p.against('tier-cart', 'N', 0.1, 10.8, { name: 'Tier cart' });
  // Conveyor running north-south, infeed at the south end
  p.put('conveyor', 13.4, 3.6, 0, { name: 'Conveyor' });
  // Packing table and lift table
  p.put('steel-table', 6.0, 5.6, 0, { name: 'Kitting table' });
  p.put('lift-table', 9.8, 5.6, 0, { name: 'Lift table' });
  // Guarded robot cell to the south
  p.put('safety-gate', 8.0, 8.4, 0, { name: 'Cell safety fence' });
  for (const x of [5.0, 11.0]) p.box('Cell side fence', x, 10.48, 0.06, 3.24, 1.6, '#e0b100');
  p.box('Robot arm base', 8.0, 10.2, 0.6, 0.6, 1.2, '#f08a24', { shape: 'cylinder' });
  p.box('Weld fixture', 6.4, 10.6, 1.0, 0.8, 0.9, '#5b6670');
  // Receiving
  p.put('pallet', 14.2, 7.6, 0, { name: 'Receiving pallet' });
  p.onTop('tote-yellow', 13.85, 7.6, 0.21, 90).onTop('tote-yellow', 14.55, 7.6, 0.21, 90);
  p.against('extinguisher-stand', 'E', 16.1, 5.0, { name: 'Extinguisher' });
  p.task('Receiving', 12.6, 7.6, [60, 120]).task('Station 1', 1.6, 1.7, [30, 60]).task('Station 4', 6.4, 1.7, [30, 60])
    .task('Supermarket', 9.6, 2.3, [60, 120]).task('Conveyor infeed', 13.4, 5.9, [30, 60]);
  return p;
}

// Industrial / Maintenance workshop -------------------------------------------------------------

export function maintenanceWorkshop(): Plan {
  const p = new Plan({
    id: 'maintenance-workshop', title: 'Maintenance workshop tool runner',
    purpose: 'A mobile manipulator fetches tools from the tool cabinets to the benches and the lift table, carries parts on the utility cart, and can bring the spill kit or reach the eyewash in an emergency.',
    w: 10.2, d: 8.2, floor: CONCRETE, minClearance: 0.08, robot: { ...MANIPULATOR, name: 'Tool runner robot' },
    start: { x: 1.0, y: 7.4, rot: 0 },
    notes: [
      'An 80 m2 plant maintenance workshop: two workbenches with a vise, a tall tool cabinet and a rolling tool chest on the north wall, a lift table and a steel layout table in the middle.',
      'Safety: an emergency eyewash and shower within 10 s (about 16 m) of every bench, kept clear (ANSI Z358.1); a flammables cabinet away from the exit; a spill kit and extinguisher by the door.',
      'Aisles are at least 1.2 m round the lift table and benches; the compressor sits in the corner away from work positions.',
      'Benches, vise, cabinets, compressor, eyewash, carts, tables and totes are NVIDIA SimReady assets.',
    ],
  });
  p.zone('Workshop', 0, 0, 10.2, 8.2, CONCRETE).zone('Eyewash clear zone', 8.8, 3.0, 1.3, 1.6, GREEN, false);
  p.shell(0.2, { S: [[0.4, 1.8]] });
  p.against('workbench', 'N', 0.1, 1.2, { name: 'Tall tool cabinet' });
  p.against('workbench-b', 'N', 0.1, 3.2, { name: 'Workbench 1' }).against('workbench-b', 'N', 0.1, 4.8, { name: 'Workbench 2' });
  p.put('bench-vise', 3.2, 0.35, 0, { elev: 0.9, obstacle: false, name: 'Bench vise' });
  p.against('tool-cabinet', 'N', 0.1, 6.6, { name: 'Rolling tool chest' });
  p.against('flammables-cabinet', 'E', 10.1, 1.2, { name: 'Flammables cabinet' });
  p.against('eyewash', 'E', 10.1, 3.8, { name: 'Eyewash and shower' });
  p.against('compressor', 'S', 8.1, 8.8, { name: 'Air compressor' });
  p.put('lift-table', 4.6, 4.4, 0, { name: 'Lift table' });
  p.put('steel-table', 4.6, 6.6, 0, { name: 'Layout table' });
  p.onTop('tote-yellow', 4.2, 6.6, 0.85).onTop('box', 5.1, 6.6, 0.85);
  p.put('utility-cart', 7.6, 4.6, 90, { name: 'Utility cart' });
  p.against('spill-kit', 'S', 8.1, 2.6, { name: 'Spill kit' });
  p.against('extinguisher-stand', 'W', 0.1, 5.6, { name: 'Extinguisher' });
  p.task('Tool cabinet', 1.2, 1.6, [20, 40]).task('Workbench 1', 3.2, 1.5, [60, 120]).task('Lift table', 4.6, 3.3, [60, 120])
    .task('Utility cart', 7.6, 3.4, [20, 40]).task('Eyewash', 8.4, 3.8, [10, 20]);
  return p;
}
