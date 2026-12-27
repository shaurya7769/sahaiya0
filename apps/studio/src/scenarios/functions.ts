// What each NVIDIA SimReady asset is for in a simulation: its role, how it behaves physically
// (fixed in place, pushable, pickable), its mass, and how a robot uses it (from the front, from
// any side within arm's reach, or not at all). Scenarios place objects with these profiles, the
// design checks prove each usable object can actually be reached and used, and RL trains on the
// spots where the robot uses them.

import type { PhysicsSpec } from '../types';

export type Role =
  | 'appliance' | 'fixture' | 'storage' | 'seating' | 'surface' | 'bed' | 'dock' | 'container'
  | 'pickable' | 'cart' | 'safety' | 'barrier' | 'machine' | 'decor' | 'equipment';

export type Use =
  /** The robot stands in front of it, facing it (open, load, operate, wash, sit). */
  | 'front'
  /** A small object: a manipulator picks it up from any side within arm's reach. */
  | 'reach'
  /** Approached from whichever side is free (tables, beds, pallets, chairs). */
  | 'side'
  /** Not something the robot interacts with (decor, barriers, wall-mounted overhead items). */
  | 'none';

export interface AssetFunction {
  role: Role;
  /** What the robot does with it, as a short verb phrase. */
  does: string;
  body: PhysicsSpec['body'];
  /** kg, for dynamic bodies (pushable furniture, carts, pickable items). */
  mass?: number;
  use: Use;
}

const F = (role: Role, does: string, body: PhysicsSpec['body'], use: Use, mass?: number): AssetFunction => ({ role, does, body, use, mass });

