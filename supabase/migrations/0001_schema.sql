-- Job-lead database for Supabase (Postgres).
-- Run once in the Supabase SQL editor, then import the CSVs in this order:
--   1. sources.csv  -> sources
--   2. jobs.csv     -> jobs
--   3. job_tech.csv -> job_tech
--   4. job_snapshots.csv -> job_snapshots
--
-- Design notes
-- * jobs.id is "<source>:<id on that platform>", e.g. "upwork:2129559533606170752",
--   so the same job is never stored twice and other sources (LinkedIn alerts,
--   Contra, manual CSVs) can share the table.
-- * job_tech has one row per technology per job, so you can query demand by skill.
-- * job_snapshots stores numbers that change over time (proposals, client stats),
--   one row per job per time it was checked.

create table if not exists sources (
  code        text primary key,          -- 'upwork', 'linkedin', 'contra', 'manual'
  name        text not null,
  notes       text
);

create table if not exists jobs (
  id                  text primary key,  -- '<source>:<source_job_id>'
  source              text not null references sources(code),
  source_job_id       text not null,
  url                 text,
  title               text not null,
  area                text,              -- e.g. 'Data engineering / ETL'
  job_type            text check (job_type in ('hourly','fixed')),
  budget_text         text,              -- as shown on the post, e.g. '30-50/hr'
  rate_min            numeric,           -- hourly jobs
  rate_max            numeric,
  fixed_budget        numeric,           -- fixed-price jobs
  experience_level    text,              -- entry_level / intermediate / expert
  duration            text,
  workload            text,
  posted_on           date,
  client_location     text,
  company             text,              -- only when the post or reviews name it
  contact_names       text,              -- first names from public reviews
  contractor_type     text,              -- 'Individuals only', 'Agencies only', ...
  min_job_success     int,
  english_level       text,
  preferred_location  text,
  red_flags           text,
  proposal_angle      text,
  flags               text,              -- data-quality notes, e.g. duplicate posts
  ds_relevant         boolean default true,
  is_enriched         boolean default false,  -- full job details were read
  score               numeric,           -- ranking score from the pull
  top_rank            int,               -- 1..10 for the shortlist, else null
  status              text default 'new' check (status in ('new','shortlisted','applied','interview','won','lost','skipped')),
  first_seen_at       timestamptz default now(),
  last_seen_at        timestamptz default now(),
  unique (source, source_job_id)
);

create table if not exists job_tech (
  job_id   text not null references jobs(id) on delete cascade,
  tech     text not null,               -- normalised name, e.g. 'Python', 'Snowflake'
  origin   text default 'skill_tag',     -- 'skill_tag' (platform tag) or 'description'
  primary key (job_id, tech)
);

create table if not exists job_snapshots (
  job_id              text not null references jobs(id) on delete cascade,
  checked_at          timestamptz not null default now(),
  proposals_tier      text,
  interviewing        int,
  hired               int,
  connects_cost       int,
  client_spend        numeric,
  client_rating       numeric,
  client_reviews      int,
  client_jobs_posted  int,
  client_hire_rate    int,
  primary key (job_id, checked_at)
);

create index if not exists jobs_area_idx      on jobs(area);
create index if not exists jobs_posted_idx    on jobs(posted_on desc);
create index if not exists job_tech_tech_idx  on job_tech(tech);

-- Latest snapshot per job, joined to the job.
create or replace view jobs_latest with (security_invoker = true) as
select j.*, s.checked_at, s.proposals_tier, s.interviewing, s.hired, s.connects_cost,
       s.client_spend, s.client_rating, s.client_reviews, s.client_jobs_posted, s.client_hire_rate
from jobs j
left join lateral (
  select * from job_snapshots s where s.job_id = j.id order by checked_at desc limit 1
) s on true;

-- Which technologies are asked for most.
create or replace view tech_demand with (security_invoker = true) as
select tech, count(*) as jobs,
       round(100.0 * count(*) / (select count(*) from jobs where ds_relevant), 1) as pct_of_jobs
from job_tech t join jobs j on j.id = t.job_id
where j.ds_relevant
group by tech
order by jobs desc;

-- Supabase: tables in the public schema are reachable through its API.
-- Turn on Row Level Security so only signed-in users (you) can read and write.
alter table sources       enable row level security;
alter table jobs          enable row level security;
alter table job_tech      enable row level security;
alter table job_snapshots enable row level security;

do $$ begin
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    create policy "owner full access" on sources       for all to authenticated using (true) with check (true);
    create policy "owner full access" on jobs          for all to authenticated using (true) with check (true);
    create policy "owner full access" on job_tech      for all to authenticated using (true) with check (true);
    create policy "owner full access" on job_snapshots for all to authenticated using (true) with check (true);
  end if;
end $$;
