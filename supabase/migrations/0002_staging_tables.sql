-- ============================================================
-- PART 1 — run ONCE: create holding ("staging") tables.
-- They have the same columns as the real tables but no unique keys,
-- so Supabase's CSV import into them never fails on duplicates.
-- ============================================================
create table if not exists jobs_import          (like jobs          including defaults);
create table if not exists job_tech_import      (like job_tech      including defaults);
create table if not exists job_snapshots_import (like job_snapshots including defaults);

alter table jobs_import          enable row level security;
alter table job_tech_import      enable row level security;
alter table job_snapshots_import enable row level security;


-- ============================================================
