# Architecture

SAHAIYA is a **modular monolith**: one deployable API with strict internal module boundaries,
one cross-platform client, and a separate simulator that only talks to the API through
published events. This is the simplest shape that still gives clean seams if a module ever
needs to be split out.

```
 Flutter app (Android + web)          Browser simulator (Three.js + Rapier)
   customer | provider | admin           replays job events in World Packs
            |  REST + WebSocket                    ^
            v                                      | job.status_changed (outbox)
 +-------------------------------------------------+------------------+
 | NestJS API (modular monolith)                                      |
 |  identity | catalog & discovery | requests & quotes | jobs         |
 |  chat     | reviews & analytics | ledger            | trust/audit  |
 |           outbox worker (same process, polls OutboxEvent)          |
 +--------------------------------+-----------------------------------+
                                  v
              PostgreSQL 16 + PostGIS  (single source of truth)
```

## Layers (as in the Phase I synopsis)

| Layer | Implementation |
| --- | --- |
| Experience | Flutter, one codebase for Android and web; typed Dart client generated from the API's OpenAPI spec |
| Transaction | NestJS modules, Prisma, PostgreSQL; commands such as `proposeQuote`, `acceptQuote`, `start`, `submitCompletion` |
| Trust and evidence | Role and party checks on every command, `AuditEvent`, `ConsentRecord`, `EvidenceManifest` with hash + retention |
| Intelligence | Analytics derived from `JobEvent` and `LedgerEntry`; later a retrieval helper limited to the caller's own records |
| Simulation and edge | `apps/sim` consumes job events and World Packs; ROS 2 / Isaac / Unreal are future adapters |

## Rules every module follows

1. **One state machine.** Job status changes only through `src/jobs/job-state.ts`. The
   transition table is the role-by-state matrix from the synopsis and is tested exhaustively.
2. **Commit together or not at all.** A transition updates the job, appends a `JobEvent`, an
   `AuditEvent` and an `OutboxEvent` in one database transaction.
3. **Optimistic concurrency.** Clients send the `expectedVersion` they read; a stale version is
   rejected with 409 instead of silently overwriting someone else's change.
4. **Idempotency.** Every command carries an `Idempotency-Key`; a retry returns the original
   result rather than applying twice.
5. **Immutable quotes.** Each change to scope, price or time is a new `Quote` revision; a job
   points at the exact revision that was accepted.
6. **Location on a need-to-know basis.** Discovery uses the provider's declared area and the
   customer's approximate point. The exact address is revealed only once a job is scheduled.
7. **Money as integers.** Amounts are stored in paise. Ledger rows are append-only. No real
   payment rail in the college scope.
8. **Analytics from events, not screens.** Provider metrics are computed from `JobEvent` and
   `LedgerEntry`, so every number on a dashboard can be traced to recorded facts.

See `docs/adr/` for the reasoning behind each technology choice.

## Privacy rules implemented in phase 2

- An open request shows providers a location rounded to about 1 km and no address.
- The exact address is visible to the chosen provider only while the job is scheduled or in
  progress, and a `LOCATION_SHARING` consent record is written when the customer accepts.
- Discovery never returns a provider's area centre and rounds distance to 500 m steps, so a
  provider's base cannot be triangulated.
- Eligible providers are filtered first (category, published, area covers the customer);
  ratings are shown but never used to hide an eligible provider.
- Login returns the same error for an unknown email and a wrong password. Auth endpoints are
  rate-limited to 10 requests a minute.
