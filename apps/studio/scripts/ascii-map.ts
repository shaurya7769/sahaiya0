// Debug helper: prints a scenario's occupancy map with the robot's clearance.
// npx vite-node scripts/ascii-map.ts <scenario-id>
import { buildScenario } from '../src/scenarios/catalog';
import { cellOf, distanceField, occupancyGrid, robotRadius } from '../src/scenarios/maps';
const p = buildScenario(process.argv[2]);
const g = occupancyGrid(p, 0.1);
const dist = distanceField(g);
const need = robotRadius(p) + p.scenario!.minClearance;
const marks = new Map<number, string>();
marks.set(cellOf(g, p.scenario!.start.x, p.scenario!.start.z), 'D');
p.scenario!.taskPoints.forEach((t, i) => marks.set(cellOf(g, t.x, t.z), String(i + 1)));
for (let j = 0; j < g.height; j++) {
  let row = '';
  for (let i = 0; i < g.width; i++) {
    const c = j * g.width + i;
    row += marks.get(c) ?? (g.occ[c] ? '#' : dist[c] < need ? '+' : '.');
  }
  console.log(row);
}
console.log('need', need.toFixed(2), 'res', g.res, 'minX', g.minX, 'minZ', g.minZ);
