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
  /** The documented real-world incident this problem recreates. */
  real?: RealCase;
}

export interface RealCase {
  what: string;
  where: string;
  year: number;
  source: string;
}

const R = (def: ProblemDef, real: RealCase): ProblemDef => ({ ...def, real });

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
    R(P('pet-mess', 'spill', 'Pet mess on the living room floor', 'Living room floor', 'The dog had an accident overnight. A cleaner that drives through it spreads it through the flat, so it must detect it, stop and steer round it.', undefined, '#6b4a2b'),
      { what: 'A robot vacuum ran its scheduled night clean over a puppy\'s mess and tracked it across the whole house; the owner\'s post about the "pooptastrophe" went viral and iRobot responded publicly.', where: 'Arkansas, USA', year: 2016, source: 'https://www.foxnews.com/tech/irobot-responds-to-roomba-poopocalypse-complaints' }),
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
    R(P('flood', 'spill', 'Flooded footpath after rain', 'Crossing (south end)', 'Heavy rain has left standing water across the footpath by the crossing. A small delivery robot cannot wade through it: it must find a dry way round or wait.', undefined, '#6fa8dc'),
      { what: 'A Starship sidewalk delivery robot was photographed stranded in floodwater on a Milton Keynes footpath during heavy rain.', where: 'Milton Keynes, UK', year: 2021, source: 'https://mkfm.com/news/local-news/delivery-robot-left-stranded-due-to-flooding-in-milton-keynes' }),
    P('works', 'blocked', 'Road works barrier on the footpath', 'Bus stop', 'A road works barrier has been set up on the footpath near the bus stop. Detour safely.', 'barricade'),
    P('fence', 'blocked', 'Temporary fence at the crossing', 'Crossing (north end)', 'A temporary fence panel stands beside the crossing approach. Find the clear path to the dropped kerb.', 'metal-fence'),
    P('bin', 'blocked', 'Wheelie bin left on the footpath', 'Door 7', 'A wheelie bin was left out on collection day, blocking part of the footpath.', 'bin-wheeled'),
  ],
  'footpath-delivery': [
    R(P('kerb-ramp', 'blocked', 'Wheelchair user at the dropped kerb', 'Gate 16', 'A wheelchair user is waiting at the dropped kerb by the driveway. The robot must give way and never stop on the ramp itself.', 'wheelchair'),
      { what: 'A Starship delivery robot sat on a kerb ramp and blocked a wheelchair user, PhD student Emily Ackerman, from leaving the road; the university paused the robots while it reviewed the case.', where: 'University of Pittsburgh, USA', year: 2019, source: 'https://pittnews.com/article/151679/news/pitt-pauses-testing-of-starship-robots-due-to-safety-concerns/amp' }),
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
    R(P('book', 'dropped', 'Misplaced book in an aisle', 'Aisle A', 'A book has ended up on the floor of aisle A instead of its shelf. Find it, pick it up and shelve it.', 'book'),
      { what: 'A*STAR\'s AuRoSS robot scanned library shelves at night with lasers and RFID to find misplaced and missing books, tested in Singapore\'s public libraries.', where: 'Singapore', year: 2016, source: 'https://research.a-star.edu.sg/articles/highlights/high-tech-librarian-knows-its-books/' }),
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
    R(P('spill', 'spill', 'Broken bottle spill in an aisle', 'Middle aisle', 'A bottle broke in the middle aisle. Detect it, cordon it and report it, then carry on restocking round it.', undefined, '#c9b458'),
      { what: 'Ahold Delhaize put "Marty" robots in Giant Food, Martin\'s and Stop & Shop stores to patrol aisles and report spills and hazards to staff, who then clean them up.', where: 'Giant Food Stores, Pennsylvania, USA', year: 2019, source: 'https://fortune.com/2019/01/15/giant-food-stores-robot-marty/' }),
    P('tote', 'blocked', 'Restock tote left in an aisle', 'Wall shelf aisle', 'A tote of stock was left in the wall-shelf aisle.', 'tote-yellow'),
    P('box', 'dropped', 'Product box fallen from a shelf', 'Chillers', 'A product box fell off a shelf near the chillers. Pick it up and re-shelve it.', 'box'),
  ],
  'warehouse-picking': [
    R(P('aerosol', 'spill', 'Punctured aerosol can', 'Pick aisle 1, bay 2', 'A robot has punctured an aerosol can that fell from a bin. The fumes need the area cleared: stop, keep away from the leak and alert people.', undefined, '#e8c547'),
      { what: 'An automated machine punctured a can of bear repellent in an Amazon fulfilment centre; 24 workers were taken to hospital and one was in critical condition.', where: 'Robbinsville, New Jersey, USA', year: 2018, source: 'https://www.npr.org/2018/12/06/674201649' }),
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

/** The real deployment each world mirrors: what was done, where, and the public source. */
export const PRECEDENTS: Record<string, RealCase> = {
  'home-cleaning-2bhk': { what: 'Robot vacuums such as iRobot\'s Roomba clean millions of homes on a schedule, dock to dock.', where: 'Homes worldwide', year: 2002, source: 'https://www.foxnews.com/tech/irobot-responds-to-roomba-poopocalypse-complaints' },
  'studio-flat': { what: 'Robot vacuums such as iRobot\'s Roomba clean millions of homes on a schedule, dock to dock.', where: 'Homes worldwide', year: 2002, source: 'https://www.foxnews.com/tech/irobot-responds-to-roomba-poopocalypse-complaints' },
  'corridor-delivery': { what: 'Savioke\'s Relay robot started delivering items to guest-room doors along hotel corridors, riding the lifts on its own.', where: 'Crowne Plaza, Silicon Valley, USA', year: 2014, source: 'https://robohub.org/silicon-valleys-crowne-plaza-hotel-launches-savioke-robot-delivery-service' },
  'home-cooking-kitchen': { what: 'Miso Robotics\' Flippy started cooking burgers at CaliBurger and was taken off the line after one day so the kitchen workflow could be redesigned round it.', where: 'CaliBurger, Pasadena, USA', year: 2018, source: 'https://www.digitaltrends.com/cool-tech/flippy-burger-flipping-robot-shut-down' },
  'kitchen-l': { what: 'Miso Robotics\' Flippy started cooking burgers at CaliBurger and was taken off the line after one day so the kitchen workflow could be redesigned round it.', where: 'CaliBurger, Pasadena, USA', year: 2018, source: 'https://www.digitaltrends.com/cool-tech/flippy-burger-flipping-robot-shut-down' },
  'kitchen-island': { what: 'Miso Robotics\' Flippy started cooking burgers at CaliBurger and was taken off the line after one day so the kitchen workflow could be redesigned round it.', where: 'CaliBurger, Pasadena, USA', year: 2018, source: 'https://www.digitaltrends.com/cool-tech/flippy-burger-flipping-robot-shut-down' },
  'washroom-indian': { what: 'Somatic built a robot that cleans commercial restrooms on its own, with tasks trained in virtual reality.', where: 'USA', year: 2020, source: 'https://techcrunch.com/2020/03/04/this-bathroom-cleaning-robot-is-trained-in-vr-to-clean-up-after-you' },
  'washroom-accessible': { what: 'Somatic built a robot that cleans commercial restrooms on its own, with tasks trained in virtual reality.', where: 'USA', year: 2020, source: 'https://techcrunch.com/2020/03/04/this-bathroom-cleaning-robot-is-trained-in-vr-to-clean-up-after-you' },
  'campus-restroom': { what: 'Somatic built a robot that cleans commercial restrooms on its own, with tasks trained in virtual reality.', where: 'USA', year: 2020, source: 'https://techcrunch.com/2020/03/04/this-bathroom-cleaning-robot-is-trained-in-vr-to-clean-up-after-you' },
  'street-crossing': { what: 'Starship Technologies\' six-wheeled robots deliver groceries on public footpaths and cross roads; in an icy spell local people had to free robots stuck on the pavement.', where: 'Cambridge, UK', year: 2022, source: 'https://www.nhpr.org/2022-12-19/icy-weather-in-cambridge-england-interferes-with-delivery-robots-path' },
  'footpath-delivery': { what: 'Starship robots delivered food on campus footpaths until an accessibility incident paused them.', where: 'University of Pittsburgh, USA', year: 2019, source: 'https://pittnews.com/article/151679/news/pitt-pauses-testing-of-starship-robots-due-to-safety-concerns/amp' },
  'car-park': { what: 'Stanley Robotics\' "Stan" robots moved and parked cars in an outdoor car park at Lyon-Saint Exupéry airport.', where: 'Lyon, France', year: 2019, source: 'https://www.internationalairportreview.com/news/82979/lyon-airports-new-robotic-car-parking/' },
  'campus-computer-lab': { what: 'Starship robots ran food deliveries across the University of Pittsburgh campus.', where: 'University of Pittsburgh, USA', year: 2019, source: 'https://pittnews.com/article/151679/news/pitt-pauses-testing-of-starship-robots-due-to-safety-concerns/amp' },
  'campus-classroom': { what: 'KTCT Higher Secondary School introduced "Iris", a humanoid AI teaching robot that moves round the classroom and answers students\' questions.', where: 'Thiruvananthapuram, Kerala, India', year: 2024, source: 'https://www.deccanherald.com/india/kerala/kerala-unveils-first-ai-teacher-in-a-school-2927854' },
  'maintenance-workshop': { what: 'National Grid used Boston Dynamics\' Spot to walk inspection rounds and read equipment at a high-voltage converter station, keeping staff out of danger.', where: 'National Grid, UK', year: 2022, source: 'https://www.nationalgrid.com/stories/grid-work-stories/spot-robot-dog-carries-out-safety-inspections' },
  'campus-library': { what: 'A*STAR\'s AuRoSS robot scanned library shelves at night to find misplaced books.', where: 'Singapore', year: 2016, source: 'https://research.a-star.edu.sg/articles/highlights/high-tech-librarian-knows-its-books/' },
  'campus-canteen': { what: 'A Chennai restaurant used robot waiters to carry food from the kitchen to the tables.', where: 'Chennai, India', year: 2017, source: 'https://globalnews.ca/news/3922380/restaurant-in-india-replaces-waiters-with-robots' },
  'hospital-ward': { what: 'Karmi-Bot carried food and medicines to COVID-19 patients in the isolation ward of Government Medical College, Ernakulam, cutting staff exposure.', where: 'Ernakulam, Kerala, India', year: 2020, source: 'https://www.thenewsminute.com/kerala/watch-robot-deployed-ernakulam-medical-college-serve-food-covid-19-patients-123355' },
  'operating-theatre': { what: 'UVD Robots\' autonomous ultraviolet robots disinfected patient rooms and operating theatres in hospitals during COVID-19.', where: 'Hospitals in China and Europe', year: 2020, source: 'https://spectrum.ieee.org/autonomous-robots-are-helping-kill-coronavirus-in-hospitals' },
  'office-delivery': { what: 'Savioke\'s Relay robot delivers to people in offices and hotels, using lifts to change floors.', where: 'USA', year: 2021, source: 'https://www.businesswire.com/news/home/20211214006336/en/Savioke-Announces-Relay-a-Next-Generation-Service-Robot-for-Hotels-Offices-and-Foodservice-Operations' },
  'convenience-store': { what: '"Marty" robots patrolled supermarket aisles reporting spills and hazards.', where: 'Giant Food Stores, USA', year: 2019, source: 'https://fortune.com/2019/01/15/giant-food-stores-robot-marty/' },
  'warehouse-picking': { what: 'A collision between three robots on Ocado\'s automated grid started a fire that closed its Erith fulfilment centre and cancelled orders.', where: 'Erith, London, UK', year: 2021, source: 'https://www.theregister.com/2021/07/19/ocado_robot_crash/' },
  'assembly-cell': { what: 'A contractor setting up a stationary robot inside its safety cage was killed at Volkswagen\'s Baunatal plant, a case cited for strict cell guarding and lock-out rules.', where: 'Baunatal, Germany', year: 2015, source: 'https://www.nbcnews.com/news/world/robot-crushes-contractor-death-vw-motor-plant-germany-n385541' },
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
