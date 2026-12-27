// Residential class: apartments, kitchens and washrooms.
// Plan coordinates: x east, y south, metres, origin at the north-west outer corner.

import { Plan } from '../plan';
import { CLEANER, MANIPULATOR, TILE, WET_TILE, WOOD, WOOD_DARK, bed, table } from './common';

// Apartment / Studio flat (1RK) -------------------------------------------------------------

export function studioFlat(): Plan {
  const p = new Plan({
    id: 'studio-flat', title: 'Studio flat (1RK) daily clean',
    purpose: 'A robot vacuum leaves its dock by the door, cleans the living-sleeping room, the kitchenette and the bathroom, and returns to charge.',
    w: 6.4, d: 5.2, floor: WOOD, minClearance: 0.05, robot: CLEANER,
    start: { x: 3.2, y: 4.7, rot: 0 },
    notes: [
      'A 1RK studio of about 31 m2 carpet area, common in Indian cities: one 4.2 x 5.0 m room for living and sleeping, a 2.0 x 2.5 m kitchenette and a 2.0 x 2.5 m bathroom.',
      'The bathroom (4.8 m2) is above the 2.8 m2 minimum for a combined bath and WC in India\'s National Building Code 2016, Part 3.',
      'Furniture keeps at least 0.45 m wherever the 0.34 m cleaner must pass; the bed sits on 0.12 m legs, which a real cleaner passes under, but here it is a solid block so routes go around it.',
      'Sofa, coffee table, TV, bedside table, kitchenette, fridge, toilet, basin, mug and book are NVIDIA SimReady assets; the bed, wardrobe, TV unit and shower tray are parametric.',
    ],
  });
  p.zone('Room', 0, 0, 4.3, 5.2, WOOD).zone('Kitchenette', 4.3, 0, 2.1, 2.6, TILE).zone('Bathroom', 4.3, 2.6, 2.1, 2.6, WET_TILE);
  p.shell(0.2);
  p.wall(4.3, 0, 4.3, 5.2, { doors: [[1.3, 2.2], [3.6, 4.4]] });
  p.wall(4.3, 2.6, 6.4, 2.6, { doors: [[5.4, 6.2]] });
  // Room: bed with its head on the west wall, wardrobe, a two-seat sofa facing the TV
  bed(p, 'Double bed', 1.1, 1.0, 1.5, 2.0, 'W');
  p.against('bedside-table', 'N', 0.1, 2.45);
  p.box('Wardrobe', 3.55, 0.42, 1.2, 0.6, 2.1, WOOD_DARK);
  p.against('armchair-b', 'W', 0.1, 3.6, { name: 'Two-seat sofa' });
  p.put('coffee-table', 1.55, 3.6, 90);
  p.box('TV unit', 4.02, 2.9, 0.4, 1.2, 0.5, WOOD_DARK);
  p.put('tv', 4.17, 2.9, -90, { elev: 0.5, obstacle: false });
  p.onTop('mug', 1.5, 3.4, 0.443).onTop('book', 1.6, 3.85, 0.443);
  // Kitchenette
  p.against('kitchenette', 'N', 0.1, 5.35, { name: 'Kitchenette' });
  p.against('fridge', 'E', 6.3, 1.7);
  // Bathroom
  p.against('toilet', 'E', 6.3, 3.4).against('washbasin', 'S', 5.1, 4.8, { elev: 0.42, obstacle: false });
  p.box('Shower tray', 5.1, 3.4, 0.9, 0.9, 0.03, '#ffffff', { obstacle: false });
  p.task('Room floor', 1.6, 2.3, [600, 900]).task('Sofa area', 1.6, 4.6, [300, 450])
    .task('Kitchenette', 5.3, 1.6, [200, 300]).task('Bathroom', 5.0, 3.9, [200, 300]);
  return p;
}

// Kitchen / L-shaped --------------------------------------------------------------------------

