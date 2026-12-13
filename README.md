# SAHAIYA

**A trust-aware service marketplace and simulation platform for real-world services.**
DSCE Major Project, CSE (IoT and Cyber Security incl. Blockchain), 2026-27.
Team: Shaurya, Suryansh. Guide: Dr. Poornima M R.

Customers find nearby providers for house cleaning, cooking, repairs, bike taxis and digital work.
Every job runs through one auditable spine: listing, job-linked chat, versioned quote, job states,
review and analytics. A separate simulator replays recorded jobs inside versioned scenarios so
future AI and robotic assistance can be evaluated safely.

## Repository layout

| Path | What | Status |
| --- | --- | --- |
| `apps/api` | NestJS + Prisma + PostgreSQL/PostGIS transaction core | Phase 1: schema, job state machine, jobs API |
| `apps/mobile` | Flutter app (Android + web), customer / provider / admin roles | Phase 3 |
| `apps/sim` | Vite + Three.js + Rapier browser simulator | Phase 5 |
| `packages/contracts` | JSON Schemas shared by all three | Started |
| `docs` | Architecture, decisions (ADRs), roadmap | Started |

## Run the API locally

Requires Node 20+ and Docker (or any local PostgreSQL 16).

```bash
npm install
npm run db:up                         # PostGIS in Docker on 127.0.0.1:5432
cp apps/api/.env.example apps/api/.env
cd apps/api
npx prisma migrate dev                # create tables
npm run prisma:seed                   # synthetic demo users, listing and one job
npm run build && npm start            # http://127.0.0.1:3000/api/v1/health
```

On Windows PowerShell use `npm.cmd` / `npx.cmd` if `npm.ps1` is blocked.

## Verify

```bash
npm run lint && npm run typecheck && npm test && npm run build
```

`npm test` runs the exhaustive state-machine tests and, when `DATABASE_URL` is set, the
PostgreSQL integration tests. CI runs everything on every push.

## Try the job lifecycle

Phase 1 identifies callers with `x-actor-id` / `x-actor-role` headers (replaced by JWT in phase 2;
never deploy it like this). Use the ids printed by the seed:

```bash
curl -X POST http://127.0.0.1:3000/api/v1/jobs/<jobId>/transitions \
  -H 'content-type: application/json' -H 'idempotency-key: demo-1' \
  -H 'x-actor-id: <providerUserId>' -H 'x-actor-role: PROVIDER' \
  -d '{"action":"start","expectedVersion":0}'
```

See [docs/architecture.md](docs/architecture.md) and [docs/roadmap.md](docs/roadmap.md).
