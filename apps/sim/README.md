# apps/sim (phase 5)

Browser simulator (Vite + TypeScript + Three.js + Rapier). Replays a job from its recorded
`JobEvent` stream inside a World Pack scenario and exports a run report (scenario version,
seed, evaluator result). World Packs follow `packages/contracts/schemas/world-pack.schema.json`.

The earlier SahAIya Sim Studio (`Documents\Codex\2026-08-28\ap\sahaiya-sim`) is the reference;
Unreal, Isaac Sim and ROS 2 stay as documented future adapters.
