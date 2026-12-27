import type { Obstacle, Point } from './types';

/**
 * Grid A* over the floor plan with obstacles inflated by `inflate` metres.
 * Deterministic: ties are broken by insertion order, so the same inputs give the same path.
 */
export class GridPlanner {
  private readonly cols: number;
  private readonly rows: number;
  private readonly blocked: Uint8Array;

  constructor(
    private readonly size: { w: number; d: number },
    obstacles: Obstacle[],
    inflate: number,
    private readonly res = 0.1,
  ) {
    this.cols = Math.ceil(size.w / res);
    this.rows = Math.ceil(size.d / res);
    this.blocked = new Uint8Array(this.cols * this.rows);
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const x = (c + 0.5) * res;
        const z = (r + 0.5) * res;
        const nearEdge = x < inflate || z < inflate || x > size.w - inflate || z > size.d - inflate;
        // True distance to each box, so corners are rounded rather than squared off.
        const hit = obstacles.some((o) => Math.hypot(Math.max(Math.abs(x - o.x) - o.w / 2, 0), Math.max(Math.abs(z - o.z) - o.d / 2, 0)) <= inflate);
        if (nearEdge || hit) this.blocked[r * this.cols + c] = 1;
      }
    }
  }

  private cell(p: Point): number {
    const c = Math.min(this.cols - 1, Math.max(0, Math.floor(p.x / this.res)));
    const r = Math.min(this.rows - 1, Math.max(0, Math.floor(p.z / this.res)));
    return r * this.cols + c;
  }

  private center(i: number): Point {
    return { x: ((i % this.cols) + 0.5) * this.res, z: (Math.floor(i / this.cols) + 0.5) * this.res };
  }

  /** Free cells connected to `from` (flood fill), so targets snap to a spot the actor can reach. */
  private connected(from: number): Uint8Array {
    const mark = new Uint8Array(this.blocked.length);
    mark[from] = 1;
    const queue = [from];
    for (let h = 0; h < queue.length; h++) {
      for (const n of this.neighbours(queue[h])) {
        if (mark[n]) continue;
        mark[n] = 1;
        queue.push(n);
      }
    }
    return mark;
  }

  /** Nearest free cell (breadth-first), for targets that sit next to furniture. With `within`, only cells in that set count. */
  private nearestFree(i: number, within?: Uint8Array): number {
    const ok = (n: number) => !this.blocked[n] && (!within || within[n] === 1);
    if (ok(i)) return i;
    const seen = new Set([i]);
    const queue = [i];
    while (queue.length) {
      const cur = queue.shift()!;
      for (const n of this.neighbours(cur, true)) {
        if (seen.has(n)) continue;
        if (ok(n)) return n;
        seen.add(n);
        queue.push(n);
      }
    }
    throw new Error('No free space in this world');
  }

  private *neighbours(i: number, includeBlocked = false): Generator<number> {
    const c = i % this.cols;
    const r = Math.floor(i / this.cols);
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const nc = c + dc;
      const nr = r + dr;
      if (nc < 0 || nr < 0 || nc >= this.cols || nr >= this.rows) continue;
      const n = nr * this.cols + nc;
      if (!includeBlocked && this.blocked[n]) continue;
      // No corner cutting past a blocked cell.
      if (!includeBlocked && dc && dr && (this.blocked[r * this.cols + nc] || this.blocked[nr * this.cols + c])) continue;
      yield n;
    }
  }

  plan(from: Point, to: Point): Point[] {
    const start = this.nearestFree(this.cell(from));
    const goal = this.nearestFree(this.cell(to), this.connected(start));
    const g = new Map<number, number>([[start, 0]]);
    const came = new Map<number, number>();
    const open: { i: number; f: number }[] = [{ i: start, f: 0 }];
    const h = (i: number) => {
      const a = this.center(i);
      const b = this.center(goal);
      return Math.hypot(a.x - b.x, a.z - b.z);
    };
    const closed = new Set<number>();
    while (open.length) {
      let best = 0;
      for (let k = 1; k < open.length; k++) if (open[k].f < open[best].f) best = k;
      const { i } = open.splice(best, 1)[0];
      if (i === goal) break;
      if (closed.has(i)) continue;
      closed.add(i);
      for (const n of this.neighbours(i)) {
        const a = this.center(i);
        const b = this.center(n);
        const cost = g.get(i)! + Math.hypot(a.x - b.x, a.z - b.z);
        if (cost < (g.get(n) ?? Infinity)) {
          g.set(n, cost);
          came.set(n, i);
          open.push({ i: n, f: cost + h(n) });
        }
      }
    }
    if (start !== goal && !came.has(goal)) throw new Error('Target is unreachable');
    const path: Point[] = [];
    for (let cur: number | undefined = goal; cur !== undefined; cur = came.get(cur)) path.unshift(this.center(cur));
    return this.simplify(path);
  }

  /** Drops collinear points so the actor walks straight segments. */
  private simplify(path: Point[]): Point[] {
    if (path.length < 3) return path;
    const out = [path[0]];
    for (let k = 1; k < path.length - 1; k++) {
      const a = out[out.length - 1];
      const b = path[k];
      const c = path[k + 1];
      const cross = (b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x);
      if (Math.abs(cross) > 1e-9) out.push(b);
    }
    out.push(path[path.length - 1]);
    return out;
  }
}