export const FUNCTION: Record<string, AssetFunction> = {
  // Home
  'armchair-grey': F('seating', 'bring an item to a seated person', 'dynamic', 'side', 25),
  'armchair-b': F('seating', 'bring an item to a seated person', 'dynamic', 'side', 30),
  'sofa-c': F('seating', 'bring an item to a seated person', 'fixed', 'side'),
  'coffee-table': F('surface', 'place or clear items', 'dynamic', 'side', 15),
  'bedside-table': F('storage', 'fetch from the drawer', 'fixed', 'front'),
  desk: F('surface', 'deliver to the desk', 'fixed', 'side'),
  tv: F('appliance', 'switch on, dust', 'fixed', 'front'),
  humidifier: F('appliance', 'refill water', 'dynamic', 'front', 4),
  heater: F('appliance', 'switch on or off', 'dynamic', 'front', 6),
  'water-cooler': F('appliance', 'fill a cup', 'fixed', 'front'),
  vase: F('decor', 'decor', 'fixed', 'none'),
  'bedside-lamp': F('decor', 'switch the lamp', 'fixed', 'none'),
  toilet: F('fixture', 'clean the toilet', 'fixed', 'front'),
  washbasin: F('fixture', 'wash, refill soap', 'fixed', 'front'),
  'kitchen-counter': F('surface', 'prep food, wash at the sink', 'fixed', 'front'),
  'kitchen-island': F('surface', 'plate and serve', 'fixed', 'side'),
  kitchenette: F('appliance', 'cook on the hob', 'fixed', 'front'),
  'coffee-station': F('appliance', 'make coffee', 'fixed', 'front'),
  fridge: F('appliance', 'open, take out, put away food', 'fixed', 'front'),
  'fridge-b': F('appliance', 'open, take out, put away food', 'fixed', 'front'),
  dishwasher: F('appliance', 'load and unload dishes', 'fixed', 'front'),
  extractor: F('appliance', 'overhead extractor', 'fixed', 'none'),
  toaster: F('appliance', 'make toast', 'dynamic', 'reach', 2),
  kettle: F('appliance', 'boil water', 'dynamic', 'reach', 1.2),
  'catering-trolley': F('cart', 'push to serve', 'dynamic', 'side', 30),
  // Office and campus
  'office-chair': F('seating', 'tuck in or move the chair', 'dynamic', 'none', 12),
  'office-chair-black': F('seating', 'tuck in or move the chair', 'dynamic', 'none', 10),
  monitor: F('equipment', 'desk equipment', 'fixed', 'none'),
  printer: F('machine', 'collect printouts, load paper', 'fixed', 'front'),
  'file-cabinet': F('storage', 'file or fetch documents', 'fixed', 'front'),
  'file-cabinet-tall': F('storage', 'store or fetch', 'fixed', 'front'),
  'desktop-pc': F('equipment', 'desk equipment', 'fixed', 'none'),
  'bin-office': F('container', 'empty the bin', 'dynamic', 'side', 2),
  'bin-recycling': F('container', 'drop sorted waste', 'fixed', 'front'),
  'vending-coffee': F('machine', 'buy and collect a coffee', 'fixed', 'front'),
  'vending-snacks': F('machine', 'buy and collect a snack', 'fixed', 'front'),
  // Hospital
  'hospital-bed': F('bed', 'deliver to the bedside', 'fixed', 'side'),
  'bed-head-unit': F('fixture', 'bed services', 'fixed', 'none'),
  'iv-pole': F('equipment', 'move the drip stand', 'dynamic', 'none', 6),
  'drug-cabinet': F('storage', 'collect medicines', 'fixed', 'front'),
  'visitor-chair': F('seating', 'move the chair', 'dynamic', 'none', 8),
  'privacy-screen': F('barrier', 'screen between beds', 'dynamic', 'none', 12),
  'medical-cart': F('cart', 'fetch supplies', 'dynamic', 'front', 35),
  'computer-cart': F('cart', 'bring the workstation', 'dynamic', 'front', 25),
  'cleaning-trolley': F('cart', 'collect cleaning kit', 'dynamic', 'front', 30),
  'trash-trolley': F('container', 'drop waste', 'dynamic', 'front', 25),
  wheelchair: F('cart', 'fetch the wheelchair', 'dynamic', 'front', 15),
  'scrub-sink': F('fixture', 'scrub in', 'fixed', 'front'),
  'surgical-table': F('bed', 'hand over at the table', 'fixed', 'side'),
  anesthesia: F('machine', 'deliver to the anaesthetist', 'fixed', 'front'),
  'surgeon-chair': F('seating', 'move the stool', 'dynamic', 'none', 8),
  'patient-chair': F('seating', 'deliver to the patient', 'dynamic', 'side', 40),
  'instrument-trolley': F('cart', 'collect or return instruments', 'dynamic', 'front', 20),
  stool: F('seating', 'move the stool', 'dynamic', 'none', 6),
  'mobile-cart': F('cart', 'fetch supplies', 'dynamic', 'front', 20),
  // Warehouse and industry
  'rack-empty': F('storage', 'put away a pallet', 'fixed', 'front'),
  'rack-loaded': F('storage', 'pick from a bay', 'fixed', 'front'),
  'rack-loaded-b': F('storage', 'pick from a bay', 'fixed', 'front'),
  'shelf-heavy': F('storage', 'pick from the shelf', 'fixed', 'front'),
  'shelf-basic': F('storage', 'pick from the shelf', 'fixed', 'front'),
  pallet: F('container', 'load the pallet', 'dynamic', 'side', 25),
  'pallet-loaded': F('container', 'move the load', 'dynamic', 'side', 300),
  'pallet-loaded-b': F('container', 'move the load', 'dynamic', 'side', 350),
  'crate-blue': F('pickable', 'carry the crate', 'dynamic', 'reach', 3),
  box: F('pickable', 'carry the box', 'dynamic', 'reach', 1),
  forklift: F('machine', 'pallet stacker (moving hazard)', 'fixed', 'none'),
  'pallet-jack': F('cart', 'pallet jack', 'dynamic', 'none', 70),
  'hand-truck': F('cart', 'hand truck', 'dynamic', 'none', 15),
  'luggage-cart': F('cart', 'load the cart', 'dynamic', 'side', 30),
  conveyor: F('machine', 'load or unload totes', 'fixed', 'side'),
  'packing-table': F('surface', 'drop items to pack', 'fixed', 'side'),
  'robot-charger': F('dock', 'dock and charge', 'fixed', 'front'),
  fence: F('barrier', 'guarding', 'fixed', 'none'),
  barricade: F('barrier', 'temporary barrier', 'dynamic', 'none', 8),
  'rail-guard': F('barrier', 'rack end protection', 'fixed', 'none'),
  'rolling-ladder': F('equipment', 'rolling ladder', 'dynamic', 'none', 40),
  lockers: F('storage', 'store personal items', 'fixed', 'front'),
  'extinguisher-stand': F('safety', 'fetch the extinguisher', 'fixed', 'front'),
  'first-aid-trolley': F('safety', 'fetch first aid', 'dynamic', 'front', 25),
  'spill-kit': F('safety', 'fetch the spill kit', 'dynamic', 'front', 30),
  workbench: F('storage', 'fetch or return tools', 'fixed', 'front'),
  'workbench-b': F('surface', 'deliver parts, assemble', 'fixed', 'front'),
  'bench-vise': F('equipment', 'hold the workpiece', 'fixed', 'none'),
  'tool-cabinet': F('storage', 'fetch or return tools', 'dynamic', 'front', 60),
  'bin-cart': F('cart', 'restock parts bins', 'dynamic', 'front', 30),
  'tier-cart': F('cart', 'restock parts bins', 'dynamic', 'front', 25),
  'lift-table': F('machine', 'raise the load', 'dynamic', 'front', 80),
  compressor: F('machine', 'compressed air supply', 'fixed', 'none'),
  'steel-table': F('surface', 'place or pick items', 'fixed', 'side'),
  'utility-cart': F('cart', 'carry materials', 'dynamic', 'front', 20),
  eyewash: F('safety', 'emergency eyewash and shower', 'fixed', 'front'),
  'flammables-cabinet': F('storage', 'store flammables', 'fixed', 'front'),
  'safety-gate': F('barrier', 'gate to the cell', 'fixed', 'none'),
  'storage-box': F('pickable', 'carry the box', 'dynamic', 'reach', 2),
  'tote-yellow': F('pickable', 'carry the tote', 'dynamic', 'reach', 2),
  parcel: F('pickable', 'deliver the parcel', 'dynamic', 'reach', 1.5),
  // Washrooms
  'wall-toilet': F('fixture', 'clean the toilet', 'fixed', 'front'),
  urinal: F('fixture', 'clean the urinal', 'fixed', 'front'),
  'wall-mirror': F('fixture', 'wipe the mirror', 'fixed', 'none'),
  'hand-dryer': F('appliance', 'dry hands', 'fixed', 'none'),
  'soap-dispenser': F('fixture', 'refill soap', 'fixed', 'none'),
  'paper-holder': F('fixture', 'refill paper', 'fixed', 'none'),
  'wall-sink': F('fixture', 'wash, clean the basin', 'fixed', 'front'),
  // Outdoor
  'bin-wheeled': F('container', 'take the bin out', 'dynamic', 'front', 15),
  'bin-street': F('container', 'empty the litter bin', 'fixed', 'front'),
  'road-barrier': F('barrier', 'road works barrier', 'fixed', 'none'),
  'metal-fence': F('barrier', 'crowd barrier', 'fixed', 'none'),
  // Small items a manipulator picks and places
  notebook: F('pickable', 'pick up, hand over', 'dynamic', 'reach', 0.3),
  'paper-stack': F('pickable', 'collect printouts', 'dynamic', 'reach', 0.5),
  pan: F('pickable', 'pick up, put on the hob', 'dynamic', 'reach', 1.1),
  'cutting-board': F('pickable', 'pick up, place', 'dynamic', 'reach', 0.8),
  mug: F('pickable', 'pick up, serve', 'dynamic', 'reach', 0.35),
  plate: F('pickable', 'pick up, serve', 'dynamic', 'reach', 0.3),
  bowl: F('pickable', 'pick up, serve', 'dynamic', 'reach', 0.3),
  'cup-paper': F('pickable', 'pick up, serve', 'dynamic', 'reach', 0.05),
  book: F('pickable', 'pick up, shelve', 'dynamic', 'reach', 0.6),
};

export function functionOf(id: string): AssetFunction {
  return FUNCTION[id] ?? F('decor', 'scenery', 'fixed', 'none');
}

/** Human-readable role names for the UI. */
export const ROLE_LABEL: Record<Role, string> = {
  appliance: 'Appliance', fixture: 'Fixture', storage: 'Storage', seating: 'Seating', surface: 'Work surface',
  bed: 'Bed or table', dock: 'Dock', container: 'Container', pickable: 'Pickable item', cart: 'Cart or trolley',
  safety: 'Safety point', barrier: 'Barrier', machine: 'Machine', decor: 'Decor', equipment: 'Equipment',
};
