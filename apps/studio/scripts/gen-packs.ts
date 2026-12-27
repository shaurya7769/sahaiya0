// Regenerates apps/sim/packs/*.json from the Sim Studio scenario catalogue, so the marketplace
// replay simulator and the studio share one set of real-size layouts.
// Run: npx vite-node scripts/gen-packs.ts   (from apps/studio)

import { writeFileSync } from 'node:fs';
import { SCENARIOS, buildScenario } from '../src/scenarios/catalog';
import { projectToWorldPack, type WorldPack } from '../src/export/world';

/** Service category and who does the work, per pack (the replay simulator plays back real jobs). */
const SERVICE: Record<string, { category: string; actor?: WorldPack['actors'][number]; seed?: number }> = {
  // Human providers for today's marketplace categories; robots for the future-scenario packs.
  'home-cleaning-2bhk': { category: 'house-cleaning', actor: { id: 'provider', role: 'provider', radiusM: 0.25, speedMps: 1.1 }, seed: 42 },
  'home-cooking-kitchen': { category: 'home-cooking', actor: { id: 'provider', role: 'provider', radiusM: 0.25, speedMps: 0.8 }, seed: 7 },
  'corridor-delivery': { category: 'bike-taxi', seed: 3 },
  'warehouse-picking': { category: 'logistics', seed: 11 },
  'hospital-ward': { category: 'hospital-logistics', seed: 5 },
  'office-delivery': { category: 'office-delivery', seed: 9 },
};

const out = new URL('../../sim/packs/', import.meta.url);
for (const s of SCENARIOS) {
  const p = buildScenario(s.id);
  const pack = projectToWorldPack(p);
  const svc = SERVICE[s.id] ?? { category: s.id };
  const ordered: WorldPack = {
    id: pack.id,
    version: pack.version,
    title: s.title,
    category: svc.category,
    source: pack.source,
    units: pack.units,
    frame: pack.frame,
    clock: { stepHz: 20, seed: svc.seed ?? pack.clock.seed },
    size: pack.size,
    start: pack.start,
    site: pack.site,
    taskPoints: pack.taskPoints,
    obstacles: pack.obstacles,
    actors: svc.actor ? [svc.actor] : pack.actors,
    goal: pack.goal,
    evaluator: pack.evaluator,
  };
  writeFileSync(new URL(`${s.id}.json`, out), JSON.stringify(ordered, null, 1) + '\n');
  console.log(`${s.id}: ${ordered.obstacles.length} obstacles, ${ordered.taskPoints.length} task points, ${ordered.size.w} x ${ordered.size.d} m`);
}
