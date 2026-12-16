import type { TrainingPoint } from '../types';

/** Small dependency-free line chart for the learning curve (SVG). */
export function LearningChart({ points }: { points: TrainingPoint[] }) {
  const W = 300;
  const H = 150;
  const P = { l: 34, r: 34, t: 10, b: 22 };
  if (points.length < 2) return <div className="chart-empty">The learning curve appears here while training runs.</div>;
  const xs = points.map((p) => p.steps);
  const rs = points.map((p) => p.meanReturn);
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs);
  const r0 = Math.min(0, ...rs);
  const r1 = Math.max(1, ...rs);
  const X = (v: number) => P.l + ((v - x0) / Math.max(x1 - x0, 1)) * (W - P.l - P.r);
  const Yr = (v: number) => H - P.b - ((v - r0) / Math.max(r1 - r0, 1e-9)) * (H - P.t - P.b);
  const Ys = (v: number) => H - P.b - v * (H - P.t - P.b);
  const line = (f: (p: TrainingPoint) => number, y: (v: number) => number) => points.map((p, i) => `${i ? 'L' : 'M'}${X(p.steps).toFixed(1)},${y(f(p)).toFixed(1)}`).join(' ');
  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Learning curve">
      <line x1={P.l} x2={W - P.r} y1={H - P.b} y2={H - P.b} className="axis" />
      <line x1={P.l} x2={P.l} y1={P.t} y2={H - P.b} className="axis" />
      <text x={P.l - 4} y={P.t + 8} className="tick" textAnchor="end">{r1.toFixed(0)}</text>
      <text x={P.l - 4} y={H - P.b} className="tick" textAnchor="end">{r0.toFixed(0)}</text>
      <text x={W - P.r + 4} y={P.t + 8} className="tick">100%</text>
      <text x={W - P.r + 4} y={H - P.b} className="tick">0%</text>
      <text x={W - P.r} y={H - 6} className="tick" textAnchor="end">{(x1 / 1000).toFixed(0)}k steps</text>
      <path d={line((p) => p.meanReturn, Yr)} className="series-return" />
      <path d={line((p) => p.successRate, Ys)} className="series-success" />
      <path d={line((p) => p.collisionRate, Ys)} className="series-collision" />
    </svg>
  );
}
