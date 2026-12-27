// Campus class: teaching rooms, the library and student amenities.
// Plan coordinates: x east, y south, metres, origin at the north-west outer corner.

import { Plan } from '../plan';
import { CLEANER, DELIVERY, MANIPULATOR, TILE, VINYL, WET_TILE, WOOD, WOOD_DARK, table } from './common';

const BOARD = '#2f3b33';
const PARTITION = '#9fb3c2';

/** Indian two-seat bench-desk: desk in front (west), bench behind (east), students face west. */
function benchDesk(p: Plan, x: number, y: number) {
  p.box('Bench desk', x - 0.2, y, 0.4, 1.1, 0.75, WOOD);
  p.box('Bench', x + 0.25, y, 0.3, 1.1, 0.45, WOOD_DARK);
}

// Teaching / Classroom --------------------------------------------------------------------------

export function classroom(): Plan {
  const p = new Plan({
    id: 'campus-classroom', title: 'College classroom after-hours clean',
    purpose: 'A cleaning robot leaves its dock by the back door, cleans the front of the class and every aisle between the bench columns, empties nothing but logs the bins, and returns.',
    w: 11.2, d: 6.2, floor: VINYL, minClearance: 0.05, robot: { ...CLEANER, name: 'Classroom cleaning robot' },
    start: { x: 10.2, y: 0.6, rot: 180 },
    notes: [
      'A 66 m2 lecture room (11 x 6 m inside), the classroom area per room in the AICTE Approval Process Handbook for engineering colleges, seating 60 on 30 two-seat bench-desks.',
      'Three columns of 1.1 m two-seat bench-desks with 0.67 m aisles between and beside them; the 0.35 m cleaner needs 0.45 m. Rows sit at 1.2 m pitch, which is too tight for the robot to cross, so it works the aisles.',
      'Front zone of 2.4 m for the lectern desk and the board, and two 1.0 m doors, front and back, on the corridor side, as fire codes ask for rooms over 45 people (NBC 2016 Part 4).',
      'Lectern desk, chair, bins, notebook and book are NVIDIA SimReady assets; bench-desks and the board are parametric.',
    ],
  });
  p.zone('Classroom', 0, 0, 11.2, 6.2, VINYL).zone('Teaching zone', 0.1, 0.1, 2.4, 6.0, '#c3ccd1');
  p.shell(0.2, { N: [[0.9, 1.9], [9.6, 10.6]] });
  p.box('Writing board', 0.14, 3.1, 0.05, 3.6, 1.2, BOARD, { elev: 0.9, obstacle: false });
  p.put('desk', 1.6, 3.1, 90, { name: 'Lectern desk' });
  p.put('office-chair', 0.85, 3.1, 90, { name: 'Lecturer chair' });
  p.onTop('notebook', 1.5, 2.8, 0.76).onTop('book', 1.6, 3.4, 0.76);
  for (const y of [1.325, 3.1, 4.875]) for (let k = 0; k < 6; k++) benchDesk(p, 3.4 + k * 1.2, y);
  p.put('bin-office', 10.85, 5.75, 0, { name: 'Litter bin' }).put('bin-recycling', 2.2, 5.85, 180, { name: 'Paper recycling' });
  p.task('Front of class', 2.2, 1.0, [180, 300]).task('Aisle 1', 6.3, 2.21, [120, 180])
    .task('Aisle 2', 6.3, 3.99, [120, 180]).task('Back of class', 10.4, 3.1, [120, 180]);
  return p;
}

// Teaching / Computer lab -----------------------------------------------------------------------

