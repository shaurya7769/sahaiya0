// Road and outdoor class: a street with a zebra crossing, a residential footpath and a car park.
// Kerbs are 150 mm high, so a ground robot cannot climb them: it has to use the dropped kerbs at
// crossings and driveways, as a wheelchair user would. Traffic is parked (static) in this version.
// Plan coordinates: x east, y south, metres.

import { Plan } from '../plan';
import { ASPHALT, PAVING, SIDEWALK, car } from './common';

const KERB = '#c4c0b8';
const WHITE_LINE = '#f2f2f2';
const YELLOW_LINE = '#f2c230';
const CAR_COLORS = ['#b23a3a', '#3a5fb2', '#d9d9d9', '#2f2f33', '#8a8f96', '#e2c044', '#2e7d5b'];

/** A kerb line along x from x0 to x1 at y (0.15 m wide, 0.15 m high), with dropped-kerb gaps. */
function kerbX(p: Plan, x0: number, x1: number, y: number, gaps: [number, number][] = []) {
  let s = x0;
  for (const [a, b] of [...gaps, [x1, x1] as [number, number]].sort((u, v) => u[0] - v[0])) {
    if (a - s > 0.05) p.box('Kerb', (s + a) / 2, y, a - s, 0.15, 0.15, KERB);
    s = Math.max(s, b);
  }
}

/** Kerb along y. */
function kerbY(p: Plan, y0: number, y1: number, x: number, gaps: [number, number][] = []) {
  let s = y0;
  for (const [a, b] of [...gaps, [y1, y1] as [number, number]].sort((u, v) => u[0] - v[0])) {
    if (a - s > 0.05) p.box('Kerb', x, (s + a) / 2, 0.15, a - s, 0.15, KERB);
    s = Math.max(s, b);
  }
}

function post(p: Plan, name: string, x: number, y: number, d = 0.2, h = 4.5, color = '#6b7178') {
  p.box(name, x, y, d, d, h, color, { shape: 'cylinder' });
}

// Street / Zebra crossing ---------------------------------------------------------------------

