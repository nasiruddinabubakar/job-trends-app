-- PART 2 — run EVERY TIME after importing a day's CSVs into
--   jobs_import, job_tech_import, job_snapshots_import,
--   fetch_runs_import and job_runs_import (the last two need migration 0004).
-- New jobs are added; jobs you already have get their details refreshed.
-- Your own edits to status and top_rank are kept.
-- ============================================================
begin;

insert into jobs
select distinct on (id) * from jobs_import order by id
on conflict (id) do update set
  url = excluded.url, title = excluded.title, area = excluded.area,
  job_type = excluded.job_type, budget_text = excluded.budget_text,
  rate_min = excluded.rate_min, rate_max = excluded.rate_max, fixed_budget = excluded.fixed_budget,
  experience_level = excluded.experience_level, duration = excluded.duration, workload = excluded.workload,
  posted_on = excluded.posted_on, client_location = excluded.client_location,
  company            = coalesce(nullif(excluded.company, ''),            jobs.company),
  contact_names      = coalesce(nullif(excluded.contact_names, ''),      jobs.contact_names),
  contractor_type    = coalesce(nullif(excluded.contractor_type, ''),    jobs.contractor_type),
  min_job_success    = coalesce(excluded.min_job_success,                jobs.min_job_success),
  english_level      = coalesce(nullif(excluded.english_level, ''),      jobs.english_level),
  preferred_location = coalesce(nullif(excluded.preferred_location, ''), jobs.preferred_location),
  red_flags          = coalesce(nullif(excluded.red_flags, ''),          jobs.red_flags),
  proposal_angle     = coalesce(nullif(excluded.proposal_angle, ''),     jobs.proposal_angle),
  flags              = coalesce(nullif(excluded.flags, ''),              jobs.flags),
  ds_relevant = excluded.ds_relevant,
  is_enriched = jobs.is_enriched or excluded.is_enriched,
  score       = coalesce(excluded.score, jobs.score),
  position    = coalesce(nullif(excluded.position, ''), jobs.position),
  last_seen_at = now();

insert into job_tech
select distinct * from job_tech_import
on conflict (job_id, tech) do nothing;

insert into job_snapshots
select distinct on (job_id, checked_at) * from job_snapshots_import order by job_id, checked_at
on conflict (job_id, checked_at) do nothing;

insert into fetch_runs
select distinct on (id) * from fetch_runs_import order by id
on conflict (id) do update set
  finished_at = excluded.finished_at, status = excluded.status,
  areas_searched = excluded.areas_searched, results_scanned = excluded.results_scanned,
  notes = excluded.notes;

insert into job_runs
select distinct on (run_id, job_id) * from job_runs_import order by run_id, job_id
on conflict (run_id, job_id) do update set run_rank = excluded.run_rank;

truncate jobs_import, job_tech_import, job_snapshots_import, fetch_runs_import, job_runs_import;

commit;