export function computerLab(): Plan {
  const p = new Plan({
    id: 'campus-computer-lab', title: 'Computer lab printout runner',
    purpose: 'A delivery robot collects printouts at the lab printer and takes them to the instructor desk and to student desks along the walls and the centre island.',
    w: 11.2, d: 6.2, floor: VINYL, minClearance: 0.1, robot: { ...DELIVERY, name: 'Lab runner robot' },
    start: { x: 10.0, y: 5.4, rot: 0 },
    notes: [
      'A 66 m2 computer lab (11 x 6 m inside), the AICTE laboratory area, with 1.8 m desks along three walls and a back-to-back island of six desks in the middle.',
      'Walkways of at least 1.2 m between the wall desks and the island, the passage width that leaves room for a seated user plus a person walking behind (BS 8300 and AICTE guidance), so the 0.6 x 0.45 m robot passes with 0.1 m each side.',
      'Desks, monitors, PCs, printer, chairs, file cabinet and paper stacks are NVIDIA SimReady assets; the server rack is parametric.',
    ],
  });
  p.zone('Lab', 0, 0, 11.2, 6.2, VINYL);
  p.shell(0.2, { S: [[9.4, 10.6]] });
  // Wall desks on the north wall, facing the wall (users sit south of them)
  for (const x of [1.3, 3.3, 5.3, 7.3]) {
    p.against('desk', 'N', 0.1, x);
    p.put('monitor', x, 0.4, 0, { elev: 0.76, obstacle: false }).put('desktop-pc', x + 0.6, 0.45, 0, { elev: 0.76, obstacle: false });
  }
  // Instructor desk on the west wall
  p.against('desk', 'W', 0.1, 3.1, { name: 'Instructor desk' });
  p.put('monitor', 0.4, 3.1, 90, { elev: 0.76, obstacle: false });
  // Centre island: two rows of three desks back to back
  for (const x of [3.6, 5.4, 7.2]) {
    p.put('desk', x, 2.9, 180, { name: 'Island desk' }).put('desk', x, 3.7, 0, { name: 'Island desk' });
    p.put('monitor', x, 3.05, 180, { elev: 0.76, obstacle: false }).put('monitor', x, 3.55, 0, { elev: 0.76, obstacle: false });
  }
  // Printer station and storage
  p.against('file-cabinet-tall', 'E', 11.1, 1.0, { name: 'Paper cabinet' });
  p.against('printer', 'E', 11.1, 2.2, { name: 'Lab printer', elev: 0, tag: 'printer' });
  p.onTop('paper-stack', 10.8, 2.2, 0.43, 90);
  p.box('Server rack', 10.7, 3.8, 0.6, 0.8, 2.0, '#2a2f36');
  p.onTop('paper-stack', 3.3, 0.45, 0.76).onTop('paper-stack', 0.45, 3.5, 0.76);
  p.put('bin-office', 0.4, 5.7, 0, { name: 'Litter bin' });
  p.task('Printer', 9.9, 2.2, [30, 60]).task('Instructor desk', 1.5, 3.1, [20, 40])
    .task('North desks', 4.3, 1.6, [20, 40]).task('Island far side', 5.4, 4.95, [20, 40]);
  return p;
}

// Library / Stacks -----------------------------------------------------------------------------

export function libraryStacks(): Plan {
  const p = new Plan({
    id: 'campus-library', title: 'Library stacks book return',
    purpose: 'A mobile manipulator collects returned books from the issue counter and the reading tables and shelves them along four double-sided ranges.',
    w: 14.2, d: 10.2, floor: WOOD, minClearance: 0.06, robot: { ...MANIPULATOR, name: 'Book return robot' },
    start: { x: 1.4, y: 9.2, rot: 0 },
    notes: [
      'A 140 m2 reading room with a stack area: four double-sided ranges of five 0.92 m bays (4.6 m long, 1.23 m deep, 2.4 m high).',
      'Aisles between ranges are 1.2 m, above the 0.91 m (36 in) accessible-route minimum in the ADA 2010 Standards and the 1.07 m usual in library planning; cross aisles at both ends are 1.5 m.',
      'Reading area with four tables for 6 and the issue counter by the entrance, which also holds the returns trolley.',
      'Bookcases, chairs, returns trolley, books and bins are NVIDIA SimReady assets; reading tables and the counter top are parametric.',
    ],
  });
  p.zone('Library', 0, 0, 14.2, 10.2, WOOD).zone('Stacks', 6.2, 0.1, 7.9, 10.0, '#bf9d74');
  p.shell(0.2, { S: [[0.6, 2.2]] });
  // Ranges run north-south: x centres with 1.2 m aisles between 1.23 m deep ranges
  const ranges = [7.6, 10.03, 12.46];
  for (const x of ranges) {
    for (let k = 0; k < 5; k++) {
      const y = 2.3 + 0.46 + k * 0.92;
      p.put('shelf-heavy', x - 0.31, y, -90, { name: 'Bookcase' }).put('shelf-heavy', x + 0.31, y, 90, { name: 'Bookcase' });
    }
  }
  // Wall shelving along the east wall north end is left open as the 1.5 m cross aisle.
  // Reading tables
  for (const [x, y] of [[1.9, 1.9], [4.3, 1.9], [1.9, 5.6], [4.3, 5.6]]) {
    table(p, 'Reading table', x, y, 1.8, 0.9, 0.75, WOOD_DARK);
    for (const dx of [-0.55, 0.55]) {
      p.put('visitor-chair', x + dx, y - 0.83, 0, { name: 'Reading chair' }).put('visitor-chair', x + dx, y + 0.83, 180, { name: 'Reading chair' });
    }
  }
  p.onTop('book', 1.7, 1.9, 0.75).onTop('book', 4.5, 5.6, 0.75, 90).onTop('notebook', 5.0, 1.9, 0.75);
  // Issue counter by the entrance
  p.box('Issue counter', 4.0, 8.8, 2.0, 0.7, 1.0, WOOD_DARK, { tag: 'counter' });
  p.put('catering-trolley', 5.7, 8.8, 90, { name: 'Returns trolley' });
  p.onTop('book', 3.6, 8.8, 1.0).onTop('book', 4.3, 8.8, 1.0, 90);
  p.put('bin-office', 0.4, 0.4, 0, { name: 'Litter bin' }).put('water-cooler', 0.42, 7.3, 90, { name: 'Water cooler' });
  p.task('Issue counter', 4.0, 7.8, [60, 120]).task('Aisle A', 8.82, 4.9, [120, 240]).task('Aisle B', 11.25, 4.9, [120, 240])
    .task('Reading tables', 3.1, 3.75, [60, 120]);
  return p;
}

