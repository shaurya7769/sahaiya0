# Roadmap

| Phase | Scope | Done when | Status |
| --- | --- | --- | --- |
| 1. Foundation | Monorepo, CI, Prisma schema, job state machine, jobs API, seed | Lint, types, 18 tests and build pass in CI | Done |
| 2. Transaction core | JWT auth (argon2), categories and listings, PostGIS discovery, request, quote revisions, accept creates job, OpenAPI | A full request-to-review journey passes end-to-end tests | Done |
| 3. App | Flutter app for customer, provider, admin; generated Dart client; job timeline | Journey works on Android emulator and in the browser | Done (web verified live; Android build needs the Android SDK, not run here) |
| 4. Trust and analytics | WebSocket chat, reviews, consent + location gating, ledger, provider analytics, admin disputes and audit view | Every dashboard number reconciles to fixture events | Done (backend) |
| 5. Simulation | `apps/sim` replays job events in World Packs, exports run reports | Same seed gives the same run report | Done (viewer verified live against the API) |
| 6. Bounded AI helper | Retrieval over the caller's own records with citations and refusals | Passes a 20-30 question evaluation set | Done (30/30 cases, see docs/assistant.md) |
| 7. Evaluation | Usability sessions, metrics from the synopsis, demo video, report | Ready for final review | Harness, results and usability kit done (docs/evaluation.md); demo guide in docs/demo-guide.md. Usability sessions and demo video are for the team to run |
| 8. Sim Studio | Web app: prompt-to-scene and prompt-to-robot (own API keys), NVIDIA asset library + USD bridge, imports (3D, media, projects, World Packs), robot builder, Rapier physics, PPO reinforcement learning, exports for every part | Exports load in MuJoCo and OpenUSD; Python env matches the browser env; PPO reaches the goal in tests | Done (apps/studio, tools/usd-bridge) |

Out of scope for the college build: real payments, live video, edge hardware, Isaac Sim, ROS 2.
