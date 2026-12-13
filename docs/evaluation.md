# Evaluation (phase 7)

The synopsis names four technical metrics: state-transition correctness, blocked unauthorised
actions, latency and replay determinism. Each one has a script that measures it on real code, and
CI re-runs all of them on every push. Usability is measured with people, using the kit at the end
of this page.

## How to reproduce

```bash
# API metrics: point at a throwaway database, the harness creates its own users and jobs
DATABASE_URL=postgresql://sahaiya:sahaiya@localhost:5432/sahaiya_eval npm run evaluate -w apps/api
npm run evaluate -w apps/sim          # replay determinism
npm test                              # includes the helper's 30-question evaluation set
```

Each script prints a Markdown table and exits with code 1 if any check fails. `-- --out file.json`
writes the raw numbers.

## Results

Measured on 13 Dec 2026 in a 4-core Linux container, Node 22, PostgreSQL 16.16 + PostGIS 3,
API running in-process (no network hop). Expect higher absolute latency on a laptop with
Docker; the ratios between endpoints matter more than the exact numbers.

### Correctness and security

| Metric | Method | Result |
| --- | --- | --- |
| State-transition correctness | Every job state (7) × action (7) × actor (customer, provider, losing provider, unrelated provider, admin) sent over HTTP; the outcome must equal the transition table, and allowed moves must bump the version by exactly 1 | **245/245** match |
| Blocked unauthorised actions | The 230 probes the table forbids must return a 4xx and leave status and version unchanged | **230/230** blocked |
| Data-access isolation | Anonymous calls, non-party job and chat reads, address visibility before and after consent revocation, admin-only and provider-only routes, helper leakage | **11/11** pass |
| Bounded helper | 30 questions across three roles: intent, required citations, required text, forbidden text (for example the exact address) | **30/30** pass |
| Automated tests | Jest (API), Vitest (simulator), Flutter widget and contract tests | 35 + 8 + 7 pass |

### Latency (in-process, includes the database)

| Request | n | p50 ms | p95 ms |
| --- | --- | --- | --- |
| GET /discovery (PostGIS radius search) | 100 | 1.5 | 2.9 |
| GET /jobs/:id | 100 | 2.5 | 2.8 |
| GET /me/jobs | 100 | 2.4 | 3.4 |
| POST /requests/:id/messages | 100 | 4.3 | 5.1 |
| POST /assistant/ask | 100 | 3.4 | 5.2 |
| POST /jobs/:id/transitions (start, with ledger/audit/outbox writes) | 20 | 7.6 | 10.5 |

### Simulation

| Metric | Result |
| --- | --- |
| Replay determinism | **30/30** repeated runs (3 packs × 2 jobs × 5 seeds) give an identical report and digest |
| Seed sensitivity | **60/60** seed pairs give different traces, so the seed really drives the run |
| Scenario checks | 29/30 runs pass. The failing run is the kitchen pack with a rework request at seed 1: the extra work pushes on-site time past the pack's 75-minute limit, which is the evaluator doing its job |
| Replay time | p50 11 ms, p95 22 ms per run |

### What these numbers do and do not show

- The transition harness proves the API enforces the table. Whether the table itself encodes the
  intended rules is checked by named scenarios in `job-state.spec.ts` (happy path, rework,
  disputes, terminal states, strangers) and should be reviewed against the synopsis matrix.
- Latency is measured without network or TLS and with a small dataset. It shows the relative cost
  of endpoints, not production capacity. No load test was run.
- The helper's evaluation set was written by the developers, so it shows the rules hold for known
  phrasings. Usability sessions should collect real questions and add any misses to the set.

## Usability kit (5 to 10 participants)

Use the seeded demo accounts or fresh accounts with made-up details. Do not collect real
addresses or phone numbers. Tell participants that the session is about the app, not them, and
that they can stop at any time.

### Tasks

| # | Role | Task | Success when |
| --- | --- | --- | --- |
| 1 | Customer | Find a house cleaner near DSCE and see their price | Provider profile open |
| 2 | Customer | Ask all nearby providers for a quote for a 2BHK clean | Request posted |
| 3 | Provider | Find the new request and send a quote with a date | Quote visible to the customer |
| 4 | Customer | Compare quotes, accept one, and send the provider a message | Job created, message sent |
| 5 | Provider | Start the job, then mark it complete | Job awaiting confirmation |
| 6 | Customer | Confirm the job and leave a review | Job completed, review saved |
| 7 | Customer | Stop sharing your exact address with the provider | Consent revoked |
| 8 | Provider | Find out how much you earned and your rating | Correct values read aloud |
| 9 | Either | Ask the helper one question of your own | Note the question and whether the answer helped |

Record for each task: completed (yes / with help / no), time in seconds, number of wrong taps.

### System Usability Scale

After the tasks, each participant rates 1 (strongly disagree) to 5 (strongly agree):

1. I think that I would like to use this app frequently.
2. I found the app unnecessarily complex.
3. I thought the app was easy to use.
4. I think that I would need the support of a technical person to be able to use this app.
5. I found the various functions in this app were well integrated.
6. I thought there was too much inconsistency in this app.
7. I would imagine that most people would learn to use this app very quickly.
8. I found the app very cumbersome to use.
9. I felt very confident using the app.
10. I needed to learn a lot of things before I could get going with this app.

Score: for odd items subtract 1 from the rating, for even items subtract the rating from 5, add the
ten results and multiply by 2.5. The result is 0 to 100; about 68 is average.

### Results table (fill in)

| Participant | Role tried | Tasks completed (of 9) | Median task time (s) | SUS | Helper question and verdict | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| P1 | | | | | | |
| P2 | | | | | | |
| P3 | | | | | | |
| P4 | | | | | | |
| P5 | | | | | | |