// Amenities / Canteen --------------------------------------------------------------------------

export function canteen(): Plan {
  const p = new Plan({
    id: 'campus-canteen', title: 'College canteen table clearing',
    purpose: 'A mobile manipulator clears cups and plates from the tables to the dish-return counter, restocks the vending area and keeps the queue lane clear.',
    w: 14.2, d: 9.2, floor: TILE, minClearance: 0.08, robot: { ...MANIPULATOR, name: 'Table-clearing robot' },
    start: { x: 13.3, y: 8.4, rot: 0 },
    notes: [
      'A 125 m2 canteen for about 80 seated: 1.5-1.6 m2 per diner is the usual dining-area allowance (Neufert; NBC 2016 Part 4 counts 1.5 m2 per person for dining occupancy).',
      'Serving counter with a 1.2 m queue lane in front, a dish-return counter, coffee and snack vending machines and separated recycling and general waste.',
      'Tables of four sit 2.6 m apart centre to centre with 1.4 m robot lanes running north-south between them.',
      'Counters, vending machines, stools, bins, plates, mugs and paper cups are NVIDIA SimReady assets; dining tables are parametric.',
    ],
  });
  p.zone('Canteen', 0, 0, 14.2, 9.2, TILE).zone('Queue lane', 0.1, 1.0, 7.0, 1.2, '#f2c230', false);
  p.shell(0.2, { S: [[12.6, 14.0]], E: [[3.0, 4.4]] });
  p.against('kitchen-counter', 'N', 0.1, 1.8, { name: 'Serving counter' }).against('kitchen-counter', 'N', 0.1, 4.85, { name: 'Serving counter' });
  p.against('kitchen-counter', 'N', 0.1, 9.0, { name: 'Dish return', tag: 'dish-return' });
  p.against('vending-coffee', 'E', 14.1, 5.4, { name: 'Coffee machine' }).against('vending-snacks', 'E', 14.1, 6.4, { name: 'Snack machine' });
  p.against('water-cooler', 'E', 14.1, 1.2, { name: 'Drinking water' });
  p.put('bin-recycling', 11.2, 0.4, 0, { name: 'Recycling' }).put('bin-street', 12.0, 0.45, 0, { name: 'General waste' });
  // Dining tables: 3 rows of 4 tables, 1.6 m lanes
  let n = 0;
  for (const y of [3.3, 5.5, 7.7]) {
    for (const x of [2.0, 4.6, 7.2, 9.8]) {
      table(p, 'Dining table', x, y, 1.2, 0.75, 0.75, WOOD);
      for (const dx of [-0.3, 0.3]) {
        p.put('stool', x + dx, y - 0.66, 0, { name: 'Stool' }).put('stool', x + dx, y + 0.66, 0, { name: 'Stool' });
      }
      if (n % 3 === 0) p.onTop('plate', x - 0.2, y, 0.75).onTop('cup-paper', x + 0.25, y + 0.1, 0.75);
      if (n % 3 === 1) p.onTop('mug', x, y, 0.75);
      n++;
    }
  }
  p.task('Dish return', 9.0, 1.5, [30, 60]).task('Table lane west', 3.3, 4.4, [60, 120])
    .task('Table lane east', 8.5, 6.6, [60, 120]).task('Vending area', 12.9, 5.9, [60, 120]);
  return p;
}

