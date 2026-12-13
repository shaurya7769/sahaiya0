# apps/sim

Browser simulator for SAHAIYA (Vite + TypeScript + Three.js + Rapier). It replays a job's recorded
`JobEvent` stream inside a **World Pack** scenario and produces a run report: scenario version,
seed, metrics, pass/fail checks and a digest of the trace.

```bash
npm run dev        # viewer on http://127.0.0.1:5186
npm test           # 8 engine and contract tests
npm run replay -- --pack home-cleaning-2bhk --job jobs/completed.json [--seed 7] [--out report.json]
SAHAIYA_TOKEN=<jwt> npm run replay -- --pack home-cleaning-2bhk --job-id <id> --api http://127.0.0.1:3000
```

`replay` exits with code 1 when any check fails, so it can gate CI.

## How a replay works

| Job event | What the simulated provider does |
| --- | --- |
| `start` | Walks from the entrance to the site, then visits every task point and works there for a seeded time inside its `dwellS` range |
| `requestRework` | Returns to one seeded task point and works half the usual time |
| `submitCompletion` | Walks back to the site |
| anything else | Recorded on the timeline; no movement |

- **Paths**: grid A* (0.1 m cells) with obstacles inflated by the actor radius plus the required clearance. No corner cutting.
- **Physics**: Rapier holds the static furniture and boundary walls. Each 1/`stepHz` step queries the true distance from the actor to the nearest collider, so the clearance check uses the physics engine, not the planner's own grid.
- **Determinism**: fixed step and a seeded generator (mulberry32). The same pack, job and seed always give the same digest; a different seed changes walking pace and dwell times.

## Checks in the run report

| Check | Passes when |
| --- | --- |
| `job-replayed` | The job has at least one recorded event |
| `no-contact` | No step overlaps an obstacle or wall |
| `clearance` | Minimum clearance is at least `evaluator.minClearanceM` |
| `on-site-time` | Total work time is within `evaluator.maxTaskTimeS` |

## World Packs

Packs live in `packs/` and must match `packages/contracts/schemas/world-pack.schema.json`
(metres, ENU frame, versioned, seeded). The loader also rejects points off the floor and reversed
dwell ranges. Bundled packs: a 2BHK deep clean, a home kitchen cooking visit and a narrow-corridor
delivery robot.

Isaac Sim, ROS 2 and Unreal stay as future adapters: they would consume the same World Pack and
job event contracts.
