# Job Trends app

A personal Expo (React Native) app for following the **data science freelance market**: the latest jobs, which skills and stacks are in demand, and how pay and competition compare. "Data science" here includes data engineering and ETL/ELT pipelines.

The data lives in **Supabase**. The app only reads it, apart from changing a job's `status` (shortlisted, applied, and so on).

## Where the data comes from

- **Upwork, through Claude's Upwork connector, not through scraping.** A daily scheduled task in Claude (8:32am Pakistan time) searches US jobs with verified payment, newest first, across these areas: Data engineering / ETL, ML engineering, Data analysis / BI, Data science / statistics, NLP / LLM, RAG / AI agents, Computer vision, MLOps, Dashboards / data viz, Web scraping. It opens the best ~12 in full (tech stack, client record, red flags) and either writes to Supabase directly or sends daily CSVs.
- **Other sources later** (LinkedIn job-alert emails, your own LinkedIn CSV exports, Contra) go into the same `jobs` table with a different `source`. Do **not** build a LinkedIn scraper: LinkedIn's terms forbid it.
- The data is for personal use only. Don't republish Upwork job posts in a public app.

## Database (Supabase / Postgres)

Run the migrations in `supabase/migrations/` in order.

| Table / view | What it holds |
|---|---|
| `sources` | `upwork`, `linkedin`, `contra`, `manual` |
| `jobs` | One row per post. `id` = `'<source>:<platform id>'`. `track` = `data` or `cto` (set from `area` on insert; the Trends/Market views count `data` only). `notified_at` = when a push went out for it. Includes area, `position` (role being hired, free text written by the fetch task; see `docs/scheduled-task.md`), pay (`rate_min`/`rate_max` or `fixed_budget`), level, `posted_on`, company (only when the post or reviews name it), red flags, proposal angle, `score`, `top_rank`, and a `status` the user edits. |
| `job_tech` | One row per (job, normalised technology). `origin` = `skill_tag` or `description`. |
| `job_snapshots` | Numbers that change over time, one row per job per check: proposals tier, interviewing, hired, Connects cost, client spend/rating/reviews/hire rate. |
| `jobs_latest` (view) | Each job joined to its latest snapshot. **The main list query.** |
| `tech_demand` (view) | Share of jobs per technology. |
| `tech_demand_weekly` (view) | Jobs per technology per week. **For trend charts.** |
| `tech_market` (view) | Per technology: job count, median top hourly rate, median fixed budget, % of jobs with 50+ proposals. |
| `area_market` (view) | The same figures per area. |
| `tech_pairs` (view) | Technologies that appear together (stacks). |
| `fetch_runs` | One row per scheduled fetch. `id` = `'<source>:<YYYY-MM-DDTHH:MM>'`. |
| `job_runs` | Which jobs each run saw (`run_rank` 1..10 if shortlisted that run). |
| `job_runs_flagged` (view) | `job_runs` plus `is_new` (true in the first run that saw the job). |
| `fetch_runs_summary` (view) | Runs with `jobs_seen`, `jobs_new`, `jobs_ranked`. **For the Runs screen.** |
| `job_user_status` | Each signed-in user's own status per job (`shortlisted`, `applied`, ...). The app shows it in place of `jobs.status` (the fetch task's pick). Migration 0005. |
| `push_tokens` | One row per phone: Expo push token, owner, on/off, feeds (`tracks`), `min_score` (999 = top-10 only). Registered through the `register_push_token` RPC. |
| `*_import` tables | Holding tables for CSV imports. After importing, run `supabase/merge_staging.sql` to merge them into the real tables without duplicates. |

Row-level security is on. Signed-in users can **read** jobs, tech, snapshots and runs; only the fetch tasks write them (they use a privileged connection). Users can write only their own `job_user_status` and `push_tokens` rows. Anyone can create an account (email + password, with email confirmation), so never add a policy that lets `authenticated` write shared tables. Never ship the service-role key in the app.

**Auth** (`src/lib/auth.tsx`, `src/app/sign-in.tsx`): email + password sign-in and sign-up, email link / 6-digit code, forgot password → `src/app/reset-password.tsx`. "Remember me" (`src/lib/supabase.ts`) keeps the session in device storage when on, in memory (sessionStorage on web) when off. Email links return to `jobtrends://auth-callback` and `jobtrends://reset-password`; both must be listed under Supabase → Authentication → URL Configuration → Redirect URLs.

**Push** (`src/lib/push.ts`): after sign-in the phone registers its Expo push token. Triggers on `jobs` (migration 0005) call the `notify-new-jobs` Edge Function (`supabase/functions/`) via pg_net for fresh jobs with a `top_rank` or score ≥ 40; it sends one push per run per device and sets `notified_at`. Push needs an EAS build (not Expo Go, not web) and, on Android, FCM credentials uploaded with `eas credentials`.

`data/2026-12-07/` has the first pull (111 jobs, 16 opened in full, 10 ranked) as CSVs that match the tables. Use them as seed data.

## What the first pull showed (7 Dec 2026, 103 relevant jobs, one snapshot)

- Python is in 46% of jobs. Common stacks: Python + ML, Python + SQL + ETL.
- AI agents / LLM work is rising: 25% of recent posts vs 11% of older ones. It's very crowded, though: 83–89% of those jobs have 50+ proposals.
- Data engineering / ETL and stats-heavy analysis have fewer applicants. LLM evaluation and statistics pay best (median top rate of about $40–50/hr), but the sample is small.
- These are signals, not proven trends. Real trends need weeks of daily snapshots, which is the point of this app.

## App: first version

**Stack:** Expo with Expo Router and TypeScript, `@supabase/supabase-js` with AsyncStorage session persistence, TanStack Query for fetching and caching. Pick a charting library that works with Expo (check current compatibility before choosing). Light and dark themes.

**Screens**
1. **Latest:** `jobs_latest` sorted by `posted_on desc`, with filter chips for area, hourly vs fixed, proposals tier, and "shortlisted only". Each card shows title, area, pay, proposals tier, client spend and rating, and the top 3 technologies.
2. **Job detail:** all fields, the tech list, a snapshot history (proposals over time), red flags and the proposal angle. Includes an "Open on Upwork" button (`url`) and a status picker that updates `jobs.status`.
3. **Trends:** a line chart of the top technologies from `tech_demand_weekly`, with a range selector (4 / 8 / 12 weeks). Also lists the fastest risers and fallers week over week.
4. **Market:** a table or bar chart from `tech_market` and `area_market` (demand vs pay vs competition), plus top stacks from `tech_pairs`.
5. **Settings:** account and sign out; notification on/off, feeds (Data / CTO) and which jobs (top 10, score 60+, 40+).

**Later ideas:** saved filters, CSV import from the phone.

## Conventions

- Keep SQL in `supabase/migrations/` (numbered). Never edit an applied migration; add a new one.
- Normalise technology names when inserting (for example `Retrieval Augmented Generation` → `RAG`, `Microsoft Power BI` → `Power BI`, `Amazon Web Services` → `AWS`). Drop generic tags such as `Data Science`, `Artificial Intelligence` and `Data Analysis`.
- Never store or show contact details for clients. Upwork's terms ban taking clients off-platform before a contract.
