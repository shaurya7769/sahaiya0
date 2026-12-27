// Design checks for a scenario: can the robot get from its dock to every task point with the
// required clearance, how narrow is the tightest passage, and does any furniture overlap?

import type { Project } from '../types';
import { cellOf, distanceField, occupancyGrid, robotRadius, type OccGrid } from './maps';
import { findAgent, findGoal, footprint, isObstacle } from '../rl/spec';

/** How far a mobile manipulator's arm reaches beyond its base, metres. */
export const ARM_REACH = 0.55;

export interface Check {
  name: string;
  ok: boolean;
  detail: string;
}

/** BFS over cells whose clearance is at least `need`; returns predecessor array (-1 = unreached). */
function reach(g: OccGrid, dist: Float32Array, start: number, need: number): Int32Array {
  const W = g.width, H = g.height;
  const prev = new Int32Array(W * H).fill(-1);
  const q = new Int32Array(W * H);
  let h = 0, t = 0;
  prev[start] = start;
  q[t++] = start;
  while (h < t) {
    const c = q[h++];
    const ci = c % W, cj = (c - ci) / W;
    for (let dj = -1; dj <= 1; dj++)
      for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const ni = ci + di, nj = cj + dj;
        if (ni < 0 || nj < 0 || ni >= W || nj >= H) continue;
        const n = nj * W + ni;
        if (prev[n] >= 0 || dist[n] < need) continue;
        prev[n] = c;
        q[t++] = n;
      }
  }
  return prev;
}

/** Nearest cell to `c` within `maxM` metres that the robot can stand on. */
function nearestStandable(g: OccGrid, dist: Float32Array, c: number, need: number, maxM: number): number {
  const W = g.width;
  const ci = c % W, cj = (c - ci) / W;
  const R = Math.ceil(maxM / g.res);
  let best = -1, bd = Infinity;
  for (let dj = -R; dj <= R; dj++)
    for (let di = -R; di <= R; di++) {
      const ni = ci + di, nj = cj + dj;
      if (ni < 0 || nj < 0 || ni >= W || nj >= g.height) continue;
      const n = nj * W + ni;
      const dd = Math.hypot(di, dj) * g.res;
      if (dist[n] >= need && dd <= maxM && dd < bd) {
        bd = dd;
        best = n;
      }
    }
  return best;
}

export function checkScenario(p: Project): Check[] {
  const s = p.scenario;
  const out: Check[] = [];
  if (!s) return out;
  const g = occupancyGrid(p, 0.05);
  const dist = distanceField(g);
  const r = robotRadius(p);
  const need = r + s.minClearance;
  out.push({ name: 'Robot fits', ok: true, detail: `footprint radius ${r.toFixed(2)} m + clearance ${s.minClearance} m = ${need.toFixed(2)} m needed from every obstacle` });
  const start = cellOf(g, s.start.x, s.start.z);
  const startOk = dist[start] >= need;
  out.push({ name: 'Dock is clear', ok: startOk, detail: startOk ? `${dist[start].toFixed(2)} m to the nearest obstacle` : `only ${dist[start].toFixed(2)} m to the nearest obstacle` });
  const prev = reach(g, dist, start, need);
  for (const t of s.taskPoints) {
    const c = cellOf(g, t.x, t.z);
    // A task at a counter or bed is served from the nearest spot the robot can stand on.
    const stand = dist[c] >= need ? c : nearestStandable(g, dist, c, need, 0.6);
    if (stand < 0) {
      out.push({ name: `Reach ${t.label}`, ok: false, detail: 'no free spot within 0.6 m of the task point' });
      continue;
    }
    if (prev[stand] < 0) {
      out.push({ name: `Reach ${t.label}`, ok: false, detail: 'blocked: no path from the dock with the required clearance' });
      continue;
    }
    let steps = 0, tight = Infinity, k = stand;
    while (k !== start && steps < 1e6) {
      tight = Math.min(tight, dist[k]);
      k = prev[k];
      steps++;
    }
    const pathLen = steps * g.res; // lower bound in cells; diagonal steps make it a little longer
    out.push({ name: `Reach ${t.label}`, ok: true, detail: `path about ${pathLen.toFixed(1)} m, tightest point ${(2 * tight).toFixed(2)} m wide` });
  }
  // Every object with a function must be usable: the robot can get to where it stands to use it
  // (in front of an appliance, cabinet or bed), or within arm's reach of a small item.
  const fns = s.functions ?? [];
  if (fns.length) {
    // the item sits on a surface; the arm reaches ARM_REACH past the base plus a little over the edge
    const reachArm = need + ARM_REACH + 0.2;
    const bad: string[] = [];
    for (const f of fns) {
      const tol = f.use === 'reach' ? reachArm : 0.3;
      const ok = f.stands.some((p0) => {
        const c = cellOf(g, p0.x, p0.z);
        const stand = dist[c] >= need ? c : nearestStandable(g, dist, c, need, tol);
        return stand >= 0 && prev[stand] >= 0;
      });
      if (!ok) bad.push(`${f.name} (${f.does})`);
    }
    out.push({
      name: 'Every object usable',
      ok: bad.length === 0,
      detail: bad.length ? `cannot reach: ${bad.slice(0, 5).join('; ')}${bad.length > 5 ? ` and ${bad.length - 5} more` : ''}` : `${fns.length} objects: the robot can reach each one to use it`,
    });
  }
  // Furniture overlap (walls excluded: furniture is meant to touch them)
  const agent = findAgent(p), goal = findGoal(p);
  const boxes = p.entities
    .filter((e) => isObstacle(e, p, agent?.id, goal?.id) && !e.name.startsWith('Wall') && e.kind !== 'robot')
    .map((e) => ({ e, f: footprint(e, p) }))
    .filter((x): x is { e: typeof x.e; f: { x: number; z: number; hw: number; hd: number; yaw: number; label?: string } } => !!x.f && !('r' in x.f));
  const overlaps: string[] = [];
  for (let i = 0; i < boxes.length; i++)
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i].f, b = boxes[j].f;
      const ea = aabb(a), eb = aabb(b);
      const ox = Math.min(ea[1], eb[1]) - Math.max(ea[0], eb[0]);
      const oz = Math.min(ea[3], eb[3]) - Math.max(ea[2], eb[2]);
      // a small item resting on furniture lies inside its footprint: that is not a clash
      const inside = (u: number[], v: number[]) => u[0] >= v[0] - 0.01 && u[1] <= v[1] + 0.01 && u[2] >= v[2] - 0.01 && u[3] <= v[3] + 0.01;
      if (inside(ea, eb) || inside(eb, ea)) continue;
      if (ox > 0.03 && oz > 0.03) overlaps.push(`${boxes[i].e.name} / ${boxes[j].e.name}`);
    }
  out.push({ name: 'No furniture overlaps', ok: overlaps.length === 0, detail: overlaps.length ? overlaps.slice(0, 6).join('; ') : `${boxes.length} pieces checked` });
  return out;
}

function aabb(f: { x: number; z: number; hw: number; hd: number; yaw: number }): [number, number, number, number] {
  const c = Math.abs(Math.cos(f.yaw)), s = Math.abs(Math.sin(f.yaw));
  const ex = f.hw * c + f.hd * s, ez = f.hw * s + f.hd * c;
  return [f.x - ex, f.x + ex, f.z - ez, f.z + ez];
}