export function kitchenL(): Plan {
  const p = new Plan({
    id: 'kitchen-l', title: 'L-shaped kitchen for a cooking robot',
    purpose: 'A mobile manipulator takes ingredients from the fridge, preps on the long run, cooks on the hob, washes the pan and serves to the breakfast table.',
    w: 4.4, d: 4.0, floor: TILE, minClearance: 0.05, robot: { ...MANIPULATOR, name: 'Kitchen manipulator' },
    start: { x: 1.6, y: 3.4, rot: 0 },
    notes: [
      'L-shaped layout: a 3.0 m counter on the north wall and a 1.8 m sink-and-hob run plus fridge on the west wall, leaving the corner of the L free for a table.',
      'Work triangle: fridge, sink and hob each within 1.2-2.7 m of the next and under 7.9 m in total, the NKBA guideline; aisle in front of the runs at least 1.07 m (NKBA).',
      'Things the robot handles are real objects: a pan on the hob, a cutting board, bowls, plates and a mug on the counters, all NVIDIA SimReady items with mass, so they fall and slide in Simulate.',
      'Units, appliances and kitchenware are NVIDIA SimReady assets; the breakfast table is parametric.',
    ],
  });
  p.zone('Kitchen', 0, 0, 4.4, 4.0, TILE);
  p.shell(0.2, { E: [[2.7, 3.6]] });
  p.against('kitchen-counter', 'N', 0.1, 2.75, { name: 'Prep counter', tag: 'prep' });
  p.against('fridge', 'W', 0.1, 0.62 + 0.36, { tag: 'fridge' });
  p.against('kitchenette', 'W', 0.1, 2.55, { name: 'Sink and hob module' });
  p.tagged.set('sink', { x: 0.4, y: 1.95 }).set('hob', { x: 0.4, y: 3.1 });
  p.put('extractor', 0.45, 3.1, 90, { elev: 1.5, obstacle: false, name: 'Cooker hood' });
  // Kitchenware where it is used
  p.onTop('cutting-board', 2.4, 0.4, 0.927, 90).onTop('bowl', 2.9, 0.45, 0.927).onTop('plate', 3.3, 0.45, 0.927);
  p.onTop('kettle', 4.0, 0.42, 0.927).onTop('mug', 3.7, 0.45, 0.927);
  p.onTop('pan', 0.45, 3.0, 1.213);
  table(p, 'Breakfast table', 3.2, 2.4, 1.0, 0.8, 0.75, WOOD);
  p.onTop('plate', 3.0, 2.4, 0.75).onTop('mug', 3.4, 2.4, 0.75);
  p.task('Fridge', 1.25, 0.98, [60, 120]).task('Prep counter', 2.7, 1.3, [600, 900]).task('Hob', 1.3, 3.1, [900, 1500])
    .task('Sink', 1.3, 2.0, [300, 600]).task('Table', 3.2, 3.35, [120, 300]);
  return p;
}

// Kitchen / Island ----------------------------------------------------------------------------

export function kitchenIsland(): Plan {
  const p = new Plan({
    id: 'kitchen-island', title: 'Island kitchen with a coffee station',
    purpose: 'A mobile manipulator unloads the dishwasher, sets the island, makes coffee at the station and brings ingredients from the tall fridge.',
    w: 5.6, d: 4.6, floor: TILE, minClearance: 0.05, robot: { ...MANIPULATOR, name: 'Kitchen manipulator' },
    start: { x: 4.8, y: 3.9, rot: 180 },
    notes: [
      'Island kitchen 5.4 x 4.4 m inside: a 3.0 m wall counter, a sink-and-hob module and dishwasher on the north wall, a tall fridge and a coffee station on the west wall, a 1.24 x 0.63 m island in the middle.',
      'Walkways around the island are at least 1.07 m (42 in), the NKBA minimum for a one-cook kitchen; the robot is 0.55 x 0.45 m.',
      'The island carries plates, bowls and mugs to set; the counters carry a kettle, a toaster and a cutting board, all with mass so Simulate can push and drop them.',
    ],
  });
  p.zone('Kitchen', 0, 0, 5.6, 4.6, TILE);
  p.shell(0.2, { S: [[3.9, 4.8]] });
  p.against('kitchenette', 'N', 0.1, 1.15, { name: 'Sink and hob module' });
  p.tagged.set('sink', { x: 0.5, y: 0.4 }).set('hob', { x: 1.7, y: 0.4 });
  p.put('extractor', 1.7, 0.45, 0, { elev: 1.5, obstacle: false, name: 'Cooker hood' });
  p.against('dishwasher', 'N', 0.1, 2.4);
  p.against('kitchen-counter', 'N', 0.1, 4.0, { name: 'Wall counter' });
  p.against('fridge-b', 'W', 0.1, 2.2, { name: 'Tall fridge', tag: 'fridge' });
  p.against('coffee-station', 'W', 0.1, 3.75, { name: 'Coffee station' });
  p.put('kitchen-island', 3.2, 2.5, 90, { name: 'Island' });
  p.onTop('plate', 3.0, 2.4, 0.9).onTop('plate', 3.45, 2.4, 0.9).onTop('bowl', 3.2, 2.65, 0.9).onTop('mug', 3.55, 2.65, 0.9);
  p.onTop('kettle', 4.6, 0.42, 0.927).onTop('toaster', 4.1, 0.42, 0.927).onTop('cutting-board', 3.5, 0.4, 0.927, 90);
  p.task('Dishwasher', 2.4, 1.4, [300, 600]).task('Island', 3.2, 3.6, [120, 300]).task('Coffee station', 1.6, 3.75, [120, 240])
    .task('Tall fridge', 1.7, 2.2, [60, 120]).task('Hob', 1.7, 1.3, [600, 1200]);
  return p;
}

// Washroom / Indian wet bath --------------------------------------------------------------------

