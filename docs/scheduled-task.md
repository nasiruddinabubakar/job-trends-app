# Daily fetch task: what to add

Paste the block below into the scheduled task's instructions in Claude (web), after
the part that searches Upwork and picks the best ~12 jobs. It needs migration
`0004_runs_and_positions.sql` applied first.

It tells the task to (1) record each run, (2) link every job it saved to that run, and
(3) set each job's `position`. The app's **Runs** tab and the position filters read these.

---

```text
## Saving to Supabase (runs + positions)

Do these steps in order, in the Supabase project for the Job Trends app.

1. Start a run. Use the run id '<source>:<start time, Pakistan time, YYYY-MM-DDTHH:MM>',
   for example 'upwork:2026-12-09T08:32'.

   insert into fetch_runs (id, source, started_at, status, areas_searched)
   values ('upwork:2026-12-09T08:32', 'upwork', now(), 'running',
           'Data engineering / ETL; ML engineering; Data analysis / BI; Data science / statistics; NLP / LLM; RAG / AI agents; Computer vision; MLOps; Dashboards / data viz; Web scraping')
   on conflict (id) do nothing;

2. Get the positions already in use, so names stay consistent:

   select position, count(*) from jobs where position is not null group by 1 order by 2 desc;

   Give every job ONE position: the role the client is hiring, judged from the title and
   description (not from the skill tags). Reuse an existing name whenever it fits. Only
   create a new one for a genuinely different role (e.g. 'Analytics Engineer'), in the same
   style: Title Case, role-like, short. Current names:
   Data Engineer, Data Scientist, Data Analyst / BI, ML Engineer, AI / LLM Engineer,
   AI Agent / Automation, Computer Vision Engineer, Scraping Engineer, Training & Writing.

3. Upsert each job you saved (every relevant job from the search, not only the top 12),
   including the new `position` column. Never fill `contact_names` or any client contact
   details. Keep the user's own `status` and `top_rank` untouched on existing jobs:

   insert into jobs (id, source, source_job_id, url, title, area, position, job_type, budget_text,
                     rate_min, rate_max, fixed_budget, experience_level, duration, workload, posted_on,
                     client_location, company, red_flags, proposal_angle, ds_relevant, is_enriched, score)
   values (...)
   on conflict (id) do update set
     title = excluded.title, area = excluded.area,
     position = coalesce(excluded.position, jobs.position),
     red_flags = coalesce(excluded.red_flags, jobs.red_flags),
     proposal_angle = coalesce(excluded.proposal_angle, jobs.proposal_angle),
     is_enriched = jobs.is_enriched or excluded.is_enriched,
     score = coalesce(excluded.score, jobs.score),
     last_seen_at = now();

   Then job_tech (normalised names, drop generic tags) and one job_snapshots row per job,
   as before, both with "on conflict do nothing".

4. Link every saved job to this run. run_rank is 1..10 for the shortlist, otherwise null.
   Link jobs you had already saved on earlier days too: the app works out which are new.

   insert into job_runs (run_id, job_id, run_rank) values
     ('upwork:2026-12-09T08:32', 'upwork:2129559533606170752', 1),
     ('upwork:2026-12-09T08:32', 'upwork:2128000000000000000', null)
   on conflict (run_id, job_id) do update set run_rank = excluded.run_rank;

5. Finish the run (status 'ok', or 'partial' / 'failed' with a short reason in notes):

   update fetch_runs
   set finished_at = now(), status = 'ok', results_scanned = <search results looked at>,
       notes = '<one line: e.g. 14 saved, 12 opened in full, 10 ranked>'
   where id = 'upwork:2026-12-09T08:32';
```

---

## If the task sends CSVs instead

Add two files next to the usual ones and a `position` column to `jobs.csv`:

- `fetch_runs.csv`: `id,source,started_at,finished_at,status,areas_searched,results_scanned,notes`
- `job_runs.csv`: `run_id,job_id,run_rank`

Import them into `fetch_runs_import` and `job_runs_import` (with the others), then run
`supabase/merge_staging.sql`. `data/2026-12-07/` has examples.

## One-time setup for the existing data

After applying migration 0004, run these once in the SQL editor:

1. Import `data/2026-12-07/fetch_runs.csv` and `job_runs.csv` into the `_import` tables and
   run `supabase/merge_staging.sql`. This records the first pull as a run.
2. Run `supabase/backfill/2026-12-07_positions.sql` to give those 111 jobs a position.