export function zebraCrossing(): Plan {
  const p = new Plan({
    id: 'street-crossing', title: 'Street with a zebra crossing',
    purpose: 'A sidewalk delivery robot leaves a shop on the north footpath, crosses the two-lane road only at the zebra crossing, and delivers to a door and a bus stop on the south side.',
    w: 32, d: 13.6, floor: PAVING, minClearance: 0.15, wallHeight: 3.0, robot: SIDEWALK,
    start: { x: 3.0, y: 1.4, rot: 90 },
    notes: [
      'Two-lane urban road: two 3.5 m lanes (7.0 m carriageway), the lane width in IRC 86 for urban roads, with a dashed centre line.',
      'Footpaths 2.8 m wide on both sides, above the 1.8 m minimum in IRC 103-2012 (pedestrian facilities), edged by 150 mm kerbs; IRC 103 recommends kerbs no higher than 150 mm.',
      'Zebra crossing 4.0 m wide with 0.5 m stripes and 0.5 m gaps (IRC 35-2015 road markings), dropped kerbs and bollards at both ends; parking is kept clear near the crossing.',
      'Street furniture on the footpath edge: lamp posts, litter bins, a bus shelter and a road-works barrier that narrows the south footpath to about 1.6 m. Litter bins, wheelie bin and barrier are NVIDIA SimReady assets; kerbs, posts, cars and the shelter are parametric.',
      'Cars are parked, not moving: this version trains the route and the crossing discipline, not traffic gaps.',
    ],
  });
  const W = 32;
  const yK1 = 3.0, yK2 = 10.15; // kerb lines (north edge of carriageway, south edge)
  p.zone('North footpath', 0, 0.2, W, yK1 - 0.2, PAVING).zone('Carriageway', 0, yK1 + 0.075, W, yK2 - yK1 - 0.15, ASPHALT).zone('South footpath', 0, yK2 + 0.075, W, 13.4 - yK2 - 0.075, PAVING);
  // Building line to the north, compound wall to the south, ends closed for the map
  p.wall(0, 0.1, W, 0.1, { t: 0.2, color: '#d8d2c6' });
  p.wall(0, 13.5, W, 13.5, { t: 0.2, h: 1.8, color: '#cfc8bb' });
  p.wall(0, 0.1, 0, 13.5, { t: 0.2, h: 1.2, color: '#cfc8bb' });
  p.wall(W, 0.1, W, 13.5, { t: 0.2, h: 1.2, color: '#cfc8bb' });
  // Kerbs with dropped kerbs at the crossing (x 14-18)
  const cross: [number, number] = [14, 18];
  kerbX(p, 0.1, W - 0.1, yK1, [cross]);
  kerbX(p, 0.1, W - 0.1, yK2, [cross]);
  // Zebra: stripes run along the traffic, repeated across the road
  for (let y = yK1 + 0.4; y + 0.5 <= yK2 - 0.3; y += 1.0) p.zone('Zebra stripe', cross[0], y, cross[1] - cross[0], 0.5, WHITE_LINE, false);
  // Centre line (dashed) and give-way lines
  for (let x = 0.5; x < W; x += 4.5) if (x + 3 < cross[0] - 1 || x > cross[1] + 1) p.zone('Centre line', x, 6.55, 3.0, 0.15, WHITE_LINE, false);
  p.zone('Give-way line', cross[0] - 2.0, yK1 + 0.1, 0.3, 3.4, WHITE_LINE, false).zone('Give-way line', cross[1] + 1.7, 6.65, 0.3, 3.4, WHITE_LINE, false);
  // Bollards at the dropped kerbs
  for (const y of [yK1 - 0.5, yK2 + 0.5]) for (const x of [cross[0] - 0.4, cross[1] + 0.4]) p.box('Bollard', x, y, 0.2, 0.2, 0.9, '#30343a', { shape: 'cylinder' });
  // Lamp posts and bins on the kerb side of each footpath
  for (const x of [6, 22, 28]) post(p, 'Lamp post', x, yK1 - 0.35);
  for (const x of [9, 25]) post(p, 'Lamp post', x, yK2 + 0.35);
  p.put('bin-street', 10.5, yK1 - 0.45, 180, { name: 'Litter bin' }).put('bin-street', 20.5, yK2 + 0.45, 0, { name: 'Litter bin' });
  // Shop fronts (north) with a wheelie bin out for collection
  p.box('Shop step', 3.0, 0.45, 1.6, 0.3, 0.12, '#bdb6aa', { obstacle: false });
  p.against('bin-wheeled', 'N', 0.2, 8.0, { name: 'Wheelie bin' });
  // South side: bus shelter, a door, road works narrowing the footpath
  p.box('Bus shelter roof', 6.0, 12.4, 3.6, 1.6, 0.08, '#8fa3b0', { elev: 2.4, obstacle: false });
  for (const x of [4.3, 7.7]) post(p, 'Shelter post', x, 12.9, 0.12, 2.4, '#7a8288');
  p.box('Shelter bench', 6.0, 13.05, 2.4, 0.4, 0.45, '#5d6a73');
  p.box('Bus stop pole', 2.8, yK2 + 0.35, 0.1, 0.1, 2.6, '#c0392b', { shape: 'cylinder' });
  p.put('road-barrier', 26.0, 12.5, 0, { name: 'Road works barrier' }).put('road-barrier', 27.9, 12.5, 0, { name: 'Road works barrier' });
  p.box('Door 7 step', 30.0, 13.2, 1.4, 0.3, 0.12, '#bdb6aa', { obstacle: false });
  // Parked cars along the kerbs, clear of the crossing
  [[3.0, 4.0], [8.0, 4.0], [24.0, 9.15], [29.5, 9.15]].forEach(([x, y], i) => car(p, 'Parked car', x, y, CAR_COLORS[i % CAR_COLORS.length]));
  p.task('Crossing (north end)', 16.0, 1.9, [5, 15]).task('Crossing (south end)', 16.0, 11.6, [5, 15])
    .task('Bus stop', 6.0, 11.3, [20, 60]).task('Door 7', 30.0, 12.2, [30, 90]);
  return p;
}

// Street / Residential footpath ---------------------------------------------------------------

