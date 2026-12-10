-- Views the app reads for its Trends and Market screens.
-- All use security_invoker so row-level security still applies.

-- Weekly demand per technology: how many jobs first seen that week asked for it.
create or replace view tech_demand_weekly with (security_invoker = true) as
with wk as (
  select id, date_trunc('week', coalesce(posted_on::timestamptz, first_seen_at))::date as week
  from jobs where ds_relevant
)
select wk.week, t.tech, count(*) as jobs,
       round(100.0 * count(*) / nullif((select count(*) from wk w2 where w2.week = wk.week), 0), 1) as pct_of_week
from wk join job_tech t on t.job_id = wk.id
group by wk.week, t.tech;

-- Pay and competition per technology, using each job's latest snapshot.
create or replace view tech_market with (security_invoker = true) as
select t.tech,
       count(*) as jobs,
       percentile_cont(0.5) within group (order by j.rate_max) filter (where j.job_type = 'hourly') as median_max_hourly,
       percentile_cont(0.5) within group (order by j.fixed_budget) filter (where j.job_type = 'fixed') as median_fixed_budget,
       round(100.0 * count(*) filter (where j.proposals_tier = '50+') / count(*), 0) as pct_with_50plus_proposals
from job_tech t join jobs_latest j on j.id = t.job_id
where j.ds_relevant
group by t.tech;

-- Same, per area (ML engineering, Data engineering / ETL, ...).
create or replace view area_market with (security_invoker = true) as
select area, count(*) as jobs,
       percentile_cont(0.5) within group (order by rate_max) filter (where job_type = 'hourly') as median_max_hourly,
       round(100.0 * count(*) filter (where proposals_tier = '50+') / count(*), 0) as pct_with_50plus_proposals
from jobs_latest where ds_relevant
group by area;

-- Technologies that most often appear together (stacks).
create or replace view tech_pairs with (security_invoker = true) as
select a.tech as tech_a, b.tech as tech_b, count(*) as jobs
from job_tech a
join job_tech b on a.job_id = b.job_id and a.tech < b.tech
join jobs j on j.id = a.job_id and j.ds_relevant
group by a.tech, b.tech;