export function wetBath(): Plan {
  const p = new Plan({
    id: 'washroom-indian', title: 'Indian wet bathroom clean',
    purpose: 'A compact cleaning robot cleans around the WC and basin and under the shower area of a typical Indian combined bathroom, then returns to its dock in the passage.',
    w: 2.4, d: 3.6, floor: WET_TILE, minClearance: 0.04, robot: { ...CLEANER, name: 'Wet-floor cleaner' },
    start: { x: 1.2, y: 3.15, rot: 180 },
    notes: [
      'Combined bath and WC 2.2 x 2.5 m inside (5.5 m2), well above the 2.8 m2 and 1.2 m minimum width for a combined bathroom in India\'s National Building Code 2016, Part 3. A 0.9 m passage outside holds the dock.',
      'Wet and dry zones: the shower area at the far end slopes to a floor trap; WC and basin are in the dry zone near the 0.75 m door.',
      'WC, wall-hung basin, mirror, soap dispenser and toilet-paper holder are NVIDIA SimReady assets; the shower tray, bucket and floor trap are parametric.',
    ],
  });
  p.zone('Bathroom', 0, 0, 2.4, 2.7, WET_TILE).zone('Passage', 0, 2.7, 2.4, 0.9, WOOD);
  p.shell(0.2);
  p.wall(0, 2.7, 2.4, 2.7, { doors: [[0.85, 1.6]] });
  p.box('Shower area', 1.2, 0.55, 2.0, 0.9, 0.02, '#e6eef2', { obstacle: false });
  p.box('Floor trap', 1.2, 0.5, 0.15, 0.15, 0.01, '#7c868d', { obstacle: false });
  p.box('Bucket', 0.35, 0.4, 0.3, 0.3, 0.35, '#2f6fde', { shape: 'cylinder' });
  p.against('toilet', 'W', 0.1, 1.55, { name: 'WC' });
  p.put('paper-holder', 0.13, 2.05, 90, { elev: 0.7, obstacle: false });
  p.against('wall-sink', 'E', 2.3, 1.75, { elev: 0.25, name: 'Basin' });
  p.put('wall-mirror', 2.29, 1.75, -90, { elev: 1.2, obstacle: false });
  p.put('soap-dispenser', 2.27, 1.3, -90, { elev: 1.0, obstacle: false });
  p.task('Around the WC', 1.0, 1.6, [120, 240]).task('Shower area', 1.5, 0.75, [180, 300]).task('Under the basin', 1.75, 1.95, [60, 120]);
  return p;
}

// Washroom / Accessible ----------------------------------------------------------------------

export function accessibleWashroom(): Plan {
  const p = new Plan({
    id: 'washroom-accessible', title: 'Accessible washroom service',
    purpose: 'A cleaning robot cleans an accessible (wheelchair-user) washroom while keeping the 1.5 m turning space and transfer zone clear, and checks the emergency alarm cord area.',
    w: 2.6, d: 2.6, floor: WET_TILE, minClearance: 0.05, robot: CLEANER,
    start: { x: 1.75, y: 2.15, rot: 180 },
    notes: [
      'Unisex accessible toilet 2.4 x 2.4 m inside with a 1.5 m turning circle clear of fixtures, the size in the ADA 2010 Standards (section 304) and India\'s Harmonised Guidelines for universal accessibility (2021).',
      'WC centreline 0.45 m from the side wall with a clear transfer space beside it; basin reachable from the WC; outward-opening 1.0 m door.',
      'Grab rails are drawn as thin boxes on the walls (parametric); WC, basin, mirror, hand dryer and soap dispenser are NVIDIA SimReady assets.',
    ],
  });
  p.zone('Accessible WC', 0, 0, 2.6, 2.6, WET_TILE);
  p.shell(0.2, { S: [[1.2, 2.2]] });
  p.against('wall-toilet', 'N', 0.1, 0.55, { name: 'WC', elev: 0.0 });
  p.box('Grab rail', 0.13, 0.75, 0.04, 0.6, 0.04, '#c0c6cc', { elev: 0.7, obstacle: false });
  p.box('Drop-down rail', 0.9, 0.5, 0.04, 0.6, 0.04, '#c0c6cc', { elev: 0.7, obstacle: false });
  p.against('wall-sink', 'E', 2.5, 0.75, { elev: 0.2, name: 'Basin' });
  p.put('wall-mirror', 2.49, 0.75, -90, { elev: 1.0, obstacle: false });
  p.put('soap-dispenser', 2.47, 1.25, -90, { elev: 0.9, obstacle: false });
  p.put('hand-dryer', 2.4, 1.7, -90, { elev: 1.0, obstacle: false });
  p.put('paper-holder', 0.15, 1.2, 90, { elev: 0.7, obstacle: false });
  p.box('Alarm cord', 0.6, 1.9, 0.05, 0.05, 0.1, '#d93025', { elev: 0.1, obstacle: false });
  p.box('Sanitary bin', 0.25, 1.6, 0.25, 0.35, 0.5, '#e0e3e6');
  p.task('Around the WC', 0.6, 1.05, [120, 240]).task('Turning space', 1.3, 1.3, [120, 180]).task('Basin', 1.75, 0.8, [60, 120]);
  return p;
}
