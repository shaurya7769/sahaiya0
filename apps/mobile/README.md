# apps/mobile (phase 3)

One Flutter app for Android and the web, with customer, provider and admin roles.

Planned structure (feature-first, layered):

```
lib/
  core/        routing, theme, auth session, generated API client
  features/
    discovery/  listings near me, categories, provider profiles
    requests/   request -> quote revisions -> accept
    jobs/       job timeline, actions from availableActions
    chat/       job-linked conversation (WebSocket)
    analytics/  provider earnings and ratings (event-derived)
    admin/      disputes, audit log
```

Each feature has `data/` (repository over the generated client), `domain/` (models) and
`presentation/` (widgets + view-models). Screens never decide a transaction outcome; they
send a command and render the server's answer.

The earlier prototype (`Documents\Codex\2026-08-28\ap\sahaiya`) is a visual reference only.
