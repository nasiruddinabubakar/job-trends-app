-- ============================================================
-- Fetch runs and job positions.
--
-- * fetch_runs: one row per scheduled pull (e.g. the daily 8:32am Upwork run).
--   id is '<source>:<run start, ISO minute>', e.g. 'upwork:2026-12-09T08:32',
--   so a run can be written again (retries, CSV re-imports) without duplicates.
-- * job_runs: which jobs each run saw. A job seen on several days is linked to
--   several runs. Whether it was NEW in a run is derived (first run that saw it),
--   so the fetch task never has to work that out.
-- * jobs.position: the role being hired ("Data Engineer", "AI Agent Developer"...),
--   written by the fetch task. Free text on purpose: new roles show up in the app's
--   filters automatically. The app falls back to title rules when it is null.
-- ============================================================

alter table jobs        add column if not exists position text;
alter table jobs_import add column if not exists position text;
create index if not exists jobs_position_idx on jobs(position);

create table if not exists fetch_runs (
  id               text primary key,                 -- '<source>:<YYYY-MM-DDTHH:MM>'
  source           text not null references sources(code),
  started_at       timestamptz not null default now(),
  finished_at      timestamptz,
  status           text not null default 'ok' check (status in ('running','ok','partial','failed')),
  areas_searched   text,                             -- e.g. 'Data engineering / ETL; ML engineering; ...'
  results_scanned  int,                              -- search results looked at (saved jobs are counted from job_runs)
  notes            text
);

create table if not exists job_runs (
  run_id    text not null references fetch_runs(id) on delete cascade,
  job_id    text not null references jobs(id) on delete cascade,
  run_rank  int,                                     -- 1..10 if shortlisted in this run
  primary key (run_id, job_id)
);

create index if not exists fetch_runs_started_idx on fetch_runs(started_at desc);
create index if not exists job_runs_job_idx       on job_runs(job_id);

-- Holding tables for the CSV route (merged by supabase/merge_staging.sql).
create table if not exists fetch_runs_import (like fetch_runs including defaults);
create table if not exists job_runs_import   (like job_runs   including defaults);

alter table fetch_runs        enable row level security;
alter table job_runs          enable row level security;
alter table fetch_runs_import enable row level security;
alter table job_runs_import   enable row level security;

do $$ begin
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    create policy "owner full access" on fetch_runs for all to authenticated using (true) with check (true);
    create policy "owner full access" on job_runs   for all to authenticated using (true) with check (true);
  end if;
end $$;

-- Each run/job link, flagged NEW when this is the first run that saw the job.
create or replace view job_runs_flagged with (security_invoker = true) as
select jr.run_id, jr.job_id, jr.run_rank,
       jr.run_id = first_value(jr.run_id) over (partition by jr.job_id order by r.started_at, r.id) as is_new
from job_runs jr
join fetch_runs r on r.id = jr.run_id;

-- Runs with counts, for the app's Runs screen.
create or replace view fetch_runs_summary with (security_invoker = true) as
select r.*,
       count(f.job_id)                                as jobs_seen,
       count(f.job_id) filter (where f.is_new)        as jobs_new,
       count(f.job_id) filter (where f.run_rank is not null) as jobs_ranked
from fetch_runs r
left join job_runs_flagged f on f.run_id = r.id
group by r.id;

-- jobs_latest was created with j.*, which Postgres expands when the view is made,
-- so it has to be rebuilt to include jobs.position. tech_market and area_market
-- depend on it and are rebuilt unchanged.
drop view if exists jobs_latest cascade;

create view jobs_latest with (security_invoker = true) as
select j.*, s.checked_at, s.proposals_tier, s.interviewing, s.hired, s.connects_cost,
       s.client_spend, s.client_rating, s.client_reviews, s.client_jobs_posted, s.client_hire_rate
from jobs j
left join lateral (
  select * from job_snapshots s where s.job_id = j.id order by checked_at desc limit 1
) s on true;

create view tech_market with (security_invoker = true) as
select t.tech,
       count(*) as jobs,
       percentile_cont(0.5) within group (order by j.rate_max) filter (where j.job_type = 'hourly') as median_max_hourly,
       percentile_cont(0.5) within group (order by j.fixed_budget) filter (where j.job_type = 'fixed') as median_fixed_budget,
       round(100.0 * count(*) filter (where j.proposals_tier = '50+') / count(*), 0) as pct_with_50plus_proposals
from job_tech t join jobs_latest j on j.id = t.job_id
where j.ds_relevant
group by t.tech;

create view area_market with (security_invoker = true) as
select area, count(*) as jobs,
       percentile_cont(0.5) within group (order by rate_max) filter (where job_type = 'hourly') as median_max_hourly,
       round(100.0 * count(*) filter (where proposals_tier = '50+') / count(*), 0) as pct_with_50plus_proposals
from jobs_latest where ds_relevant
group by area;
