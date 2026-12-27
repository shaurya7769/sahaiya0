# Hosting the API

The app needs the API on the internet to work on any phone. The setup here uses two free services:

- **Database: Supabase Postgres.** It includes PostGIS, which "providers near me" discovery needs.
- **API: Render web service**, described in [`render.yaml`](../render.yaml).

On free plans the API sleeps after 15 idle minutes, so the first request after that takes about
a minute. The database pauses after a week with no use. For real users, set `plan: starter` in
`render.yaml` (paid, always on).

## Current setup

- Supabase project **sahaiya** (ref `iostumtbkiuozwousptv`, Mumbai `ap-south-1`, free plan). The
  schema, both Prisma migrations and the demo data are already applied. Row level security is on
  for every app table and the Supabase REST roles (`anon`, `authenticated`) have no grants, because
  the app reaches the database only through the API.

## Steps

1. Create a Supabase project. Under *Connect*, copy the **session pooler** connection string
   (port 5432) and append `?sslmode=require` if it isn't there.
2. In Render choose **New > Blueprint**, pick this repository, and paste the string into
   `DATABASE_URL`. Render generates `JWT_SECRET`. Each deploy runs the database migrations
   before it starts.
3. Optional demo data (once only, it is not idempotent): from a machine with the repo,
   `DATABASE_URL=<string> npx -w apps/api prisma db seed`.
4. Check `https://<your-service>.onrender.com/api/v1/health`.

## Pointing the app at it

Build the APK with `--dart-define=API_URL=https://<your-service>.onrender.com`. Any installed
app can also switch servers from **Account > Connection**, or from the settings icon on sign-in.

## Running everything on one laptop

For demos without hosting, one Windows or Linux machine can serve both the API and the web app:

1. Build the API (`npm ci`, `npm run prisma:generate -w apps/api`, `npm run build -w apps/api`) and put
   `DATABASE_URL`, `JWT_SECRET`, `HOST=0.0.0.0` and `PORT=3000` in `apps/api/.env`.
2. Unzip `sahaiya-web.zip` from the latest release into a folder, e.g. `apps/api/web`, and add
   `WEB_DIR=web` to `apps/api/.env`.
3. From `apps/api`: `node --env-file=.env dist/main.js`.
4. On the laptop open `http://localhost:3000`. Phones on the same network (any phone, iPhone
   included) open `http://<laptop IP>:3000` in the browser. The Android APK can use the same
   address under Account > Connection.