export function footpathDelivery(): Plan {
  const p = new Plan({
    id: 'footpath-delivery', title: 'Residential footpath parcel run',
    purpose: 'A sidewalk robot carries parcels along a residential footpath, past trees, parked scooters and driveway crossings, to three house gates.',
    w: 40, d: 9.0, floor: PAVING, minClearance: 0.15, wallHeight: 1.8, robot: SIDEWALK,
    start: { x: 1.6, y: 1.3, rot: 90 },
    notes: [
      'Residential street: a 2.4 m footpath beside a 6.0 m local road, with house compound walls and gates along the footpath.',
      'Each driveway has a dropped kerb (the robot may cross it); trees in flush grates and parked two-wheelers leave at least 1.4 m of clear footpath, above the robot\'s 1.28 m need (0.98 m footprint plus 0.15 m each side).',
      'IRC 103-2012 asks for 1.8 m minimum footpath width in residential areas; this footpath is 2.4 m before obstructions.',
      'Bins and the parcel are NVIDIA SimReady assets; trees, scooters, gates and kerbs are parametric.',
    ],
  });
  const W = 40;
  const yFoot0 = 0.2, yKerb = 2.6;
  p.zone('Footpath', 0, yFoot0, W, yKerb - yFoot0, PAVING).zone('Road', 0, yKerb + 0.075, W, 6.0, ASPHALT).zone('Far verge', 0, yKerb + 6.075, W, 0.25, '#7d9a6a');
  // Compound walls with gates (north), far boundary (south) and the ends
  const gates: [number, number][] = [[9.0, 10.2], [21.0, 22.2], [33.0, 34.2]];
  p.wall(0, 0.1, W, 0.1, { t: 0.2, doors: gates, color: '#d8cfc0' });
  p.wall(0, 8.85, W, 8.85, { t: 0.2, h: 1.2, color: '#cfc8bb' });
  p.wall(0, 0.1, 0, 8.85, { t: 0.2, h: 1.2 });
  p.wall(W, 0.1, W, 8.85, { t: 0.2, h: 1.2 });
  const drives: [number, number][] = [[14.0, 17.0], [27.0, 30.0]];
  kerbX(p, 0.1, W - 0.1, yKerb, drives);
  for (const [a, b] of drives) p.zone('Driveway', a, yFoot0, b - a, yKerb - yFoot0, '#b7aea2', false);
  // Gates (open, drawn as posts) and house numbers
  gates.forEach(([a, b]) => { p.box('Gate post', a - 0.1, 0.25, 0.25, 0.25, 1.6, '#a39787'); p.box('Gate post', b + 0.1, 0.25, 0.25, 0.25, 1.6, '#a39787'); });
  // Tree pits and trees on the kerb side
  for (const x of [5.5, 12.0, 19.0, 25.0, 31.5, 37.5]) {
    p.box('Tree grate', x, yKerb - 0.7, 0.9, 0.9, 0.02, '#6f5b45', { obstacle: false });
    p.box('Tree trunk', x, yKerb - 0.7, 0.35, 0.35, 3.5, '#6b4f3a', { shape: 'cylinder' });
  }
  // Parked two-wheelers, bins out for collection, a street light
  for (const [x, y] of [[7.6, 2.05], [35.6, 2.05]]) p.box('Parked scooter', x, y, 1.8, 0.7, 1.1, '#3d4a5c');
  p.put('bin-wheeled', 3.6, 0.65, 0, { name: 'Wheelie bin' }).put('bin-wheeled', 28.5, 0.65, 0, { name: 'Wheelie bin' });
  for (const x of [13.0, 26.5, 38.8]) post(p, 'Street light', x, yKerb - 0.3);
  // Parcels to hand over sit in the robot; one returned parcel waits at gate 2
  p.put('parcel', 22.9, 0.6, 0, { name: 'Returned parcel' });
  p.task('Gate 12', 9.6, 1.4, [30, 90]).task('Gate 14 (collect return)', 21.6, 1.4, [30, 90]).task('Gate 16', 33.6, 1.4, [30, 90]);
  return p;
}

// Parking / Surface car park ------------------------------------------------------------------

