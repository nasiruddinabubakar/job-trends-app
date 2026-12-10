# Job Trends

Personal Expo app (iOS, Android and web) for following the data-science freelance market. See `CLAUDE.md` for the data model and the plan.

## Run it

```bash
npm install
npx expo start          # press w for web, or scan the QR code with Expo Go
npx expo start --web    # web only
```

With no Supabase keys the app runs in **demo mode** on the bundled seed pull (`data/2026-12-07`, converted to `src/data/seed.json` by `npm run seed`). Status changes in demo mode are kept in memory only.

## Connect Supabase

1. Run `supabase/migrations/*.sql` in order, then import the CSVs (see `0001_schema.sql`). After `0004`, do the one-time steps at the end of `docs/scheduled-task.md`, and paste its instructions into the daily Claude task so it records runs and positions.
2. Copy `.env.example` to `.env` and fill in `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` (Project Settings → API). Use the **anon** key only, never the service-role key.
3. Auth (single user):
   - **Turn off sign-ups** (Authentication → Sign In / Providers → "Allow new users to sign up" off). The RLS policies let *any* authenticated user read and write, so the only user should be you. Create your user under Authentication → Users. The app also sends `shouldCreateUser: false`.
   - Add redirect URLs (Authentication → URL Configuration): your web URL (for example `http://localhost:8081`) and `jobtrends://auth-callback`.
   - Optional: add `{{ .Token }}` to the Magic Link email template so you can type the 6-digit code instead of tapping the link (handy in Expo Go, where the `jobtrends://` deep link isn't registered).
4. Restart `npx expo start` so the new env vars are picked up.

## What's built

| Screen | Notes |
|---|---|
| Latest | `jobs_latest` newest first. Filters: position (`jobs.position` from the fetch task, falling back to title rules in `src/lib/position.ts`), hourly/fixed, proposals tier, shortlisted, search, off-topic toggle. Cards on phones; on wide screens (web/tablet) a sortable table of all jobs, with a Cards/Table switch. |
| Job detail | All fields, tech, red flags, proposal angle, client stats, snapshot history, status picker (writes `jobs.status`), Open on Upwork. Contact names are never fetched. |
| Trends | Top 6 technologies from `tech_demand_weekly`, 4/8/12-week range, % of jobs or job count, hover tooltip, data table, week-over-week risers and fallers (needs ≥2 jobs in either week). |
| Runs | One card per scheduled fetch (new / seen / ranked). Open a run to see **New in this run** or **All in this run**, with the same filters as Latest. |
| Settings | Account and sign out. |

Market screen is next. Charts use `react-native-gifted-charts` (SVG based, so it works in Expo Go and on web).

## Android build (APK)

EAS builds it in the cloud (no Android Studio needed). The project is linked to `@nasiruddinabubakar/job-trends`.

```bash
# Supabase keys must be EAS env vars: .env is not uploaded, and EXPO_PUBLIC_* values are baked in at build time.
npx eas-cli@latest env:create --name EXPO_PUBLIC_SUPABASE_URL --value https://xxx.supabase.co --environment preview --visibility plaintext
npx eas-cli@latest env:create --name EXPO_PUBLIC_SUPABASE_ANON_KEY --value <anon key> --environment preview --visibility plaintext

EAS_NO_VCS=1 npx eas-cli@latest build -p android --profile preview   # drop EAS_NO_VCS once this is a git repo
```

Without the env vars the APK runs in demo mode. `.easignore` keeps `data/`, `supabase/` and `.env` out of the upload.
