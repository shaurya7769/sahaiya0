# apps/mobile

One Flutter app for Android and the web. The signed-in role decides the navigation:

| Role | Tabs |
| --- | --- |
| Customer | Explore (discovery by locality and category), Requests (quotes, revisions, chat), Jobs |
| Provider | Inbox (open requests nearby), Jobs, Services (profile, area, listings), Insights |
| Admin | Disputes (resolve with a bounded refund) |

```
lib/
  core/       API client, models, session, realtime (socket.io), formatting, theme
  features/
    auth/       sign in / register
    discovery/  nearby listings, provider profile
    requests/   new request, my requests, provider inbox, quote revisions
    jobs/       job list and job detail: timeline, server-provided actions, review, consent
    chat/       request-linked conversation, live updates
    provider/   profile and service area, listings, analytics
    admin/      disputes
```

Screens never decide a transaction outcome: job buttons come from the server's `availableActions`,
every command carries the version the user saw and a fresh idempotency key.

Locations use a list of demo localities rather than GPS so behaviour is identical on the emulator,
the web and in tests.

```bash
flutter pub get
flutter analyze && flutter test
flutter run -d chrome
flutter run -d emulator-5554 --dart-define=API_URL=http://10.0.2.2:3000
```
