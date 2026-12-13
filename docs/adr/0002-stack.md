# ADR 0002: Technology stack

**Status:** accepted, 2026-12-13

| Concern | Choice | Main alternative considered | Reason |
| --- | --- | --- | --- |
| Client | Flutter (Android + web) | React Native, separate web app | One codebase for every role and platform; team already has a Flutter prototype |
| API | NestJS (TypeScript) | Express, FastAPI, Supabase | Module system matches the domain; DI makes services testable; built-in WebSocket gateway and OpenAPI |
| Database | PostgreSQL 16 + PostGIS | MongoDB, Firebase | Relational integrity for quotes, jobs and ledger; transactions; PostGIS for radius search |
| ORM | Prisma | TypeORM, Drizzle | Declarative schema doubles as documentation; reviewable migrations |
| Realtime chat | NestJS WebSocket gateway | Firebase, Supabase Realtime | No extra vendor; messages stay in the same database and audit trail |
| Contracts | OpenAPI exported from the API; typed Dart client checked against it by a contract test | Code-generated Dart client | Same guarantee (CI fails if the app calls an endpoint the API does not have) without a Java-based generator or build_runner step |
| Simulator | Vite + Three.js + Rapier | Unity, Unreal | Runs in any browser on modest hardware; Unreal/Isaac remain optional adapters |
| CI | GitHub Actions with a PostGIS service | none | Every push runs lint, types, unit and database tests |

**Why not Supabase.** It would remove some backend code, but the core of this project is the
business rules (state machine, idempotency, versioned quotes, ledger). Those belong in testable
server code rather than row-level-security policies and SQL functions, and the Phase I synopsis
already names NestJS + PostgreSQL + Prisma.
