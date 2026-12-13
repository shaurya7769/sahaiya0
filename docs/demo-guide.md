# Demo guide

A 12-minute walkthrough for reviews and the final viva, plus the setup that has to happen before.
Everything runs locally on one Windows laptop. Commands are for PowerShell (use `npm.cmd` /
`npx.cmd` if script execution is blocked).

## Before the day (once)

1. Install Node 22, Git, Flutter (stable) and Chrome. Docker Desktop is optional (see step 3).
2. Clone and install:
   ```powershell
   git clone https://github.com/shaurya7769/sahaiya0.git
   cd sahaiya0
   npm install
   copy apps\api\.env.example apps\api\.env
   ```
3. Database. With Docker: `npm run db:up` (PostGIS, capped at 512 MB RAM). If the laptop is short
   on memory, install PostgreSQL 16 natively instead and add PostGIS through Stack Builder, then
   create user and database `sahaiya` / password `sahaiya`.
4. Create tables and demo data:
   ```powershell
   cd apps\api
   npx prisma migrate deploy
   npx prisma db seed
   npm run build
   ```
5. Build the web app once: `cd ..\mobile; flutter pub get; flutter build web --no-web-resources-cdn`.
6. Close other heavy apps (Aalteo, Unreal, browsers with many tabs). The whole demo needs about
   1.5 GB of free RAM.

## On the day (5 minutes before)

Open three terminals in the repo:

| Terminal | Command | Check |
| --- | --- | --- |
| API | `cd apps\api; npm start` | http://127.0.0.1:3000/api/v1/health shows `"database":"up"` |
| App | `cd apps\mobile; flutter run -d chrome` | Login screen appears |
| Simulator | `npm run sim:dev` | http://127.0.0.1:5186 shows the 2BHK floor plan |

Open a second browser window (or an incognito window) so the customer and the provider can be
signed in side by side. Demo accounts, password `sahaiya-demo-1`:
`customer@example.org`, `provider@example.org`, `admin@example.org`.

### Showing it on a phone

1. Install `sahaiya-v*.apk` from the GitHub release (allow installs from your browser or file manager).
2. Connect the phone and the laptop to the same Wi-Fi (a phone hotspot works too).
3. Start the API listening on the network: `$env:HOST="0.0.0.0"; npm start` in `apps\api`, and allow
   Node through Windows Firewall when asked.
4. Find the laptop's IP with `ipconfig` (IPv4 address, for example 192.168.1.20).
5. In the app, tap **Server** under the sign-in button and enter `http://192.168.1.20:3000`.

## The 12-minute script

| Min | Who | Do | Say |
| --- | --- | --- | --- |
| 0-1 | | Show the architecture diagram in `docs/architecture.md` | One modular monolith API, one Flutter app for three roles, a separate simulator, shared contracts. Why: two-person team, one deployable, strong consistency for money and job states. |
| 1-3 | Customer | Explore → House cleaning near Jayanagar → open Demo Provider → request a quote | Discovery is a PostGIS radius search. The provider sees only an approximate area, never the address. |
| 3-4 | Provider | Inbox → open the request → send a quote with a date | Quotes are immutable revisions with idempotency keys, so a double tap never creates two quotes. |
| 4-5 | Customer | Requests → accept the quote → chat "Please bring a ladder" | Accepting creates the job in one transaction, records location consent and writes an audit entry. Chat arrives live over WebSocket. |
| 5-7 | Provider | Jobs → Start → Submit completion. Customer: Confirm → leave a review | Buttons come from the server's state machine. Show that the customer never sees a Start button. |
| 7-8 | Customer | Job screen → switch off location sharing | The provider's view of the address disappears immediately: privacy is enforced on the server. |
| 8-9 | Provider | Insights, then Ask → "How much have I earned?" | Every number carries its definition and comes from the ledger. The helper cites its records and refuses actions or other people's data (try "What is the customer's phone number?"). |
| 9-11 | Simulator | From the API → sign in as the customer → pick the completed job → Run replay | The job's real event history drives the replay. Rapier measures clearance every step. Export the report; run it again: same seed, same digest. |
| 11-12 | | Show `docs/evaluation.md` | 245/245 transitions match the table, 230/230 unauthorised attempts blocked, 30/30 helper cases, 30/30 deterministic replays, p95 under 11 ms in-process. |

## If something goes wrong

| Problem | Fix |
| --- | --- |
| Health shows the database down | Start Docker Desktop / the PostgreSQL service, then restart the API |
| `migrate deploy` says the PostGIS extension is missing | Install PostGIS for PostgreSQL 16 (Stack Builder → Spatial Extensions) |
| App says it cannot reach the server | The API must be on port 3000; for the Android emulator run with `--dart-define=API_URL=http://10.0.2.2:3000` |
| Discovery shows no providers | Pick House cleaning and a locality within 5 km of DSCE (Jayanagar, Basavanagudi, DSCE) |
| Simulator API list is empty | Sign in as the customer who owns the job; only your own jobs are listed |
| Too many requests (429) | Wait a minute: sign-in is limited to 10 attempts per minute |
| Laptop runs out of memory | Close the simulator tab while not using it; use the built web app (`python -m http.server 8080` in `apps\mobile\build\web`) instead of `flutter run` |

## Questions examiners tend to ask

- **Why a modular monolith and not microservices?** See `docs/adr/0001-modular-monolith.md`: one
  database transaction covers job state, ledger, audit and outbox; modules have clear boundaries,
  so a module can be split out later.
- **How do you stop a customer from completing their own job?** The table in
  `apps/api/src/jobs/job-state.ts`; the evaluation sends all 245 combinations over HTTP.
- **What if two people press a button at once?** Optimistic concurrency (`expectedVersion`) plus
  idempotency keys: one wins, the other gets 409 and reloads.
- **Is the helper an LLM?** No, deliberately: see `docs/assistant.md`. It is retrieval plus
  templates with citations and refusals, so it cannot invent facts or leak other users' data.
  A language model can later rephrase its output and would have to pass the same 30-case set.
- **Where is the robot?** Out of scope for the college build. The simulator and World Pack
  contract are the safe step before any hardware, as the synopsis stages it.