// Amenities / Public restroom block -------------------------------------------------------------

export function restroomBlock(): Plan {
  const p = new Plan({
    id: 'campus-restroom', title: 'Campus restroom block clean',
    purpose: 'A compact cleaning robot cleans the WC cubicles, the urinal row and the wash area of a campus restroom block, then parks by the janitor store.',
    w: 7.2, d: 5.4, floor: WET_TILE, minClearance: 0.04, robot: { ...CLEANER, name: 'Restroom cleaning robot' },
    start: { x: 6.6, y: 5.0, rot: 0 },
    notes: [
      'A block for about 100 users: 4 WCs, 4 urinals and 4 washbasins, in line with the fixture counts for educational buildings in NBC 2016 Part 9 (1 WC per 40 and 1 urinal per 25-50 male students).',
      'Cubicles are 0.9 x 1.5 m with 0.75 m doors, the minimum in NBC 2016 Part 9 and BS 6465-2; the circulation strip in front is 1.4 m wide, above the 1.1 m minimum.',
      'Urinals at 0.6 m centres with privacy screens; wash basins at 0.7 m centres with mirrors, soap dispensers and hand dryers.',
      'WCs, urinals, basins, mirrors, dryers, soap dispensers, paper holders, bins and the cleaning trolley are NVIDIA SimReady assets; partitions are parametric.',
    ],
  });
  p.zone('Restroom', 0, 0, 7.2, 5.4, WET_TILE).zone('Janitor store', 5.6, 3.9, 1.5, 1.4, TILE);
  p.shell(0.2, { E: [[1.8, 2.9]] });
  // WC cubicles along the north wall: 4 x 0.9 m wide, 1.5 m deep
  for (let k = 0; k < 4; k++) {
    const x0 = 0.1 + k * 0.95;
    p.box('Cubicle partition', x0 + 0.95, 0.85, 0.05, 1.5, 2.0, PARTITION);
    p.box('Cubicle door frame', x0 + 0.15, 1.6, 0.1, 0.05, 2.0, PARTITION);
    p.box('Cubicle door frame', x0 + 0.9, 1.6, 0.1, 0.05, 2.0, PARTITION);
    p.against('wall-toilet', 'N', 0.1, x0 + 0.5, { name: `WC ${k + 1}`, elev: 0.0 });
    p.put('paper-holder', x0 + 0.85, 0.75, 0, { elev: 0.7, obstacle: false });
  }
  // Urinals on the west wall, south part
  for (let k = 0; k < 4; k++) {
    const y = 2.6 + k * 0.6;
    p.against('urinal', 'W', 0.1, y, { name: `Urinal ${k + 1}` });
    if (k < 3) p.box('Urinal screen', 0.35, y + 0.3, 0.5, 0.04, 0.9, PARTITION, { elev: 0.4 });
  }
  // Wash basins on the south wall
  for (let k = 0; k < 4; k++) {
    const x = 1.8 + k * 0.75;
    p.against('wall-sink', 'S', 5.3, x, { name: `Basin ${k + 1}`, elev: 0.2 });
    p.put('wall-mirror', x, 5.29, 180, { elev: 1.2, obstacle: false });
    p.put('soap-dispenser', x + 0.33, 5.27, 180, { elev: 1.0, obstacle: false });
  }
  p.put('hand-dryer', 4.9, 5.25, 180, { elev: 1.1, obstacle: false }).put('bin-office', 5.05, 5.0, 0, { name: 'Towel bin' });
  // Janitor store
  p.box('Janitor store wall', 5.6, 4.35, 0.05, 1.1, 2.2, PARTITION);
  p.put('cleaning-trolley', 6.6, 4.2, 0, { name: 'Cleaning trolley' });
  p.task('Cubicle row', 2.0, 2.3, [180, 300]).task('WC 2 cubicle', 1.5, 1.2, [60, 120])
    .task('Urinal row', 1.1, 3.5, [120, 180]).task('Wash area', 3.0, 4.6, [120, 180]);
  return p;
}
