-- ============================================================
-- Multiple users, job tracks and push notifications.
--
-- * Reading: any signed-in user can read jobs, tech, snapshots, runs and the views.
--   Writing jobs data is reserved for the fetch tasks (they connect with a privileged
--   role that bypasses RLS). A new sign-up can no longer edit or delete jobs.
-- * job_user_status: each user's own status per job (shortlisted, applied, ...).
--   jobs.status stays as the fetch task's pick ('shortlisted' for its top 10); the app
--   shows the user's own status when they have set one.
-- * jobs.track: 'data' (data science / data engineering, the app's main feed) or
--   'cto' (fractional CTO / tech leadership leads). The Trends and Market views only
--   count the 'data' track so the two feeds don't skew each other.
-- * push_tokens + notify trigger: when the fetch task saves a fresh top-ranked or
--   high-scoring job, pg_net calls the notify-new-jobs Edge Function, which sends an
--   Expo push to every device that opted in. jobs.notified_at makes it fire once per job.
-- ============================================================

-- ---------- Tracks ----------
alter table jobs        add column if not exists track text not null default 'data';
alter table jobs_import add column if not exists track text default 'data';
do $$ begin
  alter table jobs add constraint jobs_track_check check (track in ('data', 'cto'));
exception when duplicate_object then null; end $$;
create index if not exists jobs_track_idx on jobs(track);

update jobs set track = 'cto'
where area in ('Fractional/part-time CTO', 'Interim CTO', 'Technical co-founder / equity',
               'Head/VP of Engineering', 'Technical advisor / consulting',
               'Architecture review / tech audit', 'AI / data CTO', 'MVP build lead');

-- ---------- Push bookkeeping on jobs ----------
alter table jobs add column if not exists notified_at timestamptz;
-- Everything already in the table counts as notified, so turning this on doesn't
-- send a burst of pushes for old jobs.
update jobs set notified_at = now() where notified_at is null;

-- ---------- Read-only access for signed-in users ----------
drop policy if exists "owner full access" on jobs;
drop policy if exists "owner full access" on job_tech;
drop policy if exists "owner full access" on job_snapshots;
drop policy if exists "owner full access" on sources;
drop policy if exists "owner full access" on fetch_runs;
drop policy if exists "owner full access" on job_runs;

create policy "signed-in users read" on jobs          for select to authenticated using (true);
create policy "signed-in users read" on job_tech      for select to authenticated using (true);
create policy "signed-in users read" on job_snapshots for select to authenticated using (true);
create policy "signed-in users read" on sources       for select to authenticated using (true);
create policy "signed-in users read" on fetch_runs    for select to authenticated using (true);
create policy "signed-in users read" on job_runs      for select to authenticated using (true);

-- ---------- Per-user job status ----------
create table if not exists job_user_status (
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  job_id     text not null references jobs(id) on delete cascade,
  status     text not null check (status in ('new','shortlisted','applied','interview','won','lost','skipped')),
  updated_at timestamptz not null default now(),
  primary key (user_id, job_id)
);
alter table job_user_status enable row level security;
create policy "own statuses" on job_user_status for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ---------- Push tokens ----------
create table if not exists push_tokens (
  token      text primary key,                       -- ExponentPushToken[...]
  user_id    uuid not null references auth.users(id) on delete cascade,
  platform   text,
  enabled    boolean not null default true,
  tracks     text[] not null default '{data,cto}',   -- which feeds to be told about
  min_score  int not null default 60,                -- 999 = top-10 picks only
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists push_tokens_user_idx on push_tokens(user_id);
alter table push_tokens enable row level security;
create policy "own tokens read"   on push_tokens for select to authenticated using (user_id = auth.uid());
create policy "own tokens update" on push_tokens for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own tokens delete" on push_tokens for delete to authenticated using (user_id = auth.uid());

-- A device can change hands (sign out, someone else signs in), so registering goes
-- through a function that moves the token to the current user. Settings are kept.
create or replace function register_push_token(p_token text, p_platform text)
returns void language sql security definer set search_path = public as $$
  insert into push_tokens (token, user_id, platform)
  values (p_token, auth.uid(), p_platform)
  on conflict (token) do update
    set user_id = auth.uid(), platform = excluded.platform, updated_at = now();
$$;
revoke all on function register_push_token(text, text) from public, anon;
grant execute on function register_push_token(text, text) to authenticated;

-- ---------- Views: rebuild for the new column, data track only ----------
drop view if exists jobs_latest cascade;   -- also drops tech_market and area_market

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
where j.ds_relevant and j.track = 'data'
group by t.tech;

create view area_market with (security_invoker = true) as
select area, count(*) as jobs,
       percentile_cont(0.5) within group (order by rate_max) filter (where job_type = 'hourly') as median_max_hourly,
       round(100.0 * count(*) filter (where proposals_tier = '50+') / count(*), 0) as pct_with_50plus_proposals
from jobs_latest where ds_relevant and track = 'data'
group by area;

create or replace view tech_demand_weekly with (security_invoker = true) as
with wk as (
  select id, date_trunc('week', coalesce(posted_on::timestamptz, first_seen_at))::date as week
  from jobs where ds_relevant and track = 'data'
)
select wk.week, t.tech, count(*) as jobs,
       round(100.0 * count(*) / nullif((select count(*) from wk w2 where w2.week = wk.week), 0), 1) as pct_of_week
from wk join job_tech t on t.job_id = wk.id
group by wk.week, t.tech;

create or replace view tech_demand with (security_invoker = true) as
select t.tech, count(*) as jobs,
       round(100.0 * count(*) / (select count(*) from jobs where ds_relevant and track = 'data'), 1) as pct_of_jobs
from job_tech t join jobs j on j.id = t.job_id
where j.ds_relevant and j.track = 'data'
group by t.tech
order by count(*) desc;

create or replace view tech_pairs with (security_invoker = true) as
select a.tech as tech_a, b.tech as tech_b, count(*) as jobs
from job_tech a
join job_tech b on a.job_id = b.job_id and a.tech < b.tech
join jobs j on j.id = a.job_id and j.ds_relevant and j.track = 'data'
group by a.tech, b.tech;

-- ---------- Notify trigger ----------
create extension if not exists pg_net with schema extensions;

-- Collects fresh, not-yet-notified jobs that could interest someone (a top-10 pick or
-- score 40+, posted in the last 3 days) and hands their ids to the Edge Function in
-- one call per statement. The function re-checks everything and marks notified_at.
create or replace function notify_new_jobs() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
declare ids text[];
begin
  select array_agg(id) into ids
  from new_rows
  where notified_at is null
    and ds_relevant
    and (top_rank is not null or coalesce(score, 0) >= 40)
    and coalesce(posted_on, current_date) >= current_date - 3;
  if ids is not null then
    perform net.http_post(
      url     := 'https://npvkozcyshjsbolspyeo.supabase.co/functions/v1/notify-new-jobs',
      body    := jsonb_build_object('ids', to_jsonb(ids)),
      -- The project's public anon key (the same one the app ships), so the function can
      -- keep JWT verification on. It grants nothing beyond what the app already has.
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im5wdmtvemN5c2hqc2JvbHNweWVvIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY2MzMzNDEsImV4cCI6MjExMjIwOTM0MX0.QQfRLueaEuhfdkA_vm-O0UlNuG45ykFlZ8VtccFuo8E'
      )
    );
  end if;
  return null;
end $$;

drop trigger if exists jobs_notify_insert on jobs;
create trigger jobs_notify_insert after insert on jobs
  referencing new table as new_rows for each statement execute function notify_new_jobs();

drop trigger if exists jobs_notify_update on jobs;
create trigger jobs_notify_update after update on jobs
  referencing new table as new_rows for each statement execute function notify_new_jobs();
