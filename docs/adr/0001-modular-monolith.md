# ADR 0001: Modular monolith

**Status:** accepted, 2026-12-13

**Context.** Two students, one semester, one dev PC with little free RAM. The domain has many
modules (identity, catalog, quotes, jobs, chat, ledger, trust) that share transactions.

**Decision.** One NestJS service with one module per domain area and no cross-module database
writes except through module services. Background work (notifications, simulator feed) runs
from a database outbox polled inside the same process.

**Why not microservices.** Cross-service transactions (job + ledger + audit) would need sagas,
a message broker and more infrastructure than the team can operate or the PC can run.

**Why not Redis/Kafka now.** The outbox table gives reliable delivery with zero extra services;
a broker can be added behind the same outbox later if throughput demands it.
