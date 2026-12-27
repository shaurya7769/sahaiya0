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
| `apps/api` | NestJS + Prisma + PostgreSQL/PostGIS transaction core | Phases 1, 2, 4 and 6 done: auth, discovery, quotes, jobs, chat, trust, ledger, analytics, admin, bounded helper |
| `apps/mobile` | Flutter app (Android + web), customer / provider / admin roles | Phase 3 done |
| `apps/sim` | Vite + Three.js + Rapier simulator that replays recorded jobs in World Packs | Phase 5 done |
| `apps/studio` | Sim Studio web app: prompt-built environments, NVIDIA assets, robot builder, imports, reinforcement learning, export to USD/URDF/SDF/MJCF/GLB and more | New |
| `tools/usd-bridge` | Local OpenUSD to GLB bridge (usd-core) for full NVIDIA Isaac Sim assets | New |
| `packages/contracts` | OpenAPI contract, job event and World Pack JSON Schemas | Done |
| `docs` | Architecture, ADRs, roadmap, [evaluation results](docs/evaluation.md), [demo guide](docs/demo-guide.md), [helper design](docs/assistant.md) | Done |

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

## Run the app

```bash
cd apps/mobile
flutter pub get
flutter run -d chrome                                          # web, talks to http://127.0.0.1:3000
flutter run -d emulator-5554 --dart-define=API_URL=http://10.0.2.2:3000   # Android emulator
```

**Android APK:** CI builds a release APK on every push, boots an Android 14 emulator and runs an
end-to-end test (sign in, discovery, helper) against a live API. Download it from the
[latest release](https://github.com/shaurya7769/sahaiya0/releases/latest) (published automatically when the version in `apps/mobile/pubspec.yaml` changes) or the CI run's
`sahaiya-android-apk` artifact. On a real phone, keep it on the same Wi-Fi as the laptop running
the API, start the API with `HOST=0.0.0.0`, then tap **Server** on the login screen and enter
`http://<laptop IP>:3000`. The APK allows plain HTTP for this local setup; a hosted deployment
should use HTTPS.

![Customer discovery screen running against the live API](docs/screenshots/customer-discovery.png)

## Run the simulator

```bash
npm run sim:dev                       # http://127.0.0.1:5186, sample jobs or sign in to replay a real job
npm run sim:replay -- --pack home-cleaning-2bhk --job jobs/completed.json   # headless, prints the run report
```

![Simulator replaying a completed cleaning job from the API](docs/screenshots/simulator.png)

## Run Sim Studio

Live: **https://shaurya7769.github.io/sahaiya0/** (installable as an app, works offline). To run it from source:

```bash
npm run studio:dev                    # http://127.0.0.1:5190
tools/usd-bridge/start-bridge.sh      # optional helper for NVIDIA USD assets and NIM (Windows: start-bridge.bat)
```

Describe an environment, pull in NVIDIA robots and props, import your own models and media, build
a robot, train it with PPO in the browser, and export each part (OpenUSD with physics, URDF, SDF,
MJCF, World Pack, GLB/glTF/OBJ/STL/PLY/USDZ, a Python Gymnasium env). API keys stay in the browser.
Details in [apps/studio/README.md](apps/studio/README.md).

![Sim Studio with a trained policy driving the robot](docs/screenshots/studio.png)

## Verify

```bash
npm run lint && npm run typecheck && npm test && npm run build
```

`npm test` runs the exhaustive state-machine tests and, when `DATABASE_URL` is set, the
PostgreSQL integration tests and the full HTTP journey test. Point `DATABASE_URL` at a separate
test database: the tests create their own data. `flutter test` in `apps/mobile` runs widget tests
and a contract test that fails if the app calls an endpoint missing from `openapi.json`. CI runs
both on every push.

`npm run evaluate -w apps/api` and `npm run evaluate -w apps/sim` measure the synopsis metrics
(transition correctness, blocked actions, latency, replay determinism); results are in
[docs/evaluation.md](docs/evaluation.md).

## API

Interactive docs at `http://127.0.0.1:3000/api/docs` while the API runs. The machine-readable
contract is `packages/contracts/openapi.json` (CI fails if it is out of date; regenerate with
`npm run openapi -w apps/api`).

| Area | Endpoints |
| --- | --- |
| Auth | `POST /auth/register`, `POST /auth/login`, `GET /auth/me` (JWT bearer tokens, argon2id passwords) |
| Catalog | `GET /categories`, `GET /discovery?category&lat&lng`, `GET /providers/:id`, `PUT /providers/me`, `POST /listings`, `PATCH /listings/:id` |
| Requests and quotes | `POST /requests`, `GET /me/requests`, `GET /me/inbox`, `POST /requests/:id/quotes`, `POST /quotes/:id/accept` |
| Jobs | `GET /me/jobs`, `GET /jobs/:id`, `POST /jobs/:id/transitions` |
| Chat | `GET/POST /requests/:id/messages`, socket.io at `/realtime` (rooms `request:<id>`, `job:<id>`) |
| Trust | `POST /jobs/:id/review`, `GET/POST /jobs/:id/consents`, `DELETE /consents/:id`, `GET/POST /jobs/:id/evidence` |
| Analytics | `GET /me/analytics` (each metric carries its definition) |
| Admin | `GET /admin/disputes`, `GET /admin/audit` |
| Assistant | `POST /assistant/ask` (own records only, cited, read-only; see [docs/assistant.md](docs/assistant.md)) |

Seeded demo accounts (`customer@`, `provider@`, `admin@example.org`) use the password `sahaiya-demo-1`
on a fresh database. Commands that change state need an `Idempotency-Key` header.

See [docs/architecture.md](docs/architecture.md) and [docs/roadmap.md](docs/roadmap.md).
