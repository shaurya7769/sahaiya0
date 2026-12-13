export interface Point {
  x: number;
  z: number;
}

export interface Obstacle extends Point {
  w: number;
  d: number;
  h?: number;
  label: string;
}

export interface WorldPack {
  id: string;
  version: string;
  title: string;
  category?: string;
  source?: string;
  units: 'metre';
  frame: 'ENU';
  clock: { stepHz: number; seed: number };
  size: { w: number; d: number };
  start: Point;
  site: Point;
  taskPoints: (Point & { label: string; dwellS: [number, number] })[];
  obstacles: Obstacle[];
  actors: { id: string; role: 'provider' | 'customer' | 'robot'; radiusM: number; speedMps: number }[];
  goal: string;
  evaluator: { minClearanceM: number; maxTaskTimeS: number };
}

/** The subset of GET /api/v1/jobs/:id the simulator needs. */
export interface JobRecord {
  id: string;
  status: string;
  events: { action: string; toStatus: string; createdAt: string; note?: string | null }[];
}

export interface Sample {
  t: number;
  x: number;
  z: number;
  phase: string;
}

export interface Marker {
  t: number;
  action: string;
  label: string;
}

export interface Check {
  name: string;
  passed: boolean;
  detail: string;
}

export interface RunReport {
  scenario: { id: string; version: string; title: string };
  seed: number;
  jobId: string;
  eventsReplayed: number;
  metrics: { pathLengthM: number; travelTimeS: number; taskTimeS: number; totalTimeS: number; minClearanceM: number; contacts: number };
  checks: Check[];
  passed: boolean;
  /** FNV-1a digest of the sampled trace: identical inputs and seed give an identical digest. */
  digest: string;
}

export interface RunResult {
  report: RunReport;
  samples: Sample[];
  markers: Marker[];
}