export function carPark(): Plan {
  const p = new Plan({
    id: 'car-park', title: 'Surface car park, kerbside pickup',
    purpose: 'A delivery robot brings click-and-collect orders from the store door to cars waiting in the pickup bays, using the marked pedestrian walkway, and collects stray trolleys.',
    w: 30, d: 26, floor: ASPHALT, minClearance: 0.15, wallHeight: 1.2, robot: SIDEWALK,
    start: { x: 15.0, y: 1.2, rot: 180 },
    notes: [
      'Bays 2.5 x 5.0 m in a double row between two 6.0 m two-way aisles, the car space and aisle width commonly used in Indian parking guidance (IRC SP 12-2015) and UK practice.',
      'A 1.8 m pedestrian walkway, hatched, runs from the store door through the car park; the robot keeps to it and to the aisles.',
      'Kerbed islands with trees end each row; the pay station and EV chargers stand on them.',
      'Trolley bay, litter bin, recycling bin and the stray trolley are NVIDIA SimReady assets; cars, kerbs and island furniture are parametric.',
    ],
  });
  p.zone('Store frontage', 0, 0, 30, 2.4, '#a9a39a').zone('Car park', 0, 2.4, 30, 23.6, ASPHALT);
  p.shell(0.2, { S: [[12.0, 18.0]] });
  kerbX(p, 0.1, 29.9, 2.4, [[13.8, 16.2]]);
  // One double row of bays between two 6 m aisles. Bays are 2.5 m wide along x, 5.0 m deep.
  const y0 = 8.5;
  let n = 0;
  const parked = new Set([0, 1, 3, 6, 8, 9, 12, 13, 16, 18]);
  const bayX = (k: number) => 1.5 + k * 2.5 + (k >= 5 ? 2.0 : 0);
  for (const [yy, facing] of [[y0, 1], [y0 + 5.0, -1]] as const) {
    for (let k = 0; k < 10; k++) {
      const x0 = bayX(k);
      p.zone('Bay line', x0, yy, 0.1, 5.0, WHITE_LINE, false);
      if (parked.has(n)) car(p, `Car in bay ${n + 1}`, x0 + 1.25, yy + 2.6, CAR_COLORS[n % CAR_COLORS.length], true);
      p.box('Wheel stop', x0 + 1.25, facing > 0 ? yy + 4.6 : yy + 0.4, 1.6, 0.15, 0.1, YELLOW_LINE, { obstacle: false });
      n++;
    }
    p.zone('Bay line', bayX(9) + 2.5, yy, 0.1, 5.0, WHITE_LINE, false);
    p.zone('Bay line', bayX(4) + 2.5, yy, 0.1, 5.0, WHITE_LINE, false);
  }
  p.zone('Bay line', 1.5, y0 + 4.95, 12.5, 0.1, WHITE_LINE, false).zone('Bay line', 16.0, y0 + 4.95, 12.5, 0.1, WHITE_LINE, false);
  // Hatched pedestrian walkway through the row (x 14-16) and along the frontage
  for (let y = 2.6; y < y0 + 10; y += 0.8) p.zone('Walkway hatching', 14.1, y, 1.8, 0.35, YELLOW_LINE, false);
  // Kerbed islands at both row ends: a tree, the pay station and EV chargers
  for (const [xa, xb] of [[0.3, 1.5], [28.5, 29.7]]) {
    kerbY(p, y0 + 0.2, y0 + 9.8, xa);
    kerbY(p, y0 + 0.2, y0 + 9.8, xb);
    kerbX(p, xa + 0.08, xb - 0.08, y0 + 0.2);
    kerbX(p, xa + 0.08, xb - 0.08, y0 + 9.8);
  }
  p.box('Island tree', 0.9, y0 + 2.5, 0.4, 0.4, 3.5, '#6b4f3a', { shape: 'cylinder' });
  p.box('Pay station', 0.9, y0 + 6.5, 0.5, 0.4, 1.6, '#3e4a56');
  for (const y of [y0 + 3, y0 + 7]) p.box('EV charger', 29.1, y, 0.4, 0.3, 1.5, '#2e9e5b');
  // Store door area: trolley bay, bins
  p.zone('Store door', 13.5, 0.2, 3.0, 0.3, '#5b6670', false);
  p.put('luggage-cart', 20.0, 1.2, 90, { name: 'Trolley bay' });
  p.put('bin-street', 11.0, 0.55, 0, { name: 'Litter bin' }).put('bin-recycling', 18.0, 0.45, 0, { name: 'Recycling' });
  p.put('catering-trolley', 22.0, 21.0, 0, { name: 'Stray trolley' });
  p.task('Pickup bay 3', 8.25, 7.6, [60, 120]).task('Pickup bay 14', 13.25, 19.4, [60, 120])
    .task('Stray trolley', 22.0, 20.0, [30, 60]).task('Store door', 15.0, 1.4, [20, 40]);
  return p;
}
