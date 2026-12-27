// Instances: variations of a catalogue world for training and demos. The layout stays the
// one designed for the purpose; an instance adds people, floor clutter or night lighting at
// seeded random spots, and keeps only the additions that leave every design check passing,
// so every instance is still a valid, solvable task.

import type { Project } from '../types';
import { mulberry32 } from '../rl/env';
import { checkScenario } from './checks';
import { Plan, buildPlan } from './plan';

export type InstanceKind = 'standard' | 'busy' | 'cluttered' | 'night';

export const INSTANCES: { id: InstanceKind; label: string; about: string }[] = [
  { id: 'standard', label: 'Standard', about: 'The world as designed: empty of people, tidy floor, daylight.' },
  { id: 'busy', label: 'Busy', about: 'People standing in the space, as at a busy hour. The robot has to route round them.' },
  { id: 'cluttered', label: 'Cluttered', about: 'Bags, boxes and bins left on the floor, the way real sites look.' },
  { id: 'night', label: 'Night shift', about: 'Dim lighting and a couple of staff: the off-hours cleaning or restocking run.' },
];

const PEOPLE = ['#3d5a80', '#9c6644', '#6d597a', '#2a9d8f', '#e07a5f', '#5c677d'];
const CLUTTER: [string, number, number, number, string][] = [
  ['Bag on the floor', 0.4, 0.25, 0.35, '#4a4e69'],
  ['Cardboard box', 0.45, 0.35, 0.3, '#c8a27a'],
  ['Laundry basket', 0.45, 0.45, 0.4, '#d9d9d9'],
  ['Water bottle crate', 0.35, 0.3, 0.3, '#3a86ff'],
];

/** Build a world as the given instance. `seed` picks a different arrangement. */
export function buildInstance(make: () => Plan, kind: InstanceKind = 'standard', seed = 1): Project {
  const base = make();
  if (kind === 'standard') return buildPlan(base);
  const area = base.o.w * base.o.d;
  const people = kind === 'busy' ? Math.max(2, Math.min(8, Math.round(area / 20))) : kind === 'night' ? 2 : 0;
  const clutter = kind === 'cluttered' ? Math.max(2, Math.min(8, Math.round(area / 15))) : 0;
  const rand = mulberry32(seed * 7919 + people * 31 + clutter);
  type Add = { name: string; x: number; y: number; w: number; d: number; h: number; color: string; shape: 'box' | 'cylinder' };
  const kept: Add[] = [];
  const build = (extra: Add[]) => {
    const p = make();
    for (const a of extra) p.box(a.name, a.x, a.y, a.w, a.d, a.h, a.color, { shape: a.shape });
    return p;
  };
  const keep = (n: number, mk: () => Add) => {
    let placed = 0;
    for (let tries = 0; tries < n * 6 && placed < n; tries++) {
      const a = mk();
      const far = (x: number, y: number, m: number) => Math.hypot(a.x - x, a.y - y) > m;
      if (!far(base.o.start.x, base.o.start.y, 1.2) || !base.tasks.every((t) => far(t.x, t.y, 0.9))) continue;
      const p = buildPlan(build([...kept, a]));
      if (checkScenario(p).every((c) => c.ok)) {
        kept.push(a);
        placed++;
      }
    }
  };
  const spot = () => ({ x: 0.5 + rand() * (base.o.w - 1.0), y: 0.5 + rand() * (base.o.d - 1.0) });
  keep(people, () => ({ ...spot(), name: 'Person', w: 0.5, d: 0.5, h: 1.7, color: PEOPLE[Math.floor(rand() * PEOPLE.length)], shape: 'cylinder' }));
  keep(clutter, () => {
    const [name, w, d, h, color] = CLUTTER[Math.floor(rand() * CLUTTER.length)];
    return { ...spot(), name, w, d, h, color, shape: 'box' };
  });
  const p = buildPlan(build(kept));
  const label = INSTANCES.find((i) => i.id === kind)!.label;
  p.name = `${p.name} (${label}${seed > 1 ? ` #${seed}` : ''})`;
  if (p.scenario) {
    p.scenario.instance = { kind, seed, people: kept.filter((k) => k.name === 'Person').length, clutter: kept.filter((k) => k.name !== 'Person').length };
    p.scenario.notes = [...p.scenario.notes, `Instance "${label}"${seed > 1 ? ` (arrangement ${seed})` : ''}: ${INSTANCES.find((i) => i.id === kind)!.about} Every added item was kept only if all design checks still pass.`];
  }
  if (kind === 'night') {
    p.environment = { ...p.environment, environmentIntensity: 0.25, backgroundColor: '#1b2433', fogDensity: 0 };
    for (const e of p.entities) if (e.kind === 'light') e.intensity *= e.lightType === 'ambient' || e.lightType === 'hemisphere' ? 0.3 : 0.5;
  }
  return p;
}
